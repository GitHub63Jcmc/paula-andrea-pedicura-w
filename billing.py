"""Cálculo fiscal de tickets con precios PVP (IVA incluido)."""
from decimal import Decimal

from utils import money


def compute_totals(lines, discount_type="none", discount_value=0):
    """Devuelve líneas con base/cuota y totales, aplicando el descuento
    de forma proporcional al importe de cada línea y por tipo de IVA."""
    prepared = []
    for line in lines:
        price = money(line["unit_price"])
        qty = int(line["qty"])
        rate = money(line.get("vat_rate", 21))
        gross = money(price * qty)
        prepared.append({
            "service_id": line.get("service_id"),
            "description": line["description"],
            "qty": qty,
            "unit_price": price,
            "vat_rate": rate,
            "line_gross": gross,
        })

    subtotal = sum((item["line_gross"] for item in prepared), Decimal("0.00"))
    discount_type = discount_type if discount_type in ("percent", "amount") else "none"
    value = money(discount_value or 0)

    if discount_type == "percent":
        value = min(max(value, Decimal("0")), Decimal("100"))
        discount_amount = money(subtotal * value / Decimal("100"))
    elif discount_type == "amount":
        value = min(max(value, Decimal("0")), subtotal)
        discount_amount = value
    else:
        discount_amount = Decimal("0.00")
        value = Decimal("0.00")

    if subtotal > 0:
        allocated = Decimal("0.00")
        for index, item in enumerate(prepared):
            if index == len(prepared) - 1:
                share = money(discount_amount - allocated)
            else:
                share = money(discount_amount * item["line_gross"] / subtotal)
                allocated += share
            net = item["line_gross"] - share
            base = money(net * Decimal("100") / (Decimal("100") + item["vat_rate"]))
            item["discount_share"] = share
            item["line_base"] = base
            item["line_vat"] = net - base
            item["line_total"] = net
    else:
        for item in prepared:
            item["discount_share"] = Decimal("0.00")
            item["line_base"] = Decimal("0.00")
            item["line_vat"] = Decimal("0.00")
            item["line_total"] = Decimal("0.00")

    base_total = sum((item["line_base"] for item in prepared), Decimal("0.00"))
    vat_total = sum((item["line_vat"] for item in prepared), Decimal("0.00"))
    total = subtotal - discount_amount

    breakdown = {}
    for item in prepared:
        key = str(item["vat_rate"].normalize())
        entry = breakdown.setdefault(key, {
            "rate": item["vat_rate"], "base": Decimal("0.00"),
            "vat": Decimal("0.00"), "total": Decimal("0.00"),
        })
        entry["base"] += item["line_base"]
        entry["vat"] += item["line_vat"]
        entry["total"] += item["line_total"]

    return {
        "lines": prepared,
        "subtotal": subtotal,
        "discount_type": discount_type,
        "discount_value": value,
        "discount_amount": discount_amount,
        "base_total": money(base_total),
        "vat_total": money(vat_total),
        "total": money(total),
        "vat_breakdown": [
            {
                "rate": money(entry["rate"]),
                "base": money(entry["base"]),
                "vat": money(entry["vat"]),
                "total": money(entry["total"]),
            }
            for entry in sorted(breakdown.values(), key=lambda e: e["rate"])
        ],
    }
