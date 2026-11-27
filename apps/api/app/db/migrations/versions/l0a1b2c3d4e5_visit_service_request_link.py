"""link visits to service requests

Revision ID: l0a1b2c3d4e5
Revises: k8b9c0d1e2f3
Create Date: 2026-11-23
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "l0a1b2c3d4e5"
down_revision: Union[str, None] = "k8b9c0d1e2f3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "visits",
        sa.Column("service_request_id", sa.UUID(), nullable=True),
    )
    op.create_foreign_key(
        "fk_visits_service_request_id",
        "visits",
        "service_requests",
        ["service_request_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_visits_service_request_id",
        "visits",
        ["service_request_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_visits_service_request_id", table_name="visits")
    op.drop_constraint("fk_visits_service_request_id", "visits", type_="foreignkey")
    op.drop_column("visits", "service_request_id")
