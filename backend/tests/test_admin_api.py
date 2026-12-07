import io
import uuid
from pathlib import Path
from types import SimpleNamespace

import pytest
from PIL import Image

from app.api.v1 import admin_extended
from app.core import security

@pytest.fixture
def admin_headers(monkeypatch):
    security._admin_failures.clear()
    key = "test-admin-key-for-local-suite"
    monkeypatch.setattr(security, "get_settings", lambda: SimpleNamespace(admin_api_key=key))
    yield {"X-Admin-Key": key}
    security._admin_failures.clear()

@pytest.mark.asyncio
async def test_admin_session_checks_key_and_throttles(client, admin_headers):
    missing = await client.get("/api/v1/admin/session")
    assert missing.status_code == 403
    invalid = await client.get("/api/v1/admin/session", headers={"X-Admin-Key": "wrong"})
    assert invalid.status_code == 403
    valid = await client.get("/api/v1/admin/session", headers=admin_headers)
    assert valid.status_code == 200
    assert valid.json() == {"ok": True}

@pytest.mark.asyncio
async def test_admin_auth_rate_limit_after_five_failures(client, admin_headers):
    headers = {"X-Admin-Key": "incorrect"}
    for _ in range(5):
        response = await client.get("/api/v1/admin/session", headers=headers)
        assert response.status_code == 403
    throttled = await client.get("/api/v1/admin/session", headers=admin_headers)
    assert throttled.status_code == 429
    assert throttled.json()["code"] == "RATE_LIMITED"
    assert int(throttled.headers["Retry-After"]) >= 1

