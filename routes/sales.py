from datetime import date, timedelta
from decimal import Decimal

from flask import Blueprint, request

from billing import compute_totals
from db import db_cursor
from inventory_service import apply_sale_consumption, revert_sale_consumption
from ticket_files import save_client_ticket
from utils import (
    ApiError, body, money, ok, optional_int, optional_text, parse_date,
    require_int, require_money, require_text, require_vat, serialize_row,
    serialize_rows,
)

bp = Blueprint("sales", __name__, url_prefix="/api/sales")

PAYMENT_METHODS = ("efectivo", "tarjeta", "bizum")
PAYMENT_LABELS = {"efectivo": "Efectivo", "tarjeta": "Tarjeta", "bizum": "Bizum"}


def _next_ticket_number(cursor, year):
    cursor.execute(
        "INSERT INTO ticket_sequences (year, last_number) VALUES (%s, 0) "
        "ON DUPLICATE KEY UPDATE last_number = last_number",
        (year,),
    )
    cursor.execute(
        "SELECT last_number FROM ticket_sequences WHERE year=%s FOR UPDATE", (year,)
    )
    row = cursor.fetchone()
    number = int(row["last_number"]) + 1
    cursor.execute(
        "UPDATE ticket_sequences SET last_number=%s WHERE year=%s", (number, year)
    )
    return f"T-{year}-{number:04d}"


def _sale_detail(cursor, sale_id):
    cursor.execute(
        """SELECT s.*, c.phone AS client_phone
           FROM sales s LEFT JOIN clients c ON c.id = s.client_id
           WHERE s.id=%s""",
        (sale_id,),
    )
    sale = cursor.fetchone()
    if not sale:
        raise ApiError("El ticket no existe.", 404)
    cursor.execute("SELECT * FROM sale_items WHERE sale_id=%s ORDER BY id", (sale_id,))
    items = cursor.fetchall()
    cursor.execute("SELECT * FROM sale_payments WHERE sale_id=%s ORDER BY id", (sale_id,))
    payments = cursor.fetchall()

    breakdown = {}
    for item in items:
        rate = item["vat_rate"]
        key = str(rate)
        entry = breakdown.setdefault(key, {"rate": rate, "base": Decimal("0.00"),
                                           "vat": Decimal("0.00"), "total": Decimal("0.00")})
        entry["base"] += item["line_base"]
        entry["vat"] += item["line_vat"]
        entry["total"] += item["line_total"]

    cursor.execute(
        "SELECT setting_key, setting_value FROM settings"
    )
    settings = {row["setting_key"]: row["setting_value"] for row in cursor.fetchall()}

    data = serialize_row(sale)
    data["items"] = serialize_rows(items)
    data["payments"] = serialize_rows(payments)
    data["vat_breakdown"] = [
        {"rate": float(e["rate"]), "base": float(e["base"]),
         "vat": float(e["vat"]), "total": float(e["total"])}
        for e in sorted(breakdown.values(), key=lambda x: x["rate"])
    ]
    data["payment_labels"] = [
        PAYMENT_LABELS.get(p["method"], p["method"]) for p in payments
    ]
    data["settings"] = settings
    return data


def _prepare_items(cursor, raw_items):
    if not isinstance(raw_items, list) or not raw_items:
        raise ApiError("El ticket no tiene conceptos.")
    if len(raw_items) > 40:
        raise ApiError("El ticket tiene demasiados conceptos.")
    items = []
    for raw in raw_items:
        if not isinstance(raw, dict):
            raise ApiError("Cada concepto del ticket debe ser un objeto.")
        qty = require_int(raw, "qty", "cantidad", 1, 99)
        service_id = raw.get("service_id")
        if service_id not in (None, "", 0):
            service_id = require_int(raw, "service_id", "servicio", 1)
            cursor.execute("SELECT * FROM services WHERE id=%s", (service_id,))
            service = cursor.fetchone()
            if not service:
                raise ApiError("Algún servicio del ticket no existe.", 404)
            items.append({
                "service_id": service_id,
                "description": service["name"],
                "qty": qty,
                "unit_price": service["price"],
                "vat_rate": service["vat_rate"],
            })
        else:
            description = require_text(raw, "description", "concepto libre", 200)
            unit_price = require_money(raw, "unit_price", "precio", 0, 10000)
            vat = require_vat(raw)
            items.append({
                "service_id": None,
                "description": description,
                "qty": qty,
                "unit_price": unit_price,
                "vat_rate": vat,
            })
    return items


