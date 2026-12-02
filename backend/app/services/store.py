import uuid
from datetime import datetime, timedelta, timezone
from sqlalchemy import and_, case, func, or_, select, update, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.errors import AppError
from app.models import Category, Product, CartItem, Order, OrderItem
from app.models.entities import utcnow
from app.schemas.api import ProductCard, ProductDetail, CategoryOut, CartOut, CartLine, OrderOut, PublicOrder
from app.services.pricing import PricedLine, calculate_totals
from app.services.slug import unique_slug

STATUS_LABELS = {"new": "Новый", "confirmed": "Подтверждён", "shipped": "Отправлен", "delivered": "Доставлен", "cancelled": "Отменён"}

def normalized(value: str) -> str:
    return " ".join(value.casefold().replace("ё", "е").split())

def make_search_text(product: Product, category_name: str) -> str:
    return normalized(f"{product.title} {product.description} {category_name}")

def as_card(product: Product) -> ProductCard:
    discount = ((product.old_price - product.price) * 100 // product.old_price) if product.old_price else None
    return ProductCard(
        id=product.id, title=product.title, slug=product.slug,
        category=product.category, price=product.price, old_price=product.old_price,
        discount_percent=discount, badge=product.badge, image_url=product.image_url,
        stock=product.stock, in_stock=product.stock > 0,
    )

async def categories_list(db: AsyncSession) -> list[CategoryOut]:
    rows = (await db.execute(
        select(Category, func.count(Product.id).label("products_count"))
        .outerjoin(Product, and_(Product.category_id == Category.id, Product.is_active.is_(True)))
        .group_by(Category.id).order_by(Category.section, Category.id)
    )).all()
    return [CategoryOut(id=c.id, name=c.name, slug=c.slug, section=c.section, products_count=count) for c, count in rows]

def _filters(section, category, search, ids):
    conditions = [Product.is_active.is_(True)]
    if section:
        conditions.append(select(Category.id).where(Category.id == Product.category_id, Category.section == section).exists())
    if category:
        conditions.append(select(Category.id).where(Category.id == Product.category_id, Category.slug == category).exists())
    if ids:
        conditions.append(Product.id.in_(ids))
    if search:
        for word in normalized(search[:100]).split():
            escaped = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            conditions.append(Product.search_text.like(f"%{escaped}%", escape="\\"))
    return conditions

async def products_list(db: AsyncSession, *, section=None, category=None, search=None, ids=None, sort="popular", limit=12, offset=0, include_inactive=False) -> dict:
    conditions = _filters(section, category, search, ids)
    if include_inactive:
        conditions = [c for c in conditions if c is not Product.is_active]
        # Admin lists can filter inactive separately; this public base query is intentionally active-only.
    count = await db.scalar(select(func.count(Product.id)).where(*conditions)) or 0
    order_by = {
        "popular": (Product.sales_count.desc(), Product.id.asc()),
        "price_asc": (Product.price.asc(), Product.id.asc()),
        "price_desc": (Product.price.desc(), Product.id.asc()),
        "new": (Product.created_at.desc(), Product.id.asc()),
    }.get(sort, (Product.sales_count.desc(), Product.id.asc()))
    rows = (await db.scalars(
        select(Product).options(selectinload(Product.category)).where(*conditions)
        .order_by(*order_by).limit(limit).offset(offset)
    )).all()
    return {"items": [as_card(p) for p in rows], "total": count, "limit": limit, "offset": offset}

async def product_detail(db: AsyncSession, slug: str) -> ProductDetail:
    product = await db.scalar(select(Product).options(selectinload(Product.category)).where(Product.slug == slug, Product.is_active.is_(True)))
    if not product:
        raise AppError(404, "PRODUCT_NOT_FOUND", "Товар не найден")
    return ProductDetail(**as_card(product).model_dump(), description=product.description, specs=product.specs, created_at=product.created_at)

async def cart_result(db: AsyncSession, session_id: str) -> CartOut:
    rows = (await db.scalars(
        select(CartItem).options(selectinload(CartItem.product)).where(CartItem.session_id == session_id).order_by(CartItem.product_id)
    )).all()
    lines = []
    warnings = []
    total_price = 0
    total_items = 0
    for row in rows:
        product = row.product
        available = product.is_active and row.quantity <= product.stock
        line_total = product.price * row.quantity
        if available:
            total_price += line_total
        else:
            warnings.append(f"«{product.title}» сейчас недоступен в указанном количестве")
        total_items += row.quantity
        lines.append(CartLine(product_id=product.id, slug=product.slug, title=product.title, image_url=product.image_url, unit_price=product.price, quantity=row.quantity, line_total=line_total, stock=product.stock, available=available))
    return CartOut(items=lines, total_items=total_items, total_price=total_price, warnings=warnings)

async def add_cart_item(db: AsyncSession, session_id: str, product_id: int, quantity: int, max_quantity: int) -> CartOut:
    product = await db.scalar(select(Product).where(Product.id == product_id, Product.is_active.is_(True)))
    if not product:
        raise AppError(404, "PRODUCT_UNAVAILABLE", "Товар недоступен")
    existing = await db.scalar(select(CartItem).where(CartItem.session_id == session_id, CartItem.product_id == product_id))
    target = (existing.quantity if existing else 0) + quantity
    if target > product.stock or target > max_quantity:
        raise AppError(409, "OUT_OF_STOCK", f"В наличии только {min(product.stock, max_quantity)} шт.", items=[{"product_id": product.id, "title": product.title, "available": product.stock}])
    if existing:
        existing.quantity = target
        existing.updated_at = utcnow()
    else:
        db.add(CartItem(session_id=session_id, product_id=product_id, quantity=target))
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        existing = await db.scalar(select(CartItem).where(CartItem.session_id == session_id, CartItem.product_id == product_id))
        if not existing:
            raise AppError(409, "OUT_OF_STOCK", "Не удалось обновить корзину")
        target = existing.quantity + quantity
        if target > product.stock or target > max_quantity:
            raise AppError(409, "OUT_OF_STOCK", f"В наличии только {product.stock} шт.", items=[{"product_id": product.id, "title": product.title, "available": product.stock}])
        existing.quantity = target
        await db.commit()
    return await cart_result(db, session_id)

async def patch_cart_item(db: AsyncSession, session_id: str, product_id: int, quantity: int) -> CartOut:
    item = await db.scalar(select(CartItem).where(CartItem.session_id == session_id, CartItem.product_id == product_id))
    if not item:
        raise AppError(404, "PRODUCT_NOT_FOUND", "Позиция в корзине не найдена")
    if quantity <= 0:
        await db.delete(item)
    else:
        product = await db.get(Product, product_id)
        if not product or not product.is_active:
            raise AppError(404, "PRODUCT_UNAVAILABLE", "Товар недоступен")
        if quantity > product.stock:
            raise AppError(409, "OUT_OF_STOCK", f"В наличии только {product.stock} шт.", items=[{"product_id": product.id, "title": product.title, "available": product.stock}])
        item.quantity = quantity
        item.updated_at = utcnow()
    await db.commit()
    return await cart_result(db, session_id)

async def delete_cart_item(db: AsyncSession, session_id: str, product_id: int) -> CartOut:
    item = await db.scalar(select(CartItem).where(CartItem.session_id == session_id, CartItem.product_id == product_id))
    if item:
        await db.delete(item)
        await db.commit()
    return await cart_result(db, session_id)

async def clear_cart(db: AsyncSession, session_id: str) -> CartOut:
    await db.execute(delete(CartItem).where(CartItem.session_id == session_id))
    await db.commit()
    return await cart_result(db, session_id)

def order_output(order: Order) -> OrderOut:
    items = [{"product_id": i.product_id, "product_title": i.product_title, "price_at_purchase": i.price_at_purchase, "quantity": i.quantity, "line_total": i.price_at_purchase * i.quantity} for i in order.items]
    return OrderOut(order_number=order.order_number, status=order.status, status_label=STATUS_LABELS[order.status], customer_name=order.customer_name, customer_phone=order.customer_phone, delivery_address=order.delivery_address, comment=order.comment, items=items, total_amount=order.total_amount, created_at=order.created_at)

async def create_order(db: AsyncSession, session_id: str, idempotency_key: str, payload, phone: str) -> tuple[OrderOut, bool]:
    existing = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.session_id == session_id, Order.idempotency_key == idempotency_key))
    if existing:
        return order_output(existing), False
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
            totals = calculate_totals([PricedLine(product_id=p[0], title=p[1], unit_price=p[2], quantity=p[3]) for p in snapshots])
            order = Order(order_number=f"TEMP-{uuid.uuid4().hex}", session_id=session_id, idempotency_key=idempotency_key,
                customer_name=payload.customer_name, customer_phone=phone, delivery_address=payload.delivery_address,
                comment=payload.comment, total_amount=totals.total)
            db.add(order)
            await db.flush()
            order.order_number = f"AF-{1000 + order.id}"
            for product_id, title, price, quantity in snapshots:
                db.add(OrderItem(order_id=order.id, product_id=product_id, product_title=title, price_at_purchase=price, quantity=quantity))
            await db.execute(delete(CartItem).where(CartItem.session_id == session_id))
            await db.flush()
        loaded = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.id == order.id))
        return order_output(loaded), True
    except IntegrityError:
        await db.rollback()
        existing = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.session_id == session_id, Order.idempotency_key == idempotency_key))
        if existing:
            return order_output(existing), False
        raise AppError(409, "OUT_OF_STOCK", "Не удалось оформить заказ из-за одновременного изменения остатков")

