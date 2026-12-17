'use server';

import { getFinanceClient } from '@/lib/supabase/server';

export interface ItemMasterHeader {
  id: string;
  shade_code: string;
  group_name: string;
  group_category?: string | null;
  item_category: string;
  accessory_name?: string | null;
  total_pcs: number;
  default_price: number;
  default_gst: number;
  hsn_code?: string | null;
  is_active: boolean;
}

export interface ItemDispatchRecord {
  id: string; // stock_ledger entry id
  date: string;
  challan_id: string;
  challan_number: number;
  invoice_id?: string | null;
  invoice_no?: string | null;
  invoice_status?: string | null;
  party_id: string;
  party_name: string;
  party_phone?: string | null;
  party_gstin?: string | null;
  party_state?: string | null;
  shade_code: string;
  group_name: string;
  item_category: string;
  accessory_name?: string | null;
  quantity: number;
  unit: string;
  price_per_unit: number;
  total_amount: number;
  gst_rate: number;
  vehicle_no?: string | null;
  driver_name?: string | null;
  ship_to_name?: string | null;
  ship_to_address?: string | null;
  notes?: string | null;
}

export interface ItemBuyerSummary {
  party_id: string;
  party_name: string;
  phone?: string | null;
  gstin?: string | null;
  state?: string | null;
  total_qty: number;
  total_amount: number;
  dispatches_count: number;
  last_dispatch_date: string;
}

export interface ItemLedgerResult {
  item: ItemMasterHeader | null;
  dispatches: ItemDispatchRecord[];
  buyers_summary: ItemBuyerSummary[];
  total_dispatched_qty: number;
  total_dispatched_amount: number;
  total_buyers_count: number;
  total_challans_count: number;
  current_stock: number;
}

export interface ItemSelectorOption {
  id: string;
  shade_code: string;
  group_name: string;
  item_category: string;
  accessory_name?: string | null;
  total_pcs: number;
}

/**
 * Fetch all items for the Item Ledger selector dropdown
 */
export async function getItemListForLedger(): Promise<ItemSelectorOption[]> {
  const db = getFinanceClient();
  try {
    const { data, error } = await db
      .from('godown_stock')
      .select('id, shade_code, group_name, item_category, accessory_name, total_pcs, is_active')
      .order('group_name', { ascending: true })
      .order('shade_code', { ascending: true });

    if (error || !data) {
      console.error('Error fetching item list for ledger:', error);
      return [];
    }

    return data
      .filter((item: any) => item.is_active !== false)
      .map((item: any) => ({
        id: item.id,
        shade_code: item.shade_code || '',
        group_name: item.group_name || '',
        item_category: item.item_category || '',
        accessory_name: item.accessory_name || null,
        total_pcs: Number(item.total_pcs) || 0,
      }));
  } catch (err) {
    console.error('getItemListForLedger exception:', err);
    return [];
  }
}

/**
 * Fetch complete movement history (kis kis party ko kitna gaya hai) for a specific item
 */
