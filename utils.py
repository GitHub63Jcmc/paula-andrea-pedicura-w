"""Utilidades de validación, cálculo monetario y respuestas JSON."""
from datetime import date, datetime
from decimal import Decimal, ROUND_HALF_UP

from flask import jsonify, request

VALID_VAT = (Decimal("21"), Decimal("10"), Decimal("4"), Decimal("0"))
APPOINTMENT_STATUSES = (
    "pendiente", "confirmada", "en_curso",
    "completada", "cancelada", "no_presentada",
)


class ApiError(Exception):
    def __init__(self, message, status=400, code="bad_request"):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code


def ok(data=None, status=200, **extra):
    payload = {"ok": True}
    if data is not None:
        payload["data"] = data
    payload.update(extra)
    return jsonify(payload), status


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("El cuerpo de la petición debe ser JSON válido.")
    return data


def money(value) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def serialize(value):
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d %H:%M:%S")
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, (bytes, bytearray)):
        return value.decode("utf-8")
    return value


def serialize_row(row):
    if row is None:
        return None
    return {key: serialize(val) for key, val in row.items()}


def serialize_rows(rows):
    return [serialize_row(row) for row in rows]


def parse_date(value, field="fecha"):
    try:
        return datetime.strptime(str(value).strip()[:10], "%Y-%m-%d").date()
    except (ValueError, TypeError):
        raise ApiError(f"El campo «{field}» debe tener formato AAAA-MM-DD.")


def parse_datetime(value, field="fecha y hora"):
    if not value:
        raise ApiError(f"El campo «{field}» es obligatorio.")
    text = str(value).strip().replace("T", " ")
    if len(text) == 16:
        text += ":00"
    try:
        return datetime.strptime(text[:19], "%Y-%m-%d %H:%M:%S")
    except (ValueError, TypeError):
        raise ApiError(f"El campo «{field}» debe tener formato AAAA-MM-DD HH:MM.")


def require_text(data, field, label=None, max_len=200, required=True):
    label = label or field
    value = data.get(field)
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise ApiError(f"El campo «{label}» debe ser texto.")
    value = value.strip()
    if required and not value:
        raise ApiError(f"El campo «{label}» es obligatorio.")
    if len(value) > max_len:
        raise ApiError(f"El campo «{label}» no puede superar {max_len} caracteres.")
    return value


def optional_text(data, field, max_len=500):
    value = data.get(field)
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ApiError(f"El campo «{field}» debe ser texto.")
    value = value.strip()
    if len(value) > max_len:
        raise ApiError(f"El campo «{field}» no puede superar {max_len} caracteres.")
    return value


def require_int(data, field, label=None, minimum=0, maximum=1000000):
    label = label or field
    value = data.get(field)
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ApiError(f"El campo «{label}» debe ser un número entero.")
    if number < minimum or number > maximum:
        raise ApiError(f"El campo «{label}» debe estar entre {minimum} y {maximum}.")
    return number


def optional_int(data, field, label=None, minimum=0, maximum=1000000):
    value = data.get(field)
    if value is None or value == "":
        return None
    return require_int(data, field, label, minimum, maximum)


def require_money(data, field, label=None, minimum=0, maximum=100000):
    label = label or field
    value = data.get(field)
    if value is None or value == "":
        raise ApiError(f"El campo «{label}» es obligatorio.")
    try:
        amount = money(value)
    except Exception:
        raise ApiError(f"El campo «{label}» debe ser un importe válido.")
    if amount < Decimal(str(minimum)) or amount > Decimal(str(maximum)):
        raise ApiError(f"El campo «{label}» está fuera de rango.")
    return amount


def require_vat(data, field="vat_rate"):
    value = data.get(field, 21)
    try:
        rate = money(value)
    except Exception:
        raise ApiError("El tipo de IVA no es válido.")
    if rate not in VALID_VAT:
        raise ApiError("El IVA debe ser 21, 10, 4 o 0 %.")
    return rate


def require_email(data, field="email"):
    value = optional_text(data, field, 160)
    if value and ("@" not in value or "." not in value.split("@")[-1]):
        raise ApiError("El email no tiene un formato válido.")
    return value
