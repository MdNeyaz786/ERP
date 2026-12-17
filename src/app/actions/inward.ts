'use server';

import { getFinanceClient, getAuthClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import type { TransactionType } from '@/types/erp';

export interface SubmitInwardPayload {
  group_name: string;
  shade_code: string;
  item_category: string;
  group_category?: string;
  accessory_name?: string | null;
  quantity: number;
  price_per_unit?: number;
  gst_rate?: number;
  hsn_sac?: string;
  vendor_name?: string;
  vendor_bill_no?: string;
  notes?: string;
}

export interface SubmitInwardResult {
  success: boolean;
  total_pcs?: number;
  error?: string;
}

export interface GroupWithCategory {
  group_name: string;
  group_category: string;
}

/**
 * Fetch existing product groups along with their assigned parent category
 */
export async function getExistingGroupsWithCategories(): Promise<GroupWithCategory[]> {
  const db = getFinanceClient();
  const { data, error } = await db
    .from('godown_stock')
    .select('group_name, group_category');

  if (error) {
    console.error('Failed to fetch groups with categories:', error);
    return [];
  }

  const groupMap = new Map<string, string>();
  (data || []).forEach((row: any) => {
    if (row.group_name) {
      const existing = groupMap.get(row.group_name);
      if (!existing || existing === 'Uncategorized') {
        groupMap.set(row.group_name, row.group_category || 'Uncategorized');
      }
    }
  });

  return Array.from(groupMap.entries()).map(([group_name, group_category]) => ({
    group_name,
    group_category,
  }));
}

/**
 * Fetch distinct unique parent categories from godown_stock (Only user-created categories)
 */
export async function getUniqueGroupCategories(): Promise<string[]> {
  const db = getFinanceClient();
  const { data, error } = await db
    .from('godown_stock')
    .select('group_category');

  if (error || !data) {
    return [];
  }

  const categories = new Set<string>();
  data.forEach((row: any) => {
    if (row.group_category && row.group_category.trim() && row.group_category !== 'Uncategorized') {
      categories.add(row.group_category.trim());
    }
  });

  return Array.from(categories).sort();
}

/**
 * Fetch unique product groups from godown_stock
 */
export async function getUniqueGroups(): Promise<string[]> {
  const db = getFinanceClient();
  const { data, error } = await db
    .from('godown_stock')
    .select('group_name');

  if (error) {
    console.error('Failed to fetch product groups:', error);
    return [];
  }
  
  // Extract distinct group names
  const uniqueGroups = Array.from(new Set(data.map(r => r.group_name))).sort();
  return uniqueGroups;
}

/**
 * Fetch unique shade codes from godown_stock, optionally filtered by group
 */
export async function getUniqueShades(groupName?: string): Promise<string[]> {
  const db = getFinanceClient();
  let query = db.from('godown_stock').select('shade_code');
  
  if (groupName) {
    query = query.eq('group_name', groupName);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching shades:', error);
    return [];
  }

  // Extract distinct shade codes
  const uniqueShades = Array.from(new Set(data.map(r => r.shade_code))).sort();
  return uniqueShades;
}
/**
 * Fetch unique accessory names from godown_stock, optionally scoped to a group
 */
export async function getUniqueAccessories(groupName?: string): Promise<string[]> {
  const db = getFinanceClient();
  let query = db.from('godown_stock').select('accessory_name').not('accessory_name', 'is', null);

  if (groupName) {
    query = query.ilike('group_name', groupName);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching accessories:', error);
    return [];
  }

  // Extract distinct accessory names
  const uniqueAccs = Array.from(new Set(data.map(r => r.accessory_name))).filter(Boolean).sort();
  return uniqueAccs as string[];
}

/**
 * Submit single Inward Stock Transaction to V2 Flat Architecture
 */
export async function submitInwardStock(
  payload: SubmitInwardPayload
): Promise<SubmitInwardResult> {
  if (!payload.group_name || !payload.shade_code || !payload.item_category) {
    return { success: false, error: 'Group Name, Shade Code, and Item Category are required.' };
  }

  if (payload.quantity <= 0) {
    return { success: false, error: 'Quantity must be greater than zero.' };
  }

  const db = getFinanceClient();
  const auth = await getAuthClient();
  const user = await auth.auth.getUser();
  const userEmail = user?.data?.user?.email || 'unknown@floorbook.com';

  const groupName = payload.group_name.trim();
  const shadeCode = payload.shade_code.trim().toUpperCase();
  const itemCategory = payload.item_category.trim();
  const accessoryName = payload.accessory_name?.trim() || null;
  const groupCategory = payload.group_category?.trim() || undefined;
  const quantity = Math.floor(payload.quantity); // strictly integer

  try {
    // 1. Direct Godown Stock Update / Upsert
    let fetchQuery = db
      .from('godown_stock')
      .select('id, total_pcs, default_price, default_gst, hsn_code, group_category, purchase_rate')
      .eq('group_name', groupName)
      .eq('shade_code', shadeCode)
      .eq('item_category', itemCategory);

    if (accessoryName) {
      fetchQuery = fetchQuery.eq('accessory_name', accessoryName);
    } else {
      fetchQuery = fetchQuery.is('accessory_name', null);
    }

    const { data: currentStock, error: fetchErr } = await fetchQuery.maybeSingle();

    if (fetchErr) {
      console.warn('Godown stock check warning:', fetchErr);
    }

    let newTotalPcs = quantity;
    let finalPrice = payload.price_per_unit || 0;
    let finalGst = payload.gst_rate || 18;
    let finalHsn = payload.hsn_sac || null;
    let finalGroupCategory = groupCategory || currentStock?.group_category || 'Uncategorized';

    if (currentStock) {
      newTotalPcs = (Number(currentStock.total_pcs) || 0) + quantity;
      finalPrice = payload.price_per_unit || currentStock.default_price || 0;
      finalGst = payload.gst_rate || currentStock.default_gst || 18;
      finalHsn = payload.hsn_sac || currentStock.hsn_code || null;

      const updateData: Record<string, any> = {
        total_pcs: newTotalPcs,
        is_active: true,
        default_price: finalPrice,
        default_gst: finalGst,
        hsn_code: finalHsn,
        last_updated: new Date().toISOString()
      };

      if (groupCategory) {
        updateData.group_category = groupCategory;
      }

      const { error: updateErr } = await db
        .from('godown_stock')
        .update(updateData)
        .eq('id', currentStock.id);

      if (updateErr) {
        throw new Error(`Failed to update master stock: ${updateErr.message}`);
      }

      // If groupCategory is provided, update all other items of this group to match
      if (groupCategory && groupCategory !== 'Uncategorized') {
        await db
          .from('godown_stock')
          .update({ group_category: groupCategory, last_updated: new Date().toISOString() })
          .ilike('group_name', groupName);
      }
    } else {
      const insertData: Record<string, any> = {
        group_name: groupName,
        shade_code: shadeCode,
        item_category: itemCategory,
        accessory_name: accessoryName,
        total_pcs: quantity,
        default_price: finalPrice,
        default_gst: finalGst,
        hsn_code: finalHsn,
        is_active: true,
        group_category: finalGroupCategory,
      };

      const { error: insertErr } = await db
        .from('godown_stock')
        .insert(insertData);

      if (insertErr) {
        throw new Error(`Failed to create master stock item: ${insertErr.message}`);
      }

      // If groupCategory is provided, update all other items of this group to match
      if (groupCategory && groupCategory !== 'Uncategorized') {
        await db
          .from('godown_stock')
          .update({ group_category: groupCategory, last_updated: new Date().toISOString() })
          .ilike('group_name', groupName);
      }
    }

    // 2. Log to stock_ledger
    const totalAmount = quantity * finalPrice;
    
    const { error: ledgerErr } = await db.from('stock_ledger').insert({
      transaction_type: 'INWARD',
      group_name: groupName,
      group_category: finalGroupCategory,
      shade_code: shadeCode,
      item_category: itemCategory,
      accessory_name: accessoryName,
      quantity: quantity,
      price_per_unit: finalPrice,
      purchase_rate_per_unit: currentStock?.purchase_rate || finalPrice,
      gst_rate: finalGst,
      total_amount: totalAmount,
      hsn_sac: finalHsn,
      remarks: payload.notes || `Inward Stock: ${groupName} (${finalGroupCategory}) - ${shadeCode} (${itemCategory}${accessoryName ? ` • ${accessoryName}` : ''})`
    });

    if (ledgerErr) {
      console.warn('Stock ledger insert warning:', ledgerErr);
    }

    revalidatePath('/inventory/inward');
    revalidatePath('/inventory/matrix');
    revalidatePath('/admin/inventory');
    revalidatePath('/dashboard');

    return {
      success: true,
      total_pcs: newTotalPcs,
    };
  } catch (err: any) {
    console.error('Inward Error:', err);
    return { success: false, error: err.message || 'Unknown error occurred during inward process.' };
  }
}

export async function searchInwardItems(query: string) {
  const db = getFinanceClient();
  const safeQuery = `%${query}%`;
  const { data, error } = await db
    .from('godown_stock')
    .select('group_name, shade_code')
    .or(`shade_code.ilike.${safeQuery},group_name.ilike.${safeQuery}`)
    .limit(50);

  if (error) return [];

  const unique = new Map<string, {group_name: string, shade_code: string}>();
  data.forEach((item: any) => {
    const key = `${item.group_name}_${item.shade_code}`;
    if (!unique.has(key)) unique.set(key, item);
  });

  return Array.from(unique.values());
}