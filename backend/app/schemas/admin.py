from datetime import datetime, timezone
from typing import Literal
from pydantic import BaseModel, ConfigDict, field_serializer

def _utc(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")

class AdminOutput(BaseModel):
    model_config = ConfigDict(from_attributes=True)

class AdminCategory(AdminOutput):
    id: int
    name: str
    slug: str
    section: Literal["auto", "sport"]

class AdminProduct(AdminOutput):
    id: int
    title: str
    slug: str
    description: str
    price: int
    old_price: int | None
    discount_percent: int | None
    badge: str | None
    image_url: str
    stock: int
    specs: dict[str, str]
    is_active: bool
    sales_count: int
    category: AdminCategory
    created_at: datetime
    updated_at: datetime

    @field_serializer("created_at", "updated_at")
    def serialize_dates(self, value: datetime) -> str:
        return _utc(value)

class AdminProductList(BaseModel):
    items: list[AdminProduct]
    total: int
    limit: int
    offset: int

class AdminOrderListItem(AdminOutput):
    id: int
    order_number: str
    customer_name: str
    customer_phone: str
    total_amount: int
    status: Literal["new", "confirmed", "shipped", "delivered", "cancelled"]
    status_label: str
    items_count: int
    created_at: datetime

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        return _utc(value)

class AdminOrderPage(BaseModel):
    items: list[AdminOrderListItem]
    total: int
    limit: int
    offset: int
    status_counts: dict[str, int]

class AdminOrderItem(BaseModel):
    product_id: int
    product_title: str
    price_at_purchase: int
    quantity: int
    line_total: int
    image_url: str | None

class AdminStatusHistory(BaseModel):
    from_status: str | None
    to_status: str
    created_at: datetime

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        return _utc(value)

class AdminOrder(BaseModel):
    id: int
    order_number: str
    customer_name: str
    customer_phone: str
    delivery_address: str
    comment: str | None
    total_amount: int
    status: str
    status_label: str
    created_at: datetime
    updated_at: datetime
    items: list[AdminOrderItem]
    status_history: list[AdminStatusHistory]
    allowed_transitions: list[str]

    @field_serializer("created_at", "updated_at")
    def serialize_dates(self, value: datetime) -> str:
        return _utc(value)

class RevenueDay(BaseModel):
    date: str
    revenue: int
    orders: int

class LowStockProduct(BaseModel):
    id: int
    title: str
    stock: int

class TopProduct(BaseModel):
    id: int
    title: str
    sales_count: int
    image_url: str

class AdminStats(BaseModel):
    orders_total: int
    orders_by_status: dict[str, int]
    revenue_total: int
    revenue_by_day: list[RevenueDay]
    low_stock: list[LowStockProduct]
    top_products: list[TopProduct]
    recent_orders: list[AdminOrderListItem]

class AdminProductFilters(BaseModel):
    category: str | None = None
    is_active: bool | None = None
    search: str | None = None
    sort: Literal["new", "title", "price_asc", "price_desc", "stock_asc", "sales_desc"] = "new"

class AdminOrderFilters(BaseModel):
    status: str | None = None
    search: str | None = None
    date_from: str | None = None
    date_to: str | None = None
