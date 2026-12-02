import re
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models import Product

TRANSLIT = dict(zip("абвгдежзийклмнопрстуфхцчшщъыьэюя", ["a","b","v","g","d","e","zh","z","i","y","k","l","m","n","o","p","r","s","t","u","f","h","ts","ch","sh","shch","","y","","e","yu","ya"]))

def slugify(value: str) -> str:
    value = value.casefold().replace("ё", "е")
    value = "".join(TRANSLIT.get(ch, ch) for ch in value)
    return re.sub(r"[^a-z0-9]+", "-", value).strip("-")[:190] or "product"

async def unique_slug(db: AsyncSession, value: str) -> str:
    base = slugify(value)
    candidate = base
    suffix = 2
    while await db.scalar(select(Product.id).where(Product.slug == candidate)):
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate
