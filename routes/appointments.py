from datetime import date, timedelta

from flask import Blueprint, request

from db import db_cursor
from utils import (
    APPOINTMENT_STATUSES, ApiError, body, ok, optional_text, parse_date,
    parse_datetime, require_int, serialize_row, serialize_rows,
)

bp = Blueprint("appointments", __name__, url_prefix="/api/appointments")


def _attach_services(cursor, appointments):
    if not appointments:
        return appointments
    ids = [a["id"] for a in appointments]
    placeholders = ", ".join(["%s"] * len(ids))
    cursor.execute(
        f"""SELECT * FROM appointment_services
            WHERE appointment_id IN ({placeholders}) ORDER BY id""",
        ids,
    )
    grouped = {}
    for item in cursor.fetchall():
        grouped.setdefault(item["appointment_id"], []).append(serialize_row(item))
    for appointment in appointments:
        appointment["services"] = grouped.get(appointment["id"], [])
    return appointments


def _range_from_request():
    view = request.args.get("view", "day")
    date_value = request.args.get("date")
    day = parse_date(date_value) if date_value else date.today()
    if view == "week":
        start = day - timedelta(days=day.weekday())
        end = start + timedelta(days=6)
    elif view == "month":
        start = day.replace(day=1)
        next_month = (start + timedelta(days=32)).replace(day=1)
        end = next_month - timedelta(days=1)
    else:
        start = end = day
    return day, start, end, view


@bp.get("")
def list_appointments():
    _, start, end, view = _range_from_request()
    with db_cursor() as cursor:
        cursor.execute(
            """SELECT a.*, c.name AS client_name, c.phone AS client_phone
               FROM appointments a LEFT JOIN clients c ON c.id = a.client_id
               WHERE a.start_at >= %s AND a.start_at < %s
               ORDER BY a.start_at""",
            (f"{start.isoformat()} 00:00:00", f"{(end + timedelta(days=1)).isoformat()} 00:00:00"),
        )
        appointments = cursor.fetchall()
        _attach_services(cursor, appointments)

    revenue = sum(
        float(a["total_price"]) for a in appointments if a["status"] not in ("cancelada", "no_presentada")
    )
    return ok({
        "view": view,
        "start": start.isoformat(),
        "end": end.isoformat(),
        "appointments": [serialize_row(a) for a in appointments],
        "summary": {
            "count": len(appointments),
            "active": sum(1 for a in appointments if a["status"] not in ("cancelada", "no_presentada")),
            "estimated_revenue": round(revenue, 2),
        },
    })


@bp.get("/<int:appointment_id>")
def get_appointment(appointment_id):
    with db_cursor() as cursor:
        cursor.execute(
            """SELECT a.*, c.name AS client_name, c.phone AS client_phone
               FROM appointments a LEFT JOIN clients c ON c.id = a.client_id
               WHERE a.id = %s""",
            (appointment_id,),
        )
        appointment = cursor.fetchone()
        if not appointment:
            raise ApiError("La cita no existe.", 404)
        _attach_services(cursor, [appointment])
        return ok(serialize_row(appointment))


def _resolve_client(cursor, data):
    client_id = data.get("client_id")
    if client_id not in (None, "", 0):
        client_id = require_int(data, "client_id", "cliente", 1)
        cursor.execute("SELECT id FROM clients WHERE id = %s", (client_id,))
        if not cursor.fetchone():
            raise ApiError("El cliente seleccionado no existe.", 404)
        return client_id
    name = optional_text(data, "client_name", 120)
    phone = optional_text(data, "client_phone", 30)
    if name:
        if not phone:
            raise ApiError("Indica el teléfono del nuevo cliente.")
        cursor.execute(
            "INSERT INTO clients (name, phone) VALUES (%s, %s)", (name, phone)
        )
        return cursor.lastrowid
    return None


def _resolve_services(cursor, service_ids):
    if not isinstance(service_ids, list) or not service_ids:
        raise ApiError("Selecciona al menos un servicio para la cita.")
    cleaned = []
    for item in service_ids:
        if isinstance(item, dict):
            sid = require_int(item, "id", "servicio", 1)
            qty = require_int(item, "qty", "cantidad", 1, 20)
        else:
            sid = require_int({"service_id": item}, "service_id", "servicio", 1)
            qty = 1
        cleaned.append((sid, qty))
    ids = sorted({sid for sid, _ in cleaned})
    placeholders = ", ".join(["%s"] * len(ids))
    cursor.execute(
        f"SELECT * FROM services WHERE id IN ({placeholders})", ids
    )
    found = {row["id"]: row for row in cursor.fetchall()}
    missing = [sid for sid in ids if sid not in found]
    if missing:
        raise ApiError("Algún servicio no existe o está desactivado.", 400)
    result = []
    for sid, qty in cleaned:
        service = found[sid]
        result.append({
            "service_id": sid,
            "name": service["name"],
            "price": service["price"],
            "vat_rate": service["vat_rate"],
            "duration_minutes": service["duration_minutes"],
            "qty": qty,
        })
    return result


