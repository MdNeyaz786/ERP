'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export interface EstimateItem {
  item_id?: string;
  name: string;
  shade_code?: string;
  group_name?: string;
  item_category?: string;
  accessory_name?: string;
  hsn_sac?: string;
  unit?: string;
  qty: number;
  rate: number;
  taxable_value: number;
  tax_pct: number;
  tax_amt: number;
  total: number;
}

export interface CreateEstimatePayload {
  party_id: string;
  items: EstimateItem[];
  total_taxable_value: number;
  total_tax_amount: number;
  grand_total: number;
  notes?: string;
  status?: 'DRAFT' | 'CONVERTED' | 'EXPIRED';
  company_id?: number;
  company_visibility?: any;
}

export interface EstimateParty {
  id: string;
  party_name: string;
  phone?: string | null;
  gstin?: string | null;
  address?: string | null;
  state?: string | null;
}

export interface EstimateRecord {
  id: string;
  estimate_no: string;
  party_id: string;
  items: EstimateItem[];
  total_taxable_value: number;
  total_tax_amount: number;
  grand_total: number;
  status: 'DRAFT' | 'CONVERTED' | 'EXPIRED';
  notes?: string | null;
  created_at: string;
  updated_at: string;
  created_by?: string | null;
  business_parties?: EstimateParty | null;
}

async function resolveActiveCompanyId(
  db: ReturnType<typeof getFinanceClient>,
  requestedCompanyId?: number
): Promise<number> {
  const { data: activeCompanies, error: compErr } = await db
    .from('company_settings')
    .select('id, is_active')
    .order('id', { ascending: true });

  const validCompanies = (activeCompanies || []).filter((c: any) => c.is_active !== false);
  if (compErr || validCompanies.length === 0) {
    throw new Error('Company profile is not configured. Please create an active company in Company Settings first.');
  }

  return validCompanies.find((c: any) => c.id === requestedCompanyId)?.id || validCompanies[0].id;
}

// ─────────────────────────────────────────────────────────────
// Server Action: Create a New Estimate (Kaccha Bill / Quotation)
// Isolated: Does NOT affect godown_stock or tax_invoices ledger.
// ─────────────────────────────────────────────────────────────
export async function createEstimate(payload: CreateEstimatePayload): Promise<{
  success: boolean;
  estimateId: string;
  estimateNo: string;
}> {
  const db = getFinanceClient();

  if (!payload.party_id) {
    throw new Error('Party selection is mandatory for generating an estimate.');
  }

  if (!payload.items || payload.items.length === 0) {
    throw new Error('Estimate must have at least one item.');
  }

  const resolvedCompanyId = await resolveActiveCompanyId(db, payload.company_id);

  // Generate Unique Estimate Number: EST-YYMM-XXXX
  const now = new Date();
  const year = now.getFullYear().toString().slice(-2);
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const estimateNo = `EST-${year}${month}-${randomSuffix}`;

  const estPayload: any = {
    estimate_no: estimateNo,
    party_id: payload.party_id,
    items: payload.items,
    total_taxable_value: payload.total_taxable_value || 0,
    total_tax_amount: payload.total_tax_amount || 0,
    grand_total: payload.grand_total || 0,
    status: payload.status || 'DRAFT',
    notes: payload.notes?.trim() || null,
    company_id: resolvedCompanyId,
    company_visibility: payload.company_visibility || null,
  };

  let { data, error } = await db
    .from('sales_estimates')
    .insert(estPayload)
    .select('id, estimate_no')
    .single();

  if (error) {
    // Retry without extra columns if column does not exist yet
    delete estPayload.company_id;
    delete estPayload.company_visibility;
    const retry = await db
      .from('sales_estimates')
      .insert(estPayload)
      .select('id, estimate_no')
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    console.error('Error creating sales estimate:', error);
    throw new Error(error?.message || 'Failed to save sales estimate.');
  }

  revalidatePath('/sales/estimates');
  return {
    success: true,
    estimateId: data.id,
    estimateNo: data.estimate_no,
  };
}

