from datetime import date, datetime, time, timedelta
from decimal import Decimal, InvalidOperation

from flask import Blueprint, request

from db import db_cursor
from inventory_service import (
    VALID_MOVEMENT_TYPES, VALID_PERIODICITIES, qty, record_movement,
)
from utils import (
    ApiError, body, ok, optional_text, parse_date, require_int, require_text,
    serialize_row, serialize_rows,
)

bp = Blueprint("inventory", __name__, url_prefix="/api/inventory")

UNITS = ("bote", "unidad", "caja", "pack", "ml", "par", "rollo", "kg", "set")
SUMMARY_PERIODS = ("day", "week", "month")


def _decimal(value, label, minimum=None):
    if value is None or value == "":
        raise ApiError(f"El campo «{label}» es obligatorio.")
    try:
        number = qty(value)
    except (InvalidOperation, ValueError, TypeError):
        raise ApiError(f"El campo «{label}» debe ser un número válido.")
    if minimum is not None and number < Decimal(str(minimum)):
        raise ApiError(f"El campo «{label}» debe ser igual o mayor que {minimum}.")
    return number


def _optional_decimal(value, label):
    if value is None or value == "":
        return None
    return _decimal(value, label)


def _periodicity(value, default="semanal"):
    value = str(value or default).strip()
    if value not in VALID_PERIODICITIES:
        raise ApiError("La periodicidad debe ser diario, semanal o mensual.")
    return value


def _unit(value):
    value = str(value or "").strip().lower()
    if value not in UNITS:
        raise ApiError("La unidad no es válida.")
    return value


def _product_row(cursor, product_id):
    cursor.execute(
        """SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                  CASE
                    WHEN p.stock <= 0 THEN 'sin_stock'
                    WHEN p.stock <= p.stock_minimo THEN 'bajo_minimo'
                    ELSE 'ok'
                  END AS status
           FROM inventory_products p
           JOIN inventory_categories c ON c.id = p.category_id
           WHERE p.id = %s""",
        (product_id,),
    )
    return cursor.fetchone()


def _service_exists(cursor, service_id):
    cursor.execute("SELECT id, name FROM services WHERE id=%s", (service_id,))
    service = cursor.fetchone()
    if not service:
        raise ApiError("El servicio no existe.", 404)
    return service


def _consumption_items(cursor, service_id):
    cursor.execute(
        """SELECT sic.id, sic.service_id, sic.product_id, sic.quantity, sic.notes,
                  p.name AS product_name, p.brand, p.unit, p.stock,
                  p.stock_minimo, c.name AS category_name
           FROM service_inventory_consumption sic
           JOIN inventory_products p ON p.id = sic.product_id
           JOIN inventory_categories c ON c.id = p.category_id
           WHERE sic.service_id=%s
           ORDER BY c.sort_order, p.name""",
        (service_id,),
    )
    return serialize_rows(cursor.fetchall())


@bp.get("/categories")
def list_categories():
    with db_cursor() as cursor:
        cursor.execute(
            """SELECT c.id, c.name, c.slug, c.sort_order,
                      COUNT(p.id) AS product_count,
                      COALESCE(SUM(CASE WHEN p.stock <= p.stock_minimo THEN 1 ELSE 0 END), 0)
                        AS alert_count
               FROM inventory_categories c
               LEFT JOIN inventory_products p
                 ON p.category_id = c.id AND p.active = 1
               GROUP BY c.id, c.name, c.slug, c.sort_order
               ORDER BY c.sort_order, c.name"""
        )
        return ok(serialize_rows(cursor.fetchall()))


@bp.get("/products")
def list_products():
    conditions = []
    params = []
    if request.args.get("include_inactive") != "1":
        conditions.append("p.active = 1")

    category = (request.args.get("category") or "").strip()
    if category and category != "all":
        conditions.append("c.slug = %s")
        params.append(category)

    periodicity = (request.args.get("periodicity") or "").strip()
    if periodicity in VALID_PERIODICITIES:
        conditions.append("p.control_periodicity = %s")
        params.append(periodicity)

    status = (request.args.get("status") or "").strip()
    if status == "ok":
        conditions.append("p.stock > p.stock_minimo")
    elif status == "bajo_minimo":
        conditions.append("p.stock > 0 AND p.stock <= p.stock_minimo")
    elif status == "sin_stock":
        conditions.append("p.stock <= 0")

    search = (request.args.get("q") or "").strip()
    if search:
        conditions.append(
            "(p.name LIKE %s OR p.brand LIKE %s OR p.reference LIKE %s OR p.notes LIKE %s)"
        )
        like = f"%{search}%"
        params.extend([like, like, like, like])

    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    with db_cursor() as cursor:
        cursor.execute(
            f"""SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                       CASE
                         WHEN p.stock <= 0 THEN 'sin_stock'
                         WHEN p.stock <= p.stock_minimo THEN 'bajo_minimo'
                         ELSE 'ok'
                       END AS status,
                       GREATEST(p.stock_minimo - p.stock, 0) AS deficit
                FROM inventory_products p
                JOIN inventory_categories c ON c.id = p.category_id
                {where}
                ORDER BY c.sort_order, p.name""",
            params,
        )
        return ok(serialize_rows(cursor.fetchall()))


