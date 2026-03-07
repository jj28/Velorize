"""Add PO shortage fields and sales_history sale_date.

Revision ID: 0003_schema_improvements
Revises: 0002_forecast_working
Create Date: 2026-02-08
"""

from alembic import op
import sqlalchemy as sa

# revision identifiers
revision = "0003_schema_improvements"
down_revision = "0002_forecast_working"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── PO Line Items: shortage tracking ─────────────────────────
    op.add_column(
        "po_line_items",
        sa.Column("shortage_qty", sa.Numeric(10, 3), nullable=True),
    )
    op.add_column(
        "po_line_items",
        sa.Column("shortage_reason", sa.String(200), nullable=True),
    )
    op.add_column(
        "po_line_items",
        sa.Column("shortage_notes", sa.Text(), nullable=True),
    )

    # ── Sales History: add sale_date for daily granularity ────────
    # Add sale_date column (nullable first for backfill)
    op.add_column(
        "sales_history",
        sa.Column("sale_date", sa.Date(), nullable=True),
    )

    # Backfill sale_date from week_start_date for existing rows
    op.execute("UPDATE sales_history SET sale_date = week_start_date WHERE sale_date IS NULL")

    # Now make sale_date NOT NULL
    op.alter_column("sales_history", "sale_date", nullable=False)

    # Drop old unique constraint and add new one on (fg_id, sale_date)
    op.drop_constraint("uix_sales_fg_week", "sales_history", type_="unique")
    op.create_unique_constraint("uix_sales_fg_date", "sales_history", ["fg_id", "sale_date"])
    op.create_index("ix_sales_history_sale_date", "sales_history", ["sale_date"])


def downgrade() -> None:
    # ── Sales History: revert ─────────────────────────────────────
    op.drop_index("ix_sales_history_sale_date", table_name="sales_history")
    op.drop_constraint("uix_sales_fg_date", "sales_history", type_="unique")
    op.create_unique_constraint("uix_sales_fg_week", "sales_history", ["fg_id", "week_start_date"])
    op.drop_column("sales_history", "sale_date")

    # ── PO Line Items: revert ─────────────────────────────────────
    op.drop_column("po_line_items", "shortage_notes")
    op.drop_column("po_line_items", "shortage_reason")
    op.drop_column("po_line_items", "shortage_qty")