def _prepare_payments(cursor, data, total, payment_method):
    cash_received = None
    raw_payments = data.get("payments")
    payments = []

    if isinstance(raw_payments, list) and raw_payments:
        for raw in raw_payments:
            if not isinstance(raw, dict):
                raise ApiError("Los pagos deben ser objetos con método e importe.")
            method = (raw.get("method") or "").strip()
            if method not in PAYMENT_METHODS:
                raise ApiError("Método de pago no válido.")
            amount = require_money(raw, "amount", "importe del pago", 0, 100000)
            if amount > 0:
                payments.append({"method": method, "amount": amount})
    else:
        method = (data.get("payment_method") or "efectivo").strip()
        if method not in PAYMENT_METHODS:
            raise ApiError("Método de pago no válido.")
        payments.append({"method": method, "amount": total})

    if not payments:
        raise ApiError("Indica al menos un método de pago.")

    paid = sum((p["amount"] for p in payments), Decimal("0.00"))
    if abs(paid - total) > Decimal("0.001"):
        raise ApiError(
            f"Los pagos suman {float(paid):.2f} € y el total es {float(total):.2f} €.",
            400, "payment_mismatch",
        )

    cash_amount = sum((p["amount"] for p in payments if p["method"] == "efectivo"),
                      Decimal("0.00"))
    if cash_amount > 0:
        received_raw = data.get("cash_received")
        if received_raw in (None, ""):
            cash_received = cash_amount
        else:
            cash_received = require_money(data, "cash_received", "efectivo entregado", 0)
            if cash_received < cash_amount:
                raise ApiError("El efectivo entregado es menor que el importe en efectivo.")
        change = cash_received - cash_amount
    else:
        cash_received = Decimal("0.00")
        change = Decimal("0.00")

    return payments, cash_received, change


@bp.get("")
def list_sales():
    conditions, params = ["1=1"], []
    status = (request.args.get("status") or "").strip()
    if status in ("emitida", "anulada"):
        conditions.append("s.status=%s")
        params.append(status)
    payment = (request.args.get("payment") or "").strip()
    if payment in PAYMENT_METHODS:
        conditions.append(
            "EXISTS (SELECT 1 FROM sale_payments p WHERE p.sale_id=s.id AND p.method=%s)"
        )
        params.append(payment)
    date_from = (request.args.get("from") or "").strip()
    date_to = (request.args.get("to") or "").strip()
    if date_from:
        conditions.append("s.created_at >= %s")
        params.append(f"{parse_date(date_from, 'desde').isoformat()} 00:00:00")
    if date_to:
        end = parse_date(date_to, "hasta") + timedelta(days=1)
        conditions.append("s.created_at < %s")
        params.append(f"{end.isoformat()} 00:00:00")
    search = (request.args.get("q") or "").strip()
    if search:
        conditions.append("(s.ticket_number LIKE %s OR s.client_name LIKE %s)")
        like = f"%{search}%"
        params.extend([like, like])

    limit = request.args.get("limit", "200")
    try:
        limit = min(max(int(limit), 1), 500)
    except ValueError:
        limit = 200

    with db_cursor() as cursor:
        cursor.execute(
            f"""SELECT s.*, c.phone AS client_phone,
                  (SELECT GROUP_CONCAT(DISTINCT p.method ORDER BY p.method)
                   FROM sale_payments p WHERE p.sale_id=s.id) AS methods
                FROM sales s LEFT JOIN clients c ON c.id=s.client_id
                WHERE {' AND '.join(conditions)}
                ORDER BY s.created_at DESC, s.id DESC
                LIMIT {limit}""",
            params,
        )
        rows = cursor.fetchall()
    return ok(serialize_rows(rows))


@bp.get("/<int:sale_id>")
def get_sale(sale_id):
    with db_cursor() as cursor:
        return ok(_sale_detail(cursor, sale_id))