@bp.get("/alerts")
def inventory_alerts():
    with db_cursor() as cursor:
        cursor.execute(
            """SELECT p.id, p.name, p.brand, p.unit, p.stock, p.stock_minimo,
                      c.name AS category_name,
                      CASE
                        WHEN p.stock <= 0 THEN 'sin_stock'
                        ELSE 'bajo_minimo'
                      END AS status
               FROM inventory_products p
               JOIN inventory_categories c ON c.id = p.category_id
               WHERE p.active = 1 AND p.stock <= p.stock_minimo
               ORDER BY (p.stock <= 0) DESC, p.stock ASC, p.name"""
        )
        rows = cursor.fetchall()
        cursor.execute(
            """SELECT COUNT(*) AS out_count,
                      COALESCE(SUM(CASE WHEN stock > 0 THEN 1 ELSE 0 END), 0) AS low_count
               FROM inventory_products
               WHERE active = 1 AND stock <= stock_minimo"""
        )
        stats = cursor.fetchone()
    return ok({
        "stats": {
            "alerts": int(stats["out_count"]) + int(stats["low_count"]),
            "out": int(stats["out_count"]),
            "low": int(stats["low_count"]),
        },
        "products": serialize_rows(rows),
    })


@bp.post("/products")
def create_product():
    data = body()
    name = require_text(data, "name", "nombre del producto", 160)
    category_id = require_int(data, "category_id", "categoría", 1)
    brand = optional_text(data, "brand", 100)
    reference = optional_text(data, "reference", 100)
    unit = _unit(data.get("unit"))
    stock = _optional_decimal(data.get("stock"), "stock inicial") or Decimal("0")
    stock_minimo = _optional_decimal(data.get("stock_minimo"), "stock mínimo") or Decimal("0")
    periodicity = _periodicity(data.get("control_periodicity"))
    notes = optional_text(data, "notes", 500)
    active = 1 if data.get("active", True) else 0

    if stock < 0 or stock_minimo < 0:
        raise ApiError("El stock y el mínimo no pueden ser negativos.")

    with db_cursor() as cursor:
        cursor.execute("SELECT id FROM inventory_categories WHERE id=%s", (category_id,))
        if not cursor.fetchone():
            raise ApiError("La categoría de inventario no existe.", 404)

        cursor.execute(
            """INSERT INTO inventory_products
               (category_id, name, brand, reference, unit, stock, stock_minimo,
                control_periodicity, notes, active)
               VALUES (%s, %s, %s, %s, %s, 0, %s, %s, %s, %s)""",
            (category_id, name, brand or None, reference or None, unit,
             stock_minimo, periodicity, notes or None, active),
        )
        product_id = cursor.lastrowid

        if stock > 0:
            cursor.execute(
                "SELECT * FROM inventory_products WHERE id=%s FOR UPDATE",
                (product_id,),
            )
            product = cursor.fetchone()
            record_movement(
                cursor, product, stock, "entrada",
                reason="Stock inicial", notes="Alta de producto en inventario.",
            )

        return ok(serialize_row(_product_row(cursor, product_id)), 201)


