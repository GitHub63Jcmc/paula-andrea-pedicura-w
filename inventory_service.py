"""Lógica de inventario: movimientos y consumo automático desde el TPV."""
from decimal import Decimal, ROUND_HALF_UP

from utils import ApiError

STOCK_STEP = Decimal("0.001")
VALID_PERIODICITIES = ("diario", "semanal", "mensual")
VALID_MOVEMENT_TYPES = ("entrada", "salida_consumo", "ajuste", "recuento")


def qty(value) -> Decimal:
    return Decimal(str(value)).quantize(STOCK_STEP, rounding=ROUND_HALF_UP)


def fmt_qty(value) -> str:
    text = f"{qty(value):.3f}".rstrip("0").rstrip(".")
    return text or "0"


def stock_status(stock, minimum) -> str:
    stock = qty(stock)
    minimum = qty(minimum)
    if stock <= 0:
        return "sin_stock"
    if stock <= minimum:
        return "bajo_minimo"
    return "ok"


def record_movement(
    cursor,
    product,
    delta,
    movement_type,
    *,
    source="manual",
    reason="",
    notes="",
    sale_id=None,
    service_id=None,
    allow_negative=False,
):
    """Inserta un movimiento y actualiza el stock del producto bloqueado."""
    if movement_type not in VALID_MOVEMENT_TYPES:
        raise ApiError("Tipo de movimiento de inventario no válido.")
    delta = qty(delta)
    previous = qty(product["stock"])
    resulting = qty(previous + delta)

    if resulting < 0 and not allow_negative:
        raise ApiError(
            f"No hay stock suficiente de «{product['name']}» "
            f"(disponible {fmt_qty(previous)} {product['unit']}).",
            409,
            "insufficient_stock",
        )

    if resulting < 0:
        warning = "Stock insuficiente: revisar inventario."
        notes = f"{notes} {warning}".strip() if notes else warning

    cursor.execute(
        "UPDATE inventory_products SET stock=%s WHERE id=%s",
        (resulting, product["id"]),
    )
    cursor.execute(
        """INSERT INTO inventory_movements
           (product_id, movement_type, source, quantity, previous_stock,
            resulting_stock, unit, periodicity, reason, notes, sale_id, service_id)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
        (
            product["id"], movement_type, source, delta, previous, resulting,
            product["unit"], product["control_periodicity"], reason[:200],
            notes[:500], sale_id, service_id,
        ),
    )
    product["stock"] = resulting
    return resulting, cursor.lastrowid


def apply_sale_consumption(cursor, sale_id, ticket_number, lines):
    """Descuenta el consumo estimado de los servicios de una venta.

    Es idempotente: la clave única (sale_id, source, product_id) evita
    duplicar movimientos si el flujo se reintenta.
    """
    service_qty = {}
    for line in lines:
        service_id = line.get("service_id")
        if not service_id:
            continue
        service_qty[service_id] = service_qty.get(service_id, 0) + int(line["qty"])
    if not service_qty:
        return []

    placeholders = ", ".join(["%s"] * len(service_qty))
    cursor.execute(
        f"""SELECT product_id, service_id, quantity
            FROM service_inventory_consumption
            WHERE service_id IN ({placeholders})""",
        list(service_qty.keys()),
    )
    totals = {}
    for row in cursor.fetchall():
        amount = qty(row["quantity"]) * service_qty.get(row["service_id"], 0)
        totals[row["product_id"]] = totals.get(row["product_id"], Decimal("0")) + amount

    warnings = []
    for product_id in sorted(totals):
        amount = qty(totals[product_id])
        if amount <= 0:
            continue

        cursor.execute(
            """SELECT id FROM inventory_movements
               WHERE sale_id=%s AND source='venta' AND product_id=%s""",
            (sale_id, product_id),
        )
        if cursor.fetchone():
            continue

        cursor.execute(
            "SELECT * FROM inventory_products WHERE id=%s FOR UPDATE",
            (product_id,),
        )
        product = cursor.fetchone()
        if not product:
            raise ApiError(
                "Un producto del consumo estimado ya no existe en el inventario.",
                409,
                "inventory_product_missing",
            )

        resulting, _ = record_movement(
            cursor,
            product,
            -amount,
            "salida_consumo",
            source="venta",
            reason=f"Consumo automático venta {ticket_number}",
            sale_id=sale_id,
            allow_negative=True,
        )
        if resulting < 0:
            warnings.append(
                f"«{product['name']}» queda en {fmt_qty(resulting)} {product['unit']}. "
                "Revisa el inventario."
            )
    return warnings


def revert_sale_consumption(cursor, sale_id, ticket_number):
    """Devuelve al stock lo descontado por una venta anulada, sin duplicar."""
    cursor.execute(
        """SELECT m.product_id, m.quantity
           FROM inventory_movements m
           WHERE m.sale_id=%s AND m.source='venta'
             AND m.movement_type='salida_consumo'
           ORDER BY m.product_id""",
        (sale_id,),
    )
    sale_movements = cursor.fetchall()

    reverted = []
    for movement in sale_movements:
        product_id = movement["product_id"]
        cursor.execute(
            """SELECT id FROM inventory_movements
               WHERE sale_id=%s AND source='anulacion_venta' AND product_id=%s""",
            (sale_id, product_id),
        )
        if cursor.fetchone():
            continue

        cursor.execute(
            "SELECT * FROM inventory_products WHERE id=%s FOR UPDATE",
            (product_id,),
        )
        product = cursor.fetchone()
        if not product:
            raise ApiError(
                "No se puede devolver el stock: falta un producto del inventario.",
                409,
                "inventory_product_missing",
            )

        record_movement(
            cursor,
            product,
            -qty(movement["quantity"]),
            "entrada",
            source="anulacion_venta",
            reason=f"Anulación venta {ticket_number}",
            notes="Reposición automática por anulación de ticket.",
            sale_id=sale_id,
            allow_negative=True,
        )
        reverted.append(product["name"])
    return reverted
