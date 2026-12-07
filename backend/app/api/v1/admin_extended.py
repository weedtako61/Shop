import csv
import io
import warnings
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import audit_event
from app.core.errors import AppError
from app.core.rate_limit import limit_request
from app.core.security import require_admin
from app.db.session import get_db
from app.schemas.admin import AdminOrder, AdminOrderPage, AdminProduct, AdminProductCreate, AdminProductList, AdminStats
from app.schemas.api import ProductPatch, StatusPatch
from app.services import admin as admin_service

router = APIRouter(
    prefix="/admin",
    tags=["Администрирование"],
    dependencies=[Depends(require_admin)],
)
STATIC_DIR = Path(__file__).resolve().parents[3] / "static" / "uploads"
MAX_UPLOAD_BYTES = 3 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000

async def admin_limit(request: Request) -> None:
    await limit_request(request, "admin", 30)

def _audit(request: Request, action: str, entity: str, entity_id: int | str, changes=None) -> None:
    audit_event(
        action=action,
        entity=entity,
        entity_id=entity_id,
        request_id=getattr(request.state, "request_id", None),
        ip=request.client.host if request.client else None,
        changes=changes,
    )

@router.get("/session", dependencies=[Depends(admin_limit)])
async def get_admin_session():
    return {"ok": True}

@router.get("/stats", response_model=AdminStats, dependencies=[Depends(admin_limit)])
async def get_admin_stats(
    days: int = Query(default=7, ge=1, le=30),
    db: AsyncSession = Depends(get_db),
):
    if days not in {7, 14, 30}:
        raise AppError(422, "VALIDATION_ERROR", "Период должен составлять 7, 14 или 30 дней")
    return await admin_service.stats(db, days)

@router.get("/products", response_model=AdminProductList, dependencies=[Depends(admin_limit)])
async def get_admin_products(
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    category: str | None = Query(default=None, max_length=100),
    is_active: bool | None = None,
    search: str | None = Query(default=None, max_length=100),
    sort: Literal["new", "title", "price_asc", "price_desc", "stock_asc", "sales_desc"] = "new",
    db: AsyncSession = Depends(get_db),
):
    return await admin_service.list_products(
        db, category=category, is_active=is_active, search=search,
        sort=sort, limit=limit, offset=offset,
    )

@router.get("/products/{product_id}", response_model=AdminProduct, dependencies=[Depends(admin_limit)])
async def get_admin_product(product_id: int, db: AsyncSession = Depends(get_db)):
    return await admin_service.get_product(db, product_id)

