import json
from typing import Optional
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.cities.models import ServiceCityRow


class CityRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def list_all(self) -> list[ServiceCityRow]:
        result = await self.session.execute(
            select(ServiceCityRow).order_by(ServiceCityRow.sort_order, ServiceCityRow.label)
        )
        return list(result.scalars().all())

    async def get(self, city_id: UUID) -> Optional[ServiceCityRow]:
        result = await self.session.execute(select(ServiceCityRow).where(ServiceCityRow.id == city_id))
        return result.scalar_one_or_none()

    async def get_by_slug(self, slug: str) -> Optional[ServiceCityRow]:
        result = await self.session.execute(
            select(ServiceCityRow).where(ServiceCityRow.slug == slug.strip().lower())
        )
        return result.scalar_one_or_none()

    async def create(self, row: ServiceCityRow) -> ServiceCityRow:
        self.session.add(row)
        await self.session.commit()
        await self.session.refresh(row)
        return row

    async def save(self, row: ServiceCityRow) -> ServiceCityRow:
        await self.session.commit()
        await self.session.refresh(row)
        return row


def keywords_from_row(row: ServiceCityRow) -> list[str]:
    raw = getattr(row, "keywords_json", None) or "[]"
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return []
    if not isinstance(data, list):
        return []
    return [str(item).strip().lower() for item in data if str(item).strip()]


def keywords_to_json(keywords: list[str] | None) -> str:
    cleaned = []
    seen = set()
    for item in keywords or []:
        value = str(item).strip().lower()
        if not value or value in seen:
            continue
        seen.add(value)
        cleaned.append(value)
    return json.dumps(cleaned)
