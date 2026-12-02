from datetime import datetime, timezone
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator, model_validator
from app.schemas.api import validate_image_url

def _utc(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")

class AdminProductCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    price: int = Field(gt=0)
    old_price: int | None = None
    stock: int = Field(ge=0, default=10)
    category_id: int
    description: str = Field(min_length=2)
    specs: dict[str, str] = Field(default_factory=dict)
    badge: str | None = Field(default=None, max_length=50)
    image_url: str | None = Field(default=None, max_length=500)
    is_active: bool = True

    @field_validator("image_url")
    @classmethod
    def validate_image(cls, value):
        return validate_image_url(value)

    @model_validator(mode="after")
    def validate_prices_specs(self):
        if self.old_price is not None and self.old_price <= self.price:
            raise ValueError("Старая цена должна быть выше текущей")
        if len(self.specs) > 30 or any(
            not key.strip() or len(key) > 100 or not value.strip() or len(value) > 200
            for key, value in self.specs.items()
        ):
            raise ValueError("Характеристики: не более 30 пар, обязательные названия и значения до 200 символов")
        return self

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
