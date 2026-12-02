from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.config import get_settings
from app.core.rate_limit import limit_request
from fastapi import Request
from app.core.errors import AppError
from app.db.session import get_db
from app.core.security import require_session
from app.schemas.api import CartOut, CartItemInput, QuantityInput
from app.services.store import cart_result, add_cart_item, patch_cart_item, delete_cart_item, clear_cart

router = APIRouter(prefix="/cart", tags=["Корзина"])

async def cart_limit(request: Request):
    await limit_request(request, "cart", 60)

@router.get("", response_model=CartOut, dependencies=[Depends(cart_limit)])
async def get_cart(session_id: str = Depends(require_session), db: AsyncSession = Depends(get_db)):
    return await cart_result(db, session_id)

@router.post("/items", response_model=CartOut, dependencies=[Depends(cart_limit)])
async def post_cart_item(payload: CartItemInput, session_id: str = Depends(require_session), db: AsyncSession = Depends(get_db)):
    return await add_cart_item(db, session_id, payload.product_id, payload.quantity, get_settings().max_cart_item_qty)

@router.patch("/items/{product_id}", response_model=CartOut, dependencies=[Depends(cart_limit)])
async def update_cart_item(product_id: int, payload: QuantityInput, session_id: str = Depends(require_session), db: AsyncSession = Depends(get_db)):
    return await patch_cart_item(db, session_id, product_id, payload.quantity)

@router.delete("/items/{product_id}", response_model=CartOut, dependencies=[Depends(cart_limit)])
async def remove_cart_item(product_id: int, session_id: str = Depends(require_session), db: AsyncSession = Depends(get_db)):
    return await delete_cart_item(db, session_id, product_id)

@router.delete("", response_model=CartOut, dependencies=[Depends(cart_limit)])
async def remove_cart(session_id: str = Depends(require_session), db: AsyncSession = Depends(get_db)):
    return await clear_cart(db, session_id)
