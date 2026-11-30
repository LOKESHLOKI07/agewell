import asyncio
import uuid
from datetime import datetime, date, timedelta
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.session import AsyncSessionLocal
from app.modules.users.models import User, RoleEnum
from app.core.security import get_password_hash
from app.modules.seniors.models import Senior
from app.modules.families.models import FamilyMember
from app.modules.care.models import CareManager
from app.modules.services.models import Service, ServiceCategory, ServiceRequest
from app.modules.services.addon_catalog import ADDON_BOOKING_SERVICES
from app.modules.services.extra_catalog import EXTRA_SERVICES
from app.modules.services.membership_catalog import MEMBERSHIP_SERVICES
from app.modules.healthcare.models import HealthcareProvider, Medication, MedicationSchedule
from app.modules.appointments.models import Appointment
from app.modules.visits.models import Visit, VisitTask, VisitReport
from app.modules.memberships.models import (
    MembershipPlan,
    MembershipBenefit,
    Membership,
    MembershipRequest,
    MembershipUsageLedger,
)
from app.modules.addons.models import AddOn, AddOnCategory
from app.modules.community.models import CommunityEvent
from app.modules.notifications.models import Notification
from app.modules.emergency.models import (
    EmergencyCase,
    EmergencyEvent,
    EmergencyRecipient,
    EmergencyType,
    RECIPIENT_PENDING,
    RECIPIENT_ROLES,
    TRIGGER_APP_SOS,
)
from app.modules.emergency.repository import CREATED_EVENT_DESCRIPTION
from app.modules.catalog.models import FoodCuisine, FoodMenuItem, GroceryCategory, GroceryProduct, ServiceOffering
from app.modules.catalog.seed_data import (
    SEED_FOOD_CUISINES,
    SEED_FOOD_MENU,
    SEED_GROCERY_CATEGORIES,
    SEED_GROCERY_PRODUCTS,
    SEED_SERVICE_OFFERINGS,
)
from seed_health import seed_health_dev_data


FALSE_DISPATCH_COPY = "Ambulance dispatched automatically."
OPERATIONS_EMAIL = "operations@example.com"
OPERATIONS_PHONE = "777"
BINGO_TITLE = "Bingo"
BINGO_DESCRIPTION = "Fun"
BINGO_CAPACITY = 20

# Demo: in Kandivali/Borivali service area, but no active membership.
IN_AREA_NO_MEMBERSHIP_EMAIL = "senior.nomember@example.com"
IN_AREA_NO_MEMBERSHIP_PHONE = "1122334455"
IN_AREA_NO_MEMBERSHIP_PASSWORD = "password123"


async def repair_emergency_copy(session: AsyncSession) -> None:
    await session.execute(
        update(EmergencyEvent)
        .where(EmergencyEvent.event_description == FALSE_DISPATCH_COPY)
        .values(event_description=CREATED_EVENT_DESCRIPTION)
    )
    await session.commit()


async def repair_emergency_sos_rows(session: AsyncSession) -> None:
    cases = (await session.execute(select(EmergencyCase))).scalars().all()
    for index, case in enumerate(cases, start=1):
        year = (case.created_at or datetime.utcnow()).year
        if not case.case_number:
            case.case_number = f"AW-EMG-{year}-{index:06d}"
        if not case.trigger_source:
            case.trigger_source = TRIGGER_APP_SOS
        if case.triggered_at is None:
            case.triggered_at = case.created_at or datetime.utcnow()
        existing_roles = {
            row.role
            for row in (
                await session.execute(select(EmergencyRecipient).where(EmergencyRecipient.case_id == case.id))
            ).scalars().all()
        }
        notified_at = case.alert_sent_at or case.triggered_at or case.created_at
        for role in RECIPIENT_ROLES:
            if role in existing_roles:
                continue
            session.add(
                EmergencyRecipient(
                    id=uuid.uuid4(),
                    case_id=case.id,
                    role=role,
                    status=RECIPIENT_PENDING,
                    notified_at=notified_at,
                )
            )
    await session.commit()


async def repair_john_service_area(session: AsyncSession) -> None:
    """Demo senior John must be eligible for SOS / widget tests."""
    user = (
        await session.execute(select(User).where(User.email == "senior@example.com"))
    ).scalar_one_or_none()
    if not user:
        return
    senior = (
        await session.execute(select(Senior).where(Senior.user_id == user.id))
    ).scalar_one_or_none()
    if not senior:
        return
    senior.address = "Kandivali West"
    senior.in_service_area = True
    senior.service_city = "mumbai"
    user.service_city = "mumbai"
    await session.commit()


