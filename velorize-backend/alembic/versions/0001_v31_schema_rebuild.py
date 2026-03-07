"""v3.1 schema rebuild — drop old domain tables, create 14 new tables

Revision ID: 0001_v31_rebuild
Revises: 392ac3c5e398
Create Date: 2026-02-07

Drops old product-centric tables and enums.
Creates v3.1 demand planning schema (FinishedGood, RawMaterial, BOM, etc.).
Preserves: users, customers.
"""

from alembic import op
import sqlalchemy as sa


revision = "0001_v31_rebuild"
down_revision = "392ac3c5e398"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # -------------------------------------------------------
    # 1. DROP OLD DEPENDENT TABLES (reverse FK order)
    # -------------------------------------------------------
    op.drop_index("ix_bom_components_id", table_name="bom_components")
    op.drop_index("ix_bom_components_component_product_id", table_name="bom_components")
    op.drop_index("ix_bom_components_bom_id", table_name="bom_components")
    op.drop_table("bom_components")

    op.drop_index("ix_stock_on_hand_product_id", table_name="stock_on_hand")
    op.drop_index("ix_stock_on_hand_id", table_name="stock_on_hand")
    op.drop_table("stock_on_hand")

    op.drop_index("ix_stock_movements_product_id", table_name="stock_movements")
    op.drop_index("ix_stock_movements_movement_date", table_name="stock_movements")
    op.drop_index("ix_stock_movements_id", table_name="stock_movements")
    op.drop_table("stock_movements")

    op.drop_index("ix_sales_orders_product_id", table_name="sales_orders")
    op.drop_index("ix_sales_orders_order_number", table_name="sales_orders")
    op.drop_index("ix_sales_orders_order_date", table_name="sales_orders")
    op.drop_index("ix_sales_orders_id", table_name="sales_orders")
    op.drop_index("ix_sales_orders_customer_id", table_name="sales_orders")
    op.drop_table("sales_orders")

    op.drop_index("ix_sales_actuals_transaction_date", table_name="sales_actuals")
    op.drop_index("ix_sales_actuals_product_id", table_name="sales_actuals")
    op.drop_index("ix_sales_actuals_invoice_number", table_name="sales_actuals")
    op.drop_index("ix_sales_actuals_id", table_name="sales_actuals")
    op.drop_index("ix_sales_actuals_customer_id", table_name="sales_actuals")
    op.drop_table("sales_actuals")

    op.drop_index("ix_marketing_calendar_start_date", table_name="marketing_calendar")
    op.drop_index("ix_marketing_calendar_id", table_name="marketing_calendar")
    op.drop_index("ix_marketing_calendar_event_code", table_name="marketing_calendar")
    op.drop_index("ix_marketing_calendar_end_date", table_name="marketing_calendar")
    op.drop_table("marketing_calendar")

    op.drop_index("ix_demand_forecasts_product_id", table_name="demand_forecasts")
    op.drop_index("ix_demand_forecasts_id", table_name="demand_forecasts")
    op.drop_index("ix_demand_forecasts_forecast_date", table_name="demand_forecasts")
    op.drop_table("demand_forecasts")

    op.drop_index("ix_bill_of_materials_product_id", table_name="bill_of_materials")
    op.drop_index("ix_bill_of_materials_id", table_name="bill_of_materials")
    op.drop_table("bill_of_materials")

    op.drop_index("ix_aop_targets_product_id", table_name="aop_targets")
    op.drop_index("ix_aop_targets_id", table_name="aop_targets")
    op.drop_index("ix_aop_targets_fiscal_year", table_name="aop_targets")
    op.drop_table("aop_targets")

    # -------------------------------------------------------
    # 2. DROP OLD BASE TABLES (products, suppliers)
    # -------------------------------------------------------
    op.drop_index("ix_products_sku", table_name="products")
    op.drop_index("ix_products_id", table_name="products")
    op.drop_table("products")

    op.drop_index("ix_suppliers_supplier_code", table_name="suppliers")
    op.drop_index("ix_suppliers_id", table_name="suppliers")
    op.drop_table("suppliers")

    # -------------------------------------------------------
    # 3. DROP OLD ENUM TYPES
    # -------------------------------------------------------
    sa.Enum(name="productcategory").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="productstatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="unitofmeasure").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="suppliertype").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="supplierstatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="aopperiod").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="aopcategory").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="aopstatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="forecastmethod").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="forecasttype").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="forecaststatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="promotype").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="promochannel").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="promostatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="saleschannel").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="orderstatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="paymentstatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="movementtype").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="movementstatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="stocklocation").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="stockstatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="componenttype").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="bomstatus").drop(op.get_bind(), checkfirst=True)

    # -------------------------------------------------------
    # 4. CREATE NEW TABLES (FK dependency order)
    # -------------------------------------------------------

    # --- finished_goods (no deps) ---
    op.create_table(
        "finished_goods",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("fg_name", sa.String(100), nullable=False),
        sa.Column("fg_sku", sa.String(30), nullable=False),
        sa.Column("category", sa.String(50), nullable=False),
        sa.Column("size", sa.String(20), nullable=False, server_default="Regular"),
        sa.Column("selling_price", sa.Numeric(8, 2), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_finished_goods_id", "finished_goods", ["id"])
    op.create_index("ix_finished_goods_fg_sku", "finished_goods", ["fg_sku"], unique=True)

    # --- raw_materials (no deps) ---
    op.create_table(
        "raw_materials",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("rm_name", sa.String(100), nullable=False),
        sa.Column("rm_sku", sa.String(30), nullable=False),
        sa.Column("category", sa.String(50), nullable=False),
        sa.Column("sub_category", sa.String(50), nullable=True),
        sa.Column("unit_of_measure", sa.String(20), nullable=False),
        sa.Column("is_perishable", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("default_shelf_life_months", sa.Integer(), nullable=True),
        sa.Column("storage_type", sa.String(30), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_raw_materials_id", "raw_materials", ["id"])
    op.create_index("ix_raw_materials_rm_sku", "raw_materials", ["rm_sku"], unique=True)

    # --- suppliers (recreated — simpler structure) ---
    op.create_table(
        "suppliers",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("supplier_name", sa.String(100), nullable=False),
        sa.Column("supplier_code", sa.String(20), nullable=False),
        sa.Column("contact_person", sa.String(100), nullable=True),
        sa.Column("phone", sa.String(30), nullable=True),
        sa.Column("email", sa.String(100), nullable=True),
        sa.Column("payment_terms", sa.String(50), nullable=True),
        sa.Column("delivery_days", sa.String(50), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_suppliers_id", "suppliers", ["id"])
    op.create_index("ix_suppliers_supplier_code", "suppliers", ["supplier_code"], unique=True)

    # --- demand_profiles (no deps) ---
    op.create_table(
        "demand_profiles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("profile_code", sa.String(30), nullable=False),
        sa.Column("profile_name", sa.String(100), nullable=False),
        sa.Column("mon_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("tue_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("wed_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("thu_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("fri_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("sat_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("sun_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_demand_profiles_id", "demand_profiles", ["id"])
    op.create_index("ix_demand_profiles_profile_code", "demand_profiles", ["profile_code"], unique=True)

    # --- planning_parameters (no deps) ---
    op.create_table(
        "planning_parameters",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("param_key", sa.String(50), nullable=False),
        sa.Column("param_value", sa.String(200), nullable=False),
        sa.Column("scope_type", sa.String(20), nullable=False, server_default="global"),
        sa.Column("scope_id", sa.String(50), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("param_key", "scope_type", "scope_id", name="uix_param_key_scope"),
    )
    op.create_index("ix_planning_parameters_id", "planning_parameters", ["id"])
    op.create_index("ix_planning_parameters_param_key", "planning_parameters", ["param_key"])

    # --- rm_suppliers (FK: raw_materials, suppliers) ---
    op.create_table(
        "rm_suppliers",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("rm_id", sa.Integer(), nullable=False),
        sa.Column("supplier_id", sa.Integer(), nullable=False),
        sa.Column("unit_cost", sa.Numeric(10, 2), nullable=False),
        sa.Column("lead_time_days", sa.Integer(), nullable=False),
        sa.Column("min_order_qty", sa.Numeric(10, 2), nullable=False, server_default="1.0"),
        sa.Column("order_increment", sa.Numeric(10, 2), nullable=True),
        sa.Column("is_preferred", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("effective_from", sa.Date(), nullable=False),
        sa.Column("effective_to", sa.Date(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["rm_id"], ["raw_materials.id"]),
        sa.ForeignKeyConstraint(["supplier_id"], ["suppliers.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("rm_id", "supplier_id", "effective_from", name="uix_rm_supplier_effective"),
    )
    op.create_index("ix_rm_suppliers_id", "rm_suppliers", ["id"])
    op.create_index("ix_rm_suppliers_rm_id", "rm_suppliers", ["rm_id"])
    op.create_index("ix_rm_suppliers_supplier_id", "rm_suppliers", ["supplier_id"])

    # --- bom (FK: finished_goods, raw_materials) ---
    op.create_table(
        "bom",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("fg_id", sa.Integer(), nullable=False),
        sa.Column("rm_id", sa.Integer(), nullable=False),
        sa.Column("quantity_per_unit", sa.Numeric(10, 4), nullable=False),
        sa.Column("yield_factor", sa.Numeric(5, 2), nullable=False, server_default="1.00"),
        sa.Column("is_optional", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("effective_from", sa.Date(), nullable=False),
        sa.Column("effective_to", sa.Date(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["fg_id"], ["finished_goods.id"]),
        sa.ForeignKeyConstraint(["rm_id"], ["raw_materials.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_bom_id", "bom", ["id"])
    op.create_index("ix_bom_fg_id", "bom", ["fg_id"])
    op.create_index("ix_bom_rm_id", "bom", ["rm_id"])

    # --- purchase_orders (FK: suppliers) ---
    op.create_table(
        "purchase_orders",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("po_number", sa.String(30), nullable=False),
        sa.Column("supplier_id", sa.Integer(), nullable=False),
        sa.Column("order_date", sa.Date(), nullable=False),
        sa.Column("expected_delivery", sa.Date(), nullable=False),
        sa.Column("actual_delivery", sa.Date(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default="draft"),
        sa.Column("total_cost", sa.Numeric(12, 2), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["supplier_id"], ["suppliers.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_purchase_orders_id", "purchase_orders", ["id"])
    op.create_index("ix_purchase_orders_po_number", "purchase_orders", ["po_number"], unique=True)
    op.create_index("ix_purchase_orders_supplier_id", "purchase_orders", ["supplier_id"])

    # --- po_line_items (FK: purchase_orders, raw_materials) ---
    op.create_table(
        "po_line_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("po_id", sa.Integer(), nullable=False),
        sa.Column("rm_id", sa.Integer(), nullable=False),
        sa.Column("ordered_qty", sa.Numeric(10, 3), nullable=False),
        sa.Column("unit_cost", sa.Numeric(10, 2), nullable=False),
        sa.Column("received_qty", sa.Numeric(10, 3), nullable=True),
        sa.Column("line_status", sa.String(20), nullable=False, server_default="ordered"),
        sa.ForeignKeyConstraint(["po_id"], ["purchase_orders.id"]),
        sa.ForeignKeyConstraint(["rm_id"], ["raw_materials.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_po_line_items_id", "po_line_items", ["id"])
    op.create_index("ix_po_line_items_po_id", "po_line_items", ["po_id"])
    op.create_index("ix_po_line_items_rm_id", "po_line_items", ["rm_id"])

    # --- forecast (FK: finished_goods) ---
    op.create_table(
        "forecast",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("fg_id", sa.Integer(), nullable=False),
        sa.Column("week_start_date", sa.Date(), nullable=False),
        sa.Column("forecasted_qty", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(10), nullable=False),
        sa.Column("forecast_method", sa.String(30), nullable=False),
        sa.Column("is_manual_override", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_by", sa.String(50), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["fg_id"], ["finished_goods.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_forecast_id", "forecast", ["id"])
    op.create_index("ix_forecast_fg_id", "forecast", ["fg_id"])
    op.create_index("ix_forecast_week_start_date", "forecast", ["week_start_date"])

    # --- demand_events (FK: finished_goods, demand_profiles) ---
    op.create_table(
        "demand_events",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("event_name", sa.String(100), nullable=False),
        sa.Column("event_type", sa.String(30), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("adjustment_factor", sa.Numeric(5, 2), nullable=False),
        sa.Column("affected_fg_id", sa.Integer(), nullable=True),
        sa.Column("demand_profile_id", sa.Integer(), nullable=True),
        sa.Column("is_recurring", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["affected_fg_id"], ["finished_goods.id"]),
        sa.ForeignKeyConstraint(["demand_profile_id"], ["demand_profiles.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_demand_events_id", "demand_events", ["id"])
    op.create_index("ix_demand_events_start_date", "demand_events", ["start_date"])
    op.create_index("ix_demand_events_end_date", "demand_events", ["end_date"])

    # --- sales_history (FK: finished_goods, demand_events) ---
    op.create_table(
        "sales_history",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("fg_id", sa.Integer(), nullable=False),
        sa.Column("week_start_date", sa.Date(), nullable=False),
        sa.Column("quantity_sold", sa.Integer(), nullable=False),
        sa.Column("event_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["fg_id"], ["finished_goods.id"]),
        sa.ForeignKeyConstraint(["event_id"], ["demand_events.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("fg_id", "week_start_date", name="uix_sales_fg_week"),
    )
    op.create_index("ix_sales_history_id", "sales_history", ["id"])
    op.create_index("ix_sales_history_fg_id", "sales_history", ["fg_id"])
    op.create_index("ix_sales_history_week_start_date", "sales_history", ["week_start_date"])

    # --- inventory_batches (FK: raw_materials, suppliers, po_line_items) ---
    op.create_table(
        "inventory_batches",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("batch_code", sa.String(30), nullable=False),
        sa.Column("rm_id", sa.Integer(), nullable=False),
        sa.Column("supplier_id", sa.Integer(), nullable=True),
        sa.Column("po_line_id", sa.Integer(), nullable=True),
        sa.Column("quantity_received", sa.Numeric(10, 3), nullable=False),
        sa.Column("quantity_remaining", sa.Numeric(10, 3), nullable=False),
        sa.Column("received_date", sa.Date(), nullable=False),
        sa.Column("expiry_date", sa.Date(), nullable=True),
        sa.Column("batch_cost", sa.Numeric(10, 2), nullable=True),
        sa.Column("stock_category", sa.String(20), nullable=False, server_default="Unrestricted"),
        sa.Column("storage_location", sa.String(50), nullable=False),
        sa.Column("disposed_qty", sa.Numeric(10, 3), nullable=False, server_default="0"),
        sa.Column("disposed_date", sa.Date(), nullable=True),
        sa.Column("disposal_reason", sa.String(100), nullable=True),
        sa.ForeignKeyConstraint(["rm_id"], ["raw_materials.id"]),
        sa.ForeignKeyConstraint(["supplier_id"], ["suppliers.id"]),
        sa.ForeignKeyConstraint(["po_line_id"], ["po_line_items.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_inventory_batches_id", "inventory_batches", ["id"])
    op.create_index("ix_inventory_batches_batch_code", "inventory_batches", ["batch_code"], unique=True)
    op.create_index("ix_inventory_batches_rm_id", "inventory_batches", ["rm_id"])
    op.create_index("ix_inventory_batches_expiry_date", "inventory_batches", ["expiry_date"])

    # --- aop_targets (FK: finished_goods) ---
    op.create_table(
        "aop_targets",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("fg_id", sa.Integer(), nullable=True),
        sa.Column("category", sa.String(50), nullable=True),
        sa.Column("period_type", sa.String(10), nullable=False),
        sa.Column("period_start", sa.Date(), nullable=False),
        sa.Column("period_end", sa.Date(), nullable=False),
        sa.Column("target_qty", sa.Integer(), nullable=False),
        sa.Column("target_revenue", sa.Numeric(12, 2), nullable=False),
        sa.Column("target_cogs", sa.Numeric(12, 2), nullable=True),
        sa.Column("target_margin_pct", sa.Numeric(5, 2), nullable=True),
        sa.Column("fiscal_year", sa.Integer(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["fg_id"], ["finished_goods.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("fg_id", "category", "period_start", name="uix_aop_fg_cat_period"),
    )
    op.create_index("ix_aop_targets_id", "aop_targets", ["id"])
    op.create_index("ix_aop_targets_fg_id", "aop_targets", ["fg_id"])
    op.create_index("ix_aop_targets_fiscal_year", "aop_targets", ["fiscal_year"])


def downgrade() -> None:
    # Drop new tables in reverse order
    op.drop_table("aop_targets")
    op.drop_table("inventory_batches")
    op.drop_table("sales_history")
    op.drop_table("demand_events")
    op.drop_table("forecast")
    op.drop_table("po_line_items")
    op.drop_table("purchase_orders")
    op.drop_table("bom")
    op.drop_table("rm_suppliers")
    op.drop_table("planning_parameters")
    op.drop_table("demand_profiles")
    op.drop_table("suppliers")
    op.drop_table("raw_materials")
    op.drop_table("finished_goods")

    # NOTE: Downgrade does not recreate old tables.
    # Use the initial migration to restore old schema if needed.