@bp.put("/products/<int:product_id>")
def update_product(product_id):
    data = body()
    name = require_text(data, "name", "nombre del producto", 160)
    category_id = require_int(data, "category_id", "categoría", 1)
    brand = optional_text(data, "brand", 100)
    reference = optional_text(data, "reference", 100)
    unit = _unit(data.get("unit"))
    stock_minimo = _optional_decimal(data.get("stock_minimo"), "stock mínimo") or Decimal("0")
    periodicity = _periodicity(data.get("control_periodicity"))
    notes = optional_text(data, "notes", 500)
    active = 1 if data.get("active", True) else 0

    if stock_minimo < 0:
        raise ApiError("El stock mínimo no puede ser negativo.")

    with db_cursor() as cursor:
        cursor.execute("SELECT id FROM inventory_categories WHERE id=%s", (category_id,))
        if not cursor.fetchone():
            raise ApiError("La categoría de inventario no existe.", 404)
        cursor.execute("SELECT id FROM inventory_products WHERE id=%s", (product_id,))
        if not cursor.fetchone():
            raise ApiError("El producto no existe.", 404)

        cursor.execute(
            """UPDATE inventory_products
               SET category_id=%s, name=%s, brand=%s, reference=%s, unit=%s,
                   stock_minimo=%s, control_periodicity=%s, notes=%s, active=%s
               WHERE id=%s""",
            (category_id, name, brand or None, reference or None, unit,
             stock_minimo, periodicity, notes or None, active, product_id),
        )
        return ok(serialize_row(_product_row(cursor, product_id)))


@bp.patch("/products/<int:product_id>/toggle")
def toggle_product(product_id):
    with db_cursor() as cursor:
        cursor.execute("SELECT active FROM inventory_products WHERE id=%s", (product_id,))
        row = cursor.fetchone()
        if not row:
            raise ApiError("El producto no existe.", 404)
        cursor.execute(
            "UPDATE inventory_products SET active=%s WHERE id=%s",
            (0 if row["active"] else 1, product_id),
        )
        return ok(serialize_row(_product_row(cursor, product_id)))


@bp.delete("/products/<int:product_id>")
def delete_product(product_id):
    with db_cursor() as cursor:
        cursor.execute("SELECT id FROM inventory_products WHERE id=%s", (product_id,))
        if not cursor.fetchone():
            raise ApiError("El producto no existe.", 404)
        cursor.execute(
            """SELECT
                 (SELECT COUNT(*) FROM inventory_movements WHERE product_id=%s) AS movements,
                 (SELECT COUNT(*) FROM service_inventory_consumption WHERE product_id=%s)
                   AS consumptions""",
            (product_id, product_id),
        )
        usage = cursor.fetchone()
        if usage["movements"] or usage["consumptions"]:
            cursor.execute(
                "UPDATE inventory_products SET active=0 WHERE id=%s", (product_id,)
            )
            return ok(
                {"deactivated": True, "id": product_id},
                message="El producto tiene historial: se ha desactivado en lugar de eliminarse.",
            )
        cursor.execute("DELETE FROM inventory_products WHERE id=%s", (product_id,))
        return ok({"deleted": True, "id": product_id})


@bp.get("/products/<int:product_id>/movements")
def list_product_movements(product_id):
    try:
        limit = min(max(int(request.args.get("limit", "120")), 1), 500)
    except ValueError:
        limit = 120

    with db_cursor() as cursor:
        cursor.execute("SELECT id FROM inventory_products WHERE id=%s", (product_id,))
        if not cursor.fetchone():
            raise ApiError("El producto no existe.", 404)
        cursor.execute(
            f"""SELECT m.*, s.ticket_number
                FROM inventory_movements m
                LEFT JOIN sales s ON s.id = m.sale_id
                WHERE m.product_id=%s
                ORDER BY m.created_at DESC, m.id DESC
                LIMIT {limit}""",
            (product_id,),
        )
        return ok(serialize_rows(cursor.fetchall()))


@bp.get("/movements")
def list_movements():
    conditions, params = ["1=1"], []
    product_id = request.args.get("product_id")
    if product_id:
        conditions.append("m.product_id=%s")
        params.append(require_int({"product_id": product_id}, "product_id", "producto", 1))
    movement_type = (request.args.get("type") or "").strip()
    if movement_type in VALID_MOVEMENT_TYPES:
        conditions.append("m.movement_type=%s")
        params.append(movement_type)
    date_from = (request.args.get("from") or "").strip()
    if date_from:
        conditions.append("m.created_at >= %s")
        params.append(f"{parse_date(date_from, 'desde').isoformat()} 00:00:00")
    date_to = (request.args.get("to") or "").strip()
    if date_to:
        end = parse_date(date_to, "hasta") + timedelta(days=1)
        conditions.append("m.created_at < %s")
        params.append(f"{end.isoformat()} 00:00:00")
    try:
        limit = min(max(int(request.args.get("limit", "200")), 1), 500)
    except ValueError:
        limit = 200

    with db_cursor() as cursor:
        cursor.execute(
            f"""SELECT m.*, p.name AS product_name, p.brand, c.name AS category_name,
                       s.ticket_number, sv.name AS service_name
                FROM inventory_movements m
                JOIN inventory_products p ON p.id = m.product_id
                JOIN inventory_categories c ON c.id = p.category_id
                LEFT JOIN sales s ON s.id = m.sale_id
                LEFT JOIN services sv ON sv.id = m.service_id
                WHERE {' AND '.join(conditions)}
                ORDER BY m.created_at DESC, m.id DESC
                LIMIT {limit}""",
            params,
        )
        return ok(serialize_rows(cursor.fetchall()))


