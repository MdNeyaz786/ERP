'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { computeMatrixData, type MatrixGroup, type MatrixShadeRow } from '@/lib/utils/matrixUtils';
export type { MatrixGroup, MatrixShadeRow };

export interface ChallanItemDetail {
  id: string;
  shade_code: string;
  group_name: string;
  item_category: string;
  accessory_name?: string | null;
  quantity: number;
  price_per_unit?: number;
  gst_rate?: number;
  total_amount?: number;
  hsn_sac?: string;
}

export interface ChallanDispatchRecord {
  id: string;
  challan_number: number;
  created_at: string;
  party_id?: string;
  party_name: string;
  party_phone?: string;
  party_address?: string;
  vehicle_no?: string;
  driver_name?: string;
  invoice_id?: string | null;
  invoice_no?: string | null;
  invoice_status?: string | null;
  invoice_grand_total?: number | null;
  items: ChallanItemDetail[];
  total_items: number;
  total_pcs: number;
}

export interface ChallanDispatchFilterParams {
  startDate?: string;
  endDate?: string;
  partyId?: string;
  docType?: 'all' | 'challan_only' | 'has_invoice';
}

export interface ChallanDispatchResponse {
  records: ChallanDispatchRecord[];
  earliestDate: string;
  totalPcs: number;
  totalChallans: number;
}

export async function getMatrixStockData(): Promise<MatrixGroup[]> {
  const db = getFinanceClient();
  const { data: stock, error: stockErr } = await db
    .from('godown_stock')
    .select('group_name, shade_code, item_category, accessory_name, total_pcs, is_active, pcs_per_box')
    .gt('total_pcs', 0);

  if (stockErr) {
    console.error('Failed to fetch stock for matrix:', stockErr);
    return [];
  }

  // Detect any shades that were inwarded with multiple distinct pcs_per_box packings
  const mixedBoxKeys = new Set<string>();
  try {
    const { data: ledgerPacks } = await db
      .from('stock_ledger')
      .select('group_name, shade_code, pcs_per_box')
      .eq('transaction_type', 'INWARD')
      .not('pcs_per_box', 'is', null);

    if (ledgerPacks && ledgerPacks.length > 0) {
      const packMap = new Map<string, Set<number>>();
      for (const row of ledgerPacks as any[]) {
        const pack = Number(row.pcs_per_box) || 0;
        if (pack <= 1 || !row.group_name || !row.shade_code) continue;
        const key = `${row.group_name.trim().toUpperCase()}::${row.shade_code.trim().toUpperCase()}`;
        if (!packMap.has(key)) packMap.set(key, new Set<number>());
        packMap.get(key)!.add(pack);
      }
      for (const [k, sizes] of packMap.entries()) {
        if (sizes.size > 1) mixedBoxKeys.add(k);
      }
    }
  } catch {
    // Graceful skip if stock_ledger lacks pcs_per_box column
  }

  return computeMatrixData(stock, mixedBoxKeys);
}