def _check_overlap(cursor, start, end, exclude_id=None, force=False):
    if force:
        return
    sql = """SELECT id, start_at, end_at FROM appointments
             WHERE status NOT IN ('cancelada','no_presentada')
               AND start_at < %s AND end_at > %s"""
    params = [end, start]
    if exclude_id:
        sql += " AND id <> %s"
        params.append(exclude_id)
    sql += " LIMIT 1"
    cursor.execute(sql, params)
    clash = cursor.fetchone()
    if clash:
        raise ApiError(
            f"Se solapa con la cita #{clash['id']} "
            f"({clash['start_at'].strftime('%H:%M')}–{clash['end_at'].strftime('%H:%M')}). "
            "Ajusta el horario o confirma el solapamiento.",
            409,
            "overlap",
        )


def _payload(cursor, data, exclude_id=None):
    client_id = _resolve_client(cursor, data)
    services = _resolve_services(cursor, data.get("service_ids"))
    start = parse_datetime(data.get("start_at"))
    duration = sum(int(s["duration_minutes"]) * int(s["qty"]) for s in services)
    end = start + timedelta(minutes=duration)
    total = sum(s["price"] * s["qty"] for s in services)
    status = (data.get("status") or "pendiente").strip()
    if status not in APPOINTMENT_STATUSES:
        raise ApiError("El estado de la cita no es válido.")
    notes = optional_text(data, "notes", 800)
    _check_overlap(cursor, start, end, exclude_id, bool(data.get("force")))
    return client_id, services, start, end, total, status, notes


@bp.post("")
def create_appointment():
    data = body()
    with db_cursor() as cursor:
        client_id, services, start, end, total, status, notes = _payload(cursor, data)
        cursor.execute(
            """INSERT INTO appointments (client_id, start_at, end_at, status, notes, total_price)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (client_id, start, end, status, notes, total),
        )
        appointment_id = cursor.lastrowid
        for service in services:
            cursor.execute(
                """INSERT INTO appointment_services
                   (appointment_id, service_id, name, price, vat_rate, duration_minutes, qty)
                   VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                (appointment_id, service["service_id"], service["name"], service["price"],
                 service["vat_rate"], service["duration_minutes"], service["qty"]),
            )
        cursor.execute(
            """SELECT a.*, c.name AS client_name, c.phone AS client_phone
               FROM appointments a LEFT JOIN clients c ON c.id = a.client_id
               WHERE a.id = %s""",
            (appointment_id,),
        )
        appointment = cursor.fetchone()
        _attach_services(cursor, [appointment])
        return ok(serialize_row(appointment), 201)


@bp.put("/<int:appointment_id>")
def update_appointment(appointment_id):
    data = body()
    with db_cursor() as cursor:
        cursor.execute("SELECT id FROM appointments WHERE id = %s", (appointment_id,))
        if not cursor.fetchone():
            raise ApiError("La cita no existe.", 404)
        client_id, services, start, end, total, status, notes = _payload(
            cursor, data, exclude_id=appointment_id
        )
        cursor.execute(
            """UPDATE appointments
               SET client_id=%s, start_at=%s, end_at=%s, status=%s, notes=%s, total_price=%s
               WHERE id=%s""",
            (client_id, start, end, status, notes, total, appointment_id),
        )
        cursor.execute("DELETE FROM appointment_services WHERE appointment_id=%s", (appointment_id,))
        for service in services:
            cursor.execute(
                """INSERT INTO appointment_services
                   (appointment_id, service_id, name, price, vat_rate, duration_minutes, qty)
                   VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                (appointment_id, service["service_id"], service["name"], service["price"],
                 service["vat_rate"], service["duration_minutes"], service["qty"]),
            )
        cursor.execute(
            """SELECT a.*, c.name AS client_name, c.phone AS client_phone
               FROM appointments a LEFT JOIN clients c ON c.id = a.client_id
               WHERE a.id = %s""",
            (appointment_id,),
        )
        appointment = cursor.fetchone()
        _attach_services(cursor, [appointment])
        return ok(serialize_row(appointment))


@bp.patch("/<int:appointment_id>/status")
def update_status(appointment_id):
    data = body()
    status = (data.get("status") or "").strip()
    if status not in APPOINTMENT_STATUSES:
        raise ApiError("El estado de la cita no es válido.")
    with db_cursor() as cursor:
        cursor.execute("SELECT id FROM appointments WHERE id = %s", (appointment_id,))
        if not cursor.fetchone():
            raise ApiError("La cita no existe.", 404)
        cursor.execute("UPDATE appointments SET status=%s WHERE id=%s", (status, appointment_id))
        cursor.execute("SELECT * FROM appointments WHERE id=%s", (appointment_id,))
        return ok(serialize_row(cursor.fetchone()))


@bp.delete("/<int:appointment_id>")
def delete_appointment(appointment_id):
    with db_cursor() as cursor:
        cursor.execute("SELECT id FROM appointments WHERE id = %s", (appointment_id,))
        if not cursor.fetchone():
            raise ApiError("La cita no existe.", 404)
        cursor.execute("DELETE FROM appointments WHERE id=%s", (appointment_id,))
        return ok({"deleted": True, "id": appointment_id})