export async function getItemLedgerData(params: {
  shade_code?: string;
  group_name?: string;
  itemId?: string;
  partyId?: string;
  startDate?: string;
  endDate?: string;
  docType?: 'ALL' | 'CHALLAN' | 'INVOICE';
}): Promise<ItemLedgerResult> {
  const db = getFinanceClient();

  const emptyResult: ItemLedgerResult = {
    item: null,
    dispatches: [],
    buyers_summary: [],
    total_dispatched_qty: 0,
    total_dispatched_amount: 0,
    total_buyers_count: 0,
    total_challans_count: 0,
    current_stock: 0,
  };

  const shadeQuery = params.shade_code?.trim();
  const groupQuery = params.group_name?.trim();
  const itemIdQuery = params.itemId?.trim();

  if (!shadeQuery && !itemIdQuery) {
    return emptyResult;
  }

  // 1. Fetch Item Master Info from godown_stock
  let stockQuery = db.from('godown_stock').select('*');
  if (itemIdQuery) {
    stockQuery = stockQuery.eq('id', itemIdQuery);
  } else if (shadeQuery) {
    stockQuery = stockQuery.ilike('shade_code', shadeQuery);
    if (groupQuery) {
      stockQuery = stockQuery.ilike('group_name', groupQuery);
    }
  }

  const { data: stockRows, error: stockErr } = await stockQuery.limit(10);
  if (stockErr) {
    console.error('Error fetching stock item master for item ledger:', stockErr);
  }

  const masterRow = (stockRows && stockRows.length > 0) ? stockRows[0] : null;

  const targetShade = masterRow?.shade_code || shadeQuery || '';
  const targetGroup = masterRow?.group_name || groupQuery || '';

  // 2. Fetch all OUTWARD transactions from stock_ledger for this shade
  let ledgerQuery = db
    .from('stock_ledger')
    .select('id, challan_id, group_name, shade_code, item_category, accessory_name, quantity, unit, price_per_unit, total_amount, gst_rate, hsn_sac, transaction_date')
    .eq('transaction_type', 'OUTWARD')
    .ilike('shade_code', targetShade);

  if (targetGroup) {
    ledgerQuery = ledgerQuery.ilike('group_name', targetGroup);
  }

  const { data: rawStockLedger, error: ledgerErr } = await ledgerQuery;
  if (ledgerErr) {
    console.error('Error fetching stock ledger for item:', ledgerErr);
  }

  const stockLedgerRows = rawStockLedger || [];
  if (stockLedgerRows.length === 0) {
    return {
      ...emptyResult,
      item: masterRow ? {
        id: masterRow.id,
        shade_code: masterRow.shade_code,
        group_name: masterRow.group_name,
        group_category: masterRow.group_category,
        item_category: masterRow.item_category,
        accessory_name: masterRow.accessory_name,
        total_pcs: Number(masterRow.total_pcs) || 0,
        default_price: Number(masterRow.default_price) || 0,
        default_gst: Number(masterRow.default_gst) ?? 18,
        hsn_code: masterRow.hsn_code,
        is_active: masterRow.is_active !== false,
      } : null,
      current_stock: Number(masterRow?.total_pcs) || 0,
    };
  }

  // 3. Fetch linked Delivery Challans with Business Party & Tax Invoices
  const challanIds = Array.from(new Set(stockLedgerRows.map((s: any) => s.challan_id).filter(Boolean)));
  const challanMap = new Map<string, any>();

  if (challanIds.length > 0) {
    const { data: challans, error: challansErr } = await db
      .from('delivery_challans')
      .select(`
        id,
        challan_number,
        created_at,
        party_id,
        vehicle_no,
        driver_name,
        ship_to_name,
        ship_to_mobile,
        ship_to_address,
        notes,
        business_parties (
          id,
          party_name,
          phone,
          address,
          gstin,
          state
        ),
        tax_invoices (
          id,
          invoice_no,
          invoice_date,
          status,
          grand_total
        )
      `)
      .in('id', challanIds);

    if (challansErr) {
      console.error('Error fetching challans for item ledger:', challansErr);
    } else if (challans) {
      for (const ch of challans) {
        challanMap.set(ch.id, ch);
      }
    }
  }

  // 4. Merge into Dispatches List
  const dispatches: ItemDispatchRecord[] = [];

  for (const row of stockLedgerRows) {
    const ch = challanMap.get(row.challan_id);
    const party = ch?.business_parties;
    const invList = Array.isArray(ch?.tax_invoices) ? ch.tax_invoices : ch?.tax_invoices ? [ch.tax_invoices] : [];
    const validInvoices = invList.filter((inv: any) => inv && inv.status !== 'CANCELLED');
    const primaryInvoice = validInvoices.length > 0 ? validInvoices[0] : null;

    const partyName = party?.party_name || ch?.ship_to_name || 'Direct Customer';
    const partyId = party?.id || ch?.party_id || 'unknown';

    const qty = Math.abs(Number(row.quantity) || 0);
    const rate = Number(row.price_per_unit) || 0;
    const amount = Number(row.total_amount) || (qty * rate);

    const record: ItemDispatchRecord = {
      id: row.id,
      date: ch?.created_at || row.transaction_date || new Date().toISOString(),
      challan_id: ch?.id || row.challan_id || '',
      challan_number: ch?.challan_number || 0,
      invoice_id: primaryInvoice?.id || null,
      invoice_no: primaryInvoice?.invoice_no || null,
      invoice_status: primaryInvoice?.status || null,
      party_id: partyId,
      party_name: partyName,
      party_phone: party?.phone || ch?.ship_to_mobile || null,
      party_gstin: party?.gstin || null,
      party_state: party?.state || null,
      shade_code: row.shade_code || targetShade,
      group_name: row.group_name || targetGroup,
      item_category: row.item_category || '',
      accessory_name: row.accessory_name || null,
      quantity: qty,
      unit: row.unit || 'pcs',
      price_per_unit: rate,
      total_amount: amount,
      gst_rate: Number(row.gst_rate) || 0,
      vehicle_no: ch?.vehicle_no || null,
      driver_name: ch?.driver_name || null,
      ship_to_name: ch?.ship_to_name || null,
      ship_to_address: ch?.ship_to_address || party?.address || null,
      notes: ch?.notes || null,
    };

    dispatches.push(record);
  }

  // Sort dispatches descending by date (newest first)
  dispatches.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // 5. Aggregate Buyer Summary (Customer-wise distribution)
  const buyersMap = new Map<string, ItemBuyerSummary>();

  for (const d of dispatches) {
    if (!buyersMap.has(d.party_id)) {
      buyersMap.set(d.party_id, {
        party_id: d.party_id,
        party_name: d.party_name,
        phone: d.party_phone,
        gstin: d.party_gstin,
        state: d.party_state,
        total_qty: 0,
        total_amount: 0,
        dispatches_count: 0,
        last_dispatch_date: d.date,
      });
    }

    const b = buyersMap.get(d.party_id)!;
    b.total_qty += d.quantity;
    b.total_amount += d.total_amount;
    b.dispatches_count += 1;
    if (new Date(d.date).getTime() > new Date(b.last_dispatch_date).getTime()) {
      b.last_dispatch_date = d.date;
    }
  }

  // Sort buyers by highest total quantity dispatched
  const buyersSummary = Array.from(buyersMap.values()).sort((a, b) => b.total_qty - a.total_qty);

  // 6. Apply user-requested filters (if any)
  let filteredDispatches = dispatches;

  if (params.partyId && params.partyId !== 'ALL') {
    filteredDispatches = filteredDispatches.filter((d) => d.party_id === params.partyId);
  }

  if (params.startDate) {
    const start = new Date(params.startDate).getTime();
    filteredDispatches = filteredDispatches.filter((d) => new Date(d.date).getTime() >= start);
  }

  if (params.endDate) {
    const end = new Date(params.endDate).getTime() + (24 * 3600 * 1000 - 1);
    filteredDispatches = filteredDispatches.filter((d) => new Date(d.date).getTime() <= end);
  }

  if (params.docType && params.docType !== 'ALL') {
    if (params.docType === 'CHALLAN') {
      filteredDispatches = filteredDispatches.filter((d) => !d.invoice_id);
    } else if (params.docType === 'INVOICE') {
      filteredDispatches = filteredDispatches.filter((d) => !!d.invoice_id);
    }
  }

  const grandTotalQty = dispatches.reduce((sum, d) => sum + d.quantity, 0);
  const grandTotalAmount = dispatches.reduce((sum, d) => sum + d.total_amount, 0);
  const uniqueChallansCount = new Set(dispatches.map((d) => d.challan_id)).size;

  return {
    item: masterRow ? {
      id: masterRow.id,
      shade_code: masterRow.shade_code,
      group_name: masterRow.group_name,
      group_category: masterRow.group_category,
      item_category: masterRow.item_category,
      accessory_name: masterRow.accessory_name,
      total_pcs: Number(masterRow.total_pcs) || 0,
      default_price: Number(masterRow.default_price) || 0,
      default_gst: Number(masterRow.default_gst) ?? 18,
      hsn_code: masterRow.hsn_code,
      is_active: masterRow.is_active !== false,
    } : {
      id: 'custom',
      shade_code: targetShade,
      group_name: targetGroup || 'General',
      item_category: 'Flooring',
      total_pcs: 0,
      default_price: 0,
      default_gst: 18,
      is_active: true,
    },
    dispatches: filteredDispatches,
    buyers_summary: buyersSummary,
    total_dispatched_qty: grandTotalQty,
    total_dispatched_amount: grandTotalAmount,
    total_buyers_count: buyersSummary.length,
    total_challans_count: uniqueChallansCount,
    current_stock: Number(masterRow?.total_pcs) || 0,
  };
}
