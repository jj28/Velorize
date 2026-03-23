"""Add composite indexes for FIFO queries and common lookups.

Revision ID: 0005_perf_indexes
Revises: 0004_storage_and_consumption
Create Date: 2026-03-23
"""

from alembic import op

# revision identifiers
revision = "0005_perf_indexes"
down_revision = "0004_storage_and_consumption"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # FIFO batch lookup: used by coverage, BOM explosion, safety stock
    op.create_index(
        "ix_inventory_batches_fifo",
        "inventory_batches",
        ["rm_id", "stock_category", "expiry_date"],
    )
    # Sales history lookup: used by forecast, dashboard, volatility
    op.create_index(
        "ix_sales_history_fg_week",
        "sales_history",
        ["fg_id", "week_start_date"],
    )
    # PO line items: used by GIT calculation
    op.create_index(
        "ix_po_line_items_rm_status",
        "po_line_items",
        ["rm_id", "line_status"],
    )


def downgrade() -> None:
    op.drop_index("ix_po_line_items_rm_status", table_name="po_line_items")
    op.drop_index("ix_sales_history_fg_week", table_name="sales_history")
    op.drop_index("ix_inventory_batches_fifo", table_name="inventory_batches")
