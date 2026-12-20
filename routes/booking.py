from datetime import datetime, time, timedelta

from flask import Blueprint, render_template, request

from db import db_cursor, get_db
from utils import (
    ApiError, body, ok, optional_text, parse_date, parse_datetime, require_int,
    require_text, serialize_row,
)

bp = Blueprint("booking", __name__)

SLOT_STEP_MINUTES = 15
DEFAULT_OPENING_MINUTES = 9 * 60 + 30
DEFAULT_CLOSING_MINUTES = 20 * 60 + 30

WEEKDAY_NAMES = {
    "lunes": 1,
    "martes": 2,
    "miercoles": 3,
    "miércoles": 3,
    "jueves": 4,
    "viernes": 5,
    "sabado": 6,
    "sábado": 6,
    "domingo": 7,
}


def _time_to_minutes(value, fallback):
    text = str(value or "").strip()
    if ":" not in text:
        return fallback
    hours_text, minutes_text = text.split(":", 1)
    try:
        hours = int(hours_text)
        minutes = int(minutes_text[:2])
    except (TypeError, ValueError):
        return fallback
    if not 0 <= hours <= 23 or not 0 <= minutes <= 59:
        return fallback
    return hours * 60 + minutes


def _minutes_to_time(minutes):
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def parse_weekdays(raw):
    result = set()
    for part in str(raw or "").replace(";", ",").split(","):
        token = part.strip().lower()
        if not token:
            continue
        if token in WEEKDAY_NAMES:
            result.add(WEEKDAY_NAMES[token])
            continue
        try:
            number = int(token)
        except ValueError:
            continue
        if number == 0:
            result.add(7)
        elif 1 <= number <= 7:
            result.add(number)
    return result


def parse_closed_dates(raw):
    result = set()
    for part in str(raw or "").replace(";", ",").split(","):
        token = part.strip()
        if not token:
            continue
        try:
            result.add(datetime.strptime(token[:10], "%Y-%m-%d").date())
        except ValueError:
            continue
    return result


def is_closed_day(day, closed_weekdays, closed_dates):
    if day.isoweekday() in closed_weekdays:
        return "El salón está cerrado ese día de la semana."
    if day in closed_dates:
        return "El salón está cerrado ese día."
    return None


def has_overlap(start, end, busy):
    for busy_start, busy_end in busy:
        if start < busy_end and end > busy_start:
            return True
    return False


