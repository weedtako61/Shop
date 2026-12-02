from datetime import datetime, timezone
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator, model_validator
from urllib.parse import urlsplit

def serialize_utc(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat().replace("+00:00", "Z")

class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

class OutputModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)

class CategoryOut(OutputModel):
    id: int
    name: str
    slug: str
    section: Literal["auto", "sport"]
    products_count: int = 0

class CategoryBrief(OutputModel):
    name: str
    slug: str
    section: Literal["auto", "sport"]

class ProductCard(OutputModel):
    id: int
    title: str
    slug: str
    category: CategoryBrief
    price: int
    old_price: int | None
    discount_percent: int | None
    badge: str | None
    image_url: str
    stock: int
    in_stock: bool

class ProductDetail(ProductCard):
    description: str
    specs: dict[str, str]
    created_at: datetime
    @field_serializer("created_at")
    def serialize_created(self, value: datetime) -> str:
        return serialize_utc(value)

class ProductList(BaseModel):
    items: list[ProductCard]
    total: int
    limit: int
    offset: int

class CartItemInput(InputModel):
    product_id: int = Field(gt=0)
    quantity: int = Field(ge=1, le=99)

class QuantityInput(InputModel):
    quantity: int = Field(le=99)

class CartLine(BaseModel):
    product_id: int
    slug: str
    title: str
    image_url: str
    unit_price: int
    quantity: int
    line_total: int
    stock: int
    available: bool

class CartOut(BaseModel):
    items: list[CartLine]
    total_items: int
    total_price: int
    warnings: list[str]

class OrderCreate(InputModel):
    customer_name: str = Field(min_length=2, max_length=100)
    customer_phone: str = Field(min_length=10, max_length=20)
    delivery_address: str = Field(min_length=10, max_length=500)
    comment: str | None = Field(default=None, max_length=1000)

class OrderLine(BaseModel):
    product_id: int
    product_title: str
    price_at_purchase: int
    quantity: int
    line_total: int

class OrderOut(BaseModel):
    order_number: str
    status: str
    status_label: str
    customer_name: str
    customer_phone: str
    delivery_address: str
    comment: str | None
    items: list[OrderLine]
    total_amount: int
    created_at: datetime
    @field_serializer("created_at")
    def serialize_created(self, value: datetime) -> str:
        return serialize_utc(value)

class PublicOrder(BaseModel):
    order_number: str
    status: str
    status_label: str
    items: list[OrderLine]
    total_amount: int
    created_at: datetime
    @field_serializer("created_at")
    def serialize_created(self, value: datetime) -> str:
        return value.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")

class OrderPage(BaseModel):
    items: list[OrderOut]
    total: int
    limit: int
    offset: int

def validate_image_url(value: str | None) -> str | None:
    if value is None:
        return value
    if value.startswith("/static/") and ".." not in value.split("/") and chr(92) not in value:
        return value
    parsed = urlsplit(value)
    if parsed.scheme == "https" and parsed.netloc and not parsed.username and not parsed.password:
        return value
    raise ValueError("Изображение должно быть путём /static/... или HTTPS-ссылкой")

class ProductCreate(InputModel):
    title: str = Field(min_length=2, max_length=200)
    price: int = Field(gt=0)
    old_price: int | None = None
    stock: int = Field(ge=0, default=10)
    category_id: int
    description: str = Field(min_length=2)
    specs: dict[str, str] = Field(default_factory=dict)
    slug: str | None = Field(default=None, max_length=200)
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
        if len(self.specs) > 30 or any(len(k) > 100 or len(v) > 200 for k, v in self.specs.items()):
            raise ValueError("Характеристики: не более 30 пар, длина значения до 200 символов")
        return self

class ProductPatch(InputModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    price: int | None = Field(default=None, gt=0)
    old_price: int | None = None
    stock: int | None = Field(default=None, ge=0)
    category_id: int | None = None
    description: str | None = None
    specs: dict[str, str] | None = None
    badge: str | None = None
    image_url: str | None = None
    is_active: bool | None = None

    @field_validator("image_url")
    @classmethod
    def validate_image(cls, value):
        return validate_image_url(value)

    @model_validator(mode="after")
    def validate_specs(self):
        if self.specs is not None and (
            len(self.specs) > 30 or any(
                not key.strip() or len(key) > 100 or not value.strip() or len(value) > 200
                for key, value in self.specs.items()
            )
        ):
            raise ValueError("Характеристики: не более 30 пар, обязательные названия и значения до 200 символов")
        return self

class StatusPatch(InputModel):
    status: Literal["confirmed", "shipped", "delivered", "cancelled"]