@router.post("/products", response_model=AdminProduct, status_code=201, dependencies=[Depends(admin_limit)])
async def post_admin_product(
    payload: AdminProductCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    product = await admin_service.create_product(db, payload)
    _audit(request, "product_created", "product", product.id, {
        "price": {"old": None, "new": product.price},
        "stock": {"old": None, "new": product.stock},
        "is_active": {"old": None, "new": product.is_active},
    })
    return product

@router.patch("/products/{product_id}", response_model=AdminProduct, dependencies=[Depends(admin_limit)])
async def patch_admin_product(
    product_id: int,
    payload: ProductPatch,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    product, changes = await admin_service.patch_product(db, product_id, payload)
    action = "product_updated"
    if changes.get("is_active"):
        action = "product_restored" if changes["is_active"]["new"] else "product_hidden"
    _audit(request, action, "product", product_id, changes)
    return product

@router.delete("/products/{product_id}", status_code=204, dependencies=[Depends(admin_limit)])
async def delete_admin_product(
    product_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    changes = await admin_service.set_product_active(db, product_id, False)
    if changes["old"] != changes["new"]:
        _audit(request, "product_hidden", "product", product_id, {"is_active": changes})
    return Response(status_code=204)

@router.get("/orders/export.csv", dependencies=[Depends(admin_limit)])
async def export_admin_orders(
    status: str | None = None,
    search: str | None = Query(default=None, max_length=100),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    rows = await admin_service.csv_rows(
        db, status=status, search=search, date_from=date_from, date_to=date_to,
    )

    def stream_rows():
        yield "\ufeff"
        buffer = io.StringIO()
        writer = csv.writer(buffer, delimiter=";", lineterminator="\r\n")
        for row in rows:
            writer.writerow(row)
            yield buffer.getvalue()
            buffer.seek(0)
            buffer.truncate(0)

    return StreamingResponse(
        stream_rows(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="autofit-orders.csv"'},
    )

@router.get("/orders", response_model=AdminOrderPage, dependencies=[Depends(admin_limit)])
async def get_admin_orders(
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    status: str | None = None,
    search: str | None = Query(default=None, max_length=100),
    date_from: str | None = None,
    date_to: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    return await admin_service.list_orders(
        db, status=status, search=search, date_from=date_from, date_to=date_to,
        limit=limit, offset=offset,
    )

@router.get("/orders/{order_id}", response_model=AdminOrder, dependencies=[Depends(admin_limit)])
async def get_admin_order(order_id: int, db: AsyncSession = Depends(get_db)):
    return await admin_service.get_order(db, order_id)

@router.patch("/orders/{order_id}/status", response_model=AdminOrder, dependencies=[Depends(admin_limit)])
async def patch_admin_order_status(
    order_id: int,
    payload: StatusPatch,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    order, previous = await admin_service.update_order_status(db, order_id, payload.status)
    _audit(request, "order_status_changed", "order", order_id, {
        "status": {"old": previous, "new": payload.status},
    })
    return order

@router.post("/uploads", dependencies=[Depends(admin_limit)])
async def upload_admin_image(
    request: Request,
    file: UploadFile = File(...),
):
    content = bytearray()
    while True:
        chunk = await file.read(64 * 1024)
        if not chunk:
            break
        content.extend(chunk)
        if len(content) > MAX_UPLOAD_BYTES:
            raise AppError(413, "FILE_TOO_LARGE", "Файл должен быть не больше 3 МБ")

    raw = bytes(content)
    if not raw:
        raise AppError(422, "INVALID_IMAGE", "Файл не является корректным изображением")
    lowered = raw.lower()
    head = raw.lstrip()[:512].lower()
    if b"<svg" in lowered or b"<!doctype svg" in lowered or (head.startswith(b"<?xml") and b"<svg" in lowered):
        raise AppError(415, "UNSUPPORTED_MEDIA_TYPE", "Поддерживаются только JPEG, PNG и WebP")

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            probe = Image.open(io.BytesIO(raw))
            image_format = probe.format
            width, height = probe.size
            if image_format not in {"JPEG", "PNG", "WEBP", "GIF", "BMP", "TIFF"}:
                raise AppError(415, "UNSUPPORTED_MEDIA_TYPE", "Поддерживаются JPEG, PNG, WebP, GIF, BMP и TIFF")
            if width <= 0 or height <= 0 or width * height > MAX_IMAGE_PIXELS:
                raise AppError(422, "INVALID_IMAGE", "Изображение превышает допустимый размер")
            probe.verify()
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            image = Image.open(io.BytesIO(raw))
            image.load()
            image = ImageOps.exif_transpose(image)
            image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            if image.mode in {"RGBA", "LA"}:
                image = image.convert("RGBA")
            else:
                image = image.convert("RGB")
            output = io.BytesIO()
            image.save(output, format="WEBP", quality=85, method=6)
            output.seek(0)
    except AppError:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, Image.DecompressionBombWarning, ValueError):
        raise AppError(422, "INVALID_IMAGE", "Файл не является корректным изображением")

    STATIC_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid4().hex}.webp"
    (STATIC_DIR / filename).write_bytes(output.getvalue())
    image_url = f"/static/uploads/{filename}"
    _audit(request, "image_uploaded", "upload", filename, {"image_url": {"old": None, "new": image_url}})
    return {"image_url": image_url}
