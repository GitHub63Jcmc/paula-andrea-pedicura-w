"""Generación y gestión de los PDF de tickets y cierres de caja.

Los archivos se guardan de forma real en disco:
  tickets/clientes/clientesN_AAAA-MM-DD.pdf
  tickets/cajas/cajasN_AAAA-MM-DD.pdf

Se usa un generador PDF mínimo (sin dependencias externas) basado en la
fuente Courier con codificación WinAnsi, suficiente para tickets de texto.
"""
from __future__ import annotations

import json
import re
import threading
from datetime import date, datetime
from pathlib import Path

from config import BASE_DIR

TICKETS_ROOT = BASE_DIR / "tickets"
CLIENTES_DIR = TICKETS_ROOT / "clientes"
CAJAS_DIR = TICKETS_ROOT / "cajas"
INDEX_FILE = TICKETS_ROOT / ".tickets_index.json"

_LOCK = threading.RLock()

PAYMENT_LABELS = {"efectivo": "Efectivo", "tarjeta": "Tarjeta", "bizum": "Bizum"}

RECEIPT_WIDTH = 42
A4_WIDTH = 96


# ---------------------------------------------------------------------------
# Utilidades de formato
# ---------------------------------------------------------------------------
def _day_key(value=None) -> str:
    if value is None:
        return date.today().isoformat()
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return str(value).strip()[:10]


def _money(value) -> str:
    try:
        number = float(value or 0)
    except (TypeError, ValueError):
        number = 0.0
    text = f"{number:,.2f}"
    return text.replace(",", "\u0000").replace(".", ",").replace("\u0000", ".") + " \u20ac"


def _datetime_text(value) -> str:
    text = str(value or "").strip().replace("T", " ")
    if not text:
        return ""
    day = text[:10]
    time = text[11:16] if len(text) >= 16 else ""
    parts = day.split("-")
    if len(parts) == 3:
        day = f"{parts[2]}/{parts[1]}/{parts[0]}"
    return f"{day} {time}".strip()


def _date_text(value) -> str:
    day = _day_key(value)
    parts = day.split("-")
    if len(parts) == 3:
        return f"{parts[2]}/{parts[1]}/{parts[0]}"
    return day


def _wrap(text, width):
    text = str(text or "")
    if width <= 0:
        return [text]
    chunks = []
    for paragraph in text.split("\n"):
        paragraph = paragraph.strip()
        if not paragraph:
            chunks.append("")
            continue
        words = paragraph.split()
        current = ""
        for word in words:
            while len(word) > width:
                if current:
                    chunks.append(current)
                    current = ""
                chunks.append(word[:width])
                word = word[width:]
            candidate = f"{current} {word}".strip() if current else word
            if len(candidate) <= width:
                current = candidate
            else:
                chunks.append(current)
                current = word
        if current:
            chunks.append(current)
    return chunks or [""]


