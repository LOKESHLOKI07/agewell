from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, get_db, require_staff
from app.modules.cities.catalog import is_super_staff
from app.modules.cities.repository import CityRepository
from app.modules.cities.schemas import (
    ServiceCityCreate,
    ServiceCityListResponse,
    ServiceCityResponse,
    ServiceCityUpdate,
)
from app.modules.cities.service import CityService
from app.modules.users.models import RoleEnum, User

router = APIRouter()


def get_city_service(db: AsyncSession = Depends(get_db)) -> CityService:
    return CityService(CityRepository(db))


def require_super_staff(user: User = Depends(require_staff)) -> User:
    if not is_super_staff(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a super admin can manage service cities.",
        )
    return user


@router.get("", response_model=ServiceCityListResponse)
async def list_service_cities(
    include_inactive: bool = Query(False),
    current_user: User = Depends(get_current_user),
    service: CityService = Depends(get_city_service),
):
    if current_user.role not in (RoleEnum.ADMIN, RoleEnum.OPERATIONS, RoleEnum.CARE_MANAGER):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    staff = current_user.role in (RoleEnum.ADMIN, RoleEnum.OPERATIONS)
    show_inactive = include_inactive and staff and is_super_staff(current_user)
    items = await service.list_cities(include_inactive=show_inactive)
    return ServiceCityListResponse(items=items)


@router.post("", response_model=ServiceCityResponse)
async def create_service_city(
    payload: ServiceCityCreate,
    _super: User = Depends(require_super_staff),
    service: CityService = Depends(get_city_service),
):
    return await service.create_city(payload)


@router.patch("/{city_id}", response_model=ServiceCityResponse)
async def update_service_city(
    city_id: UUID,
    payload: ServiceCityUpdate,
    _super: User = Depends(require_super_staff),
    service: CityService = Depends(get_city_service),
):
    return await service.update_city(city_id, payload)
