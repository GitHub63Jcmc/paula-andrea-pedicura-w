import logging
import mimetypes

from flask import Flask, jsonify, render_template
from werkzeug.exceptions import HTTPException

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")

from config import Config
from db import init_app as init_db
from routes import register_blueprints
from routes.auth import protect_request
from routes.booking import bp as booking_bp, booking_prefill
from utils import ApiError


def create_app():
    app = Flask(__name__, static_folder="static", template_folder="templates")
    app.config.from_object(Config)
    app.config["JSON_SORT_KEYS"] = False
    init_db(app)
    register_blueprints(app)
    app.register_blueprint(booking_bp)

    @app.before_request
    def require_internal_auth():
        return protect_request()

    @app.get("/")
    def public_booking():
        return render_template("booking.html", **booking_prefill())

    @app.get("/gestion")
    def gestion():
        return render_template("index.html")

    @app.get("/api/health")
    def health():
        from db import get_db
        db = get_db()
        with db.cursor() as cursor:
            cursor.execute("SELECT 1 AS ok")
            cursor.fetchone()
        return jsonify({"ok": True, "data": {"status": "up"}})

    @app.errorhandler(ApiError)
    def handle_api_error(error):
        return jsonify({
            "ok": False,
            "error": {"message": error.message, "code": error.code},
        }), error.status

    @app.errorhandler(HTTPException)
    def handle_http_error(error):
        return jsonify({
            "ok": False,
            "error": {"message": error.description, "code": error.name.lower().replace(" ", "_")},
        }), error.code

    @app.errorhandler(Exception)
    def handle_unexpected(error):
        app.logger.exception("Error no controlado")
        return jsonify({
            "ok": False,
            "error": {"message": "Error interno del servidor.", "code": "internal_error"},
        }), 500

    return app


app = create_app()

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    app.run(host=Config.HOST, port=Config.PORT, debug=Config.DEBUG)
