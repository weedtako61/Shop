import time
from datetime import date, datetime, time as time_type, timedelta, timezone
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from app.core.errors import AppError
from app.models import Category, Order, Product
from app.models.entities import OrderStatusHistory, utcnow
from app.schemas.admin import (
    AdminCategory, AdminOrder, AdminOrderItem, AdminOrderListItem,
    AdminProduct, AdminStatusHistory, AdminStats, AdminProductList,
    AdminOrderPage, RevenueDay, LowStockProduct, TopProduct,
)
from app.services.store import STATUS_LABELS, normalized, make_search_text
from app.services.slug import unique_slug

STATUS_VALUES = ("new", "confirmed", "shipped", "delivered", "cancelled")
ALLOWED_TRANSITIONS = {
    "new": ("confirmed", "cancelled"),
    "confirmed": ("shipped", "cancelled"),
    "shipped": ("delivered",),
    "delivered": (),
    "cancelled": (),
}
_stats_cache: dict[tuple[str, int], tuple[float, AdminStats]] = {}

def invalidate_admin_stats() -> None:
    _stats_cache.clear()

def _discount(price: int, old_price: int | None) -> int | None:
    return ((old_price - price) * 100 // old_price) if old_price else None

def product_output(product: Product) -> AdminProduct:
    return AdminProduct(
        id=product.id, title=product.title, slug=product.slug,
        description=product.description, price=product.price,
        old_price=product.old_price, discount_percent=_discount(product.price, product.old_price),
        badge=product.badge, image_url=product.image_url, stock=product.stock,
        specs=product.specs or {}, is_active=product.is_active,
        sales_count=product.sales_count,
        category=AdminCategory(id=product.category.id, name=product.category.name,
            slug=product.category.slug, section=product.category.section),
        created_at=product.created_at, updated_at=product.updated_at,
    )

def order_list_item(order: Order) -> AdminOrderListItem:
    return AdminOrderListItem(
        id=order.id, order_number=order.order_number, customer_name=order.customer_name,
        customer_phone=order.customer_phone, total_amount=order.total_amount,
        status=order.status, status_label=STATUS_LABELS[order.status],
        items_count=len(order.items), created_at=order.created_at,
    )

def _product_conditions(category: str | None, is_active: bool | None, search: str | None):
    conditions = []
    if category:
        conditions.append(select(Category.id).where(
            Category.id == Product.category_id, Category.slug == category
        ).exists())
    if is_active is not None:
        conditions.append(Product.is_active.is_(is_active))
    if search:
        for word in normalized(search[:100]).split():
            escaped = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            conditions.append(Product.search_text.like(f"%{escaped}%", escape="\\"))
    return conditions

async def list_products(
    db: AsyncSession, *, category: str | None, is_active: bool | None,
    search: str | None, sort: str, limit: int, offset: int,
) -> AdminProductList:
    conditions = _product_conditions(category, is_active, search)
    total = await db.scalar(select(func.count(Product.id)).where(*conditions)) or 0
    orderings = {
        "new": (Product.created_at.desc(), Product.id.desc()),
        "title": (Product.title.asc(), Product.id.asc()),
        "price_asc": (Product.price.asc(), Product.id.asc()),
        "price_desc": (Product.price.desc(), Product.id.asc()),
        "stock_asc": (Product.stock.asc(), Product.id.asc()),
        "sales_desc": (Product.sales_count.desc(), Product.id.asc()),
    }
    rows = (await db.scalars(
        select(Product).options(selectinload(Product.category)).where(*conditions)
        .order_by(*orderings[sort]).limit(limit).offset(offset)
    )).all()
    return AdminProductList(items=[product_output(row) for row in rows], total=total, limit=limit, offset=offset)

async def get_product(db: AsyncSession, product_id: int) -> AdminProduct:
    product = await db.scalar(select(Product).options(selectinload(Product.category)).where(Product.id == product_id))
    if not product:
        raise AppError(404, "PRODUCT_NOT_FOUND", "Товар не найден")
    return product_output(product)

async def create_product(db: AsyncSession, data) -> AdminProduct:
    category = await db.get(Category, data.category_id)
    if not category:
        raise AppError(422, "VALIDATION_ERROR", "Указанная категория не существует")
    if data.old_price is not None and data.old_price <= data.price:
        raise AppError(422, "VALIDATION_ERROR", "Старая цена должна быть выше текущей")
    slug = data.slug or await unique_slug(db, data.title)
    if await db.scalar(select(Product.id).where(Product.slug == slug)):
        raise AppError(409, "SLUG_CONFLICT", "Товар с таким адресом уже существует")
    image_url = data.image_url or f"/static/products/{slug}.svg"
    product = Product(
        title=data.title, slug=slug, description=data.description, price=data.price,
        old_price=data.old_price, stock=data.stock, category_id=data.category_id,
        specs=data.specs, badge=data.badge, image_url=image_url, is_active=data.is_active,
    )
    product.search_text = make_search_text(product, category.name)
    db.add(product)
    await db.commit()
    invalidate_admin_stats()
    return await get_product(db, product.id)

async def patch_product(db: AsyncSession, product_id: int, data) -> tuple[AdminProduct, dict]:
    product = await db.scalar(select(Product).options(selectinload(Product.category)).where(Product.id == product_id))
    if not product:
        raise AppError(404, "PRODUCT_NOT_FOUND", "Товар не найден")
    values = data.model_dump(exclude_unset=True)
    before = {key: getattr(product, key) for key in ("price", "stock", "is_active")}
    next_price = values.get("price", product.price)
    next_old_price = values.get("old_price", product.old_price)
    if next_old_price is not None and next_old_price <= next_price:
        raise AppError(422, "VALIDATION_ERROR", "Старая цена должна быть выше текущей")
    if "image_url" in values and values["image_url"] is None:
        raise AppError(422, "VALIDATION_ERROR", "У товара должно быть изображение или корректная ссылка")
    if "category_id" in values:
        category = await db.get(Category, values["category_id"])
        if not category:
            raise AppError(422, "VALIDATION_ERROR", "Указанная категория не существует")
    for key, value in values.items():
        setattr(product, key, value)
    category = await db.get(Category, product.category_id)
    product.search_text = make_search_text(product, category.name)
    product.updated_at = utcnow()
    await db.commit()
    invalidate_admin_stats()
    return await get_product(db, product_id), {
        key: {"old": before[key], "new": getattr(product, key)}
        for key in before if before[key] != getattr(product, key)
    }

async def set_product_active(db: AsyncSession, product_id: int, is_active: bool) -> dict:
    product = await db.get(Product, product_id)
    if not product:
        raise AppError(404, "PRODUCT_NOT_FOUND", "Товар не найден")
    old = product.is_active
    product.is_active = is_active
    product.updated_at = utcnow()
    await db.commit()
    invalidate_admin_stats()
    return {"old": old, "new": is_active}

def _order_conditions(search: str | None, date_from: date | None, date_to: date | None):
    conditions = []
    if search:
        term = search.strip()
        digits = "".join(character for character in term if character.isdigit())
        search_parts = [Order.order_number.ilike(f"%{term}%")]
        if digits:
            search_parts.append(Order.customer_phone.like(f"%{digits}%"))
        conditions.append(or_(*search_parts))
    if date_from:
        conditions.append(Order.created_at >= datetime.combine(date_from, time_type.min, timezone.utc))
    if date_to:
        conditions.append(Order.created_at < datetime.combine(date_to + timedelta(days=1), time_type.min, timezone.utc))
    return conditions

def _parse_date(value: str | None, field: str) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise AppError(422, "VALIDATION_ERROR", f"Поле {field} должно иметь формат YYYY-MM-DD") from exc

async def list_orders(
    db: AsyncSession, *, status: str | None, search: str | None,
    date_from: str | None, date_to: str | None, limit: int, offset: int,
) -> AdminOrderPage:
    if status and status not in STATUS_VALUES:
        raise AppError(422, "VALIDATION_ERROR", "Неизвестный статус заказа")
    start = _parse_date(date_from, "date_from")
    end = _parse_date(date_to, "date_to")
    if start and end and start > end:
        raise AppError(422, "VALIDATION_ERROR", "Начальная дата позже конечной")
    conditions = _order_conditions(search, start, end)
    count_rows = (await db.execute(
        select(Order.status, func.count(Order.id)).where(*conditions).group_by(Order.status)
    )).all()
    status_counts = {value: 0 for value in STATUS_VALUES}
    for value, count in count_rows:
        status_counts[value] = count
    filtered = list(conditions)
    if status:
        filtered.append(Order.status == status)
    total = await db.scalar(select(func.count(Order.id)).where(*filtered)) or 0
    rows = (await db.scalars(
        select(Order).options(selectinload(Order.items)).where(*filtered)
        .order_by(Order.created_at.desc(), Order.id.desc()).limit(limit).offset(offset)
    )).all()
    return AdminOrderPage(
        items=[order_list_item(row) for row in rows], total=total,
        limit=limit, offset=offset, status_counts=status_counts,
    )

async def get_order(db: AsyncSession, order_id: int) -> AdminOrder:
    order = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.id == order_id))
    if not order:
        raise AppError(404, "ORDER_NOT_FOUND", "Заказ не найден")
    product_ids = [line.product_id for line in order.items]
    images: dict[int, str] = {}
    if product_ids:
        rows = (await db.execute(select(Product.id, Product.image_url).where(Product.id.in_(product_ids)))).all()
        images = {product_id: image_url for product_id, image_url in rows}
    history_rows = (await db.scalars(
        select(OrderStatusHistory).where(OrderStatusHistory.order_id == order_id)
        .order_by(OrderStatusHistory.created_at.asc(), OrderStatusHistory.id.asc())
    )).all()
    return AdminOrder(
        id=order.id, order_number=order.order_number,
        customer_name=order.customer_name, customer_phone=order.customer_phone,
        delivery_address=order.delivery_address, comment=order.comment,
        total_amount=order.total_amount, status=order.status, status_label=STATUS_LABELS[order.status],
        created_at=order.created_at, updated_at=order.updated_at,
        items=[AdminOrderItem(
            product_id=line.product_id, product_title=line.product_title,
            price_at_purchase=line.price_at_purchase, quantity=line.quantity,
            line_total=line.price_at_purchase * line.quantity,
            image_url=images.get(line.product_id),
        ) for line in order.items],
        status_history=[AdminStatusHistory(
            from_status=row.from_status, to_status=row.to_status, created_at=row.created_at
        ) for row in history_rows],
        allowed_transitions=list(ALLOWED_TRANSITIONS[order.status]),
    )

