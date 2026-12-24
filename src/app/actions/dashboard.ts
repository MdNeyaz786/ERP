'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { isItemEnabledByFeatureFlags } from '@/config/erpFeatures';
import type { TransactionType } from '@/types/erp';

export interface DashboardSummary {
  todayInwardPcs: number;
  todayInwardCount: number;
  todayOutwardPcs: number;
  todayOutwardCount: number;
  todayReturnPcs: number;
  todayDamagePcs: number;
  totalGodownPcs: number;
  lowStockCount: number;
  outOfStockCount: number;
  uniqueGroupsCount: number;
  todayEstimatesCount: number;
  todayEstimatesAmount: number;
  totalEstimatesCount: number;
}

export interface RecentTxnFeedItem {
  id: string;
  transaction_type: TransactionType;
  transaction_date: string;
  group_name: string;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  quantity: number;
  remarks?: string;
  created_at: string;
  party_name?: string;
}

/**
 * Server Action: Get summary stats for today + stock health
 */
export async function getDashboardStats(): Promise<DashboardSummary> {
  const db = getFinanceClient();
  const todayStr = new Date().toISOString().split('T')[0];

  // 1. Fetch today's transactions from stock_ledger
  const { data: todayTxns } = await db
    .from('stock_ledger')
    .select('transaction_type, quantity')
    .gte('transaction_date', todayStr);

  let todayInwardPcs = 0;
  let todayInwardCount = 0;
  let todayOutwardPcs = 0;
  let todayOutwardCount = 0;
  let todayReturnPcs = 0;
  let todayDamagePcs = 0;

  if (todayTxns) {
    for (const t of todayTxns) {
      const qty = Math.abs(t.quantity || 0);
      if (t.transaction_type === 'INWARD' || t.transaction_type === 'OPENING_STOCK') {
        todayInwardPcs += qty;
        todayInwardCount++;
      } else if (t.transaction_type === 'OUTWARD') {
        todayOutwardPcs += qty;
        todayOutwardCount++;
      } else if (t.transaction_type === 'RETURN_RESTOCKED' || t.transaction_type === 'RETURN_DAMAGED') {
        todayReturnPcs += qty;
        if (t.transaction_type === 'RETURN_DAMAGED') {
          todayDamagePcs += qty;
        }
      } else if (t.transaction_type === 'DAMAGE_DEDUCTION') {
        todayDamagePcs += qty;
      }
    }
  }

  // 2. Fetch total godown live stock
  const { data: allStock } = await db
    .from('godown_stock')
    .select('*');

  let totalGodownPcs = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  const uniqueGroups = new Set<string>();

  if (allStock) {
    for (const s of allStock) {
      if (s.is_active === false) continue;
      if (!isItemEnabledByFeatureFlags(s)) continue;
      const pcs = Number(s.total_pcs) || 0;
      totalGodownPcs += pcs;
      if (s.group_name) {
        uniqueGroups.add(s.group_name.toUpperCase());
      }

      if (pcs <= 0) {
        outOfStockCount++;
      } else if (pcs <= 50) { // 50 is the default low stock threshold
        lowStockCount++;
      }
    }
  }

  // 3. Fetch estimates (Today's estimates and total estimates)
  const { data: todayEstData } = await db
    .from('sales_estimates')
    .select('grand_total')
    .gte('created_at', `${todayStr}T00:00:00`);

  let todayEstimatesCount = 0;
  let todayEstimatesAmount = 0;
  if (todayEstData) {
    todayEstimatesCount = todayEstData.length;
    for (const est of todayEstData) {
      todayEstimatesAmount += Number(est.grand_total) || 0;
    }
  }

  const { count: totalEstimatesCount } = await db
    .from('sales_estimates')
    .select('*', { count: 'exact', head: true });

  return {
    todayInwardPcs,
    todayInwardCount,
    todayOutwardPcs,
    todayOutwardCount,
    todayReturnPcs,
    todayDamagePcs,
    totalGodownPcs,
    lowStockCount,
    outOfStockCount,
    uniqueGroupsCount: uniqueGroups.size,
    todayEstimatesCount,
    todayEstimatesAmount,
    totalEstimatesCount: totalEstimatesCount || 0,
  };
}

/**
 * Server Action: Get low stock alerts list
 */
export async function getLowStockAlerts() {
  const db = getFinanceClient();

  const { data, error } = await db
    .from('godown_stock')
    .select('*')
    .lt('total_pcs', 51)
    .order('total_pcs', { ascending: true })
    .limit(20);

  if (error) {
    console.error('Error fetching low stock alerts:', error);
    return [];
  }

  return (data ?? [])
    .filter((item: any) => item.is_active !== false && isItemEnabledByFeatureFlags(item))
    .slice(0, 12);
}