async def repair_service_cities(session: AsyncSession) -> None:
    """Backfill mumbai/chandrapur on seniors and their login users."""
    from app.modules.cities.catalog import resolve_service_city

    seniors = (await session.execute(select(Senior))).scalars().all()
    for senior in seniors:
        city = senior.service_city or resolve_service_city(
            address=senior.address,
            location_query=senior.location_query,
            location_lat=senior.location_lat,
            location_lng=senior.location_lng,
        )
        if not city:
            continue
        senior.service_city = city
        if senior.user_id:
            user = (
                await session.execute(select(User).where(User.id == senior.user_id))
            ).scalar_one_or_none()
            if user and user.role == RoleEnum.SENIOR:
                user.service_city = city
    care_users = (
        await session.execute(select(User).where(User.role == RoleEnum.CARE_MANAGER, User.service_city.is_(None)))
    ).scalars().all()
    for user in care_users:
        user.service_city = "mumbai"
    await session.commit()


async def seed_operations_user(session: AsyncSession) -> None:
    existing = (
        await session.execute(select(User).where(User.email == OPERATIONS_EMAIL))
    ).scalar_one_or_none()
    if existing:
        return
    session.add(
        User(
            id=uuid.uuid4(),
            email=OPERATIONS_EMAIL,
            phone=OPERATIONS_PHONE,
            role=RoleEnum.OPERATIONS,
            hashed_password=get_password_hash("password123"),
        )
    )
    await session.commit()


async def seed_in_area_no_membership_senior(session: AsyncSession) -> None:
    """Ensure a Kandivali senior exists with no membership (for buy-plan UI demos)."""
    user = (
        await session.execute(select(User).where(User.email == IN_AREA_NO_MEMBERSHIP_EMAIL))
    ).scalar_one_or_none()
    if not user:
        user = User(
            id=uuid.uuid4(),
            email=IN_AREA_NO_MEMBERSHIP_EMAIL,
            phone=IN_AREA_NO_MEMBERSHIP_PHONE,
            role=RoleEnum.SENIOR,
            hashed_password=get_password_hash(IN_AREA_NO_MEMBERSHIP_PASSWORD),
            service_city="mumbai",
        )
        session.add(user)
        await session.flush()
        print(f"Created user {IN_AREA_NO_MEMBERSHIP_EMAIL}")
    else:
        user.hashed_password = get_password_hash(IN_AREA_NO_MEMBERSHIP_PASSWORD)
        user.role = RoleEnum.SENIOR
        user.phone = IN_AREA_NO_MEMBERSHIP_PHONE

    senior = (
        await session.execute(select(Senior).where(Senior.user_id == user.id))
    ).scalar_one_or_none()
    if not senior:
        senior = Senior(
            id=uuid.uuid4(),
            user_id=user.id,
            first_name="Priya",
            last_name="Shah",
            date_of_birth=date(1948, 6, 15),
            address="Kandivali East, Mumbai",
            emergency_contact="9876543210",
            preferred_hospital="Apex Hospital, Kandivali",
            in_service_area=True,
            location_query="Kandivali East, Mumbai",
            location_source="manual",
            service_city="mumbai",
        )
        session.add(senior)
        await session.flush()
        print(f"Created senior profile for {IN_AREA_NO_MEMBERSHIP_EMAIL}")
    else:
        senior.first_name = senior.first_name or "Priya"
        senior.last_name = senior.last_name or "Shah"
        senior.address = "Kandivali East, Mumbai"
        senior.in_service_area = True
        senior.location_query = "Kandivali East, Mumbai"
        senior.location_source = "manual"
        senior.service_city = "mumbai"
        user.service_city = "mumbai"
        if not senior.preferred_hospital:
            senior.preferred_hospital = "Apex Hospital, Kandivali"

    # Remove any membership rows so this account always demos the no-membership gate.
    memberships = (
        await session.execute(select(Membership).where(Membership.senior_id == senior.id))
    ).scalars().all()
    for row in memberships:
        await session.execute(
            delete(MembershipUsageLedger).where(MembershipUsageLedger.membership_id == row.id)
        )
        await session.delete(row)
    if memberships:
        print(f"Removed {len(memberships)} membership row(s) for {IN_AREA_NO_MEMBERSHIP_EMAIL}")

    await session.commit()
    print(
        f"In-area no-membership demo ready: {IN_AREA_NO_MEMBERSHIP_EMAIL} / {IN_AREA_NO_MEMBERSHIP_PASSWORD}"
    )