async def track_order(db: AsyncSession, order_number: str, phone_last4: str) -> PublicOrder:
    order = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.order_number == order_number))
    if not order or not phone_last4.isdigit() or len(phone_last4) != 4 or not order.customer_phone.endswith(phone_last4):
        raise AppError(404, "ORDER_NOT_FOUND", "Заказ не найден")
    return PublicOrder(order_number=order.order_number, status=order.status, status_label=STATUS_LABELS[order.status],
        items=[{"product_id": i.product_id, "product_title": i.product_title, "price_at_purchase": i.price_at_purchase, "quantity": i.quantity, "line_total": i.price_at_purchase * i.quantity} for i in order.items],
        total_amount=order.total_amount, created_at=order.created_at)

async def admin_products_list(db: AsyncSession, limit: int, offset: int, is_active: bool | None, category: str | None, search: str | None):
    conditions = []
    if is_active is not None:
        conditions.append(Product.is_active.is_(is_active))
    if category:
        conditions.append(select(Category.id).where(Category.id == Product.category_id, Category.slug == category).exists())
    if search:
        for word in normalized(search[:100]).split():
            escaped = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            conditions.append(Product.search_text.like(f"%{escaped}%", escape="\\"))
    total = await db.scalar(select(func.count(Product.id)).where(*conditions)) or 0
    rows = (await db.scalars(select(Product).options(selectinload(Product.category)).where(*conditions).order_by(Product.id).limit(limit).offset(offset))).all()
    return {"items": [as_card(p) for p in rows], "total": total, "limit": limit, "offset": offset}