@pytest.mark.asyncio
async def test_product_can_be_hidden_restored_and_read_while_hidden(client, admin_headers):
    hidden = await client.patch(
        "/api/v1/admin/products/1",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert hidden.status_code == 200
    assert hidden.json()["is_active"] is False

    hidden_list = await client.get(
        "/api/v1/admin/products",
        headers=admin_headers,
        params={"is_active": "false", "limit": 100},
    )
    assert hidden_list.status_code == 200
    assert any(item["id"] == 1 for item in hidden_list.json()["items"])

    hidden_detail = await client.get("/api/v1/admin/products/1", headers=admin_headers)
    assert hidden_detail.status_code == 200
    assert hidden_detail.json()["is_active"] is False

    restored = await client.patch(
        "/api/v1/admin/products/1",
        headers=admin_headers,
        json={"is_active": True},
    )
    assert restored.status_code == 200
    assert restored.json()["is_active"] is True

@pytest.mark.asyncio
async def test_order_history_and_server_allowed_transitions(client, admin_headers):
    added = await client.post("/api/v1/cart/items", json={"product_id": 1, "quantity": 1})
    assert added.status_code == 200
    created = await client.post(
        "/api/v1/orders",
        headers={"Idempotency-Key": str(uuid.uuid4())},
        json={
            "customer_name": "Тестовый покупатель",
            "customer_phone": "+7 999 123-45-67",
            "delivery_address": "Москва, улица Тестовая, дом 10",
        },
    )
    assert created.status_code == 201

    listing = await client.get("/api/v1/admin/orders", headers=admin_headers)
    assert listing.status_code == 200
    order_id = listing.json()["items"][0]["id"]

    detail = await client.get(f"/api/v1/admin/orders/{order_id}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["status_history"][0]["from_status"] is None
    assert detail.json()["status_history"][0]["to_status"] == "new"
    assert detail.json()["allowed_transitions"] == ["confirmed", "cancelled"]

    confirmed = await client.patch(
        f"/api/v1/admin/orders/{order_id}/status",
        headers=admin_headers,
        json={"status": "confirmed"},
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["allowed_transitions"] == ["shipped", "cancelled"]

    shipped = await client.patch(
        f"/api/v1/admin/orders/{order_id}/status",
        headers=admin_headers,
        json={"status": "shipped"},
    )
    assert shipped.status_code == 200
    delivered = await client.patch(
        f"/api/v1/admin/orders/{order_id}/status",
        headers=admin_headers,
        json={"status": "delivered"},
    )
    assert delivered.status_code == 200
    assert delivered.json()["allowed_transitions"] == []
    assert len(delivered.json()["status_history"]) == 4

    invalid = await client.patch(
        f"/api/v1/admin/orders/{order_id}/status",
        headers=admin_headers,
        json={"status": "cancelled"},
    )
    assert invalid.status_code == 409
    assert invalid.json()["code"] == "INVALID_STATUS_TRANSITION"

@pytest.mark.asyncio
async def test_csv_export_has_bom_separator_and_formula_protection(client, admin_headers):
    await client.post("/api/v1/cart/items", json={"product_id": 1, "quantity": 1})
    created = await client.post(
        "/api/v1/orders",
        headers={"Idempotency-Key": str(uuid.uuid4())},
        json={
            "customer_name": "=SUM(1,1)",
            "customer_phone": "+79991234567",
            "delivery_address": "+CMD: calc.exe, test address",
        },
    )
    assert created.status_code == 201
    response = await client.get("/api/v1/admin/orders/export.csv", headers=admin_headers)
    assert response.status_code == 200
    assert response.content.startswith(b"\xef\xbb\xbf")
    csv_text = response.content.decode("utf-8-sig")
    assert ";" in csv_text
    assert "'=SUM(1,1)" in csv_text
    assert "'+CMD: calc.exe" in csv_text

@pytest.mark.asyncio
async def test_upload_detects_image_content_and_writes_webp(client, admin_headers, tmp_path, monkeypatch):
    monkeypatch.setattr(admin_extended, "STATIC_DIR", tmp_path)
    source = Image.new("RGB", (1900, 900), color=(20, 40, 60))
    raw = io.BytesIO()
    source.save(raw, format="PNG")

    response = await client.post(
        "/api/v1/admin/uploads",
        headers=admin_headers,
        files={"file": ("client-file-name.png", raw.getvalue(), "image/png")},
    )
    assert response.status_code == 200
    image_url = response.json()["image_url"]
    filename = image_url.rsplit("/", 1)[-1]
    assert filename.endswith(".webp")
    assert filename != "client-file-name.webp"
    output = Image.open(Path(tmp_path) / filename)
    assert output.format == "WEBP"
    assert max(output.size) <= 1600

@pytest.mark.asyncio
async def test_upload_rejects_svg_fake_content_type_and_oversize(client, admin_headers, tmp_path, monkeypatch):
    monkeypatch.setattr(admin_extended, "STATIC_DIR", tmp_path)
    svg = await client.post(
        "/api/v1/admin/uploads",
        headers=admin_headers,
        files={"file": ("image.png", b"<svg xmlns='http://www.w3.org/2000/svg'></svg>", "image/png")},
    )
    assert svg.status_code == 415
    fake = await client.post(
        "/api/v1/admin/uploads",
        headers=admin_headers,
        files={"file": ("fake.png", b"this is not an image", "image/png")},
    )
    assert fake.status_code == 422
    large = await client.post(
        "/api/v1/admin/uploads",
        headers=admin_headers,
        files={"file": ("large.webp", b"x" * (3 * 1024 * 1024 + 1), "image/webp")},
    )
    assert large.status_code == 413


@pytest.mark.asyncio
async def test_stats_exclude_cancelled_orders_and_fill_missing_days(client, admin_headers):
    await client.post("/api/v1/cart/items", json={"product_id": 1, "quantity": 1})
    created = await client.post(
        "/api/v1/orders",
        headers={"Idempotency-Key": str(uuid.uuid4())},
        json={
            "customer_name": "Покупатель статистики",
            "customer_phone": "+7 999 111-22-33",
            "delivery_address": "Москва, улица Статистики, дом 2",
        },
    )
    assert created.status_code == 201
    order_list = await client.get("/api/v1/admin/orders", headers=admin_headers)
    order_id = order_list.json()["items"][0]["id"]
    cancelled = await client.patch(
        f"/api/v1/admin/orders/{order_id}/status",
        headers=admin_headers,
        json={"status": "cancelled"},
    )
    assert cancelled.status_code == 200

    response = await client.get("/api/v1/admin/stats?days=14", headers=admin_headers)
    assert response.status_code == 200
    stats = response.json()
    assert stats["orders_total"] == 1
    assert stats["orders_by_status"]["cancelled"] == 1
    assert stats["revenue_total"] == 0
    assert len(stats["revenue_by_day"]) == 14
    assert all(day["revenue"] == 0 and day["orders"] == 0 for day in stats["revenue_by_day"])
    assert len(stats["top_products"]) > 0
    assert stats["top_products"][0]["id"] == 1

@pytest.mark.asyncio
async def test_order_filter_counts_ignore_selected_status(client, admin_headers):
    await client.post("/api/v1/cart/items", json={"product_id": 1, "quantity": 1})
    created = await client.post(
        "/api/v1/orders",
        headers={"Idempotency-Key": str(uuid.uuid4())},
        json={
            "customer_name": "Поиск по телефону",
            "customer_phone": "+7 999 222-33-44",
            "delivery_address": "Москва, улица Поиска, дом 3",
        },
    )
    assert created.status_code == 201
    order_id = (await client.get("/api/v1/admin/orders", headers=admin_headers)).json()["items"][0]["id"]
    await client.patch(
        f"/api/v1/admin/orders/{order_id}/status",
        headers=admin_headers,
        json={"status": "confirmed"},
    )
    response = await client.get(
        "/api/v1/admin/orders",
        headers=admin_headers,
        params={"status": "confirmed", "search": "9992223344"},
    )
    assert response.status_code == 200
    result = response.json()
    assert result["total"] == 1
    assert result["status_counts"]["confirmed"] == 1

@pytest.mark.asyncio
async def test_delete_product_hides_it_without_removing_the_record(client, admin_headers):
    before = await client.get("/api/v1/products", params={"limit": 100})
    assert before.status_code == 200
    assert any(item["id"] == 1 for item in before.json()["items"])

    deleted = await client.delete("/api/v1/admin/products/1", headers=admin_headers)
    assert deleted.status_code == 204

    after = await client.get("/api/v1/products", params={"limit": 100})
    assert after.status_code == 200
    assert after.json()["total"] == before.json()["total"] - 1
    assert all(item["id"] != 1 for item in after.json()["items"])

    retained = await client.get("/api/v1/admin/products/1", headers=admin_headers)
    assert retained.status_code == 200
    assert retained.json()["is_active"] is False


@pytest.mark.parametrize(
    ("extension", "image_format", "content_type"),
    [
        ("gif", "GIF", "image/gif"),
        ("bmp", "BMP", "image/bmp"),
        ("tiff", "TIFF", "image/tiff"),
    ],
)
@pytest.mark.asyncio
async def test_upload_accepts_common_raster_formats(
    client, admin_headers, tmp_path, monkeypatch, extension, image_format, content_type
):
    monkeypatch.setattr(admin_extended, "STATIC_DIR", tmp_path)
    source = Image.new("RGB", (48, 32), color=(40, 80, 120))
    raw = io.BytesIO()
    source.save(raw, format=image_format)

    response = await client.post(
        "/api/v1/admin/uploads",
        headers=admin_headers,
        files={"file": (f"product.{extension}", raw.getvalue(), content_type)},
    )

    assert response.status_code == 200
    filename = response.json()["image_url"].rsplit("/", 1)[-1]
    output = Image.open(Path(tmp_path) / filename)
    assert output.format == "WEBP"
@pytest.mark.asyncio
async def test_stats_rejects_unsupported_period(client, admin_headers):
    response = await client.get(
        "/api/v1/admin/stats?days=10",
        headers=admin_headers,
    )
    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"

