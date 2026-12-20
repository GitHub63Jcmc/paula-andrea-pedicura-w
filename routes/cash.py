from datetime import date, datetime
from decimal import Decimal

from flask import Blueprint, request

from db import db_cursor
from ticket_files import save_cash_ticket
from utils import (
    ApiError, body, money, ok, optional_text, parse_date, require_money,
    serialize_row, serialize_rows,
)

bp = Blueprint("cash", __name__, url_prefix="/api/cash")

PAYMENT_LABELS = {"efectivo": "Efectivo", "tarjeta": "Tarjeta", "bizum": "Bizum"}


def _summary(cursor, day):
    cursor.execute(
        """SELECT COUNT(*) AS ticket_count,
                  COALESCE(SUM(total),0) AS total_sales,
                  COALESCE(SUM(base_total),0) AS total_base,
                  COALESCE(SUM(vat_total),0) AS total_vat
           FROM sales WHERE DATE(created_at)=%s AND status='emitida'""",
        (day,),
    )
    totals = cursor.fetchone()
    cursor.execute(
        """SELECT p.method, COALESCE(SUM(p.amount),0) AS amount
           FROM sale_payments p JOIN sales s ON s.id=p.sale_id
           WHERE DATE(s.created_at)=%s AND s.status='emitida'
           GROUP BY p.method""",
        (day,),
    )
    payments = {row["method"]: money(row["amount"]) for row in cursor.fetchall()}
    for method in PAYMENT_LABELS:
        payments.setdefault(method, Decimal("0.00"))
    cursor.execute(
        """SELECT si.description, SUM(si.qty) AS qty,
                  COALESCE(SUM(si.line_total),0) AS total
           FROM sale_items si JOIN sales s ON s.id=si.sale_id
           WHERE DATE(s.created_at)=%s AND s.status='emitida'
           GROUP BY si.description
           ORDER BY qty DESC, total DESC LIMIT 8""",
        (day,),
    )
    top_services = cursor.fetchall()
    cursor.execute("SELECT * FROM cash_sessions WHERE business_date=%s", (day,))
    session = cursor.fetchone()
    return {
        "business_date": day.isoformat(),
        "ticket_count": int(totals["ticket_count"]),
        "total_sales": money(totals["total_sales"]),
        "total_base": money(totals["total_base"]),
        "total_vat": money(totals["total_vat"]),
        "payments": {k: money(v) for k, v in payments.items()},
        "top_services": top_services,
        "session": serialize_row(session),
    }


def _ticket_payload(cursor, day):
    data_summary = _summary(cursor, day)
    cursor.execute("SELECT setting_key, setting_value FROM settings")
    settings = {row["setting_key"]: row["setting_value"] for row in cursor.fetchall()}

    cursor.execute(
        """SELECT id, ticket_number, client_name, status, base_total, vat_total,
                  total, created_at
           FROM sales WHERE DATE(created_at)=%s
           ORDER BY created_at, id""",
        (day,),
    )
    sales = cursor.fetchall()

    cursor.execute(
        """SELECT sp.sale_id, sp.method, sp.amount
           FROM sale_payments sp JOIN sales s ON s.id=sp.sale_id
           WHERE DATE(s.created_at)=%s ORDER BY sp.id""",
        (day,),
    )
    payments_by_sale = {}
    for row in cursor.fetchall():
        payments_by_sale.setdefault(row["sale_id"], []).append({
            "method": row["method"],
            "label": PAYMENT_LABELS.get(row["method"], row["method"]),
            "amount": float(money(row["amount"])),
        })

    cursor.execute(
        """SELECT si.sale_id, si.description, si.qty
           FROM sale_items si JOIN sales s ON s.id=si.sale_id
           WHERE DATE(s.created_at)=%s ORDER BY si.id""",
        (day,),
    )
    items_by_sale = {}
    for row in cursor.fetchall():
        items_by_sale.setdefault(row["sale_id"], []).append({
            "description": row["description"],
            "qty": int(row["qty"]),
        })

    def sale_entry(row):
        entry = serialize_row(row)
        entry["payments"] = payments_by_sale.get(row["id"], [])
        entry["payment_labels"] = " + ".join(
            payment["label"] for payment in entry["payments"]
        )
        entry["items"] = items_by_sale.get(row["id"], [])
        entry["concepts"] = ", ".join(
            f"{item['description']} x{item['qty']}" if item["qty"] > 1
            else item["description"]
            for item in entry["items"]
        )
        return entry

    active = [sale_entry(row) for row in sales if row["status"] == "emitida"]
    cancelled = [sale_entry(row) for row in sales if row["status"] == "anulada"]

    cursor.execute(
        """SELECT si.vat_rate, COALESCE(SUM(si.line_base),0) AS base,
                  COALESCE(SUM(si.line_vat),0) AS vat
           FROM sale_items si JOIN sales s ON s.id=si.sale_id
           WHERE DATE(s.created_at)=%s AND s.status='emitida'
           GROUP BY si.vat_rate ORDER BY si.vat_rate""",
        (day,),
    )
    vat_breakdown = [
        {
            "rate": float(money(row["vat_rate"])),
            "base": float(money(row["base"])),
            "vat": float(money(row["vat"])),
        }
        for row in cursor.fetchall()
    ]

    cancelled_total = sum(
        (Decimal(str(sale["total"])) for sale in cancelled), Decimal("0.00")
    )

    return {
        "business_date": day.isoformat(),
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "settings": settings,
        "session": serialize_row(data_summary["session"]),
        "summary": {
            "ticket_count": data_summary["ticket_count"],
            "total_sales": float(data_summary["total_sales"]),
            "total_base": float(data_summary["total_base"]),
            "total_vat": float(data_summary["total_vat"]),
            "payments": {
                key: float(value) for key, value in data_summary["payments"].items()
            },
            "top_services": serialize_rows(data_summary["top_services"]),
            "vat_breakdown": vat_breakdown,
            "cancelled_count": len(cancelled),
            "cancelled_total": float(money(cancelled_total)),
        },
        "sales": active,
        "cancelled": cancelled,
    }


