from fastapi import APIRouter
from app.api.v1.endpoints import (
    auth,
    users,
    finished_goods,
    raw_materials,
    suppliers,
    rm_suppliers,
    bom,
    sales_history,
    inventory_batches,
    purchase_orders,
    demand_events,
    demand_profiles,
    planning_parameters,
    aop_targets,
    planning,
    storage_locations,
)

api_router = APIRouter()

# Auth & Users (kept from original)
api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(users.router, prefix="/users", tags=["Users"])

# Master Data CRUD
api_router.include_router(finished_goods.router, prefix="/finished-goods", tags=["Finished Goods"])
api_router.include_router(raw_materials.router, prefix="/raw-materials", tags=["Raw Materials"])
api_router.include_router(suppliers.router, prefix="/suppliers", tags=["Suppliers"])
api_router.include_router(rm_suppliers.router, prefix="/rm-suppliers", tags=["RM-Supplier Links"])
api_router.include_router(bom.router, prefix="/bom", tags=["Bill of Materials"])
api_router.include_router(storage_locations.router, prefix="/storage-locations", tags=["Storage Locations"])

# Transactional Data
api_router.include_router(sales_history.router, prefix="/sales-history", tags=["Sales History"])
api_router.include_router(inventory_batches.router, prefix="/inventory", tags=["Inventory Batches"])
api_router.include_router(purchase_orders.router, prefix="/purchase-orders", tags=["Purchase Orders"])

# Planning Configuration
api_router.include_router(demand_events.router, prefix="/demand-events", tags=["Demand Events"])
api_router.include_router(demand_profiles.router, prefix="/demand-profiles", tags=["Demand Profiles"])
api_router.include_router(planning_parameters.router, prefix="/planning-parameters", tags=["Planning Parameters"])
api_router.include_router(aop_targets.router, prefix="/aop-targets", tags=["AOP Targets"])

# Computation Endpoints (P1-P8)
api_router.include_router(planning.router, prefix="/planning", tags=["Planning & Analysis"])


# Health check endpoint
@api_router.get("/status")
def api_status():
    return {"status": "API v1 is running", "version": "3.1.0"}