async def update_order_status(db: AsyncSession, order_id: int, status: str) -> tuple[AdminOrder, str]:
    order = await db.scalar(select(Order).options(selectinload(Order.items)).where(Order.id == order_id))
    if not order:
        raise AppError(404, "ORDER_NOT_FOUND", "Заказ не найден")
    allowed = ALLOWED_TRANSITIONS[order.status]
    if status not in allowed:
        raise AppError(409, "INVALID_STATUS_TRANSITION", "Переход в этот статус невозможен")
    previous = order.status
    now = utcnow()
    if status == "cancelled":
        from sqlalchemy import case, update
        for item in order.items:
            await db.execute(update(Product).where(Product.id == item.product_id).values(
                stock=Product.stock + item.quantity,
                sales_count=case((Product.sales_count >= item.quantity, Product.sales_count - item.quantity), else_=0),
            ))
    order.status = status
    order.updated_at = now
    db.add(OrderStatusHistory(order_id=order.id, from_status=previous, to_status=status, created_at=now))
    await db.commit()
    invalidate_admin_stats()
    return await get_order(db, order_id), previous

async def stats(db: AsyncSession, days: int) -> AdminStats:
    now_mono = time.monotonic()
    bind = db.get_bind()
    cache_key = (str(bind.url), days)
    cached = _stats_cache.get(cache_key)
    if cached and cached[0] > now_mono:
        return cached[1]
    now = datetime.now(timezone.utc)
    first_day = now.date() - timedelta(days=days - 1)
    start = datetime.combine(first_day, time_type.min, timezone.utc)
    end = datetime.combine(now.date() + timedelta(days=1), time_type.min, timezone.utc)
    orders = (await db.scalars(
        select(Order).options(selectinload(Order.items))
        .where(Order.created_at >= start, Order.created_at < end)
    )).all()
    by_status = {value: 0 for value in STATUS_VALUES}
    revenue_by_date: dict[str, dict[str, int]] = {}
    revenue_total = 0
    for day_index in range(days):
        current_date = first_day + timedelta(days=day_index)
        revenue_by_date[current_date.isoformat()] = {"revenue": 0, "orders": 0}
    for order in orders:
        by_status[order.status] += 1
        if order.status != "cancelled":
            revenue_total += order.total_amount
            key = order.created_at.date().isoformat()
            if key in revenue_by_date:
                revenue_by_date[key]["revenue"] += order.total_amount
                revenue_by_date[key]["orders"] += 1
    low_rows = (await db.scalars(
        select(Product).where(Product.is_active.is_(True), Product.stock <= 5)
        .order_by(Product.stock.asc(), Product.id.asc()).limit(10)
    )).all()
    top_rows = (await db.scalars(
        select(Product).where(Product.sales_count > 0)
        .order_by(Product.sales_count.desc(), Product.id.asc()).limit(5)
    )).all()
    recent_rows = (await db.scalars(
        select(Order).options(selectinload(Order.items))
        .order_by(Order.created_at.desc(), Order.id.desc()).limit(5)
    )).all()
    result = AdminStats(
        orders_total=len(orders), orders_by_status=by_status, revenue_total=revenue_total,
        revenue_by_day=[RevenueDay(date=key, revenue=value["revenue"], orders=value["orders"])
            for key, value in revenue_by_date.items()],
        low_stock=[LowStockProduct(id=row.id, title=row.title, stock=row.stock) for row in low_rows],
        top_products=[TopProduct(id=row.id, title=row.title, sales_count=row.sales_count, image_url=row.image_url) for row in top_rows],
        recent_orders=[order_list_item(row) for row in recent_rows],
    )
    _stats_cache[cache_key] = (now_mono + 30, result)
    return result