async def seed_bingo_event(session: AsyncSession) -> None:
    existing = (
        await session.execute(select(CommunityEvent).where(CommunityEvent.title == BINGO_TITLE))
    ).scalar_one_or_none()
    if existing:
        return
    session.add(
        CommunityEvent(
            id=uuid.uuid4(),
            title=BINGO_TITLE,
            description=BINGO_DESCRIPTION,
            event_date=datetime.utcnow(),
            capacity=BINGO_CAPACITY,
        )
    )
    await session.commit()

async def seed_membership_services(session: AsyncSession) -> int:
    """Upsert Single Membership + home add-on booking services by slug (idempotent)."""
    created_or_updated = 0
    for item in [*MEMBERSHIP_SERVICES, *ADDON_BOOKING_SERVICES, *EXTRA_SERVICES]:
        existing = (
            await session.execute(select(Service).where(Service.slug == item["slug"]))
        ).scalar_one_or_none()
        if existing:
            existing.name = item["name"]
            existing.category = item["category"]
            existing.description = item["description"]
            created_or_updated += 1
            continue
        by_name = (
            await session.execute(select(Service).where(Service.name == item["name"]))
        ).scalar_one_or_none()
        if by_name and not by_name.slug:
            by_name.slug = item["slug"]
            by_name.category = item["category"]
            by_name.description = item["description"]
            created_or_updated += 1
            continue
        session.add(
            Service(
                id=uuid.uuid4(),
                slug=item["slug"],
                name=item["name"],
                category=item["category"],
                description=item["description"],
            )
        )
        created_or_updated += 1
    await session.commit()
    return created_or_updated


async def seed_delivery_catalogs(session: AsyncSession) -> int:
    """Upsert grocery + food catalog defaults by name (idempotent)."""
    touched = 0
    category_ids: dict[str, uuid.UUID] = {}
    for item in SEED_GROCERY_CATEGORIES:
        existing = (
            await session.execute(select(GroceryCategory).where(GroceryCategory.name == item["name"]))
        ).scalar_one_or_none()
        if existing:
            existing.sort_order = item["sort_order"]
            existing.is_active = True
            category_ids[item["key"]] = existing.id
            touched += 1
            continue
        row = GroceryCategory(
            id=uuid.uuid4(),
            name=item["name"],
            sort_order=item["sort_order"],
            is_active=True,
        )
        session.add(row)
        await session.flush()
        category_ids[item["key"]] = row.id
        touched += 1

    for item in SEED_GROCERY_PRODUCTS:
        category_id = category_ids[item["category_key"]]
        existing = (
            await session.execute(
                select(GroceryProduct).where(
                    GroceryProduct.name == item["name"],
                    GroceryProduct.category_id == category_id,
                )
            )
        ).scalar_one_or_none()
        if existing:
            existing.unit = item["unit"]
            existing.price_label = item["price_label"]
            existing.is_active = True
            touched += 1
            continue
        session.add(
            GroceryProduct(
                id=uuid.uuid4(),
                category_id=category_id,
                name=item["name"],
                unit=item["unit"],
                price_label=item["price_label"],
                is_active=True,
            )
        )
        touched += 1

    cuisine_ids: dict[str, uuid.UUID] = {}
    for item in SEED_FOOD_CUISINES:
        existing = (
            await session.execute(select(FoodCuisine).where(FoodCuisine.name == item["name"]))
        ).scalar_one_or_none()
        if existing:
            existing.description = item["description"]
            existing.sort_order = item["sort_order"]
            existing.is_active = True
            cuisine_ids[item["key"]] = existing.id
            touched += 1
            continue
        row = FoodCuisine(
            id=uuid.uuid4(),
            name=item["name"],
            description=item["description"],
            sort_order=item["sort_order"],
            is_active=True,
        )
        session.add(row)
        await session.flush()
        cuisine_ids[item["key"]] = row.id
        touched += 1

    for item in SEED_FOOD_MENU:
        cuisine_id = cuisine_ids[item["cuisine_key"]]
        meal = item["meal"]
        existing = (
            await session.execute(
                select(FoodMenuItem).where(
                    FoodMenuItem.name == item["name"],
                    FoodMenuItem.cuisine_id == cuisine_id,
                    FoodMenuItem.meal == meal,
                )
            )
        ).scalar_one_or_none()
        if existing:
            existing.price_label = item["price_label"]
            existing.is_active = True
            touched += 1
            continue
        session.add(
            FoodMenuItem(
                id=uuid.uuid4(),
                cuisine_id=cuisine_id,
                meal=meal,
                name=item["name"],
                price_label=item["price_label"],
                is_active=True,
            )
        )
        touched += 1

    await session.commit()
    return touched