@bp.get("/summary")
def summary():
    day = parse_date(request.args.get("date")) if request.args.get("date") else date.today()
    with db_cursor() as cursor:
        data = _summary(cursor, day)
    return ok({
        **{k: (float(v) if isinstance(v, Decimal) else v) for k, v in data.items() if k != "payments"},
        "payments": {k: float(v) for k, v in data["payments"].items()},
        "top_services": serialize_rows(data["top_services"]),
    })


@bp.get("/sessions")
def sessions():
    with db_cursor() as cursor:
        cursor.execute(
            "SELECT * FROM cash_sessions ORDER BY business_date DESC LIMIT 60"
        )
        return ok(serialize_rows(cursor.fetchall()))


@bp.get("/ticket")
def ticket():
    day = parse_date(request.args.get("date")) if request.args.get("date") else date.today()
    with db_cursor() as cursor:
        return ok(_ticket_payload(cursor, day))


@bp.post("/ticket-file")
def save_cash_ticket_file():
    """Genera/actualiza el PDF del cierre en tickets/cajas/."""
    day = parse_date(request.args.get("date")) if request.args.get("date") else date.today()
    with db_cursor() as cursor:
        data = _ticket_payload(cursor, day)
    return ok({
        "business_date": day.isoformat(),
        "ticket_file": save_cash_ticket(data, overwrite=True),
    })


@bp.post("/close")
def close_cash():
    data = body()
    day = parse_date(data.get("date")) if data.get("date") else date.today()
    opening_float = money(data.get("opening_float", 0) or 0)
    if opening_float < 0:
        raise ApiError("El fondo inicial no puede ser negativo.")
    counted_cash = require_money(data, "counted_cash", "efectivo contado", 0)
    notes = optional_text(data, "notes", 500)

    with db_cursor() as cursor:
        data_summary = _summary(cursor, day)
        total_cash = data_summary["payments"]["efectivo"]
        expected_cash = money(total_cash + opening_float)
        cash_diff = money(counted_cash - expected_cash)
        cursor.execute(
            """INSERT INTO cash_sessions
               (business_date, opening_float, counted_cash, expected_cash, cash_diff,
                ticket_count, total_sales, total_base, total_vat, total_cash,
                total_card, total_bizum, notes)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
               ON DUPLICATE KEY UPDATE
                 opening_float=VALUES(opening_float), counted_cash=VALUES(counted_cash),
                 expected_cash=VALUES(expected_cash), cash_diff=VALUES(cash_diff),
                 ticket_count=VALUES(ticket_count), total_sales=VALUES(total_sales),
                 total_base=VALUES(total_base), total_vat=VALUES(total_vat),
                 total_cash=VALUES(total_cash), total_card=VALUES(total_card),
                 total_bizum=VALUES(total_bizum), notes=VALUES(notes),
                 closed_at=NOW()""",
            (day, opening_float, counted_cash, expected_cash, cash_diff,
             data_summary["ticket_count"], data_summary["total_sales"],
             data_summary["total_base"], data_summary["total_vat"], total_cash,
             data_summary["payments"]["tarjeta"], data_summary["payments"]["bizum"], notes),
        )
        cursor.execute("SELECT * FROM cash_sessions WHERE business_date=%s", (day,))
        session = serialize_row(cursor.fetchone())
        ticket_data = _ticket_payload(cursor, day)

    try:
        session["ticket_file"] = save_cash_ticket(ticket_data, force_new=True)
    except OSError as exc:
        session["ticket_file_error"] = f"No se pudo guardar el PDF: {exc}"
    return ok(session, 201)
