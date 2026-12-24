'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { isItemEnabledByFeatureFlags } from '@/config/erpFeatures';
import type { ChallanLineItem, BusinessParty, CompanySettings } from '@/types/erp';

// ─────────────────────────────────────────────────────────────
// Server Action: Get all dealers for the select dropdown
// ─────────────────────────────────────────────────────────────
export async function getDealers(): Promise<BusinessParty[]> {
  const db = getFinanceClient();
  const { data, error } = await db
    .from('business_parties')
    .select('*')
    .order('party_name');

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function checkExistingPartyByGstin(gstin: string): Promise<BusinessParty | null> {
  const cleanGst = gstin.trim().toUpperCase();
  if (!cleanGst || cleanGst.length !== 15) return null;

  const db = getFinanceClient();
  const { data, error } = await db
    .from('business_parties')
    .select('*')
    .ilike('gstin', cleanGst)
    .maybeSingle();

  if (error || !data) return null;
  return data;
}

export async function createParty(party: Partial<BusinessParty>): Promise<BusinessParty> {
  const db = getFinanceClient();

  // Duplicate GST check
  if (party.gstin && party.gstin.trim()) {
    const cleanGst = party.gstin.trim().toUpperCase();
    const existing = await checkExistingPartyByGstin(cleanGst);
    if (existing) {
      throw new Error(
        `Yeh GST number pehle se "${existing.party_name}" ke naam se registered hai. Naya party create nahi kiya ja sakta. Agar iske info me koi galti hai toh kripya Admin se contact karein.`
      );
    }
    party.gstin = cleanGst;
  }

  const { data, error } = await db
    .from('business_parties')
    .insert(party)
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message || 'Failed to create party');
  return data;
}

export async function addParty(party: Partial<BusinessParty>): Promise<BusinessParty> {
  return createParty(party);
}

// Helper: Sort types inside each shade (Panel first, L-Profile second, U-Profile third, then others)
function sortAvailableTypes(types: any[]) {
  const getOrder = (t: any) => {
    const cat = (t.item_category || '').toLowerCase().trim();
    const acc = (t.accessory_name || '').toLowerCase().trim();
    if (cat === 'panel' || cat === 'flooring' || (!acc && cat.includes('panel'))) return 1;
    if (acc.includes('l-profile') || acc.includes('l profile') || acc.startsWith('l-') || acc === 'l' || cat.includes('l-profile')) return 2;
    if (acc.includes('u-profile') || acc.includes('u profile') || acc.startsWith('u-') || acc === 'u' || cat.includes('u-profile')) return 3;
    return 4;
  };
  return types.sort((a, b) => getOrder(a) - getOrder(b));
}

