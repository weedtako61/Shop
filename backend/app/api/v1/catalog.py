from typing import Literal
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.session import get_db
from app.schemas.api import CategoryOut, ProductList, ProductDetail
from app.services.store import categories_list, products_list, product_detail

router = APIRouter(tags=["Каталог"])

@router.get("/categories", response_model=list[CategoryOut])
async def get_categories(response: Response, db: AsyncSession = Depends(get_db)):
    response.headers["Cache-Control"] = "public, max-age=30"
    return await categories_list(db)

@router.get("/products", response_model=ProductList)
async def get_products(
    response: Response,
    section: Literal["auto", "sport"] | None = None,
    category: str | None = Query(default=None, max_length=100),
    search: str | None = Query(default=None, max_length=100),
    ids: str | None = Query(default=None, max_length=500),
    sort: Literal["popular", "price_asc", "price_desc", "new"] = "popular",
    limit: int = Query(default=12, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    parsed_ids = None
    if ids:
        try:
            parsed_ids = [int(value) for value in ids.split(",") if value]
            if len(parsed_ids) > 50 or any(value <= 0 for value in parsed_ids):
                raise ValueError
        except ValueError:
            from app.core.errors import AppError
            raise AppError(422, "VALIDATION_ERROR", "Параметр ids должен содержать до 50 положительных идентификаторов")
    response.headers["Cache-Control"] = "public, max-age=30"
    return await products_list(db, section=section, category=category, search=search, ids=parsed_ids, sort=sort, limit=limit, offset=offset)

@router.get("/products/{slug}", response_model=ProductDetail)
async def get_product(slug: str, response: Response, db: AsyncSession = Depends(get_db)):
    response.headers["Cache-Control"] = "public, max-age=30"
    return await product_detail(db, slug)
