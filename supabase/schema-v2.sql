-- ==========================================
-- GOALS ERP: SCHEMA V2 (FLAT ARCHITECTURE)
-- ==========================================

-- 1. THE PARTIES TABLE (Replaces 'Dealers')
-- Yahan sabhi clients, contractors, aur parties ki details save hongi.
CREATE TABLE business_parties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    party_name TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    gstin TEXT,
    state TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. THE MASTER INVENTORY TABLE (Added Pricing & HSN defaults + Parent Category Hierarchy)
CREATE TABLE godown_stock (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_name TEXT NOT NULL,
    group_category TEXT DEFAULT 'Uncategorized',
    shade_code TEXT NOT NULL,
    item_category TEXT NOT NULL,
    accessory_name TEXT,
    total_pcs INT NOT NULL DEFAULT 0,
    hsn_code TEXT DEFAULT NULL,
    default_price NUMERIC DEFAULT 0, 
    default_gst NUMERIC DEFAULT 18,
    default_hsn TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    purchase_rate NUMERIC(14, 2) DEFAULT 0.00 CHECK (purchase_rate >= 0),
    unit TEXT DEFAULT 'pcs',
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE UNIQUE INDEX flat_stock_unique_idx ON godown_stock (group_name, shade_code, item_category, COALESCE(accessory_name, ''));


-- 3. THE DELIVERY CHALLANS TABLE
CREATE TABLE delivery_challans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    challan_number SERIAL UNIQUE,
    party_id UUID REFERENCES business_parties(id),
    vehicle_no TEXT,
    ship_to_name TEXT,
    ship_to_mobile TEXT,
    ship_to_address TEXT,
    driver_name TEXT,
    notes TEXT,
    company_id INT DEFAULT 1,
    company_visibility JSONB DEFAULT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. THE MASTER TRANSACTION LEDGER
CREATE TABLE stock_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_type TEXT NOT NULL,
    group_name TEXT NOT NULL,
    group_category TEXT DEFAULT 'Uncategorized',
    shade_code TEXT NOT NULL,
    item_category TEXT NOT NULL,
    accessory_name TEXT,
    quantity INT NOT NULL,           
    price_per_unit NUMERIC DEFAULT 0,
    purchase_rate_per_unit NUMERIC(14, 2) DEFAULT 0.00,
    gst_rate NUMERIC DEFAULT 0,
    total_amount NUMERIC DEFAULT 0,
    hsn_sac TEXT,
    unit TEXT DEFAULT 'pcs',
    remarks TEXT, -- Toot-phoot ya return ka reason
    challan_id UUID REFERENCES delivery_challans(id), 
    transaction_date TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. COMPANY SETTINGS
CREATE TABLE company_settings (
    id INT PRIMARY KEY DEFAULT 1,
    company_name TEXT DEFAULT 'GOALS ENTERPRISES',
    address TEXT DEFAULT 'SHOP NO 07 SIKANDERPUR GURUGRAM HARYANA PIN CODE-122002',
    phone TEXT DEFAULT '8851307560',
    email TEXT DEFAULT 'goalsenterprisess@gmail.com',
    gstin TEXT DEFAULT '06CLEPK4084K1ZV',
    state TEXT DEFAULT '06-Haryana',
    logo_url TEXT,
    last_archived_date DATE,
    bank_name TEXT DEFAULT 'KOTAK MAHINDRA BANK LIMITED',
    account_no TEXT DEFAULT '2345233341',
    ifsc_code TEXT DEFAULT 'KKBK0004282',
    account_holder TEXT DEFAULT 'Goals Enterprises',
    terms_conditions TEXT DEFAULT '1. Goods once sold will not be taken back.\n2. Subject to Gurugram Jurisdiction.',
    upi_id TEXT DEFAULT '',
    eway_username TEXT DEFAULT '',
    eway_password TEXT DEFAULT '',
    is_active BOOLEAN DEFAULT true
);

INSERT INTO company_settings (id) VALUES (1) ON CONFLICT DO NOTHING;

-- AUDIT LOGS
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    user_role TEXT NOT NULL,
    action_type TEXT NOT NULL,
    target TEXT NOT NULL,
    details JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow authenticated inserts" ON audit_logs FOR INSERT TO authenticated, service_role WITH CHECK (true);
CREATE POLICY "Allow public read" ON audit_logs FOR SELECT USING (true);


-- MCP SETTINGS
CREATE TABLE mcp_settings (
  id INT PRIMARY KEY,
  active_token TEXT NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

INSERT INTO mcp_settings (id, active_token) VALUES (1, 'initial-setup-token-123') ON CONFLICT DO NOTHING;


-- =========================================================================
-- 6. ATOMIC INVENTORY MUTATION FUNCTIONS (TOCTOU & RACE CONDITION GUARDS)
-- =========================================================================

-- Function 1: Atomic Stock Decrement
CREATE OR REPLACE FUNCTION decrement_godown_stock(
    p_item_id UUID,
    p_qty INT,
    p_new_hsn TEXT DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    total_pcs INT,
    default_price NUMERIC,
    default_gst NUMERIC,
    hsn_code TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_stock INT;
BEGIN
    IF p_qty <= 0 THEN
        RAISE EXCEPTION 'Decrement quantity must be greater than zero. Provided: %', p_qty;
    END IF;

    SELECT gs.total_pcs INTO v_current_stock
    FROM godown_stock gs
    WHERE gs.id = p_item_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Stock item not found with ID: %', p_item_id;
    END IF;

    IF v_current_stock < p_qty THEN
        RAISE EXCEPTION 'Insufficient stock. Available: %, Requested: %', v_current_stock, p_qty;
    END IF;

    RETURN QUERY
    UPDATE godown_stock gs
    SET 
        total_pcs = gs.total_pcs - p_qty,
        hsn_code = COALESCE(p_new_hsn, gs.hsn_code),
        last_updated = NOW()
    WHERE gs.id = p_item_id
    RETURNING gs.id, gs.total_pcs, gs.default_price, gs.default_gst, gs.hsn_code;
END;
$$;

-- Function 2: Atomic Inward / Upsert
CREATE OR REPLACE FUNCTION increment_or_create_godown_stock(
    p_group_name TEXT,
    p_shade_code TEXT,
    p_item_category TEXT,
    p_accessory_name TEXT,
    p_qty INT,
    p_price NUMERIC DEFAULT 0,
    p_gst NUMERIC DEFAULT 18,
    p_hsn TEXT DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    total_pcs INT,
    default_price NUMERIC,
    default_gst NUMERIC,
    hsn_code TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_item_id UUID;
    v_norm_acc TEXT;
BEGIN
    IF p_qty <= 0 THEN
        RAISE EXCEPTION 'Increment quantity must be greater than zero. Provided: %', p_qty;
    END IF;

    v_norm_acc := NULLIF(TRIM(p_accessory_name), '');

    SELECT gs.id INTO v_item_id
    FROM godown_stock gs
    WHERE gs.group_name = TRIM(p_group_name)
      AND gs.shade_code = TRIM(UPPER(p_shade_code))
      AND gs.item_category = TRIM(p_item_category)
      AND (
          (v_norm_acc IS NULL AND (gs.accessory_name IS NULL OR gs.accessory_name = ''))
          OR
          (v_norm_acc IS NOT NULL AND gs.accessory_name = v_norm_acc)
      )
    FOR UPDATE;

    IF FOUND THEN
        RETURN QUERY
        UPDATE godown_stock gs
        SET 
            total_pcs = gs.total_pcs + p_qty,
            default_price = CASE WHEN p_price > 0 THEN p_price ELSE gs.default_price END,
            default_gst = CASE WHEN p_gst > 0 THEN p_gst ELSE gs.default_gst END,
            hsn_code = COALESCE(p_hsn, gs.hsn_code, gs.default_hsn),
            last_updated = NOW()
        WHERE gs.id = v_item_id
        RETURNING gs.id, gs.total_pcs, gs.default_price, gs.default_gst, gs.hsn_code;
    ELSE
        RETURN QUERY
        INSERT INTO godown_stock (
            group_name,
            shade_code,
            item_category,
            accessory_name,
            total_pcs,
            default_price,
            default_gst,
            hsn_code,
            last_updated
        ) VALUES (
            TRIM(p_group_name),
            TRIM(UPPER(p_shade_code)),
            TRIM(p_item_category),
            v_norm_acc,
            p_qty,
            COALESCE(p_price, 0),
            COALESCE(p_gst, 18),
            p_hsn,
            NOW()
        )
        RETURNING godown_stock.id, godown_stock.total_pcs, godown_stock.default_price, godown_stock.default_gst, godown_stock.hsn_code;
    END IF;
END;
$$;


-- =========================================================================
-- MODULE: INDIAN GST BILLING & E-WAY BILL ENGINE
-- TABLE: tax_invoices
-- =========================================================================

DO $$ BEGIN
    CREATE TYPE invoice_status_enum AS ENUM ('DRAFT', 'GENERATED', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS tax_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    challan_id UUID NOT NULL UNIQUE REFERENCES delivery_challans(id) ON DELETE RESTRICT,
    invoice_no TEXT NOT NULL UNIQUE,
    invoice_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    total_taxable_value NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (total_taxable_value >= 0),
    cgst_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (cgst_total >= 0),
    sgst_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (sgst_total >= 0),
    igst_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (igst_total >= 0),
    round_off NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    grand_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (grand_total >= 0),
    total_purchase_cost NUMERIC(14, 2) DEFAULT 0.00 CHECK (total_purchase_cost >= 0),
    net_profit NUMERIC(14, 2) DEFAULT 0.00,
    is_eway_bill_required BOOLEAN NOT NULL DEFAULT FALSE,
    eway_bill_no TEXT DEFAULT NULL,
    eway_bill_date TIMESTAMPTZ DEFAULT NULL,
    eway_bill_valid_until TIMESTAMPTZ DEFAULT NULL,
    vehicle_no TEXT DEFAULT NULL,
    transporter_name TEXT DEFAULT NULL,
    transporter_id TEXT DEFAULT NULL,
    distance_km INT DEFAULT NULL CHECK (distance_km IS NULL OR distance_km >= 0),
    status invoice_status_enum NOT NULL DEFAULT 'DRAFT',
    cancellation_reason TEXT DEFAULT NULL,
    notes TEXT DEFAULT NULL,
    company_id INT DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_tax_invoices_invoice_no ON tax_invoices(invoice_no);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_challan_id ON tax_invoices(challan_id);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_invoice_date ON tax_invoices(invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_status ON tax_invoices(status);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_eway_required ON tax_invoices(is_eway_bill_required) WHERE is_eway_bill_required = TRUE;

CREATE OR REPLACE FUNCTION update_tax_invoices_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_tax_invoices_updated_at ON tax_invoices;
CREATE TRIGGER trg_tax_invoices_updated_at
BEFORE UPDATE ON tax_invoices
FOR EACH ROW
EXECUTE FUNCTION update_tax_invoices_timestamp();

ALTER TABLE tax_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow service_role full access on tax_invoices" ON tax_invoices FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Allow authenticated full access on tax_invoices" ON tax_invoices FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE SEQUENCE IF NOT EXISTS tax_invoice_number_seq START WITH 1 INCREMENT BY 1;


-- PAYMENT RECEIPTS
CREATE TABLE IF NOT EXISTS payment_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    party_id UUID NOT NULL REFERENCES business_parties(id) ON DELETE RESTRICT,
    invoice_id UUID REFERENCES tax_invoices(id) ON DELETE RESTRICT,
    receipt_no TEXT NOT NULL UNIQUE,
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('CASH', 'UPI', 'BANK', 'CHEQUE')),
    payment_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reference_no TEXT DEFAULT NULL,
    notes TEXT DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_receipts_party_id ON payment_receipts(party_id);
CREATE INDEX IF NOT EXISTS idx_payment_receipts_invoice_id ON payment_receipts(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_receipts_receipt_no ON payment_receipts(receipt_no);
CREATE INDEX IF NOT EXISTS idx_payment_receipts_payment_date ON payment_receipts(payment_date DESC);

CREATE OR REPLACE FUNCTION update_payment_receipts_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_payment_receipts_updated_at ON payment_receipts;
CREATE TRIGGER trg_payment_receipts_updated_at
BEFORE UPDATE ON payment_receipts
FOR EACH ROW
EXECUTE FUNCTION update_payment_receipts_timestamp();

ALTER TABLE payment_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow service_role full access on payment_receipts" ON payment_receipts FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Allow authenticated full access on payment_receipts" ON payment_receipts FOR ALL TO authenticated USING (true) WITH CHECK (true);


-- ESTIMATES / QUOTATIONS TABLE
CREATE TABLE IF NOT EXISTS sales_estimates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    estimate_no TEXT UNIQUE NOT NULL,
    party_id UUID REFERENCES business_parties(id) ON DELETE RESTRICT,
    items JSONB NOT NULL,
    total_taxable_value NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    total_tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    grand_total NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'CONVERTED', 'EXPIRED')),
    notes TEXT,
    company_id INT DEFAULT 1,
    company_visibility JSONB DEFAULT NULL,
    created_by UUID DEFAULT auth.uid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sales_estimates_party_id ON sales_estimates(party_id);
CREATE INDEX IF NOT EXISTS idx_sales_estimates_created_at ON sales_estimates(created_at DESC);

ALTER TABLE sales_estimates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow service_role full access to sales_estimates" ON sales_estimates FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Allow authenticated users full access to sales_estimates" ON sales_estimates FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION update_sales_estimates_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_sales_estimates_updated_at ON sales_estimates;
CREATE TRIGGER trigger_sales_estimates_updated_at
BEFORE UPDATE ON sales_estimates
FOR EACH ROW
EXECUTE FUNCTION update_sales_estimates_updated_at();

SELECT MIN(created_at) as earliest_date FROM delivery_challans;
