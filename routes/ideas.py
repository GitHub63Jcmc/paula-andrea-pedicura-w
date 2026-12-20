import uuid
from pathlib import Path

from flask import Blueprint, current_app, render_template, request, url_for

from db import db_cursor
from utils import (
    ApiError, body, ok, optional_text, require_int, require_text, serialize_row,
)

bp = Blueprint("ideas", __name__)

CATEGORIES = (
    "manicura",
    "pedicura",
    "semipermanente",
    "esculpidas",
    "packs",
    "otros",
)

ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
ALLOWED_MIMES = {"image/jpeg", "image/png", "image/webp"}
MIME_EXTENSIONS = {
    "image/jpeg": {"jpg", "jpeg"},
    "image/png": {"png"},
    "image/webp": {"webp"},
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
UPLOAD_SUBDIR = "uploads/ideas"

IDEA_SELECT = """SELECT g.id, g.title, g.category, g.description, g.image_path,
                        g.service_id, g.sort_order, g.is_active, g.created_at,
                        s.name AS service_name, s.price AS service_price
                 FROM gallery_ideas g
                 LEFT JOIN services s ON s.id = g.service_id"""


def detect_image_mime(data):
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", ".png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", ".webp"
    return None, None


def validate_image_bytes(data, filename):
    if not data:
        raise ApiError("La imagen está vacía.", 400, "image_empty")
    if len(data) > MAX_IMAGE_BYTES:
        raise ApiError("La imagen no puede superar 5 MB.", 400, "image_too_large")
    name = str(filename or "")
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise ApiError(
            "Formato no permitido. Usa una imagen JPG, PNG o WebP.",
            400,
            "invalid_image_type",
        )
    mime, canonical_ext = detect_image_mime(data)
    if mime not in ALLOWED_MIMES:
        raise ApiError(
            "El archivo no es una imagen válida (JPG, PNG o WebP).",
            400,
            "invalid_image_type",
        )
    if ext not in MIME_EXTENSIONS[mime]:
        raise ApiError(
            "La extensión no coincide con el contenido real de la imagen.",
            400,
            "invalid_image_type",
        )
    return canonical_ext


def _upload_dir():
    path = Path(current_app.static_folder) / "uploads" / "ideas"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _image_disk_path(image_path):
    if not image_path:
        return None
    filename = Path(str(image_path).replace("\\", "/")).name
    if not filename:
        return None
    base = (Path(current_app.static_folder) / "uploads" / "ideas").resolve()
    candidate = (base / filename).resolve()
    if candidate.parent != base:
        return None
    return candidate


def _delete_image_file(image_path):
    path = _image_disk_path(image_path)
    if path and path.is_file():
        try:
            path.unlink()
        except OSError:
            pass


def _image_url(image_path):
    if not image_path:
        return None
    return url_for("static", filename=str(image_path).lstrip("/"))


def _serialize_idea(row):
    data = serialize_row(row)
    data["image_url"] = _image_url(row.get("image_path"))
    data["is_active"] = 1 if row.get("is_active") else 0
    return data


def _get_idea(cursor, idea_id):
    cursor.execute(f"{IDEA_SELECT} WHERE g.id = %s", (idea_id,))
    return cursor.fetchone()


def _payload():
    if request.is_json:
        return body(), {}
    return request.form.to_dict(), request.files


def _parse_category(data, default=None):
    if "category" not in data and default is not None:
        return default
    value = require_text(data, "category", "categoría", 30).lower()
    if value not in CATEGORIES:
        raise ApiError(
            "La categoría debe ser manicura, pedicura, semipermanente, esculpidas, packs u otros."
        )
    return value


def _parse_flag(value, field, default=None):
    if value is None:
        if default is not None:
            return 1 if default else 0
        raise ApiError(f"El campo «{field}» es obligatorio.")
    if isinstance(value, bool):
        return 1 if value else 0
    if isinstance(value, (int, float)):
        return 1 if value else 0
    text = str(value).strip().lower()
    if text in {"1", "true", "on", "yes", "si", "sí"}:
        return 1
    if text in {"0", "false", "off", "no", ""}:
        return 0
    raise ApiError(f"El campo «{field}» no es válido.")


def _parse_service_id(data, default=None):
    if "service_id" not in data:
        return default
    raw = data.get("service_id")
    if raw in (None, ""):
        return None
    return require_int(data, "service_id", "servicio", 1)


def _parse_sort_order(data, default=0):
    if "sort_order" not in data:
        return default
    raw = data.get("sort_order")
    if raw in (None, ""):
        return default
    return require_int(data, "sort_order", "orden", 0, 100000)


def _uploaded_image(files):
    if not files:
        return None
    file = files.get("image") or files.get("file")
    if file is None or not (file.filename or "").strip():
        return None
    return file


def _save_uploaded_image(file):
    raw = file.stream.read(MAX_IMAGE_BYTES + 1)
    canonical_ext = validate_image_bytes(raw, file.filename)
    filename = f"{uuid.uuid4().hex}{canonical_ext}"
    path = _upload_dir() / filename
    path.write_bytes(raw)
    return f"{UPLOAD_SUBDIR}/{filename}"


def _ensure_service_exists(cursor, service_id):
    if service_id is None:
        return
    cursor.execute("SELECT id FROM services WHERE id = %s", (service_id,))
    if not cursor.fetchone():
        raise ApiError("El servicio seleccionado no existe.", 404, "service_not_found")


@bp.get("/ideas")
def ideas_page():
    return render_template("ideas.html")


@bp.get("/api/ideas")
def public_ideas():
    category = (request.args.get("category") or "").strip().lower()
    params = []
    sql = f"{IDEA_SELECT} WHERE g.is_active = 1"
    if category and category not in ("all", "todas"):
        if category not in CATEGORIES:
            raise ApiError("La categoría no es válida.")
        sql += " AND g.category = %s"
        params.append(category)
    sql += " ORDER BY g.sort_order ASC, g.created_at DESC, g.id DESC"
    with db_cursor() as cursor:
        cursor.execute(sql, params)
        rows = cursor.fetchall()
    return ok([_serialize_idea(row) for row in rows])


@bp.get("/api/ideas/manage")
def list_ideas_admin():
    with db_cursor() as cursor:
        cursor.execute(
            f"{IDEA_SELECT} ORDER BY g.sort_order ASC, g.created_at DESC, g.id DESC"
        )
        rows = cursor.fetchall()
    return ok([_serialize_idea(row) for row in rows])


@bp.post("/api/ideas/manage")
def create_idea_admin():
    data, files = _payload()
    title = require_text(data, "title", "título", 150)
    category = _parse_category(data)
    description = optional_text(data, "description", 800)
    sort_order = _parse_sort_order(data, 0)
    is_active = _parse_flag(data.get("is_active"), "activo", default=1)
    service_id = _parse_service_id(data)

    image = _uploaded_image(files)
    if image is None:
        raise ApiError("La imagen es obligatoria.", 400, "image_required")
    image_path = _save_uploaded_image(image)

    try:
        with db_cursor() as cursor:
            _ensure_service_exists(cursor, service_id)
            cursor.execute(
                """INSERT INTO gallery_ideas
                   (title, category, description, image_path, service_id,
                    sort_order, is_active)
                   VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                (
                    title, category, description or None, image_path,
                    service_id, sort_order, is_active,
                ),
            )
            idea_id = cursor.lastrowid
            row = _get_idea(cursor, idea_id)
        return ok(_serialize_idea(row), 201)
    except Exception:
        _delete_image_file(image_path)
        raise


@bp.put("/api/ideas/manage/<int:idea_id>")
def update_idea_admin(idea_id):
    data, files = _payload()
    with db_cursor() as cursor:
        existing = _get_idea(cursor, idea_id)
    if not existing:
        raise ApiError("La idea no existe.", 404, "idea_not_found")

    title = (
        require_text(data, "title", "título", 150)
        if "title" in data else existing["title"]
    )
    category = _parse_category(data, existing["category"])
    description = (
        optional_text(data, "description", 800)
        if "description" in data else (existing.get("description") or "")
    )
    sort_order = _parse_sort_order(data, int(existing["sort_order"] or 0))
    is_active = _parse_flag(
        data.get("is_active"), "activo", default=existing["is_active"]
    )
    service_id = _parse_service_id(data, existing["service_id"])

    image = _uploaded_image(files)
    new_image_path = _save_uploaded_image(image) if image is not None else None
    final_image_path = new_image_path or existing["image_path"]

    try:
        with db_cursor() as cursor:
            _ensure_service_exists(cursor, service_id)
            cursor.execute(
                """UPDATE gallery_ideas
                   SET title=%s, category=%s, description=%s, image_path=%s,
                       service_id=%s, sort_order=%s, is_active=%s
                   WHERE id=%s""",
                (
                    title, category, description or None, final_image_path,
                    service_id, sort_order, is_active, idea_id,
                ),
            )
            row = _get_idea(cursor, idea_id)
        if new_image_path and existing["image_path"] != new_image_path:
            _delete_image_file(existing["image_path"])
        return ok(_serialize_idea(row))
    except Exception:
        if new_image_path:
            _delete_image_file(new_image_path)
        raise


@bp.patch("/api/ideas/manage/<int:idea_id>/toggle")
def toggle_idea_admin(idea_id):
    with db_cursor() as cursor:
        existing = _get_idea(cursor, idea_id)
        if not existing:
            raise ApiError("La idea no existe.", 404, "idea_not_found")
        new_state = 0 if existing["is_active"] else 1
        cursor.execute(
            "UPDATE gallery_ideas SET is_active = %s WHERE id = %s",
            (new_state, idea_id),
        )
        row = _get_idea(cursor, idea_id)
    return ok(_serialize_idea(row))


@bp.delete("/api/ideas/manage/<int:idea_id>")
def delete_idea_admin(idea_id):
    with db_cursor() as cursor:
        cursor.execute(
            "SELECT id, image_path FROM gallery_ideas WHERE id = %s",
            (idea_id,),
        )
        row = cursor.fetchone()
        if not row:
            raise ApiError("La idea no existe.", 404, "idea_not_found")
        image_path = row["image_path"]
        cursor.execute("DELETE FROM gallery_ideas WHERE id = %s", (idea_id,))
    _delete_image_file(image_path)
    return ok({"deleted": True, "id": idea_id})
