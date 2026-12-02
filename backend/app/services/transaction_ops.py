import uuid
from sqlalchemy import case, delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from app.core.errors import AppError
from app.models import CartItem, Order, OrderItem, Product, OrderStatusHistory
from app.schemas.api import OrderOut
from app.services.pricing import PricedLine, calculate_totals
from app.services.store import order_output
from app.models.entities import utcnow

async def create_order(db: AsyncSession, session_id: str, idempotency_key: str, payload, phone: str) -> tuple[OrderOut, bool]:
    existing = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.session_id == session_id, Order.idempotency_key == idempotency_key))
    if existing:
        return order_output(existing), False
    await db.rollback()
    try:
        async with db.begin():
            cart = (await db.scalars(select(CartItem).options(selectinload(CartItem.product)).where(CartItem.session_id == session_id).order_by(CartItem.product_id))).all()
            if not cart:
                raise AppError(400, "CART_EMPTY", "Корзина пуста")
            problems = []
            snapshots = []
            for item in cart:
                product = item.product
                result = await db.execute(
                    update(Product).where(Product.id == product.id, Product.is_active.is_(True), Product.stock >= item.quantity)
                    .values(stock=Product.stock - item.quantity, sales_count=Product.sales_count + item.quantity)
                )
                if result.rowcount != 1:
                    current = await db.get(Product, product.id)
                    problems.append({"product_id": product.id, "title": product.title, "available": current.stock if current else 0})
                else:
                    snapshots.append((product.id, product.title, product.price, item.quantity))
            if problems:
                raise AppError(409, "OUT_OF_STOCK", "Некоторые товары закончились или изменилось их количество", items=problems)
            totals = calculate_totals([PricedLine(product_id=item[0], title=item[1], unit_price=item[2], quantity=item[3]) for item in snapshots])
            order = Order(order_number=f"TEMP-{uuid.uuid4().hex}", session_id=session_id, idempotency_key=idempotency_key,
                customer_name=payload.customer_name, customer_phone=phone, delivery_address=payload.delivery_address,
                comment=payload.comment, total_amount=totals.total)
            db.add(order)
            await db.flush()
            order.order_number = f"AF-{1000 + order.id}"
            db.add(OrderStatusHistory(order_id=order.id, from_status=None, to_status="new", created_at=order.created_at or utcnow()))
            order_id = order.id
            for product_id, title, price, quantity in snapshots:
                db.add(OrderItem(order_id=order.id, product_id=product_id, product_title=title, price_at_purchase=price, quantity=quantity))
            await db.execute(delete(CartItem).where(CartItem.session_id == session_id))
            await db.flush()
        loaded = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.id == order_id))
        return order_output(loaded), True
    except IntegrityError:
        await db.rollback()
        existing = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.session_id == session_id, Order.idempotency_key == idempotency_key))
        if existing:
            return order_output(existing), False
        raise AppError(409, "OUT_OF_STOCK", "Не удалось оформить заказ из-за одновременного изменения остатков")

async def admin_change_status(db: AsyncSession, order_id: int, status: str) -> OrderOut:
    order = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.id == order_id))
    if not order:
        raise AppError(404, "ORDER_NOT_FOUND", "Заказ не найден")
    allowed = {"new": {"confirmed", "cancelled"}, "confirmed": {"shipped", "cancelled"}, "shipped": {"delivered"}, "delivered": set(), "cancelled": set()}
    if status not in allowed[order.status]:
        raise AppError(409, "INVALID_STATUS_TRANSITION", "Переход в этот статус невозможен")
    order.status = status
    order.updated_at = utcnow()
    if status == "cancelled":
        for line in order.items:
            await db.execute(update(Product).where(Product.id == line.product_id).values(
                stock=Product.stock + line.quantity,
                sales_count=case((Product.sales_count >= line.quantity, Product.sales_count - line.quantity), else_=0)
            ))
    await db.commit()
    return order_output(order)
