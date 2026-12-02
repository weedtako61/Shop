from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.rate_limit import limit_request
from app.core.security import require_admin
from app.db.session import get_db
from app.schemas.api import ProductCreate, ProductPatch, ProductCard, ProductList, StatusPatch, OrderOut, OrderPage
from app.services.store import admin_products_list, admin_create_product, admin_patch_product, admin_soft_delete, admin_orders_list
from app.services.transaction_ops import admin_change_status

router = APIRouter(prefix="/admin", tags=["Администрирование"], dependencies=[Depends(require_admin)])

async def admin_limit(request: Request):
    await limit_request(request, "admin", 30)

@router.get("/products", response_model=ProductList, dependencies=[Depends(admin_limit)])
async def get_admin_products(
    limit: int = Query(default=12, ge=1, le=100), offset: int = Query(default=0, ge=0),
    is_active: bool | None = None, category: str | None = None, search: str | None = Query(default=None, max_length=100),
    db: AsyncSession = Depends(get_db),
):
    return await admin_products_list(db, limit, offset, is_active, category, search)

@router.post("/products", response_model=ProductCard, status_code=201, dependencies=[Depends(admin_limit)])
async def post_admin_product(payload: ProductCreate, db: AsyncSession = Depends(get_db)):
    return await admin_create_product(db, payload)

@router.patch("/products/{product_id}", response_model=ProductCard, dependencies=[Depends(admin_limit)])
async def patch_admin_product(product_id: int, payload: ProductPatch, db: AsyncSession = Depends(get_db)):
    return await admin_patch_product(db, product_id, payload)

@router.delete("/products/{product_id}", status_code=204, dependencies=[Depends(admin_limit)])
async def delete_admin_product(product_id: int, db: AsyncSession = Depends(get_db)):
    await admin_soft_delete(db, product_id)

@router.get("/orders", response_model=OrderPage, dependencies=[Depends(admin_limit)])
async def get_admin_orders(
    limit: int = Query(default=12, ge=1, le=100), offset: int = Query(default=0, ge=0),
    status: str | None = None, search: str | None = Query(default=None, max_length=100),
    db: AsyncSession = Depends(get_db),
):
    return await admin_orders_list(db, limit, offset, status, search)

@router.patch("/orders/{order_id}/status", response_model=OrderOut, dependencies=[Depends(admin_limit)])
async def patch_order_status(order_id: int, payload: StatusPatch, db: AsyncSession = Depends(get_db)):
    return await admin_change_status(db, order_id, payload.status)
