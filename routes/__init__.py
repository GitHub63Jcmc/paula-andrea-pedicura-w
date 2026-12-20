from .appointments import bp as appointments_bp
from .auth import bp as auth_bp
from .cash import bp as cash_bp
from .catalog import bp as catalog_bp
from .clients import bp as clients_bp
from .ideas import bp as ideas_bp
from .inventory import bp as inventory_bp
from .sales import bp as sales_bp
from .tickets import bp as tickets_bp

BLUEPRINTS = (
    auth_bp, catalog_bp, clients_bp, appointments_bp, sales_bp, inventory_bp,
    cash_bp, tickets_bp, ideas_bp,
)


def register_blueprints(app):
    for blueprint in BLUEPRINTS:
        app.register_blueprint(blueprint)