@bp.post("")
def create_sale():
    data = body()
    client_id = optional_int(data, "client_id", "cliente", 1)
    appointment_id = optional_int(data, "appointment_id", "cita", 1)
    notes = optional_text(data, "notes", 500)
    discount_type = (data.get("discount_type") or "none").strip()
    if discount_type not in ("none", "percent", "amount"):
        raise ApiError("Tipo de descuento no válido.")
    discount_value = require_money(
        {"discount_value": data.get("discount_value", 0)}, "discount_value", "descuento", 0
    ) if discount_type != "none" else Decimal("0.00")

    with db_cursor() as cursor:
        items = _prepare_items(cursor, data.get("items"))
        totals = compute_totals(items, discount_type, discount_value)

        client_name = "Cliente de paso"
        if client_id:
            cursor.execute("SELECT id, name FROM clients WHERE id=%s", (client_id,))
            client = cursor.fetchone()
            if not client:
                raise ApiError("El cliente no existe.", 404)
            client_name = client["name"]
        else:
            client_id = None
            if data.get("client_name"):
                client_name = require_text(data, "client_name", "cliente", 120)

        if appointment_id:
            cursor.execute("SELECT id FROM appointments WHERE id=%s", (appointment_id,))
            if not cursor.fetchone():
                raise ApiError("La cita asociada no existe.", 404)

        payments, cash_received, change = _prepare_payments(
            cursor, data, totals["total"], data.get("payment_method")
        )

        ticket_number = _next_ticket_number(cursor, date.today().year)
        cursor.execute(
            """INSERT INTO sales
               (ticket_number, client_id, client_name, appointment_id, subtotal,
                discount_type, discount_value, discount_amount, base_total, vat_total,
                total, cash_received, change_due, notes)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            (ticket_number, client_id, client_name, appointment_id, totals["subtotal"],
             totals["discount_type"], totals["discount_value"], totals["discount_amount"],
             totals["base_total"], totals["vat_total"], totals["total"],
             cash_received, change, notes),
        )
        sale_id = cursor.lastrowid

        for line in totals["lines"]:
            cursor.execute(
                """INSERT INTO sale_items
                   (sale_id, service_id, description, qty, unit_price, vat_rate,
                    line_gross, discount_share, line_base, line_vat, line_total)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                (sale_id, line["service_id"], line["description"], line["qty"],
                 line["unit_price"], line["vat_rate"], line["line_gross"],
                 line["discount_share"], line["line_base"], line["line_vat"],
                 line["line_total"]),
            )
        for payment in payments:
            cursor.execute(
                "INSERT INTO sale_payments (sale_id, method, amount) VALUES (%s, %s, %s)",
                (sale_id, payment["method"], payment["amount"]),
            )
        if appointment_id:
            cursor.execute(
                "UPDATE appointments SET status='completada' WHERE id=%s AND status <> 'cancelada'",
                (appointment_id,),
            )

        warnings = apply_sale_consumption(
            cursor, sale_id, ticket_number, totals["lines"]
        )
        detail = _sale_detail(cursor, sale_id)
        if warnings:
            detail["inventory_warnings"] = warnings

    try:
        detail["ticket_file"] = save_client_ticket(detail)
    except OSError as exc:
        detail["ticket_file_error"] = f"No se pudo guardar el PDF: {exc}"
    return ok(detail, 201)


@bp.post("/<int:sale_id>/ticket-file")
def save_ticket_file(sale_id):
    """Genera/actualiza el PDF del ticket en tickets/clientes/."""
    with db_cursor() as cursor:
        detail = _sale_detail(cursor, sale_id)
    return ok({
        "sale_id": sale_id,
        "ticket_file": save_client_ticket(detail, overwrite=True),
    })


@bp.post("/<int:sale_id>/cancel")
def cancel_sale(sale_id):
    data = request.get_json(silent=True) or {}
    reason = optional_text(data, "reason", 300) if isinstance(data, dict) else ""
    with db_cursor() as cursor:
        cursor.execute(
            "SELECT id, status, ticket_number FROM sales WHERE id=%s FOR UPDATE",
            (sale_id,),
        )
        sale = cursor.fetchone()
        if not sale:
            raise ApiError("El ticket no existe.", 404)
        if sale["status"] == "anulada":
            raise ApiError("El ticket ya está anulado.", 409)
        cursor.execute(
            """UPDATE sales SET status='anulada', cancelled_at=NOW(), cancelled_reason=%s
               WHERE id=%s""",
            (reason, sale_id),
        )
        reverted = revert_sale_consumption(
            cursor, sale_id, sale["ticket_number"]
        )
        detail = _sale_detail(cursor, sale_id)
        detail["inventory_reverted"] = reverted

    try:
        detail["ticket_file"] = save_client_ticket(detail, overwrite=True)
    except OSError as exc:
        detail["ticket_file_error"] = f"No se pudo guardar el PDF: {exc}"
    return ok(detail)