async def refresh_search(db: AsyncSession, product: Product) -> None:
    category = await db.get(Category, product.category_id)
    if not category:
        raise AppError(422, "VALIDATION_ERROR", "Указанная категория не существует")
    product.search_text = make_search_text(product, category.name)

async def admin_create_product(db: AsyncSession, data):
    category = await db.get(Category, data.category_id)
    if not category:
        raise AppError(422, "VALIDATION_ERROR", "Указанная категория не существует")
    slug = data.slug or await unique_slug(db, data.title)
    if await db.scalar(select(Product.id).where(Product.slug == slug)):
        raise AppError(409, "SLUG_CONFLICT", "Товар с таким адресом уже существует")
    product = Product(title=data.title, slug=slug, description=data.description, price=data.price,
        old_price=data.old_price, stock=data.stock, category_id=data.category_id, specs=data.specs,
        badge=data.badge, image_url=data.image_url or f"/static/products/{slug}.svg", is_active=data.is_active)
    product.search_text = make_search_text(product, category.name)
    db.add(product)
    await db.commit()
    await db.refresh(product)
    await db.refresh(product, attribute_names=["category"])
    return as_card(product)

async def admin_patch_product(db: AsyncSession, product_id: int, data):
    product = await db.scalar(select(Product).options(selectinload(Product.category)).where(Product.id == product_id))
    if not product:
        raise AppError(404, "PRODUCT_NOT_FOUND", "Товар не найден")
    values = data.model_dump(exclude_unset=True)
    if "old_price" in values and values["old_price"] is not None and values["old_price"] <= values.get("price", product.price):
        raise AppError(422, "VALIDATION_ERROR", "Старая цена должна быть выше текущей")
    if "price" in values and product.old_price is not None and product.old_price <= values["price"] and "old_price" not in values:
        raise AppError(422, "VALIDATION_ERROR", "Новая цена должна быть ниже старой цены")
    for key, value in values.items():
        setattr(product, key, value)
    await refresh_search(db, product)
    await db.commit()
    await db.refresh(product)
    await db.refresh(product, attribute_names=["category"])
    return as_card(product)

