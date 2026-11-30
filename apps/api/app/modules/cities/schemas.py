from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


class ServiceCityResponse(BaseModel):
    id: UUID
    slug: str
    label: str
    hint: str = ""
    tier: str
    keywords: list[str] = Field(default_factory=list)
    min_lat: Optional[float] = None
    max_lat: Optional[float] = None
    min_lng: Optional[float] = None
    max_lng: Optional[float] = None
    sort_order: int = 0
    is_active: bool = True


class ServiceCityListResponse(BaseModel):
    items: list[ServiceCityResponse]


class ServiceCityCreate(BaseModel):
    slug: str = Field(min_length=2, max_length=64)
    label: str = Field(min_length=1, max_length=120)
    hint: str = ""
    tier: str = Field(default="tier1", pattern="^(tier1|tier2)$")
    keywords: list[str] = Field(default_factory=list)
    min_lat: Optional[float] = None
    max_lat: Optional[float] = None
    min_lng: Optional[float] = None
    max_lng: Optional[float] = None
    sort_order: int = 0
    is_active: bool = True


class ServiceCityUpdate(BaseModel):
    label: Optional[str] = Field(default=None, min_length=1, max_length=120)
    hint: Optional[str] = None
    tier: Optional[str] = Field(default=None, pattern="^(tier1|tier2)$")
    keywords: Optional[list[str]] = None
    min_lat: Optional[float] = None
    max_lat: Optional[float] = None
    min_lng: Optional[float] = None
    max_lng: Optional[float] = None
    sort_order: Optional[int] = None
    is_active: Optional[bool] = None
