"""Service cities for admin scoping.

Tier is a pricing property of the city. Admins are scoped by city.
Super staff (ADMIN/OPERATIONS with no city) see every city.

The in-memory registry starts with Mumbai/Chandrapur defaults and is
refreshed from the `service_cities` table on startup and after admin edits.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.sql import ColumnElement

from app.modules.cities.defaults import CITY_CHANDRAPUR, CITY_MUMBAI, DEFAULT_SERVICE_CITIES

_NOT_FOUND_SENIOR = "Senior not found"
_NOT_FOUND_USER = "User not found"
_SHORT_KEYWORD = re.compile(r"(^|[^a-z0-9])wani([^a-z0-9]|$)")


@dataclass(frozen=True)
class CityDefinition:
    slug: str
    label: str
    hint: str = ""
    tier: str = "tier1"
    keywords: tuple[str, ...] = ()
    min_lat: float | None = None
    max_lat: float | None = None
    min_lng: float | None = None
    max_lng: float | None = None
    sort_order: int = 0
    is_active: bool = True


def _from_default(row: dict) -> CityDefinition:
    return CityDefinition(
        slug=row["slug"],
        label=row["label"],
        hint=row.get("hint") or "",
        tier=row.get("tier") or "tier1",
        keywords=tuple(row.get("keywords") or ()),
        min_lat=row.get("min_lat"),
        max_lat=row.get("max_lat"),
        min_lng=row.get("min_lng"),
        max_lng=row.get("max_lng"),
        sort_order=int(row.get("sort_order") or 0),
        is_active=bool(row.get("is_active", True)),
    )


_REGISTRY: dict[str, CityDefinition] = {
    item["slug"]: _from_default(item) for item in DEFAULT_SERVICE_CITIES
}

# Back-compat aliases used across the codebase / tests.
SERVICE_CITIES = frozenset({CITY_MUMBAI, CITY_CHANDRAPUR})
CITY_LABELS = {CITY_MUMBAI: "Mumbai", CITY_CHANDRAPUR: "Chandrapur"}
CITY_TIER = {CITY_MUMBAI: "tier1", CITY_CHANDRAPUR: "tier2"}


def list_city_definitions(*, active_only: bool = True) -> list[CityDefinition]:
    rows = list(_REGISTRY.values())
    if active_only:
        rows = [row for row in rows if row.is_active]
    return sorted(rows, key=lambda row: (row.sort_order, row.label.lower()))


def get_city_definition(slug: str | None) -> CityDefinition | None:
    if not slug:
        return None
    return _REGISTRY.get(str(slug).strip().lower())


def service_city_slugs(*, active_only: bool = True) -> frozenset[str]:
    return frozenset(city.slug for city in list_city_definitions(active_only=active_only))


def _active_city_labels() -> str:
    return " or ".join(item.label for item in list_city_definitions(active_only=True)) or "a configured city"


def _sync_compat_aliases() -> None:
    global SERVICE_CITIES, CITY_LABELS, CITY_TIER
    active = list_city_definitions(active_only=True)
    all_rows = list_city_definitions(active_only=False)
    SERVICE_CITIES = frozenset(city.slug for city in active)
    CITY_LABELS = {city.slug: city.label for city in all_rows}
    CITY_TIER = {city.slug: city.tier for city in all_rows}


def replace_city_registry(cities: list[CityDefinition]) -> None:
    """Replace the in-memory city map (call after DB load / admin CRUD)."""
    global _REGISTRY
    if not cities:
        _REGISTRY = {item["slug"]: _from_default(item) for item in DEFAULT_SERVICE_CITIES}
    else:
        _REGISTRY = {city.slug: city for city in cities}
    _sync_compat_aliases()


_sync_compat_aliases()


def normalize_city(value: Optional[str], *, required: bool = False) -> Optional[str]:
    if value is None:
        city = None
    else:
        city = value.strip().lower() or None
    allowed = service_city_slugs(active_only=True)
    if city is not None and city not in _REGISTRY:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"City must be {_active_city_labels()}.",
        )
    if city is not None and city not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="That city is inactive. Choose an active service city.",
        )
    if required and city is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Choose {_active_city_labels()} for this admin.",
        )
    return city


def staff_city(user) -> Optional[str]:
    """None means super staff (all cities). Non-staff city is still returned."""
    city = getattr(user, "service_city", None)
    if not city:
        return None
    return str(city).strip().lower() or None


def is_super_staff(user) -> bool:
    from app.modules.users.models import RoleEnum

    return user.role in (RoleEnum.ADMIN, RoleEnum.OPERATIONS) and not staff_city(user)


def _in_bounds(lat: float, lng: float, city: CityDefinition) -> bool:
    if None in (city.min_lat, city.max_lat, city.min_lng, city.max_lng):
        return False
    return (
        city.min_lat <= lat <= city.max_lat
        and city.min_lng <= lng <= city.max_lng
    )


def _keyword_hit(normalized: str, keyword: str) -> bool:
    if keyword == "wani":
        return bool(_SHORT_KEYWORD.search(normalized))
    return keyword in normalized


def _city_from_text(text: str | None) -> Optional[str]:
    normalized = (text or "").strip().lower()
    if not normalized:
        return None
    matches: list[str] = []
    for city in list_city_definitions(active_only=True):
        if any(_keyword_hit(normalized, keyword) for keyword in city.keywords):
            matches.append(city.slug)
        elif city.slug in normalized:
            matches.append(city.slug)
    if not matches:
        return None
    # Prefer the first match by sort order (already sorted).
    return matches[0]


def resolve_service_city(
    *,
    address: str | None = None,
    location_query: str | None = None,
    location_lat: float | None = None,
    location_lng: float | None = None,
) -> Optional[str]:
    if location_lat is not None and location_lng is not None:
        lat = float(location_lat)
        lng = float(location_lng)
        for city in list_city_definitions(active_only=True):
            if _in_bounds(lat, lng, city):
                return city.slug
    from_query = _city_from_text(location_query)
    if from_query:
        return from_query
    return _city_from_text(address)


def ensure_staff_city_for_senior(actor, senior) -> None:
    city = staff_city(actor)
    if not city:
        return
    if senior is None or getattr(senior, "service_city", None) != city:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND_SENIOR)


def ensure_staff_can_see_user(actor, target) -> None:
    city = staff_city(actor)
    if not city or target is None:
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND_USER)
        return
    if getattr(target, "id", None) == getattr(actor, "id", None):
        return
    if getattr(target, "service_city", None) != city:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND_USER)


def seniors_in_city_select(city: str):
    from app.modules.seniors.models import Senior

    return select(Senior.id).where(Senior.service_city == city)


def apply_city_fk(stmt, count_stmt, fk_column: ColumnElement, city: Optional[str]):
    if not city:
        return stmt, count_stmt
    ids = seniors_in_city_select(city)
    return stmt.where(fk_column.in_(ids)), count_stmt.where(fk_column.in_(ids))


def refresh_compat_aliases() -> None:
    _sync_compat_aliases()