def build_slots(day, opening_minutes, closing_minutes, duration_minutes, busy, now=None, step=SLOT_STEP_MINUTES):
    slots = []
    if duration_minutes <= 0:
        return slots
    current = opening_minutes
    while current + duration_minutes <= closing_minutes:
        start = datetime.combine(day, time(hour=current // 60, minute=current % 60))
        end = start + timedelta(minutes=duration_minutes)
        if (now is None or start > now) and not has_overlap(start, end, busy):
            slots.append({
                "time": _minutes_to_time(current),
                "start_at": start.strftime("%Y-%m-%d %H:%M:%S"),
                "end_at": end.strftime("%Y-%m-%d %H:%M:%S"),
            })
        current += step
    return slots


def _fetch_settings(cursor, keys):
    keys = tuple(keys)
    if not keys:
        return {}
    placeholders = ", ".join(["%s"] * len(keys))
    cursor.execute(
        f"SELECT setting_key, setting_value FROM settings WHERE setting_key IN ({placeholders})",
        keys,
    )
    return {row["setting_key"]: row["setting_value"] for row in cursor.fetchall()}


def _schedule_config(cursor):
    values = _fetch_settings(
        cursor,
        {"opening_time", "closing_time", "closed_weekdays", "closed_dates"},
    )
    opening_minutes = _time_to_minutes(values.get("opening_time"), DEFAULT_OPENING_MINUTES)
    closing_minutes = _time_to_minutes(values.get("closing_time"), DEFAULT_CLOSING_MINUTES)
    if closing_minutes <= opening_minutes:
        opening_minutes = DEFAULT_OPENING_MINUTES
        closing_minutes = DEFAULT_CLOSING_MINUTES
    return {
        "opening_time": _minutes_to_time(opening_minutes),
        "closing_time": _minutes_to_time(closing_minutes),
        "opening_minutes": opening_minutes,
        "closing_minutes": closing_minutes,
        "closed_weekdays": parse_weekdays(values.get("closed_weekdays")),
        "closed_dates": parse_closed_dates(values.get("closed_dates")),
    }


def _active_service(cursor, service_id):
    cursor.execute(
        """SELECT s.id, s.category_id, s.name, s.description, s.price,
                  s.duration_minutes, s.vat_rate, s.active,
                  c.name AS category_name, c.slug AS category_slug
           FROM services s JOIN categories c ON c.id = s.category_id
           WHERE s.id = %s""",
        (service_id,),
    )
    service = cursor.fetchone()
    if not service or not service["active"]:
        raise ApiError("El servicio seleccionado no está disponible.", 404, "service_not_found")
    return service


def _busy_intervals(cursor, range_start, range_end, for_update=False):
    sql = """SELECT a.id, a.start_at, a.end_at,
                    (SELECT COALESCE(SUM(aps.duration_minutes * aps.qty), 0)
                       FROM appointment_services aps
                      WHERE aps.appointment_id = a.id) AS service_minutes
             FROM appointments a
             WHERE a.status NOT IN ('cancelada', 'no_presentada')
               AND a.start_at < %s AND a.end_at > %s
             ORDER BY a.start_at"""
    if for_update:
        sql += " FOR UPDATE"
    cursor.execute(sql, (range_end, range_start))
    intervals = []
    for row in cursor.fetchall():
        end = row["end_at"]
        service_minutes = int(row.get("service_minutes") or 0)
        if service_minutes:
            computed_end = row["start_at"] + timedelta(minutes=service_minutes)
            if computed_end > end:
                end = computed_end
        intervals.append((row["start_at"], end))
    return intervals


def _check_public_overlap(cursor, start, end):
    day_start = datetime.combine(start.date(), time.min)
    day_end = day_start + timedelta(days=1)
    busy = _busy_intervals(cursor, day_start, day_end, for_update=True)
    if has_overlap(start, end, busy):
        raise ApiError(
            "Ese horario ya no está disponible. Elige otro hueco.",
            409,
            "overlap",
        )


def _validate_booking_slot(start, duration_minutes, config):
    if start.second or start.microsecond:
        raise ApiError("Selecciona uno de los horarios disponibles.", 400, "invalid_slot")
    if start <= datetime.now():
        raise ApiError("Selecciona una fecha y hora futuras.", 400, "past_slot")
    reason = is_closed_day(start.date(), config["closed_weekdays"], config["closed_dates"])
    if reason:
        raise ApiError(reason, 400, "closed")
    start_minutes = start.hour * 60 + start.minute
    if start_minutes < config["opening_minutes"]:
        raise ApiError("El horario seleccionado está fuera del horario de apertura.", 400, "outside_hours")
    if (start_minutes - config["opening_minutes"]) % SLOT_STEP_MINUTES:
        raise ApiError("Selecciona uno de los horarios disponibles.", 400, "invalid_slot")
    if start_minutes + duration_minutes > config["closing_minutes"]:
        raise ApiError("El servicio no termina dentro del horario de apertura.", 400, "outside_hours")


def _find_client(cursor, phone, email):
    cursor.execute(
        "SELECT id, name, phone, email FROM clients WHERE phone = %s ORDER BY id LIMIT 1",
        (phone,),
    )
    client = cursor.fetchone()
    if client or not email:
        return client
    cursor.execute(
        """SELECT id, name, phone, email FROM clients
           WHERE email IS NOT NULL AND LOWER(email) = LOWER(%s)
           ORDER BY id LIMIT 1""",
        (email,),
    )
    return cursor.fetchone()


def _resolve_public_client(cursor, name, phone, email):
    client = _find_client(cursor, phone, email)
    if client:
        if email and not client.get("email"):
            cursor.execute("UPDATE clients SET email = %s WHERE id = %s", (email, client["id"]))
        return client["id"]
    cursor.execute(
        "INSERT INTO clients (name, phone, email) VALUES (%s, %s, %s)",
        (name, phone, email or None),
    )
    return cursor.lastrowid


def _require_any_text(data, fields, label, max_len):
    for field in fields:
        if data.get(field) not in (None, ""):
            return require_text(data, field, label, max_len)
    raise ApiError(f"El campo «{label}» es obligatorio.")


def _requested_service_id(data):
    raw = data.get("service_id")
    if raw in (None, ""):
        service_ids = data.get("service_ids")
        if isinstance(service_ids, list) and len(service_ids) == 1:
            raw = service_ids[0]
    return require_int({"service_id": raw}, "service_id", "servicio", 1)


def _public_service(row):
    return {
        "id": row["id"],
        "category_id": row["category_id"],
        "name": row["name"],
        "description": row["description"],
        "price": float(row["price"]),
        "duration_minutes": int(row["duration_minutes"]),
        "vat_rate": float(row["vat_rate"]),
    }


def booking_prefill():
    raw_service = (request.args.get("service_id") or "").strip()
    service_id = None
    if raw_service.isdigit():
        number = int(raw_service)
        if number > 0:
            service_id = number
    idea_title = (request.args.get("idea_title") or "").strip()[:150]
    return {
        "preselected_service_id": service_id,
        "idea_title": idea_title,
    }


@bp.get("/reservar")
def booking_page():
    return render_template("booking.html", **booking_prefill())


@bp.get("/api/public/services")
def public_services():
    with db_cursor() as cursor:
        cursor.execute(
            """SELECT s.id, s.category_id, s.name, s.description, s.price,
                      s.duration_minutes, s.vat_rate,
                      c.name AS category_name, c.slug AS category_slug, c.sort_order
               FROM services s JOIN categories c ON c.id = s.category_id
               WHERE s.active = 1
               ORDER BY c.sort_order, c.name, s.name"""
        )
        rows = cursor.fetchall()
        config = _schedule_config(cursor)
        salon_values = _fetch_settings(
            cursor,
            {"salon_name", "salon_phone", "salon_address", "salon_email"},
        )

    categories = {}
    services = []
    for row in rows:
        service = _public_service(row)
        services.append(service)
        category = categories.setdefault(row["category_id"], {
            "id": row["category_id"],
            "name": row["category_name"],
            "slug": row["category_slug"],
            "sort_order": row["sort_order"],
            "services": [],
        })
        category["services"].append(service)

    return ok({
        "salon": {
            "name": salon_values.get("salon_name") or "Paula Andrea Nails & Spa",
            "phone": salon_values.get("salon_phone") or "",
            "address": salon_values.get("salon_address") or "",
            "email": salon_values.get("salon_email") or "",
        },
        "schedule": {
            "opening_time": config["opening_time"],
            "closing_time": config["closing_time"],
            "closed_weekdays": sorted(config["closed_weekdays"]),
            "closed_dates": [item.isoformat() for item in sorted(config["closed_dates"])],
        },
        "categories": list(categories.values()),
        "services": services,
    })


@bp.get("/api/public/availability")
def public_availability():
    service_id = require_int({"service_id": request.args.get("service_id")}, "service_id", "servicio", 1)
    day = parse_date(request.args.get("date"))

    with db_cursor() as cursor:
        service = _active_service(cursor, service_id)
        config = _schedule_config(cursor)
        closed_reason = is_closed_day(day, config["closed_weekdays"], config["closed_dates"])
        if closed_reason:
            slots = []
        else:
            day_start = datetime.combine(day, time.min)
            day_end = day_start + timedelta(days=1)
            busy = _busy_intervals(cursor, day_start, day_end)
            slots = build_slots(
                day,
                config["opening_minutes"],
                config["closing_minutes"],
                int(service["duration_minutes"]),
                busy,
                now=datetime.now(),
            )

    return ok({
        "service": {
            "id": service["id"],
            "name": service["name"],
            "price": float(service["price"]),
            "vat_rate": float(service["vat_rate"]),
            "duration_minutes": int(service["duration_minutes"]),
        },
        "date": day.isoformat(),
        "duration_minutes": int(service["duration_minutes"]),
        "opening_time": config["opening_time"],
        "closing_time": config["closing_time"],
        "closed": bool(closed_reason),
        "closed_reason": closed_reason,
        "slots": slots,
    })


@bp.post("/api/public/appointments")
def create_public_appointment():
    data = body()
    name = _require_any_text(data, ("name", "client_name", "nombre"), "nombre", 120)
    phone = _require_any_text(data, ("phone", "client_phone", "telefono"), "teléfono", 30)
    email = optional_text(data, "email", 160)
    if email and ("@" not in email or "." not in email.split("@")[-1]):
        raise ApiError("El email no tiene un formato válido.")
    notes = optional_text(data, "notes", 800)
    service_id = _requested_service_id(data)
    start = parse_datetime(data.get("start_at"))

    db = get_db()
    cursor = db.cursor()
    lock_name = f"pa_booking_{start.date().isoformat()}"
    lock_acquired = False
    try:
        cursor.execute("SELECT GET_LOCK(%s, 5) AS locked", (lock_name,))
        lock_row = cursor.fetchone()
        if not lock_row or int(lock_row.get("locked") or 0) != 1:
            raise ApiError(
                "Hay otra reserva en curso. Vuelve a intentarlo en unos segundos.",
                503,
                "booking_busy",
            )
        lock_acquired = True

        service = _active_service(cursor, service_id)
        config = _schedule_config(cursor)
        duration = int(service["duration_minutes"])
        end = start + timedelta(minutes=duration)
        _validate_booking_slot(start, duration, config)
        _check_public_overlap(cursor, start, end)
        client_id = _resolve_public_client(cursor, name, phone, email)

        cursor.execute(
            """INSERT INTO appointments
               (client_id, start_at, end_at, status, notes, total_price, source)
               VALUES (%s, %s, %s, 'pendiente', %s, %s, 'web')""",
            (client_id, start, end, notes, service["price"]),
        )
        appointment_id = cursor.lastrowid
        cursor.execute(
            """INSERT INTO appointment_services
               (appointment_id, service_id, name, price, vat_rate, duration_minutes, qty)
               VALUES (%s, %s, %s, %s, %s, %s, 1)""",
            (appointment_id, service["id"], service["name"], service["price"],
             service["vat_rate"], duration),
        )
        cursor.execute(
            """SELECT a.*, c.name AS client_name, c.phone AS client_phone
               FROM appointments a LEFT JOIN clients c ON c.id = a.client_id
               WHERE a.id = %s""",
            (appointment_id,),
        )
        appointment = cursor.fetchone()
        cursor.execute(
            "SELECT * FROM appointment_services WHERE appointment_id = %s ORDER BY id",
            (appointment_id,),
        )
        appointment["services"] = [serialize_row(row) for row in cursor.fetchall()]
        result = serialize_row(appointment)
        db.commit()
        return ok(result, 201)
    except Exception:
        db.rollback()
        raise
    finally:
        if lock_acquired:
            try:
                cursor.execute("SELECT RELEASE_LOCK(%s)", (lock_name,))
            except Exception:
                pass
        cursor.close()