async def seed_service_offerings(session: AsyncSession) -> int:
    """Upsert shared membership offerings by slug + title (idempotent)."""
    # Retire renamed cyber awareness rows from earlier seeds.
    for old_title in ("Digital Arrest", "Fake WhatsApp Links"):
        legacy = (
            await session.execute(
                select(ServiceOffering).where(
                    ServiceOffering.service_slug == "cyber-security",
                    ServiceOffering.title == old_title,
                )
            )
        ).scalar_one_or_none()
        if legacy:
            legacy.is_active = False

    # Retire renamed events-trips rows from earlier seeds.
    for old_title in (
        "Marathi Play — Evening Show",
        "Classical Music Morning",
        "Lonavala One Day Trip",
        "Private Family Day Outing",
    ):
        legacy = (
            await session.execute(
                select(ServiceOffering).where(
                    ServiceOffering.service_slug == "events-trips",
                    ServiceOffering.title == old_title,
                )
            )
        ).scalar_one_or_none()
        if legacy:
            legacy.is_active = False

    # Retire renamed home-repair rows from earlier seeds.
    for old_title in ("Other",):
        legacy = (
            await session.execute(
                select(ServiceOffering).where(
                    ServiceOffering.service_slug == "home-repair",
                    ServiceOffering.title == old_title,
                )
            )
        ).scalar_one_or_none()
        if legacy:
            legacy.is_active = False

    # Retire renamed legal rows from earlier seeds.
    for old_title in ("Family Matters", "Other Legal"):
        legacy = (
            await session.execute(
                select(ServiceOffering).where(
                    ServiceOffering.service_slug == "legal",
                    ServiceOffering.title == old_title,
                )
            )
        ).scalar_one_or_none()
        if legacy:
            legacy.is_active = False

    # Retire early transport duration rows (vehicle types are the catalog now).
    for old_title in ("Half day driver", "Full day driver", "Half Day Driver", "Full Day Driver"):
        legacy = (
            await session.execute(
                select(ServiceOffering).where(
                    ServiceOffering.service_slug == "transport",
                    ServiceOffering.title == old_title,
                )
            )
        ).scalar_one_or_none()
        if legacy:
            legacy.is_active = False

    # Retire renamed add-on option rows from earlier seeds.
    for service_slug, old_title in (
        ("emergency-companion", "8 Hours"),
        ("emergency-companion", "10 Hours"),
        ("stool-cleaning", "Monthly Plan"),
        ("ayurvedic-massage", "45 mins"),
        ("ayurvedic-massage", "60 mins"),
    ):
        legacy = (
            await session.execute(
                select(ServiceOffering).where(
                    ServiceOffering.service_slug == service_slug,
                    ServiceOffering.title == old_title,
                )
            )
        ).scalar_one_or_none()
        if legacy:
            legacy.is_active = False

    touched = 0
    for item in SEED_SERVICE_OFFERINGS:
        existing = (
            await session.execute(
                select(ServiceOffering).where(
                    ServiceOffering.service_slug == item["service_slug"],
                    ServiceOffering.title == item["title"],
                )
            )
        ).scalar_one_or_none()
        if existing:
            existing.description = item.get("description", "")
            existing.badge = item.get("badge", "")
            existing.price_label = item.get("price_label", "")
            existing.meta_json = item.get("meta_json")
            existing.sort_order = item.get("sort_order", 0)
            existing.is_active = True
            touched += 1
            continue
        session.add(
            ServiceOffering(
                id=uuid.uuid4(),
                service_slug=item["service_slug"],
                title=item["title"],
                description=item.get("description", ""),
                badge=item.get("badge", ""),
                price_label=item.get("price_label", ""),
                meta_json=item.get("meta_json"),
                sort_order=item.get("sort_order", 0),
                is_active=True,
            )
        )
        touched += 1
    await session.commit()
    return touched