// ─────────────────────────────────────────────────────────────
// Server Action: Search shades by code or group (live search)
// ─────────────────────────────────────────────────────────────
export async function searchShades(query: string) {
  if (!query || query.length < 2) return [];
  const db = getFinanceClient();
  
  // Directly query the flat godown_stock table where total_pcs > 0
  const { data: stockData, error } = await db
    .from('godown_stock')
    .select('*')
    .or(`shade_code.ilike.%${query}%,group_name.ilike.%${query}%,accessory_name.ilike.%${query}%`)
    .gt('total_pcs', 0)
    .limit(50);

  // Filter active stock (exclude archived items and disabled modules)
  const activeStock = (stockData || []).filter(
    (st) => st.is_active !== false && isItemEnabledByFeatureFlags(st)
  );
  if (activeStock.length === 0) return [];

  // Also fetch Group-level Accessories (shade_code = 'COMMON') for any matched groups
  const matchedGroups = Array.from(new Set(activeStock.map((s) => s.group_name).filter(Boolean)));
  let groupAccRows: any[] = [];
  if (matchedGroups.length > 0) {
    const { data: accData } = await db
      .from('godown_stock')
      .select('*')
      .in('group_name', matchedGroups)
      .eq('shade_code', 'COMMON')
      .gt('total_pcs', 0);

    groupAccRows = (accData || []).filter(
      (st) => st.is_active !== false && isItemEnabledByFeatureFlags(st)
    );
  }

  const combinedStock = [...activeStock];
  const seenIds = new Set(activeStock.map((s) => s.id));
  for (const ga of groupAccRows) {
    if (!seenIds.has(ga.id)) {
      combinedStock.push(ga);
      seenIds.add(ga.id);
    }
  }

  // Group the flat stockData by shade_code & group_name for UI display
  const grouped = new Map<string, any>();

  for (const st of combinedStock) {
    const key = `${st.group_name}_${st.shade_code}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        group_name: st.group_name,
        shade_code: st.shade_code,
        is_group_accessory: (st.shade_code || '').toUpperCase() === 'COMMON',
        available_types: []
      });
    }
    
    grouped.get(key).available_types.push({
      item_category: st.item_category,
      accessory_name: st.accessory_name,
      total_pcs: st.total_pcs,
      pcs_per_box: Math.max(1, Number(st.pcs_per_box) || 1),
      product_type: st.product_type || (st.item_category === 'Flooring' ? 'FLOORING' : 'PANEL'),
      default_price: st.default_price,
      default_gst: st.default_gst,
      hsn_code: st.hsn_code || st.default_hsn
    });
  }

  for (const shade of grouped.values()) {
    sortAvailableTypes(shade.available_types);
  }

  // Put specific shade matches first, then COMMON group accessories
  return Array.from(grouped.values()).sort((a, b) => {
    if (a.is_group_accessory !== b.is_group_accessory) {
      return a.is_group_accessory ? 1 : -1;
    }
    return 0;
  });
}

// ─────────────────────────────────────────────────────────────
// Server Action: Fetch entire active catalog for client-side instant search
// ─────────────────────────────────────────────────────────────
export async function getFullCatalog() {
  const db = getFinanceClient();
  const { data: stockData, error } = await db
    .from('godown_stock')
    .select('*')
    .order('shade_code', { ascending: true });

  if (error) {
    console.error('Error fetching full catalog:', error);
    return [];
  }

  const activeStock = (stockData || []).filter(
    (st) => st.is_active !== false && isItemEnabledByFeatureFlags(st)
  );
  const grouped = new Map<string, any>();

  for (const st of activeStock) {
    const key = `${st.group_name}_${st.shade_code}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        group_name: st.group_name,
        shade_code: st.shade_code,
        is_group_accessory: (st.shade_code || '').toUpperCase() === 'COMMON',
        available_types: []
      });
    }

    grouped.get(key).available_types.push({
      item_category: st.item_category,
      accessory_name: st.accessory_name,
      total_pcs: st.total_pcs,
      pcs_per_box: Math.max(1, Number(st.pcs_per_box) || 1),
      product_type: st.product_type || (st.item_category === 'Flooring' ? 'FLOORING' : 'PANEL'),
      default_price: st.default_price,
      default_gst: st.default_gst,
      hsn_code: st.hsn_code || st.default_hsn
    });
  }

  for (const shade of grouped.values()) {
    sortAvailableTypes(shade.available_types);
  }

  return Array.from(grouped.values());
}

// ─────────────────────────────────────────────────────────────
// Server Action: Get live stock for a specific shade + type
// ─────────────────────────────────────────────────────────────
export async function getLiveStock(groupName: string, shadeCode: string, itemCategory: string, accessoryName?: string | null) {
  const db = getFinanceClient();
  let query = db
    .from('godown_stock')
    .select('total_pcs')
    .eq('group_name', groupName)
    .eq('shade_code', shadeCode)
    .eq('item_category', itemCategory);

  if (accessoryName) {
    query = query.eq('accessory_name', accessoryName);
  } else {
    query = query.is('accessory_name', null);
  }

  const { data, error } = await query.maybeSingle();

  if (error) throw new Error(error.message);
  return data?.total_pcs ?? 0;
}

