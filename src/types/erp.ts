// ============================================================
// FLOOR BOOK ERP — V2 Flat Architecture Types
// ============================================================

export type TransactionType =
  | 'INWARD'
  | 'OUTWARD'
  | 'RETURN_RESTOCKED'
  | 'RETURN_DAMAGED'
  | 'DAMAGE_DEDUCTION'
  | 'DISPATCH_CORRECTION'
  | 'ADJUSTMENT'
  | 'OPENING_STOCK';

export interface BusinessParty {
  id: string;
  party_name: string;
  phone?: string;
  address?: string;
  gstin?: string;
  state?: string;
  created_at: string;
}

export interface GodownStock {
  id: string;
  group_name: string;
  group_category?: string | null;
  product_type?: 'PANEL' | 'FLOORING' | string;
  pcs_per_box?: number;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  total_pcs: number;
  default_price: number;
  default_gst: number;
  default_hsn?: string;
  last_updated: string;
}

export interface DeliveryChallan {
  id: string;
  challan_number: number;
  party_id?: string;
  vehicle_no?: string;
  ship_to_address?: string;
  notes?: string;
  created_at?: string;
}

export interface CompanySettings {
  id: number;
  company_name: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  state: string;
  logo_url: string | null;
  bank_name: string;
  account_no: string;
  ifsc_code: string;
  account_holder: string;
  terms_conditions?: string;
  upi_id?: string;
  eway_username?: string;
  eway_password?: string;
  is_active?: boolean;
  created_at?: string;
}

export interface StockLedgerRow {
  id: string;
  transaction_type: TransactionType;
  group_name: string;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  quantity: number;
  unit?: string;
  price_per_unit: number;
  gst_rate: number;
  total_amount: number;
  hsn_sac?: string;
  boxes_count?: number | null;
  pcs_per_box?: number | null;
  remarks?: string;
  challan_id?: string;
  transaction_date: string;
}

// ============================================================
// Frontend UI Specific Types
// ============================================================

// Used in the Outward Smart Cart
export interface ChallanLineItem {
  group_name: string;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  quantity: number;
  unit?: string;
  available_pcs: number; // For validation
  pcs_per_box?: number;
  price_per_unit: number;
  gst_rate: number;
  total_amount: number;
  hsn_sac?: string;
  original_hsn?: string;
  update_master_hsn?: boolean;
}