async def seed_membership_plans(session: AsyncSession) -> int:
    """Upsert Single and Couple membership plans (idempotent by name)."""
    legacy_basic = (
        await session.execute(select(MembershipPlan).where(MembershipPlan.name == "Basic Membership"))
    ).scalar_one_or_none()
    existing_single = (
        await session.execute(select(MembershipPlan).where(MembershipPlan.name == "Single Membership"))
    ).scalar_one_or_none()
    if legacy_basic and not existing_single:
        legacy_basic.name = "Single Membership"
        await session.flush()

    plans = [
        {
            "name": "Single Membership",
            "price": 15499.00,
            "initial_service_credit": 2500.00,
            "initial_emergency_credit": 15000.00,
            "benefits": [
                ("Companion Visits", 20),
                ("Membership services", 1),
                ("Entrance CCTV add-on (Rs 4,000)", 1),
                ("Panic buttons with CCTV pack", 2),
            ],
        },
        {
            "name": "Couple Membership",
            "price": 18499.00,
            "initial_service_credit": 2500.00,
            "initial_emergency_credit": 15000.00,
            "benefits": [
                ("Companion Visits", 20),
                ("Membership services", 1),
                ("Entrance CCTV add-on (Rs 5,500)", 1),
                ("Panic buttons with CCTV pack", 3),
            ],
        },
    ]
    touched = 0
    for item in plans:
        existing = (
            await session.execute(select(MembershipPlan).where(MembershipPlan.name == item["name"]))
        ).scalar_one_or_none()
        if existing:
            existing.price = item["price"]
            existing.initial_service_credit = item["initial_service_credit"]
            existing.initial_emergency_credit = item["initial_emergency_credit"]
            plan_id = existing.id
            touched += 1
        else:
            plan_id = uuid.uuid4()
            session.add(
                MembershipPlan(
                    id=plan_id,
                    name=item["name"],
                    price=item["price"],
                    initial_service_credit=item["initial_service_credit"],
                    initial_emergency_credit=item["initial_emergency_credit"],
                )
            )
            await session.flush()
            touched += 1
        for benefit_name, quota in item["benefits"]:
            benefit = (
                await session.execute(
                    select(MembershipBenefit).where(
                        MembershipBenefit.plan_id == plan_id,
                        MembershipBenefit.benefit_name == benefit_name,
                    )
                )
            ).scalar_one_or_none()
            if benefit:
                benefit.quota = quota
                touched += 1
                continue
            session.add(
                MembershipBenefit(
                    id=uuid.uuid4(),
                    plan_id=plan_id,
                    benefit_name=benefit_name,
                    quota=quota,
                )
            )
            touched += 1
    await session.commit()
    retired = await retire_obsolete_membership_plans(session)
    return touched + retired


CANONICAL_PLAN_NAMES = ("Single Membership", "Couple Membership")


async def retire_obsolete_membership_plans(session: AsyncSession) -> int:
    """Remove leftover plans such as Premium. EldCare only sells Single and Couple."""
    single = (
        await session.execute(select(MembershipPlan).where(MembershipPlan.name == "Single Membership"))
    ).scalar_one_or_none()
    if not single:
        return 0

    obsolete = (
        await session.execute(select(MembershipPlan).where(MembershipPlan.name.notin_(CANONICAL_PLAN_NAMES)))
    ).scalars().all()
    if not obsolete:
        return 0

    removed = 0
    for plan in obsolete:
        benefit_ids = select(MembershipBenefit.id).where(MembershipBenefit.plan_id == plan.id)
        await session.execute(delete(MembershipUsageLedger).where(MembershipUsageLedger.benefit_id.in_(benefit_ids)))
        await session.execute(
            update(Membership).where(Membership.plan_id == plan.id).values(plan_id=single.id)
        )
        await session.execute(
            update(MembershipRequest).where(MembershipRequest.plan_id == plan.id).values(plan_id=single.id)
        )
        await session.execute(delete(MembershipBenefit).where(MembershipBenefit.plan_id == plan.id))
        await session.execute(delete(MembershipPlan).where(MembershipPlan.id == plan.id))
        removed += 1
        print(f"Removed obsolete membership plan: {plan.name}")
    await session.commit()
    return removed