// ─────────────────────────────────────────────────────────────
// Server Action: Submit Outward Challan
// Validates stock availability BEFORE committing — atomically
export interface TaxBillingPayload {
  total_taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  round_off: number;
  grand_total: number;
  is_eway_bill_required: boolean;
  eway_bill_number?: string;
  eway_bill_no?: string;
  vehicle_no?: string;
  transporter_name?: string;
  distance_km?: number | null;
}

export interface SubmitChallanPayload {
  dispatch_mode?: 'BILL_AND_CHALLAN' | 'CHALLAN_ONLY';
  dispatchMode?: 'BILL_AND_CHALLAN' | 'CHALLAN_ONLY';
  party_id?: string; // If undefined, we create a new party
  party_name: string;
  party_phone?: string;
  party_address?: string;
  party_gstin?: string;
  party_state?: string;
  vehicle_number?: string;
  transporter_name?: string;
  distance_km?: number;
  eway_bill_number?: string;
  eway_bill_no?: string;
  ship_to_name?: string;
  ship_to_mobile?: string;
  ship_to_address?: string;
  notes?: string;
  items: ChallanLineItem[];
  is_invoice_required?: boolean;
  is_inter_state?: boolean;
  tax_details?: TaxBillingPayload;
  company_id?: number;
  company_visibility?: any;
}

export interface SubmitChallanResult {
  success: boolean;
  challan_id?: string;
  challanId?: string;
  challan_number?: number;
  invoice_id?: string | null;
  invoiceId?: string | null;
  invoice_number?: string | null;
  error?: string;
  stockErrors?: Record<string, string>;
}

