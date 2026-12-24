-- ============================================================================
-- FLOOR BOOK ERP: FLOORING SUPPORT (BOX -> PCS) & GROUP ACCESSORIES
-- ============================================================================

-- 1. Add product_type & pcs_per_box to godown_stock (All stock stays in integer PCS)
ALTER TABLE public.godown_stock
  ADD COLUMN IF NOT EXISTS product_type TEXT DEFAULT 'PANEL';

ALTER TABLE public.godown_stock
  ADD COLUMN IF NOT EXISTS pcs_per_box INT DEFAULT 1;

-- 2. Add optional boxes audit metadata to stock_ledger
ALTER TABLE public.stock_ledger
  ADD COLUMN IF NOT EXISTS boxes_count INT DEFAULT NULL;

ALTER TABLE public.stock_ledger
  ADD COLUMN IF NOT EXISTS pcs_per_box INT DEFAULT NULL;

-- 3. Ensure service_role has full access
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO postgres, service_role;