export async function getChallanDispatchRegister(
  params?: ChallanDispatchFilterParams
): Promise<ChallanDispatchResponse> {
  const db = getFinanceClient();

  // 1. Fetch earliest challan date for calendar restriction
  const { data: minChallan } = await db
    .from('delivery_challans')
    .select('created_at')
    .order('created_at', { ascending: true })
    .limit(1);

  const earliestDate = minChallan?.[0]?.created_at
    ? new Date(minChallan[0].created_at).toISOString().split('T')[0]
    : '2026-08-23';

  // 2. Query challans with relations
  let query = db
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
      business_parties ( id, party_name, phone, address ),
      tax_invoices ( id, invoice_no, grand_total, status )
    `)
    .order('created_at', { ascending: false });

  if (params?.startDate) {
    query = query.gte('created_at', `${params.startDate}T00:00:00.000Z`);
  }
  if (params?.endDate) {
    query = query.lte('created_at', `${params.endDate}T23:59:59.999Z`);
  }
  if (params?.partyId) {
    query = query.eq('party_id', params.partyId);
  }

  const { data: challans, error: challansErr } = await query.limit(1000);

  if (challansErr) {
    console.error('Failed to fetch challan dispatches:', challansErr);
    return {
      records: [],
      earliestDate,
      totalPcs: 0,
      totalChallans: 0,
    };
  }

  if (!challans || challans.length === 0) {
    return {
      records: [],
      earliestDate,
      totalPcs: 0,
      totalChallans: 0,
    };
  }

  // 3. Fetch linked items from stock_ledger for all challans in single query
  const challanIds = challans.map((c: any) => c.id).filter(Boolean);
  const itemsMap = new Map<string, ChallanItemDetail[]>();

  if (challanIds.length > 0) {
    const { data: ledgerItems, error: itemsErr } = await db
      .from('stock_ledger')
      .select('id, challan_id, group_name, shade_code, item_category, accessory_name, quantity, price_per_unit, gst_rate, total_amount, hsn_sac')
      .in('challan_id', challanIds)
      .eq('transaction_type', 'OUTWARD');

    if (itemsErr) {
      console.warn('Failed to fetch stock_ledger items for challans:', itemsErr);
    } else if (ledgerItems) {
      for (const item of ledgerItems) {
        if (!item.challan_id) continue;
        if (!itemsMap.has(item.challan_id)) {
          itemsMap.set(item.challan_id, []);
        }
        itemsMap.get(item.challan_id)!.push({
          id: item.id,
          shade_code: item.shade_code || '',
          group_name: item.group_name || '',
          item_category: item.item_category || '',
          accessory_name: item.accessory_name || null,
          quantity: Math.abs(Number(item.quantity) || 0),
          price_per_unit: Number(item.price_per_unit) || 0,
          gst_rate: Number(item.gst_rate) || 0,
          total_amount: Number(item.total_amount) || (Math.abs(Number(item.quantity) || 0) * (Number(item.price_per_unit) || 0)),
          hsn_sac: item.hsn_sac || '',
        });
      }
    }
  }

  // 4. Map into ChallanDispatchRecord
  let records: ChallanDispatchRecord[] = challans.map((c: any) => {
    const items = itemsMap.get(c.id) || [];
    const totalPcs = items.reduce((sum, item) => sum + item.quantity, 0);
    const invoice = Array.isArray(c.tax_invoices) ? c.tax_invoices[0] : c.tax_invoices;
    const partyName = c.business_parties?.party_name || c.ship_to_name || 'Direct Customer';
    const partyPhone = c.business_parties?.phone || c.ship_to_mobile || '';
    const partyAddress = c.business_parties?.address || c.ship_to_address || '';

    return {
      id: c.id,
      challan_number: c.challan_number,
      created_at: c.created_at,
      party_id: c.party_id || c.business_parties?.id,
      party_name: partyName,
      party_phone: partyPhone,
      party_address: partyAddress,
      vehicle_no: c.vehicle_no || '',
      driver_name: c.driver_name || '',
      invoice_id: invoice?.id || null,
      invoice_no: invoice?.invoice_no || null,
      invoice_status: invoice?.status || null,
      invoice_grand_total: invoice?.grand_total ? Number(invoice.grand_total) : null,
      items,
      total_items: items.length,
      total_pcs: totalPcs,
    };
  });

  // Filter docType if requested
  if (params?.docType === 'challan_only') {
    records = records.filter(r => !r.invoice_id);
  } else if (params?.docType === 'has_invoice') {
    records = records.filter(r => !!r.invoice_id);
  }

  const grandTotalPcs = records.reduce((sum, r) => sum + r.total_pcs, 0);

  return {
    records,
    earliestDate,
    totalPcs: grandTotalPcs,
    totalChallans: records.length,
  };
}