export async function submitOutwardChallan(
  payload: SubmitChallanPayload
): Promise<SubmitChallanResult> {
  if (!payload.items || payload.items.length === 0) {
    return { success: false, error: 'Please add at least one item.' };
  }

  const db = getFinanceClient();

  // Enforce at least one active company profile exists before creating a challan
  const { data: activeCompanies, error: compErr } = await db
    .from('company_settings')
    .select('id, is_active')
    .order('id', { ascending: true });

  const validCompanies = (activeCompanies || []).filter((c: any) => c.is_active !== false);
  if (compErr || validCompanies.length === 0) {
    return {
      success: false,
      error: 'Company profile is not configured. Please create an active company in Company Settings first.',
    };
  }
  const resolvedCompanyId =
    validCompanies.find((c: any) => c.id === payload.company_id)?.id || validCompanies[0].id;

  // ── STEP 1: Pre-flight stock validation ──────────────────
  const stockErrors: Record<string, string> = {};

  for (const item of payload.items) {
    let stockQuery = db
      .from('godown_stock')
      .select('total_pcs')
      .eq('group_name', item.group_name)
      .eq('shade_code', item.shade_code)
      .eq('item_category', item.item_category);

    if (item.accessory_name) {
      stockQuery = stockQuery.eq('accessory_name', item.accessory_name);
    } else {
      stockQuery = stockQuery.is('accessory_name', null);
    }

    const { data: stock } = await stockQuery.maybeSingle();

    const available = stock?.total_pcs ?? 0;
    if (item.quantity > available) {
      const key = `${item.shade_code}__${item.item_category}`;
      stockErrors[key] = `Insufficient stock: Requested ${item.quantity}, but only ${available} available.`;
    }
  }

  if (Object.keys(stockErrors).length > 0) {
    return { success: false, error: 'Stock mismatch: Actual stock is lower than requested.', stockErrors };
  }

  // ── STEP 2: Handle Party Creation (if new) ────────────────
  let finalPartyId = payload.party_id;
  if (!finalPartyId) {
    const { data: newParty, error: partyErr } = await db
      .from('business_parties')
      .insert({
        party_name: payload.party_name,
        phone: payload.party_phone,
        address: payload.party_address,
        gstin: payload.party_gstin,
        state: payload.party_state,
      })
      .select('id')
      .single();

    if (partyErr || !newParty) {
      return { success: false, error: `Failed to create party: ${partyErr?.message}` };
    }
    finalPartyId = newParty.id;
  }

  // ── STEP 3: Insert Challan Header (With E-Way Bill No) ─────
  const ewayNumber = (payload.eway_bill_no || payload.eway_bill_number || payload.tax_details?.eway_bill_number || payload.tax_details?.eway_bill_no || '').trim() || null;

  const challanInsertPayload: any = {
    party_id: finalPartyId,
    vehicle_no: payload.vehicle_number,
    ship_to_name: payload.ship_to_name,
    ship_to_mobile: payload.ship_to_mobile,
    ship_to_address: payload.ship_to_address,
    notes: payload.notes,
    company_id: resolvedCompanyId,
    company_visibility: payload.company_visibility || null,
  };

  if (ewayNumber) {
    challanInsertPayload.eway_bill_no = ewayNumber;
  }

  let { data: challan, error: challanErr } = await db
    .from('delivery_challans')
    .insert(challanInsertPayload)
    .select('id, challan_number')
    .single();

  // Fallback if columns do not exist on delivery_challans yet
  if (challanErr) {
    const retryPayload = { ...challanInsertPayload };
    let hasModified = false;
    if (challanErr.message?.includes('eway_bill_no')) {
      delete retryPayload.eway_bill_no;
      hasModified = true;
    }
    if (challanErr.message?.includes('company_id')) {
      delete retryPayload.company_id;
      hasModified = true;
    }
    if (challanErr.message?.includes('company_visibility')) {
      delete retryPayload.company_visibility;
      hasModified = true;
    }
    if (!hasModified) {
      // Clean all optional extra columns if schema mismatch
      delete retryPayload.company_id;
      delete retryPayload.company_visibility;
      delete retryPayload.eway_bill_no;
    }

    const retry = await db
      .from('delivery_challans')
      .insert(retryPayload)
      .select('id, challan_number')
      .single();
    challan = retry.data;
    challanErr = retry.error;
  }

  if (challanErr || !challan) {
    return { success: false, error: `Failed to create challan: ${challanErr?.message}` };
  }

  // ── STEP 4: Deduct Stock and Log Ledger (Atomic RPC) ───
  for (const item of payload.items) {
    // A. Locate the stock item ID
    let fetchQuery = db
      .from('godown_stock')
      .select('id, total_pcs, group_category, purchase_rate')
      .eq('group_name', item.group_name)
      .eq('shade_code', item.shade_code)
      .eq('item_category', item.item_category);

    if (item.accessory_name) {
      fetchQuery = fetchQuery.eq('accessory_name', item.accessory_name);
    } else {
      fetchQuery = fetchQuery.or('accessory_name.is.null,accessory_name.eq.""');
    }

    const { data: currentStock, error: stockFetchErr } = await fetchQuery.maybeSingle();
      
    if (stockFetchErr || !currentStock) {
      return {
        success: false,
        error: `Master stock record not found for "${item.shade_code}" (${item.item_category}).`
      };
    }

    // B. Atomic Decrement via PostgreSQL Function (Row-level lock & non-negative guard)
    const { error: rpcErr } = await db.rpc('decrement_godown_stock', {
      p_item_id: currentStock.id,
      p_qty: item.quantity,
      p_new_hsn: (item.update_master_hsn && item.hsn_sac) ? item.hsn_sac : null,
    });

    if (rpcErr) {
      // If RPC is missing from PostgREST cache, use direct fallback update
      if (rpcErr.message?.includes('schema cache') || rpcErr.message?.includes('function') || rpcErr.code === 'PGRST202') {
        const newQty = (currentStock.total_pcs || 0) - item.quantity;
        const updates: any = { total_pcs: Math.max(0, newQty), last_updated: new Date().toISOString() };
        if (item.update_master_hsn && item.hsn_sac) {
          updates.hsn_code = item.hsn_sac;
        }
        const { error: directErr } = await db.from('godown_stock').update(updates).eq('id', currentStock.id);
        if (directErr) {
          return { success: false, error: `Stock deduction failed: ${directErr.message}` };
        }
      } else {
        return {
          success: false,
          error: `Atomic dispatch failed for ${item.shade_code}: ${rpcErr.message}`,
        };
      }
    }

    // C. Insert into Ledger
    const { error: ledgerErr } = await db.from('stock_ledger').insert({
      transaction_type: 'OUTWARD',
      group_name: item.group_name,
      group_category: currentStock.group_category || 'Uncategorized',
      shade_code: item.shade_code,
      item_category: item.item_category,
      accessory_name: item.accessory_name,
      quantity: item.quantity,
      unit: item.unit || 'pcs',
      price_per_unit: item.price_per_unit,
      purchase_rate_per_unit: currentStock.purchase_rate || 0,
      gst_rate: item.gst_rate,
      total_amount: item.total_amount,
      hsn_sac: item.hsn_sac,
      challan_id: challan.id
    });

    if (ledgerErr) {
      console.error('Ledger insert failed for outward transaction:', ledgerErr);
    }
  }

  // ── STEP 5: Generate & Insert Tax Invoice (Conditional) ──
  let invoiceId: string | null = null;
  let invoiceNumber: string | null = null;

  // Temporarily force challan-only dispatch; tax invoices remain disabled.
  const shouldGenerateInvoice = false;

  if (shouldGenerateInvoice && payload.tax_details) {
    const invoiceNo = `INV-${Date.now().toString().slice(-6)}`;
    const isEway = (payload.tax_details?.grand_total ?? 0) > 50000 || payload.is_inter_state;

    const invPayload: any = {
      challan_id: challan.id,
      invoice_no: invoiceNo,
      total_taxable_value: payload.tax_details?.total_taxable_value ?? 0,
      cgst_total: payload.tax_details?.cgst_total ?? 0,
      sgst_total: payload.tax_details?.sgst_total ?? 0,
      igst_total: payload.tax_details?.igst_total ?? 0,
      round_off: payload.tax_details?.round_off ?? 0,
      grand_total: payload.tax_details?.grand_total ?? 0,
      is_eway_bill_required: isEway,
      eway_bill_no: ewayNumber,
      vehicle_no: payload.tax_details?.vehicle_no || payload.vehicle_number || null,
      transporter_name: payload.tax_details?.transporter_name || null,
      distance_km: payload.tax_details?.distance_km ? Number(payload.tax_details.distance_km) : null,
      status: 'GENERATED',
      company_id: resolvedCompanyId,
    };

    let { data: invData, error: invErr } = await db
      .from('tax_invoices')
      .insert(invPayload)
      .select('id, invoice_no')
      .single();

    if (invErr && invErr.message?.includes('company_id')) {
      delete invPayload.company_id;
      const retryInv = await db
        .from('tax_invoices')
        .insert(invPayload)
        .select('id, invoice_no')
        .single();
      invData = retryInv.data;
      invErr = retryInv.error;
    }

    if (invErr) {
      console.error('Failed to create tax invoice row in tax_invoices:', invErr);
    } else if (invData) {
      invoiceId = invData.id;
      invoiceNumber = invData.invoice_no;
    }
  }

  revalidatePath('/inventory/outward');
  revalidatePath('/dashboard');
  revalidatePath('/inventory/matrix');
  revalidatePath('/sales/register');
  revalidatePath('/sales/ledger');

  return {
    success: true,
    challan_id: challan.id,
    challanId: challan.id,
    challan_number: challan.challan_number,
    invoice_id: invoiceId,
    invoiceId: invoiceId,
    invoice_number: invoiceNumber,
  };
}

export const createDispatch = submitOutwardChallan;
