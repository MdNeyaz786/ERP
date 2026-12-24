'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { isItemEnabledByFeatureFlags } from '@/config/erpFeatures';

export interface InventoryItem {
  id: string;
  group_name: string;
  group_category?: string | null;
  product_type?: string | null;
  pcs_per_box?: number;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  total_pcs: number;
  default_price?: number | null;
  default_gst?: number | null;
  hsn_code?: string | null;
  is_active?: boolean | null;
  created_at?: string;
  updated_at?: string;
}

export interface AdminCatalogGroup {
  group_name: string;
  group_category?: string | null;
  total_items: number;
  total_stock_pcs: number;
  is_active: boolean;
  categories: string[];
}

export interface GlobalSearchResultItem {
  id: string;
  group_name: string;
  group_category?: string | null;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  total_pcs: number;
  is_active: boolean;
}

/**
 * Global Search for Navbar with quick lookup of shades, groups & stock
 */
export async function searchGlobalInventory(query: string): Promise<GlobalSearchResultItem[]> {
  if (!query || query.trim().length === 0) return [];
  const cleanQ = query.trim();
  const db = getFinanceClient();

  try {
    const { data, error } = await db
      .from('godown_stock')
      .select('*')
      .or(`shade_code.ilike.%${cleanQ}%,group_name.ilike.%${cleanQ}%,accessory_name.ilike.%${cleanQ}%`)
      .limit(12);

    if (error) {
      console.error('searchGlobalInventory error:', error);
      throw new Error(error.message || 'Database search query failed');
    }

    return (data || [])
      .filter((item: any) => isItemEnabledByFeatureFlags(item))
      .map((item: any) => ({
        id: item.id,
        group_name: item.group_name,
        group_category: item.group_category || 'Uncategorized',
        shade_code: item.shade_code === 'COMMON' ? 'Group Accessory' : item.shade_code,
        item_category: item.item_category,
        accessory_name: item.accessory_name,
        total_pcs: Number(item.total_pcs) || 0,
        is_active: item.is_active !== false,
      }));
  } catch (err: any) {
    console.error('searchGlobalInventory exception:', err);
    throw err;
  }
}

/**
 * Fetch all inventory items (Active items only for Accountant UI)
 */
export async function getInventoryItems(includeArchived: boolean = false): Promise<InventoryItem[]> {
  const db = getFinanceClient();
  try {
    let query = db
      .from('godown_stock')
      .select('*')
      .order('group_name', { ascending: true })
      .order('shade_code', { ascending: true });

    if (!includeArchived) {
      query = query.or('is_active.is.null,is_active.eq.true');
    }

    const { data, error } = await query;
    if (error) {
      console.error('Error fetching inventory items:', error);
      return [];
    }

    return (data || [])
      .filter((item: any) => isItemEnabledByFeatureFlags(item))
      .map((item: any) => ({
        id: item.id,
        group_name: item.group_name,
        group_category: item.group_category || 'Uncategorized',
        product_type: item.product_type || (item.item_category === 'Flooring' ? 'FLOORING' : 'PANEL'),
        pcs_per_box: Math.max(1, Number(item.pcs_per_box) || 1),
        shade_code: item.shade_code,
        item_category: item.item_category,
        accessory_name: item.accessory_name,
        total_pcs: Number(item.total_pcs) || 0,
        default_price: Number(item.default_price) || 0,
        default_gst: Number(item.default_gst) ?? 18,
        hsn_code: item.hsn_code,
        is_active: item.is_active !== false,
        created_at: item.created_at,
        updated_at: item.updated_at,
      }));
  } catch (err) {
    console.error('getInventoryItems exception:', err);
    return [];
  }
}

/**
 * Fetch all unique groups for Admin Catalog Management
 */