// ─────────────────────────────────────────────────────────────
// Server Action: Get All Estimates Joined With Parties
// ─────────────────────────────────────────────────────────────
export async function getEstimates(): Promise<EstimateRecord[]> {
  const db = getFinanceClient();

  const { data, error } = await db
    .from('sales_estimates')
    .select(`
      id,
      estimate_no,
      party_id,
      items,
      total_taxable_value,
      total_tax_amount,
      grand_total,
      status,
      notes,
      created_at,
      updated_at,
      created_by,
      business_parties (
        id,
        party_name,
        phone,
        gstin,
        address,
        state
      )
    `)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching sales estimates:', error);
    throw new Error(error.message || 'Failed to fetch estimates.');
  }

  return (data as any[]) ?? [];
}

// ─────────────────────────────────────────────────────────────
// Server Action: Get Single Estimate By ID
// ─────────────────────────────────────────────────────────────
export async function getEstimateById(id: string): Promise<EstimateRecord | null> {
  const db = getFinanceClient();

  const { data, error } = await db
    .from('sales_estimates')
    .select(`
      id,
      estimate_no,
      party_id,
      items,
      total_taxable_value,
      total_tax_amount,
      grand_total,
      status,
      notes,
      created_at,
      updated_at,
      created_by,
      business_parties (
        id,
        party_name,
        phone,
        gstin,
        address,
        state
      )
    `)
    .eq('id', id)
    .single();

  if (error || !data) {
    return null;
  }

  return data as any;
}

// ─────────────────────────────────────────────────────────────
// Server Action: Update Estimate Status
// ─────────────────────────────────────────────────────────────
export async function updateEstimateStatus(
  id: string,
  status: 'DRAFT' | 'CONVERTED' | 'EXPIRED'
): Promise<{ success: boolean }> {
  const db = getFinanceClient();

  const { error } = await db
    .from('sales_estimates')
    .update({ status })
    .eq('id', id);

  if (error) {
    throw new Error(error.message || 'Failed to update estimate status.');
  }

  revalidatePath('/sales/estimates');
  revalidatePath('/sales/estimates/ledger');
  return { success: true };
}

// ─────────────────────────────────────────────────────────────
// Server Action: Update an Existing Estimate (party, items, rates, totals, notes)
// ─────────────────────────────────────────────────────────────
export interface UpdateEstimatePayload {
  id: string;
  party_id: string;
  items: EstimateItem[];
  total_taxable_value: number;
  total_tax_amount: number;
  grand_total: number;
  notes?: string;
  status?: 'DRAFT' | 'CONVERTED' | 'EXPIRED';
  company_id?: number;
  company_visibility?: any;
}

export async function updateEstimate(payload: UpdateEstimatePayload): Promise<{
  success: boolean;
  estimateId: string;
  estimateNo: string;
}> {
  const db = getFinanceClient();

  if (!payload.id) {
    throw new Error('Estimate ID is required for update.');
  }

  if (!payload.party_id) {
    throw new Error('Party selection is mandatory.');
  }

  if (!payload.items || payload.items.length === 0) {
    throw new Error('Estimate must have at least one item.');
  }

  const resolvedCompanyId = await resolveActiveCompanyId(db, payload.company_id);

  const estPayload: any = {
    party_id: payload.party_id,
    items: payload.items,
    total_taxable_value: payload.total_taxable_value || 0,
    total_tax_amount: payload.total_tax_amount || 0,
    grand_total: payload.grand_total || 0,
    notes: payload.notes?.trim() || null,
    company_id: resolvedCompanyId,
    company_visibility: payload.company_visibility || null,
    updated_at: new Date().toISOString(),
  };

  if (payload.status) {
    estPayload.status = payload.status;
  }

  let { data, error } = await db
    .from('sales_estimates')
    .update(estPayload)
    .eq('id', payload.id)
    .select('id, estimate_no')
    .single();

  if (error) {
    // Retry without extra columns if column does not exist
    delete estPayload.company_id;
    delete estPayload.company_visibility;
    const retry = await db
      .from('sales_estimates')
      .update(estPayload)
      .eq('id', payload.id)
      .select('id, estimate_no')
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    console.error('Error updating sales estimate:', error);
    throw new Error(error?.message || 'Failed to update sales estimate.');
  }

  revalidatePath('/sales/estimates');
  revalidatePath('/sales/estimates/ledger');
  return {
    success: true,
    estimateId: data.id,
    estimateNo: data.estimate_no,
  };
}

