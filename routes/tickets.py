"""Endpoints para consultar y limpiar los PDF de tickets en disco."""
from datetime import date

from flask import Blueprint, request

from ticket_files import clear_day, list_files
from utils import body, ok, parse_date

bp = Blueprint("tickets", __name__, url_prefix="/api/tickets")


@bp.get("/files")
def files():
    day = request.args.get("date")
    return ok(list_files(parse_date(day) if day else None))


@bp.post("/clean")
def clean():
    data = body()
    day = parse_date(data.get("date")) if data.get("date") else date.today()
    remove_all = bool(data.get("all"))
    return ok(clear_day(day, remove_all=remove_all))