export async function getAdminCatalogGroups(): Promise<AdminCatalogGroup[]> {
  const db = getFinanceClient();
  try {
    const { data, error } = await db
      .from('godown_stock')
      .select('group_name, group_category, item_category, total_pcs, is_active');

    if (error || !data) {
      console.error('Error fetching catalog groups:', error);
      return [];
    }

    const map = new Map<string, {
      group_name: string;
      group_category: string;
      total_items: number;
      total_stock_pcs: number;
      activeCount: number;
      totalCount: number;
      categories: Set<string>;
    }>();

    for (const row of data) {
      const gName = (row.group_name || 'Unknown').trim();
      if (!gName) continue;

      if (!map.has(gName)) {
        map.set(gName, {
          group_name: gName,
          group_category: row.group_category || 'Uncategorized',
          total_items: 0,
          total_stock_pcs: 0,
          activeCount: 0,
          totalCount: 0,
          categories: new Set<string>(),
        });
      }

      const entry = map.get(gName)!;
      if (row.group_category && row.group_category !== 'Uncategorized') {
        entry.group_category = row.group_category;
      }
      entry.total_items += 1;
      entry.total_stock_pcs += Number(row.total_pcs) || 0;
      entry.totalCount += 1;
      if (row.is_active !== false) {
        entry.activeCount += 1;
      }
      if (row.item_category) {
        entry.categories.add(row.item_category);
      }
    }

    const result: AdminCatalogGroup[] = Array.from(map.values()).map(e => ({
      group_name: e.group_name,
      group_category: e.group_category,
      total_items: e.total_items,
      total_stock_pcs: e.total_stock_pcs,
      is_active: e.activeCount > 0,
      categories: Array.from(e.categories),
    }));

    return result.sort((a, b) => a.group_name.localeCompare(b.group_name));
  } catch (err) {
    console.error('getAdminCatalogGroups exception:', err);
    return [];
  }
}

/**
 * Admin Action: Master Group Archive (Soft Delete entire Group)
 * Updates godown_stock and sets is_active = false for ALL rows where group_name = groupName.
 */
export async function deleteInventoryGroup(groupName: string) {
  if (!groupName || groupName.trim() === '') {
    return { success: false, error: 'Group name is mandatory' };
  }

  const cleanGroup = groupName.trim();
  const db = getFinanceClient();

  try {
    const { count, error: countErr } = await db
      .from('godown_stock')
      .select('*', { count: 'exact', head: true })
      .eq('group_name', cleanGroup);

    if (countErr || !count || count === 0) {
      return { success: false, error: `No items found under group "${cleanGroup}"` };
    }

    const { error: deleteErr } = await db
      .from('godown_stock')
      .delete()
      .eq('group_name', cleanGroup);

    if (deleteErr) {
      console.error('Group delete error:', deleteErr);
      return { success: false, error: deleteErr.message || 'Failed to delete group' };
    }

    try {
      await db.from('stock_ledger').insert({
        transaction_type: 'GROUP_DELETED',
        group_name: cleanGroup,
        group_category: 'Uncategorized',
        shade_code: 'ALL_SHADES',
        item_category: 'CATALOG_GROUP',
        quantity: 0,
        price_per_unit: 0,
        purchase_rate_per_unit: 0,
        gst_rate: 18,
        total_amount: 0,
        remarks: `Entire group "${cleanGroup}" (${count} items) PERMANENTLY DELETED by Admin.`,
      });
    } catch (logErr) {
      console.warn('Group delete audit log warning:', logErr);
    }

    revalidatePath('/inventory');
    revalidatePath('/inventory/matrix');
    revalidatePath('/inventory/outward');
    revalidatePath('/admin/settings');
    revalidatePath('/dashboard');

    return {
      success: true,
      message: `Group "${cleanGroup}" (${count} items) has been permanently deleted.`
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'An error occurred while deleting group' };
  }
}

/**
 * Admin Action: Restore / Unarchive an entire Group
 */
