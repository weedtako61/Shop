import uuid
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models import Category, Product
from app.seed import CATEGORIES, PRODUCTS
from app.services.store import make_search_text

@pytest.fixture
async def client(tmp_path):
    db_path = tmp_path / "test.db"
    test_engine = create_async_engine(f"sqlite+aiosqlite:///{db_path}")
    factory = async_sessionmaker(test_engine, expire_on_commit=False)
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async def override_db():
        async with factory() as session:
            yield session
    app = create_app()
    app.dependency_overrides[get_db] = override_db
    async with factory() as session:
        async with session.begin():
            rows = [Category(name=n, slug=s, section=sec) for n,s,sec in CATEGORIES]
            session.add_all(rows)
            await session.flush()
            ids = {row.slug: row.id for row in rows}
            for item in PRODUCTS:
                product = Product(title=item["title"], slug=item["slug"], price=item["price"], old_price=item["old_price"], badge=item["badge"], stock=item["stock"], sales_count=item["sales_count"], category_id=ids[item["category"]], description=item["description"], specs=item["specs"], image_url=f"/static/products/{item['slug']}.svg")
                product.search_text = make_search_text(product, next(name for name, slug, section in CATEGORIES if slug == item["category"]))
                session.add(product)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as test_client:
        test_client.headers["X-Session-ID"] = str(uuid.uuid4())
        yield test_client
    app.dependency_overrides.clear()
    await test_engine.dispose()
