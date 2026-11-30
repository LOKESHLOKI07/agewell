import uuid

from sqlalchemy import Boolean, Column, Float, Integer, String, Text, UUID

from app.db.base import Base


class ServiceCityRow(Base):
    """Configurable service city for admin scoping and membership tier pricing."""

    __tablename__ = "service_cities"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug = Column(String, nullable=False, unique=True, index=True)
    label = Column(String, nullable=False)
    hint = Column(String, nullable=False, default="")
    tier = Column(String, nullable=False, default="tier1")
    keywords_json = Column(Text, nullable=False, default="[]")
    min_lat = Column(Float, nullable=True)
    max_lat = Column(Float, nullable=True)
    min_lng = Column(Float, nullable=True)
    max_lng = Column(Float, nullable=True)
    sort_order = Column(Integer, nullable=False, default=0)
    is_active = Column(Boolean, nullable=False, default=True)