async def repair_care_manager_assignment(session: AsyncSession) -> None:
    care = (
        await session.execute(
            select(CareManager).where(CareManager.staff_kind == "CARE_MANAGER").order_by(CareManager.employee_id.asc())
        )
    ).scalars().first()
    companion = (
        await session.execute(
            select(CareManager).where(CareManager.staff_kind == "COMPANION").order_by(CareManager.employee_id.asc())
        )
    ).scalars().first()
    if care:
        if not care.experience:
            care.experience = "3+ years in eldercare support"
        if not care.languages:
            care.languages = "Kandivali & Borivali"
        if not care.availability:
            care.availability = "Compassionate • Reliable • Always Available"
    seniors = (await session.execute(select(Senior))).scalars().all()
    for senior in seniors:
        if not getattr(senior, "care_manager_id", None):
            visit = (
                await session.execute(
                    select(Visit)
                    .join(CareManager, Visit.care_manager_id == CareManager.id)
                    .where(
                        Visit.senior_id == senior.id,
                        CareManager.staff_kind == "CARE_MANAGER",
                        Visit.care_manager_id.is_not(None),
                    )
                    .order_by(Visit.scheduled_at.desc().nulls_last())
                    .limit(1)
                )
            ).scalars().first()
            if visit and visit.care_manager_id:
                senior.care_manager_id = visit.care_manager_id
            elif care and senior.first_name == "John":
                senior.care_manager_id = care.id
        if not getattr(senior, "companion_id", None):
            companion_visit = (
                await session.execute(
                    select(Visit)
                    .join(CareManager, Visit.care_manager_id == CareManager.id)
                    .where(
                        Visit.senior_id == senior.id,
                        CareManager.staff_kind == "COMPANION",
                        Visit.care_manager_id.is_not(None),
                    )
                    .order_by(Visit.scheduled_at.desc().nulls_last())
                    .limit(1)
                )
            ).scalars().first()
            if companion_visit and companion_visit.care_manager_id:
                senior.companion_id = companion_visit.care_manager_id
            elif companion and senior.first_name == "John":
                senior.companion_id = companion.id
    await session.commit()