// ─────────────────────────────────────────────────────────────
// Server Action: Check Live Stock Availability for Estimate Items
// ─────────────────────────────────────────────────────────────
export interface EstimateItemStockStatus {
  index: number;
  name: string;
  group_name?: string;
  shade_code?: string;
  item_category?: string;
  accessory_name?: string | null;
  requested_qty: number;
  available_pcs: number;
  is_stock_item: boolean;
  is_sufficient: boolean;
  unit?: string;
  price_per_unit: number;
  gst_rate: number;
  total_amount: number;
  hsn_sac?: string;
  stock_id?: string;
}

export async function checkEstimateStockAvailability(
  items: EstimateItem[]
): Promise<EstimateItemStockStatus[]> {
  const db = getFinanceClient();
  const results: EstimateItemStockStatus[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const isNamedStock = Boolean(item.shade_code && item.group_name && item.item_category);

    if (!isNamedStock) {
      results.push({
        index: i,
        name: item.name || 'Custom Item',
        requested_qty: item.qty || 1,
        available_pcs: 0,
        is_stock_item: false,
        is_sufficient: false,
        unit: item.unit || 'PCS',
        price_per_unit: item.rate || 0,
        gst_rate: item.tax_pct ?? 18,
        total_amount: item.total || (item.qty * item.rate),
        hsn_sac: item.hsn_sac || '',
      });
      continue;
    }

    let query = db
      .from('godown_stock')
      .select('id, total_pcs, default_price, default_gst, default_hsn, hsn_code')
      .eq('group_name', item.group_name!)
      .eq('shade_code', item.shade_code!)
      .eq('item_category', item.item_category!);

    if (item.accessory_name) {
      query = query.eq('accessory_name', item.accessory_name);
    } else {
      query = query.or('accessory_name.is.null,accessory_name.eq.""');
    }

    const { data: stock } = await query.maybeSingle();

    if (!stock) {
      results.push({
        index: i,
        name: item.name || `${item.shade_code} - ${item.item_category}`,
        group_name: item.group_name,
        shade_code: item.shade_code,
        item_category: item.item_category,
        accessory_name: item.accessory_name,
        requested_qty: item.qty || 1,
        available_pcs: 0,
        is_stock_item: false,
        is_sufficient: false,
        unit: item.unit || 'PCS',
        price_per_unit: item.rate || 0,
        gst_rate: item.tax_pct ?? 18,
        total_amount: item.total || (item.qty * item.rate),
        hsn_sac: item.hsn_sac || '',
      });
    } else {
      const avail = stock.total_pcs ?? 0;
      const requested = item.qty || 1;
      results.push({
        index: i,
        name: item.name || `${item.shade_code} - ${item.item_category}`,
        group_name: item.group_name,
        shade_code: item.shade_code,
        item_category: item.item_category,
        accessory_name: item.accessory_name,
        stock_id: stock.id,
        requested_qty: requested,
        available_pcs: avail,
        is_stock_item: true,
        is_sufficient: avail >= requested,
        unit: item.unit || 'PCS',
        price_per_unit: item.rate || stock.default_price || 0,
        gst_rate: item.tax_pct ?? stock.default_gst ?? 18,
        total_amount: item.total || (requested * (item.rate || stock.default_price || 0)),
        hsn_sac: item.hsn_sac || stock.hsn_code || stock.default_hsn || '',
      });
    }
  }

  return results;
}

