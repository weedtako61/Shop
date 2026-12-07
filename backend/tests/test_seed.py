import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

import app.seed as seed_module
from app.db.base import Base
from app.models import Product


@pytest.mark.asyncio
async def test_seed_does_not_recreate_products_after_catalog_is_emptied(tmp_path, monkeypatch):
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'seed.db'}")
    factory = async_sessionmaker(engine, expire_on_commit=False)

    try:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)

        monkeypatch.setattr(seed_module, "SessionLocal", factory)

        # First startup initializes a fresh database with the demo catalog.
        await seed_module.seed_database()
        async with factory() as session:
            initial_count = await session.scalar(select(func.count(Product.id)))
            assert initial_count == len(seed_module.PRODUCTS)

            # Simulate an administrator permanently deleting the entire catalog.
            await session.execute(delete(Product))
            await session.commit()

        # A subsequent restart must preserve the intentional empty catalog.
        await seed_module.seed_database()
        async with factory() as session:
            remaining_count = await session.scalar(select(func.count(Product.id)))
            assert remaining_count == 0
    finally:
        await engine.dispose()
