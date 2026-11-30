"""Load service cities into the in-memory registry (startup + seed)."""

from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.cities.repository import CityRepository
from app.modules.cities.service import CityService


async def bootstrap_service_cities(session: AsyncSession) -> int:
    service = CityService(CityRepository(session))
    rows = await service.ensure_defaults()
    return len(rows)
