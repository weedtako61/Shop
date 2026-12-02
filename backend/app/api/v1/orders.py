import uuid
from fastapi import APIRouter, Depends, Header, Query, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.errors import AppError
from app.core.rate_limit import limit_request
from app.core.security import require_session, normalize_phone
from app.db.session import get_db
from app.schemas.api import OrderCreate, OrderOut, PublicOrder
from app.services.transaction_ops import create_order
from app.services.store import track_order

router = APIRouter(prefix="/orders", tags=["Заказы"])

@router.post("", response_model=OrderOut, status_code=201)
async def post_order(
    payload: OrderCreate, request: Request, response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    session_id: str = Depends(require_session), db: AsyncSession = Depends(get_db),
):
    await limit_request(request, "orders-create", 5)
    try:
        parsed = uuid.UUID(idempotency_key or "")
    except ValueError:
        raise AppError(400, "VALIDATION_ERROR", "Требуется корректный Idempotency-Key")
    phone = normalize_phone(payload.customer_phone)
    result, created = await create_order(db, session_id, str(parsed), payload, phone)
    if not created:
        response.status_code = 200
    return result

@router.get("/{order_number}", response_model=PublicOrder)
async def get_order(order_number: str, request: Request, phone_last4: str = Query(min_length=4, max_length=4), db: AsyncSession = Depends(get_db)):
    await limit_request(request, "orders-track", 10)
    return await track_order(db, order_number, phone_last4)
