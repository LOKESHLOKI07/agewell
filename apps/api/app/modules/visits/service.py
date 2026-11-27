from datetime import date
from typing import Optional
from uuid import UUID
import json

from fastapi import HTTPException, status

from app.api.schemas import ListPage
from app.modules.audit.repository import AuditRepository
from app.modules.care.models import CareManager
from app.modules.care.repository import CareManagerRepository
from app.modules.care.schemas import care_manager_display_name
from app.modules.seniors.repository import SeniorRepository
from app.modules.visits.models import Visit, VisitStatus
from app.modules.visits.repository import VisitRepository
from app.modules.visits.schemas import (
    VisitCreate,
    VisitReportCreate,
    VisitReportResponse,
    VisitResponse,
    VisitTaskResponse,
    VisitTaskUpdate,
    VisitUpdate,
)


def to_visit_response(visit: Visit, care_manager: Optional[CareManager]) -> VisitResponse:
    return VisitResponse(
        id=visit.id,
        senior_id=visit.senior_id,
        care_manager_id=visit.care_manager_id,
        employee_id=care_manager.employee_id if care_manager else None,
        care_manager_name=(
            care_manager_display_name(care_manager.first_name, care_manager.last_name) if care_manager else None
        ),
        status=visit.status,
        scheduled_at=visit.scheduled_at,
        started_at=getattr(visit, "started_at", None),
        completed_at=getattr(visit, "completed_at", None),
        notes=visit.notes,
        service_slug=getattr(visit, "service_slug", None),
        service_request_id=getattr(visit, "service_request_id", None),
    )


