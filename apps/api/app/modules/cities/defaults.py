"""Built-in Mumbai / Chandrapur rows used before DB load and as seed."""

from __future__ import annotations

CITY_MUMBAI = "mumbai"
CITY_CHANDRAPUR = "chandrapur"

DEFAULT_SERVICE_CITIES: tuple[dict, ...] = (
    {
        "slug": CITY_MUMBAI,
        "label": "Mumbai",
        "hint": "Kandivali & Borivali",
        "tier": "tier1",
        "keywords": ["kandivali", "kandivli", "borivali", "borivli", "mumbai"],
        "min_lat": 19.17,
        "max_lat": 19.28,
        "min_lng": 72.81,
        "max_lng": 72.9,
        "sort_order": 0,
        "is_active": True,
    },
    {
        "slug": CITY_CHANDRAPUR,
        "label": "Chandrapur",
        "hint": "Warora, Bhadravati & Wani",
        "tier": "tier2",
        "keywords": ["warora", "bhadravati", "chandrapur", "wani"],
        "min_lat": 19.95,
        "max_lat": 20.35,
        "min_lng": 78.8,
        "max_lng": 79.25,
        "sort_order": 1,
        "is_active": True,
    },
)
