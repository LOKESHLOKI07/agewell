import re
import uuid
from uuid import UUID

from fastapi import HTTPException, status

from app.modules.cities.catalog import CityDefinition, replace_city_registry
from app.modules.cities.defaults import DEFAULT_SERVICE_CITIES
from app.modules.cities.models import ServiceCityRow
from app.modules.cities.repository import CityRepository, keywords_from_row, keywords_to_json
from app.modules.cities.schemas import ServiceCityCreate, ServiceCityResponse, ServiceCityUpdate

_SLUG_RE = re.compile(r"^[a-z][a-z0-9_-]{1,63}$")


def to_city_response(row: ServiceCityRow) -> ServiceCityResponse:
    return ServiceCityResponse(
        id=row.id,
        slug=row.slug,
        label=row.label,
        hint=row.hint or "",
        tier=row.tier,
        keywords=keywords_from_row(row),
        min_lat=row.min_lat,
        max_lat=row.max_lat,
        min_lng=row.min_lng,
        max_lng=row.max_lng,
        sort_order=row.sort_order or 0,
        is_active=bool(row.is_active),
    )


def row_to_definition(row: ServiceCityRow) -> CityDefinition:
    return CityDefinition(
        slug=row.slug,
        label=row.label,
        hint=row.hint or "",
        tier=row.tier or "tier1",
        keywords=tuple(keywords_from_row(row)),
        min_lat=row.min_lat,
        max_lat=row.max_lat,
        min_lng=row.min_lng,
        max_lng=row.max_lng,
        sort_order=int(row.sort_order or 0),
        is_active=bool(row.is_active),
    )


class CityService:
    def __init__(self, repo: CityRepository):
        self.repo = repo

    async def refresh_registry(self) -> list[ServiceCityRow]:
        rows = await self.repo.list_all()
        replace_city_registry([row_to_definition(row) for row in rows])
        return rows

    async def ensure_defaults(self) -> list[ServiceCityRow]:
        rows = await self.repo.list_all()
        if rows:
            replace_city_registry([row_to_definition(row) for row in rows])
            return rows
        created: list[ServiceCityRow] = []
        for item in DEFAULT_SERVICE_CITIES:
            row = ServiceCityRow(
                id=uuid.uuid4(),
                slug=item["slug"],
                label=item["label"],
                hint=item.get("hint") or "",
                tier=item.get("tier") or "tier1",
                keywords_json=keywords_to_json(list(item.get("keywords") or [])),
                min_lat=item.get("min_lat"),
                max_lat=item.get("max_lat"),
                min_lng=item.get("min_lng"),
                max_lng=item.get("max_lng"),
                sort_order=int(item.get("sort_order") or 0),
                is_active=True,
            )
            self.repo.session.add(row)
            created.append(row)
        await self.repo.session.commit()
        for row in created:
            await self.repo.session.refresh(row)
        replace_city_registry([row_to_definition(row) for row in created])
        return created

    async def list_cities(self, *, include_inactive: bool) -> list[ServiceCityResponse]:
        rows = await self.repo.list_all()
        if not include_inactive:
            rows = [row for row in rows if row.is_active]
        return [to_city_response(row) for row in rows]

    async def create_city(self, payload: ServiceCityCreate) -> ServiceCityResponse:
        slug = payload.slug.strip().lower()
        if not _SLUG_RE.match(slug):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Slug must be lowercase letters, numbers, _ or - (2–64 chars).",
            )
        if await self.repo.get_by_slug(slug):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="City slug already exists.")
        row = ServiceCityRow(
            id=uuid.uuid4(),
            slug=slug,
            label=payload.label.strip(),
            hint=(payload.hint or "").strip(),
            tier=payload.tier,
            keywords_json=keywords_to_json(payload.keywords),
            min_lat=payload.min_lat,
            max_lat=payload.max_lat,
            min_lng=payload.min_lng,
            max_lng=payload.max_lng,
            sort_order=payload.sort_order,
            is_active=payload.is_active,
        )
        created = await self.repo.create(row)
        await self.refresh_registry()
        return to_city_response(created)

    async def update_city(self, city_id: UUID, payload: ServiceCityUpdate) -> ServiceCityResponse:
        row = await self.repo.get(city_id)
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="City not found.")
        data = payload.model_dump(exclude_unset=True)
        if "label" in data and data["label"] is not None:
            row.label = str(data["label"]).strip()
        if "hint" in data and data["hint"] is not None:
            row.hint = str(data["hint"]).strip()
        if "tier" in data and data["tier"] is not None:
            row.tier = data["tier"]
        if "keywords" in data:
            row.keywords_json = keywords_to_json(data["keywords"])
        for key in ("min_lat", "max_lat", "min_lng", "max_lng", "sort_order", "is_active"):
            if key in data:
                setattr(row, key, data[key])
        saved = await self.repo.save(row)
        await self.refresh_registry()
        return to_city_response(saved)