async def seed_data():
    async with AsyncSessionLocal() as session:
        from app.modules.cities.bootstrap import bootstrap_service_cities

        city_count = await bootstrap_service_cities(session)
        print(f"Service cities ready ({city_count}).")

        existing = (
            await session.execute(select(User).where(User.email == "senior@example.com"))
        ).scalar_one_or_none()
        if not existing:
            existing = (
                await session.execute(select(User).where(User.email == "admin@example.com"))
            ).scalar_one_or_none()
        if existing:
            await repair_emergency_copy(session)
            await repair_emergency_sos_rows(session)
            await repair_john_service_area(session)
            await repair_service_cities(session)
            await repair_care_manager_assignment(session)
            await seed_operations_user(session)
            await seed_in_area_no_membership_senior(session)
            await seed_bingo_event(session)
            count = await seed_membership_services(session)
            catalog_count = await seed_delivery_catalogs(session)
            offerings_count = await seed_service_offerings(session)
            plans_count = await seed_membership_plans(session)
            print(
                f"Users already exist. Emergency event copy repaired. "
                f"Community seed ensured. Membership services upserted ({count}). "
                f"Delivery catalogs upserted ({catalog_count}). "
                f"Service offerings upserted ({offerings_count}). "
                f"Membership plans upserted ({plans_count})."
            )
            await seed_health_dev_data()
            return

        # Users
        pw_hash = get_password_hash("password123")
        u_senior = User(id=uuid.uuid4(), email="senior@example.com", phone="111", role=RoleEnum.SENIOR, hashed_password=pw_hash, service_city="mumbai")
        u_family = User(id=uuid.uuid4(), email="family@example.com", phone="222", role=RoleEnum.FAMILY, hashed_password=pw_hash)
        u_family_b = User(id=uuid.uuid4(), email="family2@example.com", phone="333", role=RoleEnum.FAMILY, hashed_password=pw_hash)
        u_senior_b = User(id=uuid.uuid4(), email="senior2@example.com", phone="444", role=RoleEnum.SENIOR, hashed_password=pw_hash)
        u_care_mgr = User(id=uuid.uuid4(), email="care@example.com", phone="555", role=RoleEnum.CARE_MANAGER, hashed_password=pw_hash, service_city="mumbai")
        u_companion = User(id=uuid.uuid4(), email="companion@example.com", phone="557", role=RoleEnum.CARE_MANAGER, hashed_password=pw_hash, service_city="mumbai")
        u_delivery = User(id=uuid.uuid4(), email="delivery@example.com", phone="558", role=RoleEnum.CARE_MANAGER, hashed_password=pw_hash, service_city="mumbai")
        u_admin = User(id=uuid.uuid4(), email="admin@example.com", phone="666", role=RoleEnum.ADMIN, hashed_password=pw_hash)
        u_ops = User(id=uuid.uuid4(), email=OPERATIONS_EMAIL, phone=OPERATIONS_PHONE, role=RoleEnum.OPERATIONS, hashed_password=pw_hash)
        session.add_all(
            [u_senior, u_family, u_family_b, u_senior_b, u_care_mgr, u_companion, u_delivery, u_admin, u_ops]
        )
        await session.commit()

        # Profiles
        senior_a = Senior(
            id=uuid.uuid4(),
            user_id=u_senior.id,
            first_name="John",
            last_name="Doe",
            date_of_birth=date(1940, 1, 1),
            address="Kandivali West",
            emergency_contact="911",
            in_service_area=True,
            care_manager_id=None,
            service_city="mumbai",
        )
        senior_b = Senior(id=uuid.uuid4(), user_id=u_senior_b.id, first_name="Jane", last_name="Doe", date_of_birth=date(1945, 1, 1), address="456", emergency_contact="911")
        family = FamilyMember(id=uuid.uuid4(), user_id=u_family.id, first_name="Son", last_name="Doe")
        care_mgr = CareManager(
            id=uuid.uuid4(),
            user_id=u_care_mgr.id,
            employee_id="CM01",
            first_name="Rohit",
            last_name="Sharma",
            skills="Nursing",
            experience="3+ years in eldercare support",
            languages="Kandivali & Borivali",
            availability="Compassionate • Reliable • Always Available",
            status="ACTIVE",
            staff_kind="CARE_MANAGER",
        )
        companion = CareManager(
            id=uuid.uuid4(),
            user_id=u_companion.id,
            employee_id="CP01",
            first_name="Meera",
            last_name="Iyer",
            skills="Companionship",
            status="ACTIVE",
            staff_kind="COMPANION",
        )
        delivery = CareManager(
            id=uuid.uuid4(),
            user_id=u_delivery.id,
            employee_id="DE01",
            first_name="Arjun",
            last_name="Singh",
            skills="Delivery",
            status="ACTIVE",
            staff_kind="DELIVERY_EXECUTIVE",
            companion_service_slugs=["medicine", "grocery"],
        )
        senior_a.care_manager_id = care_mgr.id
        senior_a.companion_id = companion.id
        session.add_all([senior_a, senior_b, family, care_mgr, companion, delivery])
        await session.commit()
        
        # Access
        from app.modules.access.models import FamilySeniorAccess
        access_allowed = FamilySeniorAccess(id=uuid.uuid4(), family_id=family.id, senior_id=senior_a.id)
        session.add(access_allowed)

        # Membership catalogue (21 Single + add-ons) + sample request on cyber-security
        await seed_membership_services(session)
        await seed_delivery_catalogs(session)
        await seed_service_offerings(session)
        await seed_membership_plans(session)
        await seed_in_area_no_membership_senior(session)
        cyber = (
            await session.execute(select(Service).where(Service.slug == "cyber-security"))
        ).scalar_one()
        service = cyber
        await session.commit()
        
        # Request
        req = ServiceRequest(id=uuid.uuid4(), senior_id=senior_a.id, service_id=service.id)
        
        # Healthcare
        provider = HealthcareProvider(id=uuid.uuid4(), name="Dr. Smith", specialty="Cardiology")
        session.add(provider)
        await session.commit()
        
        med = Medication(id=uuid.uuid4(), senior_id=senior_a.id, name="Aspirin", dosage="100mg")
        session.add(med)
        await session.commit()
        
        schedule = MedicationSchedule(id=uuid.uuid4(), medication_id=med.id, schedule_time="08:00", frequency="Daily")
        
        appointment = Appointment(id=uuid.uuid4(), senior_id=senior_a.id, doctor_id=provider.id, scheduled_at=datetime.utcnow())
        
        # Visit
        visit = Visit(id=uuid.uuid4(), senior_id=senior_a.id, care_manager_id=care_mgr.id, scheduled_at=datetime.utcnow())
        companion_visit = Visit(
            id=uuid.uuid4(),
            senior_id=senior_a.id,
            care_manager_id=companion.id,
            scheduled_at=datetime.utcnow(),
            notes="Kandivali West",
        )
        session.add_all([visit, companion_visit])
        await session.commit()
        
        v_task = VisitTask(id=uuid.uuid4(), visit_id=visit.id, task_name="Check vitals", is_completed=True)
        companion_tasks = [
            VisitTask(id=uuid.uuid4(), visit_id=companion_visit.id, task_name="Medication Reminder", is_completed=False),
            VisitTask(id=uuid.uuid4(), visit_id=companion_visit.id, task_name="Walking Assistance", is_completed=False),
            VisitTask(id=uuid.uuid4(), visit_id=companion_visit.id, task_name="Digital Assistance", is_completed=False),
            VisitTask(id=uuid.uuid4(), visit_id=companion_visit.id, task_name="General Meetup", is_completed=False),
        ]
        v_report = VisitReport(id=uuid.uuid4(), visit_id=visit.id, summary="All good", issues_noted="None")

        from app.modules.deliveries.models import StaffDelivery, DeliveryStatus
        from app.modules.training.models import TrainingModule, StaffTrainingProgress, StaffDocument, TrainingStatus

        deliveries = [
            StaffDelivery(
                id=uuid.uuid4(),
                care_manager_id=delivery.id,
                senior_id=senior_a.id,
                title="Grocery",
                customer_name="Mrs. Shah",
                location="Kandivali West",
                status=DeliveryStatus.EN_ROUTE,
                scheduled_at=datetime.utcnow(),
            ),
            StaffDelivery(
                id=uuid.uuid4(),
                care_manager_id=delivery.id,
                senior_id=senior_b.id,
                title="Food",
                customer_name="Mr. Patil",
                location="Borivali East",
                status=DeliveryStatus.PENDING,
                scheduled_at=datetime.utcnow(),
            ),
        ]
        modules = [
            TrainingModule(id=uuid.uuid4(), title="Elderly Care Basics"),
            TrainingModule(id=uuid.uuid4(), title="First Aid Training"),
            TrainingModule(id=uuid.uuid4(), title="Emergency Response"),
            TrainingModule(id=uuid.uuid4(), title="Customer Privacy"),
        ]
        session.add_all(modules)
        await session.commit()
        training_progress = [
            StaffTrainingProgress(
                id=uuid.uuid4(), care_manager_id=companion.id, module_id=modules[0].id, status=TrainingStatus.COMPLETED
            ),
            StaffTrainingProgress(
                id=uuid.uuid4(), care_manager_id=companion.id, module_id=modules[1].id, status=TrainingStatus.COMPLETED
            ),
            StaffTrainingProgress(
                id=uuid.uuid4(), care_manager_id=companion.id, module_id=modules[2].id, status=TrainingStatus.IN_PROGRESS
            ),
        ]
        staff_doc = StaffDocument(
            id=uuid.uuid4(), care_manager_id=companion.id, title="Aadhaar Card", verified="VERIFIED"
        )
        
        # Membership — use Single as the sample senior plan
        single = (
            await session.execute(select(MembershipPlan).where(MembershipPlan.name == "Single Membership"))
        ).scalar_one()
        membership = Membership(
            id=uuid.uuid4(),
            senior_id=senior_a.id,
            plan_id=single.id,
            start_date=datetime.utcnow(),
            end_date=datetime.utcnow() + timedelta(days=30),
        )
        benefit = (
            await session.execute(
                select(MembershipBenefit).where(MembershipBenefit.plan_id == single.id).limit(1)
            )
        ).scalar_one()
        session.add(membership)
        await session.commit()
        from app.modules.credits.service import CreditService

        await CreditService(session).allocate_initial(senior_a.id, membership, single, commit=True)
        
        ledger = MembershipUsageLedger(id=uuid.uuid4(), membership_id=membership.id, benefit_id=benefit.id, used_amount=1)
        
        # Addons
        addon = AddOn(id=uuid.uuid4(), name="Extra Meal", category=AddOnCategory.FOOD, price=100.00)
        
        # Community
        event = CommunityEvent(
            id=uuid.uuid4(),
            title=BINGO_TITLE,
            description=BINGO_DESCRIPTION,
            event_date=datetime.utcnow(),
            capacity=BINGO_CAPACITY,
        )
        
        # Notification
        notification = Notification(id=uuid.uuid4(), user_id=u_senior.id, title="Welcome", message="Welcome to EldCare")
        
        # Emergency
        e_case = EmergencyCase(
            id=uuid.uuid4(),
            senior_id=senior_a.id,
            type=EmergencyType.MEDICAL,
            case_number="AW-EMG-2026-000001",
            trigger_source=TRIGGER_APP_SOS,
            location_text=senior_a.address,
        )
        session.add(e_case)
        await session.commit()
        
        e_event = EmergencyEvent(id=uuid.uuid4(), case_id=e_case.id, event_description=CREATED_EVENT_DESCRIPTION)
        e_recipients = [
            EmergencyRecipient(
                id=uuid.uuid4(),
                case_id=e_case.id,
                role=role,
                status=RECIPIENT_PENDING,
            )
            for role in RECIPIENT_ROLES
        ]

        session.add_all(
            [req, schedule, appointment, v_task, *companion_tasks, v_report, ledger, addon, event, notification, e_event, *e_recipients, *deliveries, *training_progress, staff_doc]
        )
        await session.commit()

        print("Total mock records initialized successfully covering all Phase 3 domains.")

    await seed_health_dev_data()

if __name__ == "__main__":
    asyncio.run(seed_data())