async def admin_soft_delete(db: AsyncSession, product_id: int):
    product = await db.get(Product, product_id)
    if product and product.is_active:
        product.is_active = False
        await db.commit()

async def admin_orders_list(db: AsyncSession, limit: int, offset: int, status: str | None, search: str | None):
    conditions = []
    if status:
        conditions.append(Order.status == status)
    if search:
        term = f"%{search.strip()}%"
        conditions.append(or_(Order.order_number.like(term), Order.customer_phone.like(term)))
    total = await db.scalar(select(func.count(Order.id)).where(*conditions)) or 0
    rows = (await db.scalars(select(Order).options(selectinload(Order.items)).where(*conditions).order_by(Order.created_at.desc(), Order.id.desc()).limit(limit).offset(offset))).all()
    return {"items": [order_output(o) for o in rows], "total": total, "limit": limit, "offset": offset}

async def admin_change_status(db: AsyncSession, order_id: int, status: str) -> OrderOut:
    order = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.id == order_id))
    if not order:
        raise AppError(404, "ORDER_NOT_FOUND", "Заказ не найден")
    allowed = {"new": {"confirmed", "cancelled"}, "confirmed": {"shipped", "cancelled"}, "shipped": {"delivered"}, "delivered": set(), "cancelled": set()}
    if status not in allowed[order.status]:
        raise AppError(409, "INVALID_STATUS_TRANSITION", "Переход в этот статус невозможен")
    async with db.begin():
        order.status = status
        if status == "cancelled":
            for line in order.items:
                await db.execute(update(Product).where(Product.id == line.product_id).values(
                    stock=Product.stock + line.quantity,
                    sales_count=case((Product.sales_count >= line.quantity, Product.sales_count - line.quantity), else_=0)
                ))
        await db.flush()
    await db.refresh(order)
    return order_output(order)

async def cleanup_carts(db: AsyncSession, ttl_days: int) -> None:
    cutoff = datetime.now(timezone.utc) - timedelta(days=ttl_days)
    await db.execute(delete(CartItem).where(CartItem.updated_at < cutoff))
    await db.commit()