class VisitService:
    def __init__(
        self,
        repo: VisitRepository,
        senior_repo: Optional[SeniorRepository] = None,
        care_repo: Optional[CareManagerRepository] = None,
        audit_repo: Optional[AuditRepository] = None,
    ):
        self.repo = repo
        self.senior_repo = senior_repo
        self.care_repo = care_repo
        self.audit_repo = audit_repo

    async def list_visits(
        self,
        *,
        senior_id: Optional[UUID] = None,
        care_manager_id: Optional[UUID] = None,
        status: Optional[VisitStatus] = None,
        on_date: Optional[date] = None,
        upcoming: bool = False,
        service_city: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> ListPage[VisitResponse]:
        rows, total = await self.repo.list_visits(
            senior_id=senior_id,
            care_manager_id=care_manager_id,
            status=status,
            on_date=on_date,
            upcoming=upcoming,
            service_city=service_city,
            limit=limit,
            offset=offset,
        )
        return ListPage(
            items=[to_visit_response(visit, care_manager) for visit, care_manager in rows],
            total=total,
            limit=limit,
            offset=offset,
        )

    async def get_visit(self, visit_id: UUID) -> tuple[Visit, VisitResponse]:
        row = await self.repo.get_by_id(visit_id)
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Visit not found")
        visit, care_manager = row
        return visit, to_visit_response(visit, care_manager)

    async def list_tasks(self, visit_id: UUID) -> list[VisitTaskResponse]:
        rows = await self.repo.list_tasks(visit_id)
        return [VisitTaskResponse.model_validate(row) for row in rows]

    async def list_reports(self, visit_id: UUID) -> list[VisitReportResponse]:
        rows = await self.repo.list_reports(visit_id)
        return [VisitReportResponse.model_validate(row) for row in rows]

    async def _load_care_manager(self, care_manager_id: Optional[UUID]) -> Optional[CareManager]:
        if not care_manager_id or not self.care_repo:
            return None
        row = await self.care_repo.get_by_id(care_manager_id)
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Care manager not found")
        status_value = (row.status or "").upper()
        if status_value and status_value != "ACTIVE":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only ACTIVE care associates can be assigned to visits",
            )
        return row

    async def create_visit(self, payload: VisitCreate, *, actor=None) -> VisitResponse:
        from app.modules.cities.catalog import ensure_staff_city_for_senior

        if not self.senior_repo:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Senior repository missing")
        senior = await self.senior_repo.get_by_id(payload.senior_id)
        if not senior:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Senior not found")
        if actor is not None:
            ensure_staff_city_for_senior(actor, senior)
        care_manager = await self._load_care_manager(payload.care_manager_id)
        await self._ensure_assignment_allowed(payload.service_slug, care_manager)
        visit = await self.repo.create(
            senior_id=payload.senior_id,
            care_manager_id=payload.care_manager_id,
            status=payload.status or VisitStatus.SCHEDULED,
            scheduled_at=payload.scheduled_at,
            notes=payload.notes,
            service_slug=payload.service_slug,
        )
        if self.audit_repo:
            await self.audit_repo.record(
                entity_name="visits",
                entity_id=str(visit.id),
                action="CREATE",
                changes=json.dumps({"senior_id": str(payload.senior_id), "care_manager_id": str(payload.care_manager_id) if payload.care_manager_id else None}),
            )
            await self.repo.session.commit()
        return to_visit_response(visit, care_manager)

    async def update_visit(self, visit_id: UUID, payload: VisitUpdate, *, actor=None) -> VisitResponse:
        row = await self.repo.get_by_id(visit_id)
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Visit not found")
        visit, _existing_cm = row
        data = payload.model_dump(exclude_unset=True)
        proof_photo = data.pop("proof_photo", None)
        if "care_manager_id" in data and data["care_manager_id"] is not None:
            assignee = await self._load_care_manager(data["care_manager_id"])
            await self._ensure_assignment_allowed(data.get("service_slug", visit.service_slug), assignee)
        new_status = data.get("status")
        if new_status in (VisitStatus.COMPLETED, VisitStatus.CHECKED_OUT):
            await self._ensure_can_complete(visit, actor, proof_photo)
        if new_status in (VisitStatus.CHECKED_IN, VisitStatus.IN_PROGRESS) and not data.get("started_at") and not visit.started_at:
            from datetime import datetime, timezone

            data["started_at"] = datetime.now(timezone.utc)
        if new_status in (VisitStatus.COMPLETED, VisitStatus.CHECKED_OUT) and not data.get("completed_at"):
            from datetime import datetime, timezone

            data["completed_at"] = datetime.now(timezone.utc)
        visit = await self.repo.update(visit, data)
        care_manager = None
        if visit.care_manager_id and self.care_repo:
            care_manager = await self.care_repo.get_by_id(visit.care_manager_id)
        if self.audit_repo:
            await self.audit_repo.record(
                entity_name="visits",
                entity_id=str(visit.id),
                action="UPDATE",
                changes=json.dumps({k: str(v) if v is not None else None for k, v in data.items()}),
            )
            await self.repo.session.commit()
        if new_status in (VisitStatus.COMPLETED, VisitStatus.CHECKED_OUT):
            await self._complete_linked_request(visit, actor, proof_photo)
        return to_visit_response(visit, care_manager)

    async def update_task(self, visit_id: UUID, task_id: UUID, payload: VisitTaskUpdate) -> VisitTaskResponse:
        task = await self.repo.get_task(visit_id, task_id)
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Visit task not found")
        task = await self.repo.update_task(task, {"is_completed": payload.is_completed})
        return VisitTaskResponse.model_validate(task)

    async def create_report(self, visit_id: UUID, payload: VisitReportCreate) -> VisitReportResponse:
        row = await self.repo.get_by_id(visit_id)
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Visit not found")
        report = await self.repo.create_report(
            visit_id=visit_id,
            summary=payload.summary,
            issues_noted=payload.issues_noted,
            proof_photo=payload.proof_photo,
        )
        if self.audit_repo:
            await self.audit_repo.record(
                entity_name="visit_reports",
                entity_id=str(report.id),
                action="CREATE",
                changes=json.dumps({"visit_id": str(visit_id)}),
            )
            await self.repo.session.commit()
        return VisitReportResponse.model_validate(report)

    async def _ensure_assignment_allowed(self, service_slug, care_manager) -> None:
        from app.modules.services.service_policy import ensure_can_assign, policy_role_for_staff_kind

        if care_manager is None:
            return
        ensure_can_assign(
            service_slug,
            policy_role_for_staff_kind(care_manager.staff_kind),
            companion_service_slugs=getattr(care_manager, "companion_service_slugs", None),
        )

    async def _ensure_can_complete(self, visit, actor, proof_photo: str | None) -> None:
        from app.modules.services.service_policy import ensure_can_finish, ensure_proof_photo, policy_role_for_user

        staff_kind = None
        if actor is not None and self.care_repo and getattr(actor, "id", None):
            profile = await self.care_repo.get_by_user_id(actor.id)
            staff_kind = profile.staff_kind if profile else None
        ensure_can_finish(getattr(visit, "service_slug", None), policy_role_for_user(actor, staff_kind))
        photo = proof_photo
        if not photo:
            reports = await self.repo.list_reports(visit.id)
            photo = next((row.proof_photo for row in reports if getattr(row, "proof_photo", None)), None)
        ensure_proof_photo(getattr(visit, "service_slug", None), photo)

    async def _complete_linked_request(self, visit, actor, proof_photo: str | None) -> None:
        from app.modules.services.repository import ServiceRepository
        from app.modules.services.service import ServiceManager

        photo = proof_photo
        if not photo:
            reports = await self.repo.list_reports(visit.id)
            photo = next((row.proof_photo for row in reports if getattr(row, "proof_photo", None)), None)
        await ServiceManager(ServiceRepository(self.repo.session), self.audit_repo).complete_from_job(
            request_id=getattr(visit, "service_request_id", None),
            senior_id=visit.senior_id,
            service_slug=getattr(visit, "service_slug", None),
            proof_photo=photo,
            actor=actor,
        )