// ─────────────────────────────────────────────────────────────
// Server Action: Atomic Estimate to Delivery Challan Conversion
// With strict pre-flight stock guard & race condition rollback
// ─────────────────────────────────────────────────────────────
export interface ConvertEstimateToChallanPayload {
  estimate_id: string;
  estimate_no: string;
  party_id: string;
  party_name?: string;
  vehicle_number: string;
  ship_to_name: string;
  ship_to_mobile: string;
  ship_to_address: string;
  transporter_name?: string;
  distance_km?: number | null;
  eway_bill_no?: string;
  notes?: string;
  company_id?: number;
  company_visibility?: any;
  items: Array<{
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
  }>;
}

export interface ConvertEstimateToChallanResult {
  success: boolean;
  challan_id?: string;
  challan_number?: number;
  estimate_no?: string;
  error?: string;
}

export async function convertEstimateToChallan(
  payload: ConvertEstimateToChallanPayload
): Promise<ConvertEstimateToChallanResult> {
  const db = getFinanceClient();

  if (!payload.estimate_id) {
    return { success: false, error: 'Estimate ID is required.' };
  }
  if (!payload.party_id) {
    return { success: false, error: 'Party ID is required.' };
  }
  if (!payload.items || payload.items.length === 0) {
    return { success: false, error: 'At least one stock item must be included in the Challan.' };
  }
  if (!payload.ship_to_name?.trim() || !payload.ship_to_mobile?.trim() || !payload.ship_to_address?.trim()) {
    return { success: false, error: 'Complete Ship-To details (Name, Mobile, Address) are mandatory.' };
  }

  let resolvedCompanyId: number;
  try {
    resolvedCompanyId = await resolveActiveCompanyId(db, payload.company_id);
  } catch (err: any) {
    return { success: false, error: err?.message || 'Company profile is not configured.' };
  }

  // ── Step 1: Pre-flight stock availability check ─────────────
  for (const item of payload.items) {
    let query = db
      .from('godown_stock')
      .select('id, total_pcs')
      .eq('group_name', item.group_name)
      .eq('shade_code', item.shade_code)
      .eq('item_category', item.item_category);

    if (item.accessory_name) {
      query = query.eq('accessory_name', item.accessory_name);
    } else {
      query = query.or('accessory_name.is.null,accessory_name.eq.""');
    }

    const { data: stock, error: stErr } = await query.maybeSingle();

    if (stErr || !stock) {
      return {
        success: false,
        error: `Inventory record not found for "${item.shade_code}" (${item.item_category}). Please check godown stock.`,
      };
    }

    const avail = stock.total_pcs ?? 0;
    if (item.quantity > avail) {
      return {
        success: false,
        error: `Insufficient stock for "${item.shade_code}" (${item.item_category}). Available in Godown: ${avail} pcs, Requested: ${item.quantity} pcs. Conversion cancelled.`,
      };
    }
  }

  // ── Step 2: Insert Delivery Challan Header ───────────────────
  const ewayNumber = (payload.eway_bill_no || '').trim() || null;
  const challanHeaderPayload: any = {
    party_id: payload.party_id,
    vehicle_no: payload.vehicle_number?.trim() ? payload.vehicle_number.trim().toUpperCase() : null,
    ship_to_name: payload.ship_to_name.trim(),
    ship_to_mobile: payload.ship_to_mobile.trim(),
    ship_to_address: payload.ship_to_address.trim(),
    notes: payload.notes?.trim() || null,
    company_id: resolvedCompanyId,
    company_visibility: payload.company_visibility || null,
  };

  if (ewayNumber) {
    challanHeaderPayload.eway_bill_no = ewayNumber;
  }

  let { data: challan, error: challanErr } = await db
    .from('delivery_challans')
    .insert(challanHeaderPayload)
    .select('id, challan_number')
    .single();

  if (challanErr) {
    // Retry without extra columns if column does not exist
    const retryPayload = { ...challanHeaderPayload };
    delete retryPayload.company_id;
    delete retryPayload.company_visibility;
    delete retryPayload.eway_bill_no;

    const retry = await db
      .from('delivery_challans')
      .insert(retryPayload)
      .select('id, challan_number')
      .single();
    challan = retry.data;
    challanErr = retry.error;
  }

  if (challanErr || !challan) {
    console.error('Error creating delivery challan header:', challanErr);
    return {
      success: false,
      error: `Failed to create delivery challan: ${challanErr?.message || 'Database error'}`,
    };
  }

  // ── Step 3: Atomic Stock Decrement with Rollback Protection ─
  const decrementedItems: Array<{ stockId: string; quantity: number }> = [];

  for (const item of payload.items) {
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
      await rollbackChallan(challan.id, decrementedItems);
      return {
        success: false,
        error: `Master stock record missing for "${item.shade_code}" during dispatch. All operations rolled back.`,
      };
    }

    // Call PostgreSQL row-level locked decrement RPC
    const { error: rpcErr } = await db.rpc('decrement_godown_stock', {
      p_item_id: currentStock.id,
      p_qty: item.quantity,
      p_new_hsn: item.hsn_sac || null,
    });

    if (rpcErr) {
      // Concurrency race condition or stock changed
      await rollbackChallan(challan.id, decrementedItems);
      return {
        success: false,
        error: `Race condition / Stock mismatch for "${item.shade_code}": ${rpcErr.message}. The challan has been cancelled and stock safely rolled back.`,
      };
    }

    decrementedItems.push({ stockId: currentStock.id, quantity: item.quantity });

    // Insert into stock_ledger
    const { error: ledgerErr } = await db.from('stock_ledger').insert({
      transaction_type: 'OUTWARD',
      group_name: item.group_name,
      group_category: currentStock.group_category || 'Uncategorized',
      shade_code: item.shade_code,
      item_category: item.item_category,
      accessory_name: item.accessory_name || null,
      quantity: item.quantity,
      unit: item.unit || 'pcs',
      price_per_unit: item.price_per_unit,
      purchase_rate_per_unit: currentStock.purchase_rate || 0,
      gst_rate: item.gst_rate,
      total_amount: item.total_amount,
      hsn_sac: item.hsn_sac || null,
      remarks: payload.notes?.trim() || null,
      challan_id: challan.id,
    });

    if (ledgerErr) {
      console.error('Ledger insert warning for converted challan:', ledgerErr);
    }
  }

  // ── Step 4: Mark Estimate Status as CONVERTED ───────────────
  try {
    await db
      .from('sales_estimates')
      .update({
        status: 'CONVERTED',
        updated_at: new Date().toISOString(),
      })
      .eq('id', payload.estimate_id);
  } catch (statusErr) {
    console.error('Failed to update estimate status to CONVERTED:', statusErr);
  }

  // ── Step 5: Revalidate All Relevant Pages ───────────────────
  revalidatePath('/sales/estimates');
  revalidatePath('/sales/estimates/ledger');
  revalidatePath('/inventory/outward');
  revalidatePath('/dashboard');
  revalidatePath('/inventory/matrix');
  revalidatePath('/sales/register');

  return {
    success: true,
    challan_id: challan.id,
    challan_number: challan.challan_number,
    estimate_no: payload.estimate_no,
  };
}

// Internal Rollback Helper if any item fails concurrency
async function rollbackChallan(
  challanId: string,
  decrementedItems: Array<{ stockId: string; quantity: number }>
) {
  const db = getFinanceClient();
  try {
    // 1. Re-add stock for previously decremented items
    for (const item of decrementedItems) {
      const { data: st } = await db
        .from('godown_stock')
        .select('total_pcs')
        .eq('id', item.stockId)
        .maybeSingle();
      if (st) {
        await db
          .from('godown_stock')
          .update({
            total_pcs: (st.total_pcs || 0) + item.quantity,
            last_updated: new Date().toISOString(),
          })
          .eq('id', item.stockId);
      }
    }
    // 2. Delete any ledger records already inserted for this challan
    await db.from('stock_ledger').delete().eq('challan_id', challanId);
    // 3. Delete the delivery_challans header record
    await db.from('delivery_challans').delete().eq('id', challanId);
  } catch (rbErr) {
    console.error('CRITICAL: Rollback failed for challan:', challanId, rbErr);
  }
}