async def csv_rows(
    db: AsyncSession, *, status: str | None, search: str | None,
    date_from: str | None, date_to: str | None,
) -> list[list[str]]:
    start = _parse_date(date_from, "date_from")
    end = _parse_date(date_to, "date_to")
    if start and end and start > end:
        raise AppError(422, "VALIDATION_ERROR", "Начальная дата позже конечной")
    conditions = _order_conditions(search, start, end)
    if status:
        if status not in STATUS_VALUES:
            raise AppError(422, "VALIDATION_ERROR", "Неизвестный статус заказа")
        conditions.append(Order.status == status)
    orders = (await db.scalars(
        select(Order).options(selectinload(Order.items)).where(*conditions)
        .order_by(Order.created_at.desc(), Order.id.desc()).limit(10_000)
    )).all()
    def safe(value: object) -> str:
        text = "" if value is None else str(value)
        if text.startswith(("=", "+", "-", "@", "\t")):
            return "'" + text
        return text
    rows: list[list[str]] = [["Номер", "Дата", "Клиент", "Телефон", "Адрес", "Комментарий", "Состав", "Сумма", "Статус"]]
    for order in orders:
        composition = ", ".join(f"{line.product_title} × {line.quantity}" for line in order.items)
        created = order.created_at.replace(tzinfo=timezone.utc) if order.created_at.tzinfo is None else order.created_at.astimezone(timezone.utc)
        rows.append([safe(value) for value in (
            order.order_number, created.isoformat().replace("+00:00", "Z"),
            order.customer_name, order.customer_phone, order.delivery_address,
            order.comment, composition, order.total_amount, STATUS_LABELS[order.status],
        )])
    return rows
