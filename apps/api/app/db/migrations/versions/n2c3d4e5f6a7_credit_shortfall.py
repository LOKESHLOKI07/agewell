"""credit shortfall on expenses and transactions

Revision ID: n2c3d4e5f6a7
Revises: m1b2c3d4e5f6
Create Date: 2026-11-30
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "n2c3d4e5f6a7"
down_revision: Union[str, None] = "m1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "service_expenses",
        sa.Column("deducted_amount", sa.Numeric(precision=12, scale=2), nullable=True),
    )
    op.add_column(
        "service_expenses",
        sa.Column(
            "shortfall_amount",
            sa.Numeric(precision=12, scale=2),
            nullable=False,
            server_default="0",
        ),
    )
    op.add_column(
        "credit_transactions",
        sa.Column(
            "shortfall_amount",
            sa.Numeric(precision=12, scale=2),
            nullable=False,
            server_default="0",
        ),
    )


def downgrade() -> None:
    op.drop_column("credit_transactions", "shortfall_amount")
    op.drop_column("service_expenses", "shortfall_amount")
    op.drop_column("service_expenses", "deducted_amount")