def _center(text, width):
    text = str(text or "")
    if len(text) >= width:
        return text[:width]
    left = max(0, (width - len(text)) // 2)
    return (" " * left + text).ljust(width)


def _dash(width):
    return "-" * width


def _pair(left, right, width):
    right = str(right or "")
    if len(right) >= width:
        return [right[:width]]
    available = max(1, width - len(right) - 1)
    chunks = _wrap(left, available)
    chunks[-1] = chunks[-1].ljust(available) + " " + right
    return chunks


def _kv(lines, label, value, width):
    lines.extend(_pair(label, value, width))


# ---------------------------------------------------------------------------
# Generador PDF mínimo
# ---------------------------------------------------------------------------
def _pdf_escape(text):
    return (
        str(text)
        .replace("\\", "\\\\")
        .replace("(", "\\(")
        .replace(")", "\\)")
        .replace("\r", "")
    )


def _build_pdf(lines, page="receipt"):
    """Devuelve los bytes de un PDF de texto válido.

    page="receipt" crea una página estrecha de 80 mm ajustada al contenido.
    page="a4" crea páginas A4 con varias líneas por página.
    """
    if page == "a4":
        page_width, page_height = 595.28, 841.89
        font_size, line_height, margin = 8.5, 10.5, 34
    else:
        page_width = 226.77  # 80 mm
        font_size, line_height, margin = 8.0, 11.0, 10
        usable = (len(lines) + 1) * line_height + font_size
        page_height = max(220.0, usable + 2 * margin)

    usable_height = page_height - 2 * margin - font_size
    lines_per_page = max(1, int(usable_height // line_height))
    chunks = [lines[i:i + lines_per_page] for i in range(0, len(lines), lines_per_page)]
    if not chunks:
        chunks = [[""]]

    font_obj = 3 + len(chunks) * 2
    objects = []

    kids = " ".join(f"{3 + i * 2} 0 R" for i in range(len(chunks)))
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    objects.append(
        f"<< /Type /Pages /Kids [{kids}] /Count {len(chunks)} >>".encode("ascii")
    )

    for index, chunk in enumerate(chunks):
        content_number = 4 + index * 2
        objects.append(
            (
                "<< /Type /Page /Parent 2 0 R "
                f"/MediaBox [0 0 {page_width:.2f} {page_height:.2f}] "
                f"/Resources << /Font << /F1 {font_obj} 0 R >> >> "
                f"/Contents {content_number} 0 R >>"
            ).encode("ascii")
        )

        stream = bytearray()
        stream += b"BT\n"
        stream += f"/F1 {font_size} Tf\n".encode("ascii")
        stream += f"{line_height} TL\n".encode("ascii")
        stream += f"{margin} {page_height - margin - font_size:.2f} Td\n".encode("ascii")
        for line in chunk:
            encoded = _pdf_escape(line).encode("cp1252", errors="replace")
            stream += b"(" + encoded + b") Tj\nT*\n"
        stream += b"ET\n"

        objects.append(
            b"<< /Length " + str(len(stream)).encode("ascii") + b" >>\nstream\n"
            + bytes(stream) + b"endstream"
        )

    objects.append(
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>"
    )

    output = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for number, body in enumerate(objects, start=1):
        offsets.append(len(output))
        output += f"{number} 0 obj\n".encode("ascii") + body + b"\nendobj\n"

    xref_position = len(output)
    output += f"xref\n0 {len(objects) + 1}\n".encode("ascii")
    output += b"0000000000 65535 f \n"
    for offset in offsets[1:]:
        output += f"{offset:010d} 00000 n \n".encode("ascii")
    output += (
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
        f"startxref\n{xref_position}\n%%EOF\n"
    ).encode("ascii")
    return bytes(output)


# ---------------------------------------------------------------------------
# Contenido de los documentos
# ---------------------------------------------------------------------------
def _shop_lines(lines, settings, width):
    name = (settings or {}).get("salon_name") or "Paula Andrea Nails & Spa"
    lines.append(_center(name, width))
    for key in ("salon_nif", "salon_address", "salon_phone", "salon_email"):
        value = (settings or {}).get(key)
        if value:
            lines.append(_center(value, width))


def _client_ticket_lines(sale):
    width = RECEIPT_WIDTH
    settings = sale.get("settings") or {}
    lines = []
    _shop_lines(lines, settings, width)
    lines.append(_dash(width))
    lines.extend(_pair(sale.get("ticket_number") or "Ticket", _datetime_text(sale.get("created_at")), width))
    lines.extend(_pair("Cliente:", sale.get("client_name") or "Cliente de paso", width))
    if sale.get("status") == "anulada":
        lines.append(_center("*** TICKET ANULADO ***", width))
    lines.append(_dash(width))
    lines.extend(_pair("Cant / Concepto", "Importe", width))

    for item in sale.get("items") or []:
        label = f"{item.get('qty', 1)} x {item.get('description') or ''}"
        lines.extend(_pair(label, _money(item.get("line_total")), width))

    lines.append(_dash(width))
    _kv(lines, "Subtotal", _money(sale.get("subtotal")), width)
    if float(sale.get("discount_amount") or 0) > 0:
        _kv(lines, "Descuento", "-" + _money(sale.get("discount_amount")), width)
    _kv(lines, "Base imponible", _money(sale.get("base_total")), width)
    for row in sale.get("vat_breakdown") or []:
        rate = int(float(row.get("rate") or 0))
        _kv(lines, f"Base {rate} %", _money(row.get("base")), width)
        _kv(lines, f"IVA {rate} % (cuota)", _money(row.get("vat")), width)
    lines.append(_dash(width))
    _kv(lines, "TOTAL", _money(sale.get("total")), width)
    lines.append(_dash(width))

    payments = sale.get("payments") or []
    if payments:
        label = " + ".join(
            f"{PAYMENT_LABELS.get(p.get('method'), p.get('method'))} {_money(p.get('amount'))}"
            for p in payments
        )
        lines.extend(_pair("Pago:", label, width))
    if float(sale.get("change_due") or 0) > 0:
        _kv(lines, "Entregado", _money(sale.get("cash_received")), width)
        _kv(lines, "Cambio", _money(sale.get("change_due")), width)

    lines.append("")
    footer = settings.get("ticket_footer") or "Gracias por confiar en Paula Andrea Nails & Spa"
    for chunk in _wrap(footer, width):
        lines.append(_center(chunk, width))
    lines.append(_center("Ticket simplificado - IVA incluido", width))
    return lines


def _cash_ticket_lines(data):
    width = A4_WIDTH
    settings = data.get("settings") or {}
    summary = data.get("summary") or {}
    session = data.get("session") or {}
    payments = summary.get("payments") or {}
    lines = []

    _shop_lines(lines, settings, width)
    lines.append(_dash(width))
    lines.append(_center("CIERRE DE CAJA", width))
    lines.append(_center(_date_text(data.get("business_date")), width))
    lines.extend(_pair("Emitido:", _datetime_text(data.get("generated_at")), width))
    if session.get("closed_at"):
        lines.extend(_pair("Cierre guardado:", _datetime_text(session.get("closed_at")), width))
    if session.get("notes"):
        lines.append("Observaciones: " + str(session.get("notes")))
    lines.append(_dash(width))

    _kv(lines, "Nº de cobros", summary.get("ticket_count", 0), width)
    lines.append("")
    lines.extend(_pair("Ticket / hora / cliente / conceptos", "Importe", width))
    for sale in data.get("sales") or []:
        title = (
            f"{sale.get('ticket_number')} {str(sale.get('created_at') or '')[11:16]} "
            f"{sale.get('client_name') or 'Cliente general'}"
        )
        lines.extend(_pair(title, _money(sale.get("total")), width))
        concepts = ", ".join(
            (f"{item.get('description')} x{item.get('qty')}" if int(item.get("qty") or 1) > 1
             else str(item.get("description") or ""))
            for item in sale.get("items") or []
        )
        if concepts:
            for chunk in _wrap("  " + concepts, width):
                lines.append(chunk)
    if not data.get("sales"):
        lines.append(_center("Sin cobros este día.", width))

    cancelled = data.get("cancelled") or []
    if cancelled:
        lines.append(_dash(width))
        lines.append("TICKETS ANULADOS (no suman)")
        for sale in cancelled:
            title = (
                f"{sale.get('ticket_number')} {str(sale.get('created_at') or '')[11:16]} "
                f"{sale.get('client_name') or 'Cliente general'}"
            )
            lines.extend(_pair(title, _money(sale.get("total")), width))
        _kv(lines, "Total anulado", _money(summary.get("cancelled_total")), width)

    lines.append(_dash(width))
    lines.append("RESUMEN FISCAL")
    _kv(lines, "Base imponible", _money(summary.get("total_base")), width)
    for row in summary.get("vat_breakdown") or []:
        rate = int(float(row.get("rate") or 0))
        _kv(lines, f"Base al {rate} %", _money(row.get("base")), width)
        _kv(lines, f"Cuota IVA {rate} %", _money(row.get("vat")), width)
    _kv(lines, "TOTAL FACTURADO", _money(summary.get("total_sales")), width)
    lines.append(_dash(width))

    lines.append("MÉTODOS DE PAGO")
    _kv(lines, "Efectivo", _money(payments.get("efectivo")), width)
    _kv(lines, "Tarjeta", _money(payments.get("tarjeta")), width)
    _kv(lines, "Bizum", _money(payments.get("bizum")), width)
    lines.append(_dash(width))

    lines.append("ARQUEO DE CAJA")
    opening = session.get("opening_float", 0)
    expected = session.get("expected_cash")
    if expected is None:
        expected = float(payments.get("efectivo") or 0) + float(opening or 0)
    _kv(lines, "Fondo inicial", _money(opening), width)
    _kv(lines, "Efectivo esperado", _money(expected), width)
    _kv(lines, "Efectivo contado", _money(session.get("counted_cash")), width)
    _kv(lines, "Diferencia de caja", _money(session.get("cash_diff")), width)
    lines.append("")
    footer = settings.get("ticket_footer") or "Gracias por confiar en Paula Andrea Nails & Spa"
    for chunk in _wrap(footer, width):
        lines.append(_center(chunk, width))
    return lines


# ---------------------------------------------------------------------------
# Índice e identificación de archivos
# ---------------------------------------------------------------------------
def ensure_directories():
    CLIENTES_DIR.mkdir(parents=True, exist_ok=True)
    CAJAS_DIR.mkdir(parents=True, exist_ok=True)
    TICKETS_ROOT.mkdir(parents=True, exist_ok=True)


def _directory(kind):
    return CLIENTES_DIR if kind == "clientes" else CAJAS_DIR


def _load_index():
    try:
        return json.loads(INDEX_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _save_index(index):
    try:
        INDEX_FILE.write_text(
            json.dumps(index, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
    except OSError:
        pass


def _next_serial(directory, kind, day):
    pattern = re.compile(
        rf"^{re.escape(kind)}(\d+)_({re.escape(day)}).*\.pdf$",
        re.IGNORECASE,
    )
    highest = 0
    for path in directory.glob("*.pdf"):
        match = pattern.match(path.name)
        if match:
            highest = max(highest, int(match.group(1)))
    return highest + 1


def _metadata(kind, filename, serial, day, existing=False):
    return {
        "kind": kind,
        "filename": filename,
        "relative_path": f"tickets/{kind}/{filename}",
        "path": str(_directory(kind) / filename),
        "serial": serial,
        "day": day,
        "existing": existing,
    }


def _write_ticket(kind, day, lines, key, page="receipt", force_new=False,
                  overwrite=False):
    ensure_directories()
    with _LOCK:
        index = _load_index()
        if not force_new:
            entry = index.get(key)
            if entry and entry.get("filename"):
                path = _directory(kind) / entry["filename"]
                if path.exists():
                    if not overwrite:
                        return _metadata(
                            kind, entry["filename"], int(entry.get("serial") or 0),
                            entry.get("day") or day, existing=True,
                        )
                    path.write_bytes(_build_pdf(lines, page=page))
                    index[key]["saved_at"] = datetime.now().strftime(
                        "%Y-%m-%d %H:%M:%S"
                    )
                    _save_index(index)
                    return _metadata(
                        kind, entry["filename"], int(entry.get("serial") or 0),
                        entry.get("day") or day, existing=True,
                    )

        directory = _directory(kind)
        serial = _next_serial(directory, kind, day)
        filename = f"{kind}{serial}_{day}.pdf"
        while (directory / filename).exists():
            serial += 1
            filename = f"{kind}{serial}_{day}.pdf"

        path = directory / filename
        path.write_bytes(_build_pdf(lines, page=page))

        index[key] = {
            "kind": kind,
            "filename": filename,
            "serial": serial,
            "day": day,
            "saved_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        }
        _save_index(index)
        return _metadata(kind, filename, serial, day)


def save_client_ticket(sale, force_new=False, overwrite=False):
    """Guarda el PDF de un ticket de cliente y devuelve sus metadatos."""
    day = _day_key(sale.get("created_at"))
    reference = sale.get("id") or sale.get("ticket_number") or day
    key = f"clientes:{reference}"
    return _write_ticket(
        "clientes", day, _client_ticket_lines(sale), key,
        page="receipt", force_new=force_new, overwrite=overwrite,
    )


def save_cash_ticket(data, force_new=False, overwrite=False):
    """Guarda el PDF del cierre de caja y devuelve sus metadatos."""
    day = _day_key(data.get("business_date"))
    return _write_ticket(
        "cajas", day, _cash_ticket_lines(data), f"cajas:{day}",
        page="a4", force_new=force_new, overwrite=overwrite,
    )


def clear_day(day=None, remove_all=False):
    """Elimina los PDF del día indicado (o todos) sin tocar MySQL."""
    day = _day_key(day)
    ensure_directories()
    result = {"date": day, "all": remove_all, "clientes": [], "cajas": []}

    with _LOCK:
        for kind in ("clientes", "cajas"):
            directory = _directory(kind)
            for path in sorted(directory.glob("*.pdf")):
                if remove_all or day in path.name:
                    try:
                        path.unlink()
                        result[kind].append(path.name)
                    except OSError:
                        pass

        index = _load_index()
        for key, entry in list(index.items()):
            if not entry.get("filename"):
                index.pop(key, None)
                continue
            path = _directory(entry.get("kind")) / entry["filename"]
            if not path.exists():
                index.pop(key, None)
        _save_index(index)

    result["clientes_deleted"] = len(result["clientes"])
    result["cajas_deleted"] = len(result["cajas"])
    result["total_deleted"] = result["clientes_deleted"] + result["cajas_deleted"]
    return result


def list_files(day=None):
    """Lista los PDF guardados, opcionalmente filtrados por día."""
    ensure_directories()
    day = _day_key(day) if day else None
    result = {"clientes": [], "cajas": []}
    for kind in ("clientes", "cajas"):
        for path in sorted(_directory(kind).glob("*.pdf")):
            if day and day not in path.name:
                continue
            result[kind].append({
                "filename": path.name,
                "size": path.stat().st_size,
                "modified_at": datetime.fromtimestamp(path.stat().st_mtime).strftime(
                    "%Y-%m-%d %H:%M:%S"
                ),
            })
    return result