@bp.post("/movements")
def create_movement():
    data = body()
    product_id = require_int(data, "product_id", "producto", 1)
    movement_type = require_text(data, "movement_type", "tipo de movimiento", 30)
    if movement_type not in VALID_MOVEMENT_TYPES:
        raise ApiError("Tipo de movimiento no válido.")
    reason = optional_text(data, "reason", 200)
    notes = optional_text(data, "notes", 500)

    with db_cursor() as cursor:
        cursor.execute(
            "SELECT * FROM inventory_products WHERE id=%s FOR UPDATE", (product_id,)
        )
        product = cursor.fetchone()
        if not product:
            raise ApiError("El producto no existe.", 404)

        previous = qty(product["stock"])
        if movement_type == "entrada":
            amount = _decimal(data.get("quantity"), "cantidad", 0.001)
            delta = amount
            reason = reason or "Entrada de compra"
        elif movement_type == "salida_consumo":
            amount = _decimal(data.get("quantity"), "cantidad consumida", 0.001)
            delta = -amount
            reason = reason or "Salida manual de consumo"
        elif movement_type == "ajuste":
            target = _optional_decimal(data.get("target_stock"), "stock ajustado")
            if target is not None:
                delta = qty(target - previous)
            else:
                delta = _decimal(data.get("quantity"), "ajuste")
            if delta == 0:
                raise ApiError("El ajuste debe modificar el stock.")
            reason = reason or "Ajuste / merma de inventario"
        else:
            target = _decimal(data.get("target_stock"), "stock contado", 0)
            delta = qty(target - previous)
            reason = reason or "Recuento periódico"

        resulting, movement_id = record_movement(
            cursor, product, delta, movement_type,
            reason=reason, notes=notes,
        )
        return ok({
            "product": serialize_row(_product_row(cursor, product_id)),
            "movement_id": movement_id,
            "previous_stock": float(previous),
            "resulting_stock": float(resulting),
            "delta": float(delta),
        }, 201)