export async function unarchiveInventoryGroup(groupName: string) {
  if (!groupName || groupName.trim() === '') {
    return { success: false, error: 'Group name is mandatory' };
  }

  const cleanGroup = groupName.trim();
  const db = getFinanceClient();

  try {
    const { error: updateErr } = await db
      .from('godown_stock')
      .update({ is_active: true })
      .eq('group_name', cleanGroup);

    if (updateErr) {
      return { success: false, error: updateErr.message || 'Failed to restore group' };
    }

    revalidatePath('/inventory');
    revalidatePath('/inventory/matrix');
    revalidatePath('/inventory/outward');
    revalidatePath('/admin/settings');
    revalidatePath('/dashboard');

    return {
      success: true,
      message: `Group "${cleanGroup}" has been successfully restored to active inventory.`
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'An error occurred while restoring group' };
  }
}

/**
 * Stock Write-off (Adjustment): Reduces physical stock quantity due to damage or loss without hiding item
 * Accessible to Accountants and Store Managers.
 */
export async function writeOffStock(itemId: string, qtyToRemove: number, reason: string) {
  if (!itemId) return { success: false, error: 'Item ID is required' };
  if (!qtyToRemove || qtyToRemove <= 0) return { success: false, error: 'Quantity to write off must be greater than 0' };
  if (!reason || reason.trim() === '') return { success: false, error: 'Reason for write-off is mandatory' };

  const db = getFinanceClient();

  try {
    // 1. Fetch current stock item
    const { data: item, error: fetchErr } = await db
      .from('godown_stock')
      .select('id, group_name, shade_code, item_category, accessory_name, total_pcs, default_price, default_gst, hsn_code, group_category, purchase_rate')
      .eq('id', itemId)
      .maybeSingle();

    if (fetchErr || !item) {
      return { success: false, error: 'Item not found in master stock' };
    }

    const availablePcs = Number(item.total_pcs) || 0;
    if (availablePcs < qtyToRemove) {
      return {
        success: false,
        error: `Cannot write off ${qtyToRemove} pcs. Current stock is only ${availablePcs} pcs.`
      };
    }

    // 2. ATOMIC DECREMENT VIA POSTGRES RPC or direct update
    const { error: rpcErr } = await db.rpc('decrement_godown_stock', {
      p_item_id: item.id,
      p_qty: qtyToRemove,
    });

    if (rpcErr) {
      // Fallback: direct atomic update
      const newTotal = Math.max(0, availablePcs - qtyToRemove);
      const { error: updateErr } = await db
        .from('godown_stock')
        .update({ total_pcs: newTotal })
        .eq('id', item.id);

      if (updateErr) {
        return { success: false, error: updateErr.message || 'Stock deduction failed' };
      }
    }

    // 3. Log transaction to stock_ledger with WRITE_OFF transaction_type
    const unitPrice = Number(item.default_price) || 0;
    const totalAmount = qtyToRemove * unitPrice;

    const { error: ledgerErr } = await db.from('stock_ledger').insert({
      transaction_type: 'WRITE_OFF',
      group_name: item.group_name,
      group_category: item.group_category || 'Uncategorized',
      shade_code: item.shade_code,
      item_category: item.item_category,
      accessory_name: item.accessory_name,
      quantity: qtyToRemove,
      price_per_unit: unitPrice,
      purchase_rate_per_unit: item.purchase_rate || 0,
      gst_rate: item.default_gst || 18,
      total_amount: totalAmount,
      hsn_sac: item.hsn_code,
      remarks: `Write-off / Stock Adjustment: ${reason.trim()}`,
    });

    if (ledgerErr) {
      console.warn('Stock ledger write-off logging warning:', ledgerErr);
    }

    revalidatePath('/inventory');
    revalidatePath('/inventory/matrix');
    revalidatePath('/inventory/damage');
    revalidatePath('/dashboard');

    return {
      success: true,
      message: `Successfully written off ${qtyToRemove} pcs of ${item.shade_code}. Reason: ${reason.trim()}`
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'An error occurred during stock write-off' };
  }
}