/**
 * Server Action: Fetch recent transaction feed (last 10)
 */
export async function getRecentTransactions(): Promise<RecentTxnFeedItem[]> {
  const db = getFinanceClient();

  const { data, error } = await db
    .from('stock_ledger')
    .select(`
      id,
      transaction_type,
      transaction_date,
      group_name,
      shade_code,
      item_category,
      accessory_name,
      quantity,
      remarks,
      created_at:transaction_date,
      delivery_challans (
        business_parties (
          party_name
        )
      )
    `)
    .order('transaction_date', { ascending: false })
    .limit(100);

  if (error || !data) {
    console.error('Error fetching recent txns:', error);
    return [];
  }

  return data.map((item: any) => ({
    id: item.id,
    transaction_type: item.transaction_type,
    transaction_date: item.transaction_date,
    group_name: item.group_name,
    shade_code: item.shade_code,
    item_category: item.item_category,
    accessory_name: item.accessory_name,
    quantity: item.quantity,
    remarks: item.remarks,
    created_at: item.created_at,
    party_name: item.delivery_challans?.business_parties?.party_name || undefined
  })) as RecentTxnFeedItem[];
}

export interface DashboardEstimateItem {
  id: string;
  estimate_no: string;
  party_name: string;
  party_phone?: string | null;
  grand_total: number;
  status: 'DRAFT' | 'CONVERTED' | 'EXPIRED' | string;
  created_at: string;
  items_count: number;
}

/**
 * Server Action: Fetch recent estimates (last 10)
 */
export async function getRecentEstimates(limit = 10): Promise<DashboardEstimateItem[]> {
  const db = getFinanceClient();

  const { data, error } = await db
    .from('sales_estimates')
    .select(`
      id,
      estimate_no,
      grand_total,
      status,
      items,
      created_at,
      business_parties (
        party_name,
        phone
      )
    `)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error || !data) {
    console.error('Error fetching recent estimates:', error);
    return [];
  }

  return data.map((d: any) => ({
    id: d.id,
    estimate_no: d.estimate_no,
    party_name: d.business_parties?.party_name || 'Direct Customer',
    party_phone: d.business_parties?.phone || null,
    grand_total: Number(d.grand_total) || 0,
    items_count: Array.isArray(d.items) ? d.items.length : 0,
    status: d.status || 'DRAFT',
    created_at: d.created_at,
  }));
}

/**
 * Server Action: Submit Return or Damage
 */
export interface SubmitReturnDamagePayload {
  group_name: string;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  quantity: number;
  transaction_type: 'RETURN' | 'DAMAGE';
  remarks?: string;
}

export async function submitReturnOrDamage(payload: SubmitReturnDamagePayload) {
  if (payload.quantity <= 0) {
    return { success: false, error: 'Quantity must be > 0' };
  }

  const db = getFinanceClient();
  const { group_name, shade_code, item_category, accessory_name, quantity, transaction_type, remarks } = payload;

  try {
    const { data: currentStock, error: stockFetchErr } = await db
      .from('godown_stock')
      .select('id, total_pcs, group_category, purchase_rate, default_price, default_gst, hsn_code')
      .eq('group_name', group_name)
      .eq('shade_code', shade_code)
      .eq('item_category', item_category)
      .eq('accessory_name', accessory_name || '')
      .single();

    if (stockFetchErr || !currentStock) {
      // If returning stock that doesn't exist, we must create it
      if (transaction_type === 'RETURN') {
        const { error: insertErr } = await db.from('godown_stock').insert({
          group_name, shade_code, item_category, accessory_name, total_pcs: quantity
        });
        if (insertErr) throw new Error(insertErr.message);
      } else {
        throw new Error('Item not found in inventory to damage.');
      }
    } else {
      let newTotal = currentStock.total_pcs;
      if (transaction_type === 'RETURN') newTotal += quantity;
      if (transaction_type === 'DAMAGE') {
        if (newTotal < quantity) throw new Error(`Not enough stock to damage. Only ${newTotal} available.`);
        newTotal -= quantity;
      }

      await db.from('godown_stock').update({ total_pcs: newTotal }).eq('id', currentStock.id);
    }

    // Insert Ledger
    await db.from('stock_ledger').insert({
      transaction_type,
      group_name,
      group_category: currentStock?.group_category || 'Uncategorized',
      shade_code,
      item_category,
      accessory_name,
      quantity,
      price_per_unit: currentStock?.default_price || 0,
      purchase_rate_per_unit: currentStock?.purchase_rate || 0,
      gst_rate: currentStock?.default_gst || 18,
      total_amount: quantity * (currentStock?.default_price || 0),
      hsn_sac: currentStock?.hsn_code || null,
      remarks,
    });

    revalidatePath('/dashboard');
    revalidatePath('/inventory/matrix');

    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}
