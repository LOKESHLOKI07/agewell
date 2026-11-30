"""service_cities table for super-admin city + tier control

Revision ID: m1b2c3d4e5f6
Revises: l0a1b2c3d4e5
Create Date: 2026-11-30
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "m1b2c3d4e5f6"
down_revision: Union[str, None] = "l0a1b2c3d4e5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "service_cities",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("slug", sa.String(), nullable=False),
        sa.Column("label", sa.String(), nullable=False),
        sa.Column("hint", sa.String(), nullable=False, server_default=""),
        sa.Column("tier", sa.String(), nullable=False, server_default="tier1"),
        sa.Column("keywords_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("min_lat", sa.Float(), nullable=True),
        sa.Column("max_lat", sa.Float(), nullable=True),
        sa.Column("min_lng", sa.Float(), nullable=True),
        sa.Column("max_lng", sa.Float(), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug"),
    )
    op.create_index("ix_service_cities_slug", "service_cities", ["slug"])

    op.execute(
        sa.text(
            """
            INSERT INTO service_cities (
              id, slug, label, hint, tier, keywords_json,
              min_lat, max_lat, min_lng, max_lng, sort_order, is_active
            ) VALUES
            (
              'a1111111-1111-4111-8111-111111111111'::uuid,
              'mumbai',
              'Mumbai',
              'Kandivali & Borivali',
              'tier1',
              '["kandivali","kandivli","borivali","borivli","mumbai"]',
              19.17, 19.28, 72.81, 72.9,
              0,
              true
            ),
            (
              'a2222222-2222-4222-8222-222222222222'::uuid,
              'chandrapur',
              'Chandrapur',
              'Warora, Bhadravati & Wani',
              'tier2',
              '["warora","bhadravati","chandrapur","wani"]',
              19.95, 20.35, 78.8, 79.25,
              1,
              true
            )
            """
        )
    )


def downgrade() -> None:
    op.drop_index("ix_service_cities_slug", table_name="service_cities")
    op.drop_table("service_cities")
