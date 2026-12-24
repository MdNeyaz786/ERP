'use server';

import { getFinanceClient, getAuthClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { isItemEnabledByFeatureFlags, type ProductType } from '@/config/erpFeatures';

const GROUP_ACCESSORY_SHADE_CODE = 'COMMON';

export interface SubmitInwardPayload {
  group_name: string;
  shade_code: string;
  item_category: string;
  group_category?: string;
  product_type?: ProductType;
  pcs_per_box?: number;
  boxes_count?: number;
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
  product_type: ProductType;
  pcs_per_box: number;
}

export interface GroupAccessoryStockItem {
  accessory_name: string;
  total_pcs: number;
  hsn_code: string | null;
}

function inferProductTypeFromRow(row: any): ProductType {
  const pType = (row?.product_type || '').toString().toUpperCase();
  if (pType === 'FLOORING') return 'FLOORING';
  if (pType === 'PANEL') return 'PANEL';
  const cat = (row?.item_category || '').toString().toLowerCase();
  const grpCat = (row?.group_category || '').toString().toLowerCase();
  if (cat === 'flooring' || grpCat.includes('flooring')) return 'FLOORING';
  return 'PANEL';
}

/**
 * Fetch existing product groups along with their assigned parent category, product_type, and default pcs_per_box
 */
export async function getExistingGroupsWithCategories(): Promise<GroupWithCategory[]> {
  const db = getFinanceClient();
  const { data, error } = await db
    .from('godown_stock')
    .select('*');

  if (error) {
    console.error('Failed to fetch groups with categories:', error);
    return [];
  }

  const groupMap = new Map<string, GroupWithCategory>();
  (data || []).forEach((row: any) => {
    if (!row.group_name) return;
    if (!isItemEnabledByFeatureFlags(row)) return;

    const existing = groupMap.get(row.group_name);
    const inferredType = inferProductTypeFromRow(row);
    const rowPcsPerBox = Math.max(1, Number(row.pcs_per_box) || 1);

    if (!existing) {
      groupMap.set(row.group_name, {
        group_name: row.group_name,
        group_category: row.group_category || 'Uncategorized',
        product_type: inferredType,
        pcs_per_box: rowPcsPerBox,
      });
    } else {
      if (existing.group_category === 'Uncategorized' && row.group_category) {
        existing.group_category = row.group_category;
      }
      if (inferredType === 'FLOORING') {
        existing.product_type = 'FLOORING';
      }
      if (rowPcsPerBox > 1 && existing.pcs_per_box <= 1) {
        existing.pcs_per_box = rowPcsPerBox;
      }
    }
  });

  return Array.from(groupMap.values()).sort((a, b) => a.group_name.localeCompare(b.group_name));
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
 * Fetch unique product groups from godown_stock (filtered by active feature flags)
 */
export async function getUniqueGroups(): Promise<string[]> {
  const groups = await getExistingGroupsWithCategories();
  return groups.map((g) => g.group_name);
}

/**
 * Fetch unique shade codes from godown_stock, optionally filtered by group (excludes COMMON group accessory sentinel)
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

  const uniqueShades = Array.from(
    new Set(
      (data || [])
        .map((r) => r.shade_code)
        .filter((code) => code && code.toUpperCase() !== GROUP_ACCESSORY_SHADE_CODE)
    )
  ).sort();
  return uniqueShades;
}

/**
 * Fetch unique accessory names from godown_stock, optionally scoped to a group
 */
export async function getUniqueAccessories(groupName?: string): Promise<string[]> {
  const items = await getGroupAccessoriesWithStock(groupName);
  return items.map((i) => i.accessory_name);
}

/**
 * Fetch group-level accessories along with current live stock.
 * Prioritizes shade_code = 'COMMON' (group-level), and also includes any legacy shade accessories in that group.
 */
export async function getGroupAccessoriesWithStock(
  groupName?: string,
  shadeCode?: string
): Promise<GroupAccessoryStockItem[]> {
  if (!groupName || !groupName.trim()) return [];
  const db = getFinanceClient();

  const { data, error } = await db
    .from('godown_stock')
    .select('shade_code, accessory_name, total_pcs, hsn_code, is_active')
    .ilike('group_name', groupName.trim())
    .not('accessory_name', 'is', null);

  if (error || !data) {
    if (error) console.error('Error fetching group accessories:', error);
    return [];
  }

  const targetShade = (shadeCode || '').trim().toUpperCase();
  const accMap = new Map<string, GroupAccessoryStockItem>();

  for (const row of data) {
    if (row.is_active === false) continue;
    const rawName = (row.accessory_name || '').trim();
    if (!rawName) continue;

    const key = rawName.toLowerCase();
    const rowShade = (row.shade_code || '').trim().toUpperCase();
    const isTargetMatch = targetShade
      ? rowShade === targetShade
      : rowShade === GROUP_ACCESSORY_SHADE_CODE;
    const existing = accMap.get(key);

    if (!existing) {
      accMap.set(key, {
        accessory_name: rawName,
        total_pcs: targetShade
          ? isTargetMatch
            ? Number(row.total_pcs) || 0
            : 0
          : Number(row.total_pcs) || 0,
        hsn_code: row.hsn_code || null,
      });
    } else if (isTargetMatch) {
      // Exact shade match (or COMMON when no shade specified) owns displayed stock
      existing.total_pcs = Number(row.total_pcs) || 0;
      existing.hsn_code = row.hsn_code || existing.hsn_code;
    }
  }

  return Array.from(accMap.values()).sort((a, b) => a.accessory_name.localeCompare(b.accessory_name));
}

/**
 * Fetch existing product_type, pcs_per_box & current main stock configuration for a group/shade
 */
export async function getGroupOrShadeConfig(
  groupName: string,
  shadeCode?: string
): Promise<{ product_type: ProductType; pcs_per_box: number; existing_total_pcs: number }> {
  const db = getFinanceClient();
  const { data, error } = await db
    .from('godown_stock')
    .select('*')
    .ilike('group_name', groupName.trim());

  if (error || !data || data.length === 0) {
    return { product_type: 'PANEL', pcs_per_box: 1, existing_total_pcs: 0 };
  }

  const cleanShade = (shadeCode || '').trim().toUpperCase();
  const exactShadeRow = cleanShade
    ? data.find((r: any) => (r.shade_code || '').toUpperCase() === cleanShade && r.item_category !== 'Accessory')
    : null;
  const anyMainRow = data.find((r: any) => r.item_category !== 'Accessory') || data[0];
  const refRow = exactShadeRow || anyMainRow;

  const productType = inferProductTypeFromRow(refRow);
  const pcsPerBox = Math.max(1, Number((exactShadeRow as any)?.pcs_per_box || (anyMainRow as any)?.pcs_per_box) || 1);
  const existingTotalPcs = exactShadeRow ? Math.max(0, Number((exactShadeRow as any)?.total_pcs) || 0) : 0;

  return { product_type: productType, pcs_per_box: pcsPerBox, existing_total_pcs: existingTotalPcs };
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
  const productType: ProductType =
    payload.product_type ||
    (itemCategory.toLowerCase() === 'flooring' ? 'FLOORING' : 'PANEL');
  const pcsPerBox = Math.max(1, Math.floor(Number(payload.pcs_per_box) || 1));
  const boxesCount = payload.boxes_count && payload.boxes_count > 0 ? Math.floor(payload.boxes_count) : null;
  const groupCategory = payload.group_category?.trim() || undefined;
  const quantity = Math.floor(payload.quantity); // strictly integer pcs

  try {
    // 1. Direct Godown Stock Update / Upsert
    let fetchQuery = db
      .from('godown_stock')
      .select('*')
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
    const defaultCategoryFallback = productType === 'FLOORING' ? 'Flooring' : 'Wall Panels';
    const finalGroupCategory =
      groupCategory ||
      (currentStock?.group_category && currentStock.group_category !== 'Uncategorized'
        ? currentStock.group_category
        : defaultCategoryFallback);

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
        last_updated: new Date().toISOString(),
        product_type: productType,
        ...(productType === 'FLOORING' || pcsPerBox > 1 ? { pcs_per_box: pcsPerBox } : {}),
      };

      if (groupCategory) {
        updateData.group_category = groupCategory;
      }

      let { error: updateErr } = await db
        .from('godown_stock')
        .update(updateData)
        .eq('id', currentStock.id);

      // Graceful fallback if optional flooring columns aren't migrated yet
      if (updateErr && (updateErr.message?.includes('product_type') || updateErr.message?.includes('pcs_per_box'))) {
        delete updateData.product_type;
        delete updateData.pcs_per_box;
        const retry = await db.from('godown_stock').update(updateData).eq('id', currentStock.id);
        updateErr = retry.error;
      }

      if (updateErr) {
        throw new Error(`Failed to update master stock: ${updateErr.message}`);
      }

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
        product_type: productType,
        pcs_per_box: pcsPerBox,
      };

      let { error: insertErr } = await db.from('godown_stock').insert(insertData);

      // Graceful fallback if optional flooring columns aren't migrated yet
      if (insertErr && (insertErr.message?.includes('product_type') || insertErr.message?.includes('pcs_per_box'))) {
        delete insertData.product_type;
        delete insertData.pcs_per_box;
        const retry = await db.from('godown_stock').insert(insertData);
        insertErr = retry.error;
      }

      if (insertErr) {
        throw new Error(`Failed to create master stock item: ${insertErr.message}`);
      }

      if (groupCategory && groupCategory !== 'Uncategorized') {
        await db
          .from('godown_stock')
          .update({ group_category: groupCategory, last_updated: new Date().toISOString() })
          .ilike('group_name', groupName);
      }
    }

    // 2. Log to stock_ledger
    const totalAmount = quantity * finalPrice;
    const boxNote =
      boxesCount && pcsPerBox > 1
        ? ` (${boxesCount} Box${boxesCount > 1 ? 'es' : ''} × ${pcsPerBox} pcs/box)`
        : '';

    const ledgerPayload: Record<string, any> = {
      transaction_type: 'INWARD',
      group_name: groupName,
      group_category: finalGroupCategory,
      shade_code: shadeCode,
      item_category: itemCategory,
      accessory_name: accessoryName,
      quantity: quantity,
      unit: 'pcs',
      price_per_unit: finalPrice,
      purchase_rate_per_unit: currentStock?.purchase_rate || finalPrice,
      gst_rate: finalGst,
      total_amount: totalAmount,
      hsn_sac: finalHsn,
      boxes_count: boxesCount,
      pcs_per_box: pcsPerBox > 1 ? pcsPerBox : null,
      remarks:
        payload.notes ||
        `Inward Stock: ${groupName} (${finalGroupCategory}) - ${shadeCode === GROUP_ACCESSORY_SHADE_CODE ? 'Group Accessory' : shadeCode} (${itemCategory}${accessoryName ? ` • ${accessoryName}` : ''})${boxNote} by ${userEmail}`,
    };

    let { error: ledgerErr } = await db.from('stock_ledger').insert(ledgerPayload);
    if (ledgerErr && (ledgerErr.message?.includes('boxes_count') || ledgerErr.message?.includes('pcs_per_box'))) {
      delete ledgerPayload.boxes_count;
      delete ledgerPayload.pcs_per_box;
      const retryLedger = await db.from('stock_ledger').insert(ledgerPayload);
      ledgerErr = retryLedger.error;
    }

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
    .select('*')
    .or(`shade_code.ilike.${safeQuery},group_name.ilike.${safeQuery}`)
    .limit(query.trim() ? 80 : 300);

  if (error || !data) return [];

  // Collect accessory names & shade-scoped stocks per group from fetched rows
  const groupAccRows = new Map<string, { accessory_name: string; shade_code: string; total_pcs: number }[]>();
  data.forEach((item: any) => {
    if (item.is_active === false || !item.group_name || !item.accessory_name) return;
    const grpKey = item.group_name.trim().toLowerCase();
    if (!groupAccRows.has(grpKey)) groupAccRows.set(grpKey, []);
    groupAccRows.get(grpKey)!.push({
      accessory_name: String(item.accessory_name).trim(),
      shade_code: String(item.shade_code || '').trim().toUpperCase(),
      total_pcs: Number(item.total_pcs) || 0,
    });
  });

  const unique = new Map<
    string,
    {
      group_name: string;
      shade_code: string;
      product_type: ProductType;
      pcs_per_box: number;
      group_accessories: { accessory_name: string; total_pcs: number }[];
    }
  >();

  data.forEach((item: any) => {
    if (!item.shade_code || item.shade_code.toUpperCase() === GROUP_ACCESSORY_SHADE_CODE) return;
    if (!isItemEnabledByFeatureFlags(item)) return;

    const shadeUpper = String(item.shade_code).trim().toUpperCase();
    const key = `${item.group_name}_${item.shade_code}`;
    if (!unique.has(key)) {
      const accMap = new Map<string, { accessory_name: string; total_pcs: number }>();
      const rows = groupAccRows.get(String(item.group_name).trim().toLowerCase()) || [];
      for (const r of rows) {
        if (!r.accessory_name) continue;
        const ak = r.accessory_name.toLowerCase();
        const isShadeMatch = r.shade_code === shadeUpper;
        const existing = accMap.get(ak);
        if (!existing) {
          accMap.set(ak, {
            accessory_name: r.accessory_name,
            total_pcs: isShadeMatch ? r.total_pcs : 0,
          });
        } else if (isShadeMatch) {
          existing.total_pcs = r.total_pcs;
        }
      }

      unique.set(key, {
        group_name: item.group_name,
        shade_code: item.shade_code,
        product_type: inferProductTypeFromRow(item),
        pcs_per_box: Math.max(1, Number(item.pcs_per_box) || 1),
        group_accessories: Array.from(accMap.values()).sort((a, b) =>
          a.accessory_name.localeCompare(b.accessory_name)
        ),
      });
    }
  });

  return Array.from(unique.values()).sort(
    (a, b) => a.group_name.localeCompare(b.group_name) || a.shade_code.localeCompare(b.shade_code)
  );
}
