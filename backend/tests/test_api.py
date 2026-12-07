import uuid

import pytest

from app.core.errors import AppError
from app.core.security import normalize_phone


@pytest.mark.asyncio
async def test_catalog_search_and_filters(client):
    lower = await client.get("/api/v1/products", params={"search": "держатель"})
    upper = await client.get("/api/v1/products", params={"search": "ДЕРЖАТЕЛЬ"})
    assert lower.status_code == 200
    assert [item["id"] for item in lower.json()["items"]] == [
        item["id"] for item in upper.json()["items"]
    ]
    assert len(lower.json()["items"]) == 2

    wildcard = await client.get("/api/v1/products", params={"search": "%_"})
    unknown_category = await client.get(
        "/api/v1/products", params={"category": "unknown"}
    )
    assert wildcard.json()["total"] == 0
    assert unknown_category.json()["total"] == 0


@pytest.mark.asyncio
async def test_cart_and_session_validation(client):
    assert (await client.get("/api/v1/cart")).status_code == 200
    response = await client.post(
        "/api/v1/cart/items", json={"product_id": 1, "quantity": 2}
    )
    assert response.status_code == 200
    assert response.json()["total_items"] == 2

    removed = await client.patch(
        "/api/v1/cart/items/1", json={"quantity": 0}
    )
    assert removed.json()["total_items"] == 0

    headers = {"X-Session-ID": "invalid"}
    response = await client.get("/api/v1/cart", headers=headers)
    assert response.json()["code"] == "SESSION_REQUIRED"


@pytest.mark.asyncio
async def test_order_flow_and_tracking(client):
    await client.post("/api/v1/cart/items", json={"product_id": 1, "quantity": 1})
    response = await client.post(
        "/api/v1/orders",
        headers={"Idempotency-Key": str(uuid.uuid4())},
        json={
            "customer_name": "Иван Иванов",
            "customer_phone": "+7 999 123-45-67",
            "delivery_address": "Москва, улица Тестовая, дом 1",
        },
    )
    assert response.status_code == 201
    order = response.json()
    assert order["order_number"].startswith("AF-")

    tracking = await client.get(
        f"/api/v1/orders/{order['order_number']}",
        params={"phone_last4": "4567"},
    )
    assert tracking.status_code == 200
    assert "delivery_address" not in tracking.json()

    denied = await client.get(
        f"/api/v1/orders/{order['order_number']}",
        params={"phone_last4": "0000"},
    )
    assert denied.status_code == 404


def test_normalize_phone_accepts_spaced_and_compact_numbers():
    assert normalize_phone("+7 999 123-45-67") == "+79991234567"
    assert normalize_phone("79991234567") == "79991234567"


def test_normalize_phone_rejects_invalid_numbers():
    with pytest.raises(AppError):
        normalize_phone("not-a-phone")
