# Import all models for Alembic auto-generation
from app.models.base import Base
from app.models.user import User
from app.models.finished_good import FinishedGood
from app.models.raw_material import RawMaterial
from app.models.supplier import Supplier
from app.models.rm_supplier import RMSupplier
from app.models.bom import BOM
from app.models.sales_history import SalesHistory
from app.models.inventory_batch import InventoryBatch
from app.models.purchase_order import PurchaseOrder, POLineItem
from app.models.forecast import Forecast
from app.models.forecast_working import ForecastWorking
from app.models.demand_event import DemandEvent
from app.models.demand_profile import DemandProfile
from app.models.planning_parameter import PlanningParameter
from app.models.aop import AOPTarget
from app.models.storage_location import StorageLocation
from app.models.inventory_transaction import InventoryTransaction
from app.models.consumption_approval import ConsumptionApproval
