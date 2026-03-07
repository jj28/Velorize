#!/usr/bin/env python3
"""
Seed script for Malaysian F&B perishable goods sample data.
Prices in Malaysian Ringgit (RM)
"""

import sys
from pathlib import Path
from datetime import datetime, date, timedelta
from decimal import Decimal
import random

sys.path.append(str(Path(__file__).parent))

from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.models.user import User
from app.models.product import Product, ProductCategory, ProductStatus, UnitOfMeasure
from app.models.customer import Customer, CustomerType, CustomerStatus
from app.models.supplier import Supplier, SupplierType, SupplierStatus
from app.models.sales import SalesOrder, SalesActual, OrderStatus, PaymentStatus, SalesChannel
from app.models.inventory import StockOnHand, StockMovement, StockLocation, StockStatus, MovementType, MovementStatus
from app.models.forecast import DemandForecast, ForecastMethod, ForecastType, ForecastStatus
from app.models.marketing import MarketingCalendar, PromoType, PromoChannel, PromoStatus

def seed_all():
    db = SessionLocal()
    try:
        # Get admin user
        admin = db.query(User).filter(User.username == "admin").first()
        if not admin:
            print("❌ Admin user not found. Run create_admin_user.py first.")
            return False
        
        # Create Suppliers
        suppliers_data = [
            ("SUP-SEA-001", "Ocean Fresh Seafood Sdn Bhd", SupplierType.RAW_MATERIAL, "Tan Ah Kow", "sales@oceanfresh.my", "+60-3-7890-1234", "Lot 15, Pelabuhan Klang", "Port Klang", "Selangor", "42000", 30, 2, True, "A"),
            ("SUP-SEA-002", "Nordic Salmon Imports", SupplierType.RAW_MATERIAL, "Ahmad Razak", "import@nordicsalmon.my", "+60-3-5678-9012", "Block A, KLIA Cargo", "Sepang", "Selangor", "64000", 45, 5, True, "A+"),
            ("SUP-SEA-003", "Sabah Prawn Farm Sdn Bhd", SupplierType.RAW_MATERIAL, "Wong Mei Ling", "orders@sabahprawn.my", "+60-88-234-567", "Jalan Coastal", "Sandakan", "Sabah", "90000", 30, 3, True, "A"),
            ("SUP-DAI-001", "Farm Fresh Dairies Sdn Bhd", SupplierType.RAW_MATERIAL, "Lim Chee Keong", "supply@farmfresh.my", "+60-6-765-4321", "Lot 88, Nilai Industrial", "Nilai", "N. Sembilan", "71800", 14, 1, True, "A"),
            ("SUP-DAI-002", "Dutch Lady Malaysia", SupplierType.RAW_MATERIAL, "Siti Aminah", "b2b@dutchlady.my", "+60-3-8765-4321", "Jalan Industri PJ", "Petaling Jaya", "Selangor", "46100", 30, 2, True, "A+"),
            ("SUP-VEG-001", "Cameron Highlands Fresh", SupplierType.RAW_MATERIAL, "Raj Kumar", "orders@cameronfresh.my", "+60-5-491-2345", "Lot 23, Brinchang", "Cameron Highlands", "Pahang", "39100", 7, 1, True, "A"),
            ("SUP-VEG-002", "Pasar Borong Selayang", SupplierType.RAW_MATERIAL, "Muthu Samy", "wholesale@selayang.my", "+60-3-6138-9999", "Block C, Pasar Borong", "Selayang", "Selangor", "68100", 7, 1, False, "B+"),
            ("SUP-VEG-003", "Johor Organic Farms", SupplierType.RAW_MATERIAL, "Lee Siew Mei", "organic@johorfarns.my", "+60-7-234-5678", "Lot 45, Kota Tinggi", "Kota Tinggi", "Johor", "81900", 14, 2, True, "A"),
            ("SUP-PRO-001", "Ayamas Food Corporation", SupplierType.RAW_MATERIAL, "Zainal Abidin", "supply@ayamas.my", "+60-3-5510-1234", "Jalan Perusahaan", "Shah Alam", "Selangor", "40000", 30, 2, True, "A+"),
            ("SUP-PRO-002", "Kualiti Meat Sdn Bhd", SupplierType.RAW_MATERIAL, "Hassan Ibrahim", "orders@kualitimeat.my", "+60-3-8912-3456", "Lot 12, Puchong Industrial", "Puchong", "Selangor", "47100", 21, 2, True, "A"),
            ("SUP-FRU-001", "Tropical Fruits Malaysia", SupplierType.RAW_MATERIAL, "Chong Wei Ming", "sales@tropicalfruits.my", "+60-9-567-8901", "Lot 78, Raub", "Raub", "Pahang", "27600", 7, 1, True, "A"),
            ("SUP-FRU-002", "Sarawak Exotic Fruits", SupplierType.RAW_MATERIAL, "James Ting", "export@sarawakfruits.my", "+60-82-345-678", "Jalan Padungan", "Kuching", "Sarawak", "93100", 14, 3, False, "B+"),
            ("SUP-PKG-001", "Eco Pack Solutions", SupplierType.PACKAGING, "Ng Siew Ling", "sales@ecopack.my", "+60-3-7654-3210", "Lot 56, Rawang Industrial", "Rawang", "Selangor", "48000", 30, 7, True, "A"),
            ("SUP-LOG-001", "Cold Chain Logistics MY", SupplierType.LOGISTICS, "Ravi Shankar", "ops@coldchainlog.my", "+60-3-5678-1234", "Lot 99, KLIA Logistics", "Sepang", "Selangor", "64000", 30, 1, True, "A+"),
            ("SUP-TOF-001", "Yeo Hiap Seng Tofu", SupplierType.RAW_MATERIAL, "Yeo Boon Kiat", "supply@yhstofu.my", "+60-3-6789-0123", "Lot 34, Sungai Buloh", "Sungai Buloh", "Selangor", "47000", 14, 1, True, "A"),
            ("SUP-EGG-001", "Lay Hong Berhad", SupplierType.RAW_MATERIAL, "Tan Lay Hong", "orders@layhong.my", "+60-3-3345-6789", "Jalan Perusahaan Klang", "Klang", "Selangor", "41200", 14, 1, True, "A"),
            ("SUP-MUS-001", "Genting Mushroom Farm", SupplierType.RAW_MATERIAL, "Lim Ah Huat", "sales@gentingmushroom.my", "+60-3-6101-2345", "Lot 12, Genting Sempah", "Bentong", "Pahang", "28700", 7, 1, True, "A"),
            ("SUP-BEV-001", "F&N Beverages Sdn Bhd", SupplierType.RAW_MATERIAL, "Chen Wei Lin", "b2b@fn.com.my", "+60-3-7956-1234", "Jalan Tandang", "Petaling Jaya", "Selangor", "46050", 30, 3, True, "A+"),
            ("SUP-RIC-001", "Bernas Rice Trading", SupplierType.RAW_MATERIAL, "Mohd Rizal", "supply@bernas.my", "+60-3-2034-5678", "Jalan Ampang", "Kuala Lumpur", "WP KL", "50450", 30, 5, True, "A"),
            ("SUP-SPE-001", "Spice Island Trading", SupplierType.RAW_MATERIAL, "Anand Kumar", "orders@spiceisland.my", "+60-4-262-1234", "Lebuh Pantai", "George Town", "Penang", "10300", 14, 2, True, "A"),
        ]
        
        suppliers = []
        for code, name, stype, contact, email, phone, addr, city, state, postal, terms, lead, pref, rating in suppliers_data:
            s = Supplier(supplier_code=code, name=name, type=stype, status=SupplierStatus.ACTIVE,
                        contact_person=contact, email=email, phone=phone, address_line1=addr,
                        city=city, state=state, postal_code=postal, country="Malaysia",
                        business_registration_number=f"20{random.randint(10,23)}01{random.randint(10000,99999)}",
                        payment_terms_days=terms, lead_time_days=lead, is_preferred=pref,
                        quality_rating=rating, halal_certified=True)
            db.add(s)
            suppliers.append(s)
        db.commit()
        print(f"✅ Created {len(suppliers)} suppliers")
        
        # Create Products
        products_data = [
            ("SEA-SAL-001", "Norwegian Salmon Fillet", ProductCategory.PROTEINS, UnitOfMeasure.KG, 85.00, 128.00, 5, 3, 5, True, "0-4°C", 50),
            ("SEA-SAL-002", "Salmon Sashimi Grade", ProductCategory.PROTEINS, UnitOfMeasure.KG, 120.00, 180.00, 5, 2, 3, True, "-2-0°C", 30),
            ("SEA-PRW-001", "Tiger Prawns Large", ProductCategory.PROTEINS, UnitOfMeasure.KG, 55.00, 82.00, 3, 2, 4, True, "0-4°C", 40),
            ("SEA-PRW-002", "White Prawns Medium", ProductCategory.PROTEINS, UnitOfMeasure.KG, 35.00, 52.00, 2, 2, 4, True, "0-4°C", 60),
            ("SEA-FSH-001", "Siakap Whole", ProductCategory.PROTEINS, UnitOfMeasure.KG, 28.00, 42.00, 2, 2, 3, True, "0-4°C", 35),
            ("DAI-MLK-001", "Farm Fresh Milk 1L", ProductCategory.BEVERAGES, UnitOfMeasure.LITRE, 5.50, 7.90, 1, 3, 14, True, "2-6°C", 200),
            ("DAI-MLK-002", "Dutch Lady UHT 1L", ProductCategory.BEVERAGES, UnitOfMeasure.LITRE, 4.80, 6.90, 2, 5, 180, False, "Room", 300),
            ("DAI-YOG-001", "Greek Yogurt 500g", ProductCategory.BEVERAGES, UnitOfMeasure.PIECE, 8.50, 12.90, 2, 3, 21, True, "2-6°C", 100),
            ("DAI-CHE-001", "Cheddar Cheese 250g", ProductCategory.FINISHED_GOODS, UnitOfMeasure.PIECE, 12.00, 18.90, 7, 7, 90, True, "2-6°C", 80),
            ("DAI-BUT-001", "Salted Butter 250g", ProductCategory.FINISHED_GOODS, UnitOfMeasure.PIECE, 9.00, 13.90, 3, 5, 60, True, "2-6°C", 120),
            ("VEG-KAN-001", "Kangkung 500g", ProductCategory.VEGETABLES, UnitOfMeasure.PACK, 2.50, 4.50, 1, 1, 3, True, "4-8°C", 100),
            ("VEG-PAK-001", "Pak Choy 500g", ProductCategory.VEGETABLES, UnitOfMeasure.PACK, 3.00, 5.50, 1, 1, 5, True, "4-8°C", 80),
            ("VEG-TOM-001", "Tomatoes Cameron 1kg", ProductCategory.VEGETABLES, UnitOfMeasure.KG, 4.50, 7.90, 1, 2, 7, True, "8-12°C", 150),
            ("VEG-CAR-001", "Carrots Cameron 1kg", ProductCategory.VEGETABLES, UnitOfMeasure.KG, 3.50, 5.90, 1, 3, 14, True, "4-8°C", 100),
            ("VEG-BRO-001", "Broccoli 500g", ProductCategory.VEGETABLES, UnitOfMeasure.PACK, 5.00, 8.90, 1, 2, 7, True, "4-8°C", 60),
            ("VEG-MUS-001", "Button Mushrooms 200g", ProductCategory.VEGETABLES, UnitOfMeasure.PACK, 4.00, 6.90, 1, 2, 5, True, "2-4°C", 80),
            ("PRO-CHK-001", "Ayamas Chicken Whole", ProductCategory.PROTEINS, UnitOfMeasure.PIECE, 12.00, 18.90, 2, 2, 5, True, "0-4°C", 100),
            ("PRO-CHK-002", "Chicken Breast 500g", ProductCategory.PROTEINS, UnitOfMeasure.PACK, 9.00, 14.90, 2, 2, 4, True, "0-4°C", 80),
            ("PRO-BEF-001", "Beef Striploin 500g", ProductCategory.PROTEINS, UnitOfMeasure.PACK, 45.00, 68.00, 3, 3, 7, True, "0-4°C", 40),
            ("PRO-BEF-002", "Minced Beef 500g", ProductCategory.PROTEINS, UnitOfMeasure.PACK, 18.00, 28.00, 2, 2, 3, True, "0-4°C", 50),
            ("PRO-TOF-001", "Silken Tofu 300g", ProductCategory.PROTEINS, UnitOfMeasure.PIECE, 1.80, 2.90, 1, 2, 7, True, "2-6°C", 150),
            ("PRO-TOF-002", "Firm Tofu 300g", ProductCategory.PROTEINS, UnitOfMeasure.PIECE, 2.00, 3.20, 1, 2, 10, True, "2-6°C", 120),
            ("PRO-EGG-001", "Kampung Eggs 10pcs", ProductCategory.PROTEINS, UnitOfMeasure.PACK, 6.50, 9.90, 1, 3, 21, True, "4-8°C", 200),
            ("FRU-BAN-001", "Pisang Berangan 1kg", ProductCategory.FINISHED_GOODS, UnitOfMeasure.KG, 4.00, 6.90, 1, 2, 5, True, "12-15°C", 100),
            ("FRU-PAP-001", "Papaya Eksotika 1kg", ProductCategory.FINISHED_GOODS, UnitOfMeasure.KG, 3.50, 5.90, 1, 2, 7, True, "10-13°C", 80),
            ("FRU-MAN-001", "Mango Harumanis 1kg", ProductCategory.FINISHED_GOODS, UnitOfMeasure.KG, 15.00, 25.00, 2, 2, 5, True, "10-13°C", 50),
            ("FRU-WAT-001", "Watermelon Whole", ProductCategory.FINISHED_GOODS, UnitOfMeasure.PIECE, 8.00, 12.90, 1, 2, 14, True, "10-15°C", 40),
            ("FRU-ORA-001", "Mandarin Oranges 1kg", ProductCategory.FINISHED_GOODS, UnitOfMeasure.KG, 6.00, 9.90, 3, 3, 21, True, "4-8°C", 100),
        ]
        
        products = []
        for sku, name, cat, uom, cost, price, lead, safety, shelf, perish, temp, reorder in products_data:
            p = Product(sku=sku, name=name, category=cat, status=ProductStatus.ACTIVE,
                       base_uom=uom, standard_cost=Decimal(str(cost)), selling_price=Decimal(str(price)),
                       supplier_lead_time=lead, safety_stock_days=safety, shelf_life_days=shelf,
                       is_perishable=perish, storage_temperature=temp, has_bom=False,
                       reorder_level=Decimal(str(reorder)))
            db.add(p)
            products.append(p)
        db.commit()
        for p in products: db.refresh(p)
        print(f"✅ Created {len(products)} products")
        
        # Create Customers
        customers_data = [
            ("CUS-RET-001", "Jaya Grocer Sdn Bhd", CustomerType.RETAIL, "Tan Mei Ling", "procurement@jayagrocer.my", "+60-3-7960-1234", "The Starling Mall", "Petaling Jaya", "Selangor", 30, 500000, True),
            ("CUS-RET-002", "Village Grocer", CustomerType.RETAIL, "Sarah Wong", "buying@villagegrocer.my", "+60-3-2282-1234", "Bangsar Village II", "Kuala Lumpur", "WP KL", 30, 300000, True),
            ("CUS-RET-003", "Ben's Independent Grocer", CustomerType.RETAIL, "Benjamin Yap", "orders@bensgrocer.my", "+60-3-2095-5678", "Publika Gallery", "Kuala Lumpur", "WP KL", 21, 250000, True),
            ("CUS-RET-004", "AEON Big Malaysia", CustomerType.RETAIL, "Hideki Tanaka", "procurement@aeonbig.my", "+60-3-5636-1234", "Mid Valley", "Kuala Lumpur", "WP KL", 45, 1000000, True),
            ("CUS-FSV-001", "Sushi Zanmai", CustomerType.FOOD_SERVICE, "Yamamoto Ken", "supply@sushizanmai.my", "+60-3-2166-1234", "Pavilion KL", "Kuala Lumpur", "WP KL", 14, 200000, True),
            ("CUS-FSV-002", "Secret Recipe", CustomerType.FOOD_SERVICE, "Steven Sim", "procurement@secretrecipe.my", "+60-3-7803-1234", "Sunway Pyramid", "Subang Jaya", "Selangor", 21, 150000, True),
            ("CUS-FSV-003", "Nando's Malaysia", CustomerType.FOOD_SERVICE, "Ahmad Farid", "supply@nandos.my", "+60-3-7726-1234", "Menara Axis PJ", "Petaling Jaya", "Selangor", 30, 300000, True),
            ("CUS-FSV-004", "Restoran Rebung", CustomerType.FOOD_SERVICE, "Chef Ismail", "orders@rebung.my", "+60-3-2276-1234", "Jalan Bangkung", "Kuala Lumpur", "WP KL", 14, 80000, False),
            ("CUS-FSV-005", "Madam Kwan's", CustomerType.FOOD_SERVICE, "Kwan Swee Lian", "procurement@madamkwans.my", "+60-3-2163-1234", "KLCC Suria", "Kuala Lumpur", "WP KL", 21, 120000, True),
            ("CUS-WHL-001", "Tong Huat Trading", CustomerType.WHOLESALE, "Tong Ah Huat", "orders@tonghuat.my", "+60-3-6277-1234", "Pasar Borong Selayang", "Selayang", "Selangor", 7, 200000, False),
            ("CUS-WHL-002", "Syarikat Makanan Segar", CustomerType.WHOLESALE, "Razak Osman", "sales@makanansegar.my", "+60-3-5569-1234", "Klang Industrial", "Klang", "Selangor", 14, 350000, True),
            ("CUS-WHL-003", "Penang Fresh Market", CustomerType.WHOLESALE, "Lim Boon Seng", "procurement@penangfresh.my", "+60-4-261-1234", "Jalan Magazine", "George Town", "Penang", 14, 180000, False),
            ("CUS-ONL-001", "HappyFresh Malaysia", CustomerType.ONLINE, "Guillem Segarra", "supply@happyfresh.my", "+60-3-2770-1234", "Menara KEN TTDI", "Kuala Lumpur", "WP KL", 14, 400000, True),
            ("CUS-ONL-002", "GrabMart", CustomerType.ONLINE, "Cheryl Goh", "merchants@grab.com", "+60-3-2302-1234", "Quill City Mall", "Kuala Lumpur", "WP KL", 7, 500000, True),
            ("CUS-ONL-003", "Potboy Groceries", CustomerType.ONLINE, "Tan Wei Liang", "partners@potboy.com", "+60-3-8605-1234", "Sunway Geo", "Subang Jaya", "Selangor", 14, 150000, False),
            ("CUS-HTL-001", "Mandarin Oriental KL", CustomerType.FOOD_SERVICE, "Chef Marcus Low", "purchasing@mohg.com", "+60-3-2380-8888", "KLCC", "Kuala Lumpur", "WP KL", 30, 600000, True),
            ("CUS-HTL-002", "Ritz-Carlton KL", CustomerType.FOOD_SERVICE, "Chef Ahmad", "procurement@ritzcarlton.com", "+60-3-2142-8000", "168 Jalan Imbi", "Kuala Lumpur", "WP KL", 30, 500000, True),
            ("CUS-CAT-001", "Big Onion Caterer", CustomerType.FOOD_SERVICE, "Datuk Fazley", "orders@bigonion.my", "+60-3-7880-1234", "Kota Damansara", "Petaling Jaya", "Selangor", 14, 250000, True),
            ("CUS-CAT-002", "Enak KL Catering", CustomerType.FOOD_SERVICE, "Siti Hajar", "catering@enakkl.com", "+60-3-2201-1234", "Jalan Tun Razak", "Kuala Lumpur", "WP KL", 7, 100000, False),
            ("CUS-DIS-001", "Delima Food Industries", CustomerType.DISTRIBUTOR, "Encik Hafiz", "supply@delimafood.my", "+60-3-5121-1234", "Shah Alam Industrial", "Shah Alam", "Selangor", 30, 800000, True),
        ]
        
        customers = []
        for code, name, ctype, contact, email, phone, addr, city, state, terms, credit, key in customers_data:
            c = Customer(customer_code=code, name=name, type=ctype, status=CustomerStatus.ACTIVE,
                        contact_person=contact, email=email, phone=phone, address_line1=addr,
                        city=city, state=state, postal_code=f"{random.randint(40000,60000)}",
                        country="Malaysia", payment_terms_days=terms, credit_limit_rm=credit, is_key_account=key)
            db.add(c)
            customers.append(c)
        db.commit()
        for c in customers: db.refresh(c)
        print(f"✅ Created {len(customers)} customers")
        
        # Create Stock On Hand
        today = date.today()
        for i, p in enumerate(products):
            qty = random.randint(50, 300)
            reserved = int(qty * random.uniform(0.1, 0.3))
            stock = StockOnHand(
                product_id=p.id,
                location=StockLocation.COLD_STORAGE if p.is_perishable else StockLocation.DRY_STORAGE,
                quantity_on_hand=Decimal(str(qty)),
                reserved_quantity=Decimal(str(reserved)),
                available_quantity=Decimal(str(qty - reserved)),
                average_unit_cost=p.standard_cost,
                total_value=Decimal(str(qty)) * p.standard_cost,
                status=StockStatus.AVAILABLE,
                last_movement_date=today - timedelta(days=random.randint(0, 3)),
                days_since_last_movement=random.randint(0, 3),
                earliest_expiry_date=today + timedelta(days=p.shelf_life_days - random.randint(1, 3)) if p.is_perishable else None,
                days_to_expiry=p.shelf_life_days - random.randint(1, 3) if p.is_perishable else None,
                is_near_expiry=p.shelf_life_days <= 5,
                safety_stock_level=p.reorder_level * Decimal("0.5"),
                reorder_point=p.reorder_level,
                max_stock_level=p.reorder_level * Decimal("3"),
                last_count_date=today - timedelta(days=random.randint(1, 7)),
                snapshot_date=today
            )
            db.add(stock)
        db.commit()
        print(f"✅ Created {len(products)} stock on hand records")
        
        # Create Sales Orders (last 30 days)
        order_num = 1000
        for day_offset in range(30, 0, -1):
            order_date = today - timedelta(days=day_offset)
            num_orders = random.randint(3, 8)
            for _ in range(num_orders):
                order_num += 1
                cust = random.choice(customers)
                prod = random.choice(products)
                qty = Decimal(str(random.randint(10, 100)))
                status = random.choice([OrderStatus.DELIVERED, OrderStatus.DELIVERED, OrderStatus.SHIPPED, OrderStatus.CONFIRMED])
                
                order = SalesOrder(
                    order_number=f"SO-2024-{order_num}",
                    customer_id=cust.id,
                    product_id=prod.id,
                    order_date=order_date,
                    requested_delivery_date=order_date + timedelta(days=random.randint(1, 3)),
                    confirmed_delivery_date=order_date + timedelta(days=random.randint(1, 3)),
                    actual_delivery_date=order_date + timedelta(days=random.randint(1, 4)) if status == OrderStatus.DELIVERED else None,
                    quantity_ordered=qty,
                    quantity_shipped=qty if status in [OrderStatus.SHIPPED, OrderStatus.DELIVERED] else Decimal("0"),
                    quantity_remaining=Decimal("0") if status == OrderStatus.DELIVERED else qty,
                    unit_price=prod.selling_price,
                    total_order_value=qty * prod.selling_price,
                    order_status=status,
                    payment_status=PaymentStatus.PAID if status == OrderStatus.DELIVERED else PaymentStatus.PENDING,
                    sales_channel=random.choice([SalesChannel.RETAIL, SalesChannel.WHOLESALE, SalesChannel.FOOD_SERVICE]),
                    priority_level="NORMAL",
                    requires_cold_chain=prod.is_perishable
                )
                db.add(order)
        db.commit()
        print(f"✅ Created {order_num - 1000} sales orders")
        
        # Create Sales Actuals (last 60 days)
        inv_num = 5000
        for day_offset in range(60, 0, -1):
            trans_date = today - timedelta(days=day_offset)
            num_sales = random.randint(5, 15)
            for _ in range(num_sales):
                inv_num += 1
                cust = random.choice(customers)
                prod = random.choice(products)
                qty = Decimal(str(random.randint(5, 50)))
                discount = Decimal(str(random.choice([0, 0, 0, 5, 10])))
                gross = qty * prod.selling_price
                disc_amt = gross * discount / 100
                net = gross - disc_amt
                cost = qty * prod.standard_cost
                margin = net - cost
                
                actual = SalesActual(
                    product_id=prod.id,
                    customer_id=cust.id,
                    transaction_date=trans_date,
                    invoice_number=f"INV-2024-{inv_num}",
                    quantity_sold=qty,
                    unit_price=prod.selling_price,
                    gross_sales_amount=gross,
                    discount_amount=disc_amt,
                    net_sales_amount=net,
                    unit_cost=prod.standard_cost,
                    total_cost=cost,
                    gross_margin_amount=margin,
                    gross_margin_percentage=(margin / net * 100) if net > 0 else Decimal("0"),
                    sales_channel=random.choice([SalesChannel.RETAIL, SalesChannel.WHOLESALE, SalesChannel.FOOD_SERVICE, SalesChannel.ONLINE]),
                    is_promotional_sale=discount > 0,
                    shipping_cost=Decimal(str(random.choice([0, 10, 15, 20]))),
                    delivery_date=trans_date + timedelta(days=1)
                )
                db.add(actual)
        db.commit()
        print(f"✅ Created {inv_num - 5000} sales actuals")
        
        # Create Stock Movements
        for day_offset in range(30, 0, -1):
            move_date = datetime.combine(today - timedelta(days=day_offset), datetime.min.time())
            num_moves = random.randint(5, 12)
            for _ in range(num_moves):
                prod = random.choice(products)
                move_type = random.choice([MovementType.RECEIPT, MovementType.SALE, MovementType.SALE, MovementType.ISSUE])
                qty = Decimal(str(random.randint(10, 100)))
                
                movement = StockMovement(
                    product_id=prod.id,
                    movement_type=move_type,
                    movement_date=move_date,
                    status=MovementStatus.COMPLETED,
                    quantity=qty,
                    from_location=StockLocation.MAIN_WAREHOUSE if move_type == MovementType.ISSUE else None,
                    to_location=StockLocation.COLD_STORAGE if move_type == MovementType.RECEIPT else StockLocation.RETAIL_OUTLET,
                    unit_cost=prod.standard_cost,
                    total_cost=qty * prod.standard_cost,
                    reference_number=f"MOV-{random.randint(10000, 99999)}",
                    user_id=admin.id,
                    reason="Regular stock movement"
                )
                db.add(movement)
        db.commit()
        print(f"✅ Created stock movements")
        
        # Create Demand Forecasts
        for prod in products[:15]:  # Top 15 products
            for week in range(1, 13):  # 12 weeks forecast
                start = today + timedelta(weeks=week-1)
                end = start + timedelta(days=6)
                baseline = Decimal(str(random.randint(50, 200)))
                uplift = Decimal(str(random.randint(0, 30)))
                
                forecast = DemandForecast(
                    product_id=prod.id,
                    forecast_date=today,
                    forecast_period_start=start,
                    forecast_period_end=end,
                    forecast_method=ForecastMethod.SARIMA,
                    forecast_type=ForecastType.BASELINE,
                    status=ForecastStatus.APPROVED,
                    baseline_demand=baseline,
                    promotional_uplift=uplift,
                    final_forecast=baseline + uplift,
                    confidence_level=Decimal(str(random.randint(75, 95))),
                    forecast_bias=Decimal("0"),
                    seasonal_factor=Decimal(str(random.uniform(0.8, 1.2))),
                    trend_factor=Decimal(str(random.uniform(0.95, 1.05))),
                    version="v1.0",
                    forecast_lag=0,
                    created_by_user_id=admin.id
                )
                db.add(forecast)
        db.commit()
        print(f"✅ Created demand forecasts")
        
        # Create Marketing Calendar
        promos = [
            ("PROMO-CNY-2024", "Chinese New Year Sale", PromoType.SEASONAL, today + timedelta(days=30), 14, 15),
            ("PROMO-RAYA-2024", "Hari Raya Promotion", PromoType.SEASONAL, today + timedelta(days=60), 21, 20),
            ("PROMO-MERDEKA", "Merdeka Day Special", PromoType.SEASONAL, today + timedelta(days=90), 7, 10),
            ("PROMO-BOGO-001", "Buy 1 Free 1 Salmon", PromoType.BOGO, today + timedelta(days=14), 7, 50),
            ("PROMO-VOL-001", "Bulk Vegetable Discount", PromoType.VOLUME_DISCOUNT, today + timedelta(days=7), 14, 15),
        ]
        
        for code, name, ptype, start, duration, discount in promos:
            promo = MarketingCalendar(
                event_code=code,
                event_name=name,
                promo_type=ptype,
                start_date=start,
                end_date=start + timedelta(days=duration),
                duration_days=duration,
                promo_channel=PromoChannel.ALL_CHANNELS,
                geographic_scope="Nationwide",
                discount_percentage=Decimal(str(discount)),
                marketing_budget_rm=Decimal(str(random.randint(5000, 50000))),
                expected_uplift_percentage=Decimal(str(random.randint(20, 50))),
                expected_cannibalization_rate=Decimal(str(random.randint(5, 15))),
                baseline_volume_impact=Decimal(str(random.randint(100, 500))),
                status=PromoStatus.PLANNED,
                created_by_user_id=admin.id
            )
            db.add(promo)
        db.commit()
        print(f"✅ Created {len(promos)} marketing events")
        
        print("\n🎉 All sample data created successfully!")
        return True
        
    except Exception as e:
        print(f"❌ Error: {e}")
        db.rollback()
        return False
    finally:
        db.close()

if __name__ == "__main__":
    success = seed_all()
    sys.exit(0 if success else 1)
