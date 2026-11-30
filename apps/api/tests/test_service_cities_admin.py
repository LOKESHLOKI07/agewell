import uuid

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.modules.cities.catalog import resolve_service_city, service_city_slugs

ADMIN_EMAIL = "admin@example.com"
PASSWORD = "password123"


async def login(client: AsyncClient, email: str, password: str = PASSWORD) -> str:
    response = await client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": password},
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


@pytest.mark.asyncio
async def test_super_admin_can_add_city_and_create_city_admin(client):
    super_headers = auth_header(await login(client, ADMIN_EMAIL))

    listed = await client.get("/api/v1/cities", headers=super_headers, params={"include_inactive": True})
    assert listed.status_code == 200, listed.text
    slugs = {item["slug"] for item in listed.json()["items"]}
    assert "mumbai" in slugs
    assert "chandrapur" in slugs

    suffix = uuid.uuid4().hex[:8]
    created = await client.post(
        "/api/v1/cities",
        headers=super_headers,
        json={
            "slug": f"chennai-{suffix}",
            "label": "Chennai",
            "hint": "Adyar & Anna Nagar",
            "tier": "tier1",
            "keywords": ["chennai", "adyar", f"tnagar-{suffix}"],
            "min_lat": 12.9,
            "max_lat": 13.2,
            "min_lng": 80.1,
            "max_lng": 80.3,
            "is_active": True,
        },
    )
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["slug"] == f"chennai-{suffix}"
    assert body["tier"] == "tier1"
    assert "adyar" in body["keywords"]
    assert f"chennai-{suffix}" in service_city_slugs()

    updated = await client.patch(
        f"/api/v1/cities/{body['id']}",
        headers=super_headers,
        json={"tier": "tier2", "label": "Chennai Metro"},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["tier"] == "tier2"
    assert updated.json()["label"] == "Chennai Metro"

    assert resolve_service_city(address=f"Near Adyar, chennai-{suffix}") == f"chennai-{suffix}"

    city_admin = await client.post(
        "/api/v1/users/",
        headers=super_headers,
        json={
            "email": f"chennai-admin-{suffix}@example.com",
            "phone": f"74{suffix}",
            "role": "ADMIN",
            "password": PASSWORD,
            "service_city": f"chennai-{suffix}",
        },
    )
    assert city_admin.status_code == 200, city_admin.text
    assert city_admin.json()["service_city"] == f"chennai-{suffix}"

    city_headers = auth_header(await login(client, city_admin.json()["email"]))
    forbidden = await client.post(
        "/api/v1/cities",
        headers=city_headers,
        json={
            "slug": f"blocked-{suffix}",
            "label": "Blocked",
            "tier": "tier1",
        },
    )
    assert forbidden.status_code == 403
