"""Add storage_locations, inventory_transactions, consumption_approvals tables.

Revision ID: 0004_storage_and_consumption
Revises: 0003_schema_improvements
Create Date: 2026-02-10
"""

from alembic import op
import sqlalchemy as sa

# revision identifiers
revision = "0004_storage_and_consumption"
down_revision = "0003_schema_improvements"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── Storage Locations ──────────────────────────────────────────
    op.create_table(
        "storage_locations",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("name", sa.String(100), unique=True, nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )

    # Seed default storage locations
    op.execute(
        """
        INSERT INTO storage_locations (name, description, created_at, updated_at) VALUES
        ('Dry Store', 'Ambient temperature storage for dry goods', NOW(), NOW()),
        ('Cold Room', 'Refrigerated storage (2-8°C)', NOW(), NOW()),
        ('Freezer', 'Frozen storage (-18°C and below)', NOW(), NOW()),
        ('Ambient Shelf', 'Open shelf storage at room temperature', NOW(), NOW()),
        ('Staging Area', 'Temporary holding area for incoming/outgoing goods', NOW(), NOW())
        """
    )

    # ── Inventory Transactions ─────────────────────────────────────
    op.create_table(
        "inventory_transactions",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("transaction_type", sa.String(30), nullable=False),
        sa.Column("fg_id", sa.Integer(), sa.ForeignKey("finished_goods.id"), nullable=True),
        sa.Column("rm_id", sa.Integer(), sa.ForeignKey("raw_materials.id"), nullable=False, index=True),
        sa.Column("batch_id", sa.Integer(), sa.ForeignKey("inventory_batches.id"), nullable=False, index=True),
        sa.Column("quantity_consumed", sa.Numeric(10, 3), nullable=False),
        sa.Column("sales_history_id", sa.Integer(), sa.ForeignKey("sales_history.id"), nullable=True),
        sa.Column("approved_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )

    # ── Consumption Approvals ──────────────────────────────────────
    op.create_table(
        "consumption_approvals",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("sales_history_id", sa.Integer(), sa.ForeignKey("sales_history.id"), nullable=True),
        sa.Column("fg_id", sa.Integer(), sa.ForeignKey("finished_goods.id"), nullable=False, index=True),
        sa.Column("quantity_sold", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(20), server_default="pending", nullable=False),
        sa.Column("shortages_json", sa.JSON(), nullable=True),
        sa.Column("requested_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("approved_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("approved_at", sa.DateTime(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("consumption_approvals")
    op.drop_table("inventory_transactions")
    op.drop_table("storage_locations")
