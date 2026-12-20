from flask import Blueprint, request

from db import db_cursor
from utils import (
    ApiError, body, ok, optional_text, require_email, require_text,
    serialize_row, serialize_rows,
)

bp = Blueprint("clients", __name__, url_prefix="/api/clients")

STATS_SQL = """
  (SELECT COUNT(*) FROM appointments a WHERE a.client_id = c.id) AS appointment_count,
  (SELECT COUNT(*) FROM sales s
     WHERE s.client_id = c.id AND s.status = 'emitida') AS visit_count,
  (SELECT COALESCE(SUM(s.total), 0) FROM sales s
     WHERE s.client_id = c.id AND s.status = 'emitida') AS total_spent,
  (SELECT MAX(s.created_at) FROM sales s
     WHERE s.client_id = c.id AND s.status = 'emitida') AS last_visit
"""


def _get_client(cursor, client_id):
    cursor.execute(f"SELECT c.*, {STATS_SQL} FROM clients c WHERE c.id = %s", (client_id,))
    return cursor.fetchone()


@bp.get("")
def list_clients():
    search = (request.args.get("q") or "").strip()
    where, params = "", []
    if search:
        where = "WHERE c.name LIKE %s OR c.phone LIKE %s OR c.email LIKE %s"
        like = f"%{search}%"
        params = [like, like, like]
    with db_cursor() as cursor:
        cursor.execute(
            f"""SELECT c.*, {STATS_SQL}
                FROM clients c {where}
                ORDER BY c.name ASC""",
            params,
        )
        return ok(serialize_rows(cursor.fetchall()))


@bp.get("/<int:client_id>")
def get_client(client_id):
    with db_cursor() as cursor:
        client = _get_client(cursor, client_id)
        if not client:
            raise ApiError("El cliente no existe.", 404)
        cursor.execute(
            """SELECT a.id, a.start_at, a.end_at, a.status, a.total_price
               FROM appointments a WHERE a.client_id = %s
               ORDER BY a.start_at DESC LIMIT 10""",
            (client_id,),
        )
        appointments = cursor.fetchall()
        cursor.execute(
            """SELECT s.id, s.ticket_number, s.total, s.status, s.created_at
               FROM sales s WHERE s.client_id = %s
               ORDER BY s.created_at DESC LIMIT 10""",
            (client_id,),
        )
        sales = cursor.fetchall()
    data = serialize_row(client)
    data["appointments"] = serialize_rows(appointments)
    data["sales"] = serialize_rows(sales)
    return ok(data)


@bp.post("")
def create_client():
    data = body()
    name = require_text(data, "name", "nombre", 120)
    phone = require_text(data, "phone", "teléfono", 30)
    email = require_email(data)
    allergies = optional_text(data, "allergies", 500)
    notes = optional_text(data, "notes", 800)
    with db_cursor() as cursor:
        cursor.execute(
            """INSERT INTO clients (name, phone, email, allergies, notes)
               VALUES (%s, %s, %s, %s, %s)""",
            (name, phone, email, allergies, notes),
        )
        return ok(serialize_row(_get_client(cursor, cursor.lastrowid)), 201)


@bp.put("/<int:client_id>")
def update_client(client_id):
    data = body()
    name = require_text(data, "name", "nombre", 120)
    phone = require_text(data, "phone", "teléfono", 30)
    email = require_email(data)
    allergies = optional_text(data, "allergies", 500)
    notes = optional_text(data, "notes", 800)
    with db_cursor() as cursor:
        if not _get_client(cursor, client_id):
            raise ApiError("El cliente no existe.", 404)
        cursor.execute(
            """UPDATE clients SET name=%s, phone=%s, email=%s, allergies=%s, notes=%s
               WHERE id=%s""",
            (name, phone, email, allergies, notes, client_id),
        )
        return ok(serialize_row(_get_client(cursor, client_id)))


@bp.delete("/<int:client_id>")
def delete_client(client_id):
    with db_cursor() as cursor:
        client = _get_client(cursor, client_id)
        if not client:
            raise ApiError("El cliente no existe.", 404)
        cursor.execute("DELETE FROM clients WHERE id=%s", (client_id,))
        return ok({"deleted": True, "id": client_id})
