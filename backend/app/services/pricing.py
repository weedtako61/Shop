from dataclasses import dataclass

@dataclass(frozen=True)
class PricedLine:
    product_id: int
    title: str
    unit_price: int
    quantity: int

@dataclass(frozen=True)
class Totals:
    lines: tuple[tuple[PricedLine, int], ...]
    subtotal: int
    delivery: int
    discount: int
    total: int

def calculate_totals(lines: list[PricedLine], delivery: int = 0, promo_discount: int = 0) -> Totals:
    subtotal = sum(line.unit_price * line.quantity for line in lines)
    discount = min(max(promo_discount, 0), subtotal)
    safe_delivery = max(delivery, 0)
    priced = tuple((line, line.unit_price * line.quantity) for line in lines)
    return Totals(priced, subtotal, safe_delivery, discount, subtotal + safe_delivery - discount)