@bp.get("/summary")
def inventory_summary():
    period = (request.args.get("period") or "day").strip()
    if period not in SUMMARY_PERIODS:
        raise ApiError("El periodo debe ser day, week o month.")
    anchor = parse_date(
        request.args.get("date") or date.today().isoformat(), "fecha"
    )

    if period == "day":
        start = anchor
        end = anchor + timedelta(days=1)
    elif period == "week":
        start = anchor - timedelta(days=anchor.weekday())
        end = start + timedelta(days=7)
    else:
        start = anchor.replace(day=1)
        if start.month == 12:
            end = start.replace(year=start.year + 1, month=1)
        else:
            end = start.replace(month=start.month + 1)

    start_dt = datetime.combine(start, time.min).strftime("%Y-%m-%d %H:%M:%S")
    end_dt = datetime.combine(end, time.min).strftime("%Y-%m-%d %H:%M:%S")

    with db_cursor() as cursor:
        cursor.execute(
            """SELECT COUNT(*) AS products,
                      COALESCE(SUM(CASE WHEN stock > stock_minimo THEN 1 ELSE 0 END), 0) AS ok,
                      COALESCE(SUM(CASE
                        WHEN stock > 0 AND stock <= stock_minimo THEN 1 ELSE 0 END), 0) AS low,
                      COALESCE(SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END), 0) AS out_count
               FROM inventory_products
               WHERE active = 1"""
        )
        stats = cursor.fetchone()
        stats["alerts"] = int(stats["low"]) + int(stats["out_count"])

        cursor.execute(
            """SELECT p.id AS product_id, p.name, p.brand, p.unit,
                      SUM(-m.quantity) AS quantity,
                      SUM(CASE WHEN m.source='venta' THEN -m.quantity ELSE 0 END)
                        AS from_sales,
                      SUM(CASE WHEN m.source='manual' THEN -m.quantity ELSE 0 END)
                        AS manual,
                      COUNT(*) AS movements,
                      MAX(m.created_at) AS last_at
               FROM inventory_movements m
               JOIN inventory_products p ON p.id = m.product_id
               WHERE m.movement_type='salida_consumo'
                 AND m.created_at >= %s AND m.created_at < %s
               GROUP BY p.id, p.name, p.brand, p.unit
               ORDER BY quantity DESC, p.name""",
            (start_dt, end_dt),
        )
        consumed = cursor.fetchall()

        cursor.execute(
            """SELECT movement_type, COUNT(*) AS count,
                      COALESCE(SUM(quantity), 0) AS quantity
               FROM inventory_movements
               WHERE created_at >= %s AND created_at < %s
               GROUP BY movement_type""",
            (start_dt, end_dt),
        )
        movement_totals = cursor.fetchall()

        cursor.execute(
            """SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                      CASE
                        WHEN p.stock <= 0 THEN 'sin_stock'
                        ELSE 'bajo_minimo'
                      END AS status,
                      GREATEST(p.stock_minimo - p.stock, 0) AS deficit,
                      GREATEST(p.stock_minimo * 2 - p.stock, 0) AS suggested
               FROM inventory_products p
               JOIN inventory_categories c ON c.id = p.category_id
               WHERE p.active = 1 AND p.stock <= p.stock_minimo
               ORDER BY (p.stock <= 0) DESC, (p.stock - p.stock_minimo) ASC,
                        c.sort_order, p.name"""
        )
        restock = cursor.fetchall()

    labels = {"day": "Día", "week": "Semana", "month": "Mes"}
    return ok({
        "period": period,
        "period_label": labels[period],
        "date": anchor.isoformat(),
        "start": start.isoformat(),
        "end_exclusive": end.isoformat(),
        "stats": {
            "products": int(stats["products"]),
            "ok": int(stats["ok"]),
            "low": int(stats["low"]),
            "out": int(stats["out_count"]),
            "alerts": int(stats["alerts"]),
        },
        "consumed": serialize_rows(consumed),
        "movement_totals": serialize_rows(movement_totals),
        "restock": serialize_rows(restock),
    })


@bp.get("/services/<int:service_id>/consumption")
def get_service_consumption(service_id):
    with db_cursor() as cursor:
        service = _service_exists(cursor, service_id)
        return ok({
            "service": serialize_row(service),
            "items": _consumption_items(cursor, service_id),
        })


@bp.put("/services/<int:service_id>/consumption")
def update_service_consumption(service_id):
    data = body()
    raw_items = data.get("items")
    if not isinstance(raw_items, list):
        raise ApiError("Los insumos deben enviarse como una lista.")
    if len(raw_items) > 200:
        raise ApiError("Hay demasiados insumos configurados.")

    prepared = {}
    for raw in raw_items:
        if not isinstance(raw, dict):
            raise ApiError("Cada insumo debe ser un objeto.")
        product_id = require_int(raw, "product_id", "producto", 1)
        amount = _decimal(raw.get("quantity"), "cantidad estimada", 0.001)
        notes = optional_text(raw, "notes", 300)
        prepared[product_id] = {"quantity": amount, "notes": notes}

    with db_cursor() as cursor:
        _service_exists(cursor, service_id)
        if prepared:
            placeholders = ", ".join(["%s"] * len(prepared))
            cursor.execute(
                f"""SELECT id FROM inventory_products
                    WHERE id IN ({placeholders})""",
                list(prepared.keys()),
            )
            found = {row["id"] for row in cursor.fetchall()}
            missing = set(prepared) - found
            if missing:
                raise ApiError("Algún producto seleccionado no existe en el inventario.", 404)

        cursor.execute(
            "DELETE FROM service_inventory_consumption WHERE service_id=%s",
            (service_id,),
        )
        for product_id, item in prepared.items():
            cursor.execute(
                """INSERT INTO service_inventory_consumption
                   (service_id, product_id, quantity, notes)
                   VALUES (%s, %s, %s, %s)""",
                (service_id, product_id, item["quantity"], item["notes"] or None),
            )
        return ok({
            "service_id": service_id,
            "items": _consumption_items(cursor, service_id),
        })
