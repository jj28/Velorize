"""Add forecast_working table for editable planning layer.

Revision ID: 0002_forecast_working
Revises: 0001_v31_rebuild
Create Date: 2026-02-08
"""

from alembic import op
import sqlalchemy as sa

# revision identifiers
revision = "0002_forecast_working"
down_revision = "0001_v31_rebuild"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "forecast_working",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("fg_id", sa.Integer(), sa.ForeignKey("finished_goods.id"), nullable=False),
        sa.Column("week_start_date", sa.Date(), nullable=False),
        sa.Column("forecasted_qty", sa.Integer(), nullable=False),
        sa.Column("statistical_qty", sa.Integer(), nullable=False),
        sa.Column("source", sa.String(20), nullable=False, server_default="statistical"),
        sa.Column("last_edited_by", sa.String(50), nullable=True),
        sa.Column("last_edited_at", sa.DateTime(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("fg_id", "week_start_date", name="uq_forecast_working_fg_week"),
    )
    op.create_index("ix_forecast_working_fg_id", "forecast_working", ["fg_id"])
    op.create_index("ix_forecast_working_week", "forecast_working", ["week_start_date"])


def downgrade() -> None:
    op.drop_index("ix_forecast_working_week", table_name="forecast_working")
    op.drop_index("ix_forecast_working_fg_id", table_name="forecast_working")
    op.drop_table("forecast_working")
