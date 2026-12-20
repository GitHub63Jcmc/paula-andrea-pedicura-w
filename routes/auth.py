import hmac
from urllib.parse import urlsplit

from flask import (
    Blueprint, current_app, jsonify, redirect, render_template, request,
    session, url_for,
)
from werkzeug.security import check_password_hash

bp = Blueprint("auth", __name__)

PUBLIC_PATHS = frozenset({"/", "/reservar", "/ideas", "/api/health", "/login"})
PUBLIC_GET_PATHS = frozenset({"/api/ideas"})
PUBLIC_PREFIXES = ("/api/public/", "/static/")


def is_authenticated():
    return bool(session.get("auth_user"))


def is_public_path(path, method=None):
    if path in PUBLIC_PATHS:
        return True
    if path in PUBLIC_GET_PATHS and (method is None or str(method).upper() == "GET"):
        return True
    return path.startswith(PUBLIC_PREFIXES)


def _safe_next(target):
    if not target:
        return url_for("gestion")
    parts = urlsplit(target)
    if parts.scheme or parts.netloc or not target.startswith("/") or target.startswith("//"):
        return url_for("gestion")
    return target


def _matches(value, expected):
    return hmac.compare_digest(value.encode("utf-8"), expected.encode("utf-8"))


def _check_credentials(username, password):
    expected_user = current_app.config.get("AUTH_USERNAME", "")
    expected_password = current_app.config.get("AUTH_PASSWORD", "")
    if not expected_user or not expected_password:
        return False
    if not _matches(username, expected_user):
        return False
    if expected_password.startswith(("pbkdf2:", "scrypt:")):
        try:
            return check_password_hash(expected_password, password)
        except ValueError:
            return False
    return _matches(password, expected_password)


def protect_request():
    if request.method == "OPTIONS":
        return None
    if is_public_path(request.path, request.method) or is_authenticated():
        return None
    if request.path.startswith("/api/"):
        return jsonify({
            "ok": False,
            "error": {"message": "Sesión requerida.", "code": "unauthorized"},
        }), 401
    return redirect(url_for("auth.login", next=request.full_path.rstrip("?")))


@bp.route("/login", methods=["GET", "POST"])
def login():
    next_url = _safe_next(request.values.get("next"))
    if is_authenticated():
        return redirect(next_url)

    error = None
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "")
        if _check_credentials(username, password):
            session.clear()
            session["auth_user"] = username
            session.permanent = True
            return redirect(next_url)
        error = "Usuario o contraseña incorrectos."

    return render_template(
        "login.html",
        error=error,
        next=request.values.get("next", ""),
    )


@bp.post("/logout")
def logout():
    session.clear()
    return redirect(url_for("auth.login"))
