from flask import Blueprint, request

from db import db_cursor
from utils import (
    ApiError, body, ok, optional_text, require_email, require_int,
    require_money, require_text, require_vat, serialize_row, serialize_rows,
)

bp = Blueprint("catalog", __name__, url_prefix="/api")

VAT_OPTIONS = [21, 10, 4, 0]
SETTINGS_KEYS = {
    "salon_name", "salon_nif", "salon_address", "salon_phone",
    "salon_email", "ticket_footer", "opening_time", "closing_time",
    "default_vat",
}


def _service_row(cursor, service_id):
    cursor.execute(
        """SELECT s.*, c.name AS category_name, c.slug AS category_slug
           FROM services s JOIN categories c ON c.id = s.category_id
           WHERE s.id = %s""",
        (service_id,),
    )
    return cursor.fetchone()


@bp.get("/vat-rates")
def vat_rates():
    return ok([
        {"rate": 21, "label": "21 % (general)"},
        {"rate": 10, "label": "10 % (reducido)"},
        {"rate": 4, "label": "4 % (superreducido)"},
        {"rate": 0, "label": "0 % (exento)"},
    ])


@bp.get("/categories")
def categories():
    with db_cursor() as cursor:
        cursor.execute(
            """SELECT c.id, c.name, c.slug, c.sort_order,
                      COUNT(s.id) AS service_count
               FROM categories c
               LEFT JOIN services s ON s.category_id = c.id AND s.active = 1
               GROUP BY c.id, c.name, c.slug, c.sort_order
               ORDER BY c.sort_order, c.name"""
        )
        return ok(serialize_rows(cursor.fetchall()))


@bp.get("/services")
def list_services():
    conditions, params = [], []
    active = request.args.get("active", "all")
    if active == "1":
        conditions.append("s.active = 1")
    elif active == "0":
        conditions.append("s.active = 0")
    category = (request.args.get("category") or "").strip()
    if category and category != "all":
        conditions.append("c.slug = %s")
        params.append(category)
    search = (request.args.get("q") or "").strip()
    if search:
        conditions.append("(s.name LIKE %s OR s.description LIKE %s)")
        like = f"%{search}%"
        params.extend([like, like])

    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    with db_cursor() as cursor:
        cursor.execute(
            f"""SELECT s.*, c.name AS category_name, c.slug AS category_slug
                FROM services s JOIN categories c ON c.id = s.category_id
                {where}
                ORDER BY c.sort_order, s.name""",
            params,
        )
        return ok(serialize_rows(cursor.fetchall()))


@bp.post("/services")
def create_service():
    data = body()
    name = require_text(data, "name", "nombre", 150)
    description = optional_text(data, "description", 400)
    price = require_money(data, "price", "precio")
    duration = require_int(data, "duration_minutes", "duración", 5, 600)
    vat = require_vat(data)
    category_id = require_int(data, "category_id", "categoría", 1)
    active = 1 if data.get("active", True) else 0

    with db_cursor() as cursor:
        cursor.execute("SELECT id FROM categories WHERE id = %s", (category_id,))
        if not cursor.fetchone():
            raise ApiError("La categoría seleccionada no existe.", 404)
        cursor.execute(
            """INSERT INTO services
               (category_id, name, description, price, duration_minutes, vat_rate, active)
               VALUES (%s, %s, %s, %s, %s, %s, %s)""",
            (category_id, name, description, price, duration, vat, active),
        )
        service_id = cursor.lastrowid
        row = _service_row(cursor, service_id)
        return ok(serialize_row(row), 201)


@bp.put("/services/<int:service_id>")
def update_service(service_id):
    data = body()
    name = require_text(data, "name", "nombre", 150)
    description = optional_text(data, "description", 400)
    price = require_money(data, "price", "precio")
    duration = require_int(data, "duration_minutes", "duración", 5, 600)
    vat = require_vat(data)
    category_id = require_int(data, "category_id", "categoría", 1)
    active = 1 if data.get("active", True) else 0

    with db_cursor() as cursor:
        cursor.execute("SELECT id FROM categories WHERE id = %s", (category_id,))
        if not cursor.fetchone():
            raise ApiError("La categoría seleccionada no existe.", 404)
        cursor.execute("SELECT id FROM services WHERE id = %s", (service_id,))
        if not cursor.fetchone():
            raise ApiError("El servicio no existe.", 404)
        cursor.execute(
            """UPDATE services SET category_id=%s, name=%s, description=%s,
                      price=%s, duration_minutes=%s, vat_rate=%s, active=%s
               WHERE id=%s""",
            (category_id, name, description, price, duration, vat, active, service_id),
        )
        return ok(serialize_row(_service_row(cursor, service_id)))


@bp.patch("/services/<int:service_id>/toggle")
def toggle_service(service_id):
    with db_cursor() as cursor:
        cursor.execute("SELECT active FROM services WHERE id = %s", (service_id,))
        row = cursor.fetchone()
        if not row:
            raise ApiError("El servicio no existe.", 404)
        new_state = 0 if row["active"] else 1
        cursor.execute("UPDATE services SET active=%s WHERE id=%s", (new_state, service_id))
        return ok(serialize_row(_service_row(cursor, service_id)))


@bp.delete("/services/<int:service_id>")
def delete_service(service_id):
    with db_cursor() as cursor:
        cursor.execute("SELECT id FROM services WHERE id = %s", (service_id,))
        if not cursor.fetchone():
            raise ApiError("El servicio no existe.", 404)
        cursor.execute(
            """SELECT
                 (SELECT COUNT(*) FROM sale_items WHERE service_id=%s) AS sales,
                 (SELECT COUNT(*) FROM appointment_services WHERE service_id=%s) AS appts""",
            (service_id, service_id),
        )
        usage = cursor.fetchone()
        if usage["sales"] or usage["appts"]:
            cursor.execute("UPDATE services SET active=0 WHERE id=%s", (service_id,))
            return ok(
                {"deactivated": True, "id": service_id},
                message="El servicio tiene historial asociado: se ha desactivado en lugar de eliminarse.",
            )
        cursor.execute("DELETE FROM services WHERE id=%s", (service_id,))
        return ok({"deleted": True, "id": service_id})


@bp.get("/settings")
def get_settings():
    with db_cursor() as cursor:
        cursor.execute("SELECT setting_key, setting_value FROM settings")
        data = {row["setting_key"]: row["setting_value"] for row in cursor.fetchall()}
    data.setdefault("salon_name", "Paula Andrea Nails & Spa")
    return ok(data)


@bp.put("/settings")
def update_settings():
    data = body()
    updates = {k: v for k, v in data.items() if k in SETTINGS_KEYS}
    if not updates:
        raise ApiError("No hay ajustes válidos que guardar.")
    with db_cursor() as cursor:
        for key, value in updates.items():
            if not isinstance(value, str):
                value = str(value)
            cursor.execute(
                """INSERT INTO settings (setting_key, setting_value) VALUES (%s, %s)
                   ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)""",
                (key, value.strip()[:500]),
            )
        cursor.execute("SELECT setting_key, setting_value FROM settings")
        return ok({row["setting_key"]: row["setting_value"] for row in cursor.fetchall()})
