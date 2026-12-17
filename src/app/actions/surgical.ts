'use server';

import { getFinanceClient, getAuthClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

// Helper function to log actions to the new audit_logs table
export async function logAdminAction(action_type: string, target: string, details: any) {
  try {
    const authSupabase = await getAuthClient();
    const { data: { user } } = await authSupabase.auth.getUser();
    
    let userId = user?.id || '00000000-0000-0000-0000-000000000000';
    let userRole = user?.user_metadata?.role || 'ADMIN_FALLBACK';

    if (!user) {
      console.error('[Audit Log Fatal Error] No authenticated user found in Server Action! Cookies might not be passing correctly. Falling back to default UUID.');
    }

    const db = getFinanceClient();
    const { error } = await db.from('audit_logs').insert({
      user_id: userId,
      user_role: userRole,
      action_type,
      target,
      details: { ...details, user_email: user?.email || 'Unknown Email' }
    });

    if (error) {
      console.error('[Audit DB Insert Failed]', error);
    } else {
      console.log('[Audit DB Success] Log inserted successfully.');
    }
  } catch (error) {
    console.error('[Audit Log] Failed to insert audit log:', error);
  }
}

// Helper: Get distinct groups
export async function getDistinctGroups() {
  const db = getFinanceClient();
  const { data, error } = await db.from('godown_stock').select('group_name');
  
  if (error || !data) return [];
  return Array.from(new Set(data.map((d: any) => d.group_name))).filter(Boolean).sort() as string[];
}

// Helper: Get distinct categories in a group (Tab 1 specific, excludes core structural categories)
export async function getSafeRenameCategories(groupName: string) {
  if (!groupName) return [];
  const db = getFinanceClient();
  const { data, error } = await db.from('godown_stock')
    .select('item_category, accessory_name')
    .eq('group_name', groupName);
  
  if (error || !data) return [];
  
  const coreCategories = ['Panel', 'L-Profile', 'U-Profile', 'Accessory'].map(c => c.toLowerCase());
  
  const categories = data.map((d: any) => d.item_category);
  const accessories = data.map((d: any) => d.accessory_name);
  
  const combined = [...categories, ...accessories]
    .filter(Boolean)
    .filter(cat => !coreCategories.includes((cat as string).toLowerCase()));
    
  return Array.from(new Set(combined)).sort() as string[];
}

// Safe Category Rename Action (Tab 1)
export async function renameSafeCategory(groupName: string, oldCategory: string, newCategory: string) {
  if (!groupName || !oldCategory || !newCategory) {
    return { success: false, error: 'All fields are required.' };
  }

  const coreCategories = ['Panel', 'L-Profile', 'U-Profile', 'Accessory'];
  if (coreCategories.includes(oldCategory)) {
    return { success: false, error: 'You cannot rename a core structural category (Panel, L-Profile, U-Profile, Accessory).' };
  }

  const db = getFinanceClient();

  try {
    // 1. Update godown_stock (Item Category & Accessory Name)
    const { error: stockErr } = await db
      .from('godown_stock')
      .update({ item_category: newCategory })
      .eq('group_name', groupName)
      .eq('item_category', oldCategory);
      
    const { error: stockAccErr } = await db
      .from('godown_stock')
      .update({ accessory_name: newCategory })
      .eq('group_name', groupName)
      .eq('accessory_name', oldCategory);

    if (stockErr) throw new Error(`Stock category update failed: ${stockErr.message}`);
    if (stockAccErr) throw new Error(`Stock accessory update failed: ${stockAccErr.message}`);

    // 2. Update stock_ledger (Item Category & Accessory Name)
    const { error: ledgerErr } = await db
      .from('stock_ledger')
      .update({ item_category: newCategory })
      .eq('group_name', groupName)
      .eq('item_category', oldCategory);
      
    const { error: ledgerAccErr } = await db
      .from('stock_ledger')
      .update({ accessory_name: newCategory })
      .eq('group_name', groupName)
      .eq('accessory_name', oldCategory);

    if (ledgerErr) throw new Error(`Ledger category update failed: ${ledgerErr.message}`);
    if (ledgerAccErr) throw new Error(`Ledger accessory update failed: ${ledgerAccErr.message}`);

    // Log the action
    await logAdminAction('RENAME_SAFE_CATEGORY', 'godown_stock & stock_ledger', {
      group_name: groupName,
      old_category: oldCategory,
      new_category: newCategory
    });

    revalidatePath('/inventory');
    revalidatePath('/dashboard');
    revalidatePath('/admin/spy-timeline');
    return { success: true, message: `Successfully renamed "${oldCategory}" to "${newCategory}" in group "${groupName}".` };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// Helper: Get distinct categories in a group
export async function getDistinctCategoriesInGroup(groupName: string) {
  if (!groupName) return [];
  const db = getFinanceClient();
  const { data, error } = await db.from('godown_stock')
    .select('item_category')
    .eq('group_name', groupName);
  
  if (error || !data) return [];
  return Array.from(new Set(data.map((d: any) => d.item_category))).filter(Boolean).sort() as string[];
}

// Helper: Get stock quantity for a specific item (Handles both shade_code and accessory_name)
export async function getStockQuantity(groupName: string, category: string, identifier: string) {
  if (!groupName || !category || !identifier) return 0;
  const db = getFinanceClient();
  const col = category.toLowerCase() === 'accessory' ? 'accessory_name' : 'shade_code';
  
  const { data, error } = await db.from('godown_stock')
    .select('total_pcs')
    .eq('group_name', groupName)
    .eq('item_category', category)
    .eq(col, identifier)
    .single();
  
  if (error || !data) return 0;
  return data.total_pcs || 0;
}

// Helper: Get distinct shades in a group across all categories
export async function getDistinctShadesInGroup(groupName: string) {
  if (!groupName) return [];
  const db = getFinanceClient();
  const { data, error } = await db.from('godown_stock')
    .select('shade_code')
    .eq('group_name', groupName)
    .not('shade_code', 'is', null);
  
  if (error || !data) return [];
  return Array.from(new Set(data.map((d: any) => d.shade_code))).filter(Boolean).sort() as string[];
}

// Helper: Get distinct shades or accessory names in a group and category
export async function getDistinctShadesInCategory(groupName: string, category: string) {
  if (!groupName || !category) return [];
  const db = getFinanceClient();
  const col = category.toLowerCase() === 'accessory' ? 'accessory_name' : 'shade_code';

  const { data, error } = await db.from('godown_stock')
    .select(col)
    .eq('group_name', groupName)
    .eq('item_category', category)
    .not(col, 'is', null);
  
  if (error || !data) return [];
  return Array.from(new Set((data as any[]).map(d => d[col]))).filter(Boolean).sort() as string[];
}

export type MergeConflictItem = {
  item_category: string;
  shade_code: string;
  accessory_name: string | null;
  source_qty: number;
  target_qty: number;
  combined_qty: number;
};

export type MergeNonConflictItem = {
  item_category: string;
  shade_code: string;
  accessory_name: string | null;
  source_qty: number;
};

export type GroupMergePreviewData = {
  sourceGroup: string;
  targetGroup: string;
  sourceTotalRows: number;
  sourceTotalPcs: number;
  targetTotalRows: number;
  targetTotalPcs: number;
  finalTargetTotalPcs: number;
  conflicts: MergeConflictItem[];
  nonConflicts: MergeNonConflictItem[];
};

// Preview Group Merge Action (Calculates conflicts & additions before executing)
export async function getGroupMergePreview(sourceGroup: string, targetGroup: string): Promise<{ success: boolean; preview?: GroupMergePreviewData; error?: string }> {
  if (!sourceGroup || !targetGroup || sourceGroup === targetGroup) {
    return { success: false, error: 'Source and Target groups must be valid and different.' };
  }

  const db = getFinanceClient();

  try {
    const { data: sourceRows, error: sourceErr } = await db
      .from('godown_stock')
      .select('id, group_name, item_category, shade_code, accessory_name, total_pcs')
      .eq('group_name', sourceGroup);

    if (sourceErr) throw new Error(`Failed to fetch source group: ${sourceErr.message}`);
    if (!sourceRows || sourceRows.length === 0) {
      return { success: false, error: `Source group "${sourceGroup}" has no items in stock.` };
    }

    const { data: targetRows, error: targetErr } = await db
      .from('godown_stock')
      .select('id, group_name, item_category, shade_code, accessory_name, total_pcs')
      .eq('group_name', targetGroup);

    if (targetErr) throw new Error(`Failed to fetch target group: ${targetErr.message}`);
    const validTargetRows = targetRows || [];

    const conflicts: MergeConflictItem[] = [];
    const nonConflicts: MergeNonConflictItem[] = [];

    let sourceTotalPcs = 0;
    for (const s of sourceRows) {
      const sQty = Number(s.total_pcs) || 0;
      sourceTotalPcs += sQty;

      const sAcc = (s.accessory_name || '').trim().toLowerCase();
      const sCategory = (s.item_category || '').trim().toLowerCase();
      const sShade = (s.shade_code || '').trim().toLowerCase();

      const matchedTarget = validTargetRows.find(t => {
        const tAcc = (t.accessory_name || '').trim().toLowerCase();
        const tCategory = (t.item_category || '').trim().toLowerCase();
        const tShade = (t.shade_code || '').trim().toLowerCase();
        return tCategory === sCategory && tShade === sShade && tAcc === sAcc;
      });

      if (matchedTarget) {
        const tQty = Number(matchedTarget.total_pcs) || 0;
        conflicts.push({
          item_category: s.item_category,
          shade_code: s.shade_code,
          accessory_name: s.accessory_name || null,
          source_qty: sQty,
          target_qty: tQty,
          combined_qty: sQty + tQty
        });
      } else {
        nonConflicts.push({
          item_category: s.item_category,
          shade_code: s.shade_code,
          accessory_name: s.accessory_name || null,
          source_qty: sQty
        });
      }
    }

    const targetTotalPcs = validTargetRows.reduce((acc, r) => acc + (Number(r.total_pcs) || 0), 0);

    return {
      success: true,
      preview: {
        sourceGroup,
        targetGroup,
        sourceTotalRows: sourceRows.length,
        sourceTotalPcs,
        targetTotalRows: validTargetRows.length,
        targetTotalPcs,
        finalTargetTotalPcs: targetTotalPcs + sourceTotalPcs,
        conflicts,
        nonConflicts
      }
    };
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to generate merge preview.' };
  }
}

// Merge Groups Action (Smart Auto-Sum Conflict Resolution)
export async function mergeGroups(sourceGroup: string, targetGroup: string) {
  if (!sourceGroup || !targetGroup || sourceGroup === targetGroup) {
    return { success: false, error: 'Valid and distinct Source and Target groups are required.' };
  }

  const db = getFinanceClient();

  try {
    // 1. Fetch Source & Target rows
    const { data: sourceRows, error: sourceErr } = await db
      .from('godown_stock')
      .select('*')
      .eq('group_name', sourceGroup);

    if (sourceErr) throw new Error(`Failed to load source stock: ${sourceErr.message}`);
    if (!sourceRows || sourceRows.length === 0) {
      throw new Error(`Source group "${sourceGroup}" has no items to merge.`);
    }

    const { data: targetRows, error: targetErr } = await db
      .from('godown_stock')
      .select('*')
      .eq('group_name', targetGroup);

    if (targetErr) throw new Error(`Failed to load target stock: ${targetErr.message}`);
    const validTargetRows = targetRows || [];

    let totalShiftedPcs = 0;
    let conflictsResolvedCount = 0;

    // 2. Iterate through each source item and intelligently merge
    for (const s of sourceRows) {
      const sQty = Number(s.total_pcs) || 0;
      totalShiftedPcs += sQty;

      const sAcc = (s.accessory_name || '').trim().toLowerCase();
      const sCategory = (s.item_category || '').trim().toLowerCase();
      const sShade = (s.shade_code || '').trim().toLowerCase();

      const matchedTarget = validTargetRows.find(t => {
        const tAcc = (t.accessory_name || '').trim().toLowerCase();
        const tCategory = (t.item_category || '').trim().toLowerCase();
        const tShade = (t.shade_code || '').trim().toLowerCase();
        return tCategory === sCategory && tShade === sShade && tAcc === sAcc;
      });

      if (matchedTarget) {
        // Target item already exists -> Add stock to target and remove source row
        const newTargetTotal = (Number(matchedTarget.total_pcs) || 0) + sQty;
        
        const { error: updateTargetErr } = await db
          .from('godown_stock')
          .update({
            total_pcs: newTargetTotal,
            last_updated: new Date().toISOString()
          })
          .eq('id', matchedTarget.id);

        if (updateTargetErr) throw new Error(`Failed to update target stock for ${s.shade_code}: ${updateTargetErr.message}`);

        // Delete the duplicate source row
        const { error: delSourceErr } = await db
          .from('godown_stock')
          .delete()
          .eq('id', s.id);

        if (delSourceErr) throw new Error(`Failed to remove duplicate source row for ${s.shade_code}: ${delSourceErr.message}`);

        conflictsResolvedCount++;
      } else {
        // Target item does NOT exist -> Update group_name of source row to targetGroup
        const { error: moveErr } = await db
          .from('godown_stock')
          .update({
            group_name: targetGroup,
            last_updated: new Date().toISOString()
          })
          .eq('id', s.id);

        if (moveErr) throw new Error(`Failed to migrate ${s.shade_code} to ${targetGroup}: ${moveErr.message}`);
      }
    }

    // 3. Update stock_ledger historical records (All past ledger entries pointing to sourceGroup become targetGroup)
    const { error: ledgerErr } = await db
      .from('stock_ledger')
      .update({ group_name: targetGroup })
      .eq('group_name', sourceGroup);

    if (ledgerErr) {
      console.warn('[Merge Groups Warning] Stock ledger update notice:', ledgerErr.message);
    }

    // 4. Log admin audit action
    await logAdminAction('MERGE_GROUP_SMART', 'godown_stock & stock_ledger', {
      source_group: sourceGroup,
      target_group: targetGroup,
      source_items_count: sourceRows.length,
      conflicts_combined: conflictsResolvedCount,
      total_pcs_merged: totalShiftedPcs
    });

    revalidatePath('/inventory');
    revalidatePath('/dashboard');
    revalidatePath('/admin/surgical-strike');
    revalidatePath('/admin/inventory');
    revalidatePath('/admin/spy-timeline');

    return { 
      success: true, 
      message: `Successfully merged "${sourceGroup}" into "${targetGroup}". Combined ${totalShiftedPcs} total pcs across ${sourceRows.length} item(s) (${conflictsResolvedCount} duplicate shades merged), and cleared "${sourceGroup}".` 
    };
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to merge groups.' };
  }
}

// Shift Item Stock Action (Quantity-Based)
export async function shiftItemStock(sourceGroup: string, category: string, identifier: string, targetGroup: string, shiftQuantity: number) {
  if (!sourceGroup || !category || !identifier || !targetGroup || shiftQuantity <= 0) {
    return { success: false, error: 'All fields are required and quantity must be greater than 0.' };
  }

  const db = getFinanceClient();
  const col = category.toLowerCase() === 'accessory' ? 'accessory_name' : 'shade_code';
  const otherCol = col === 'accessory_name' ? 'shade_code' : 'accessory_name';

  try {
    // Step 1: Verify Source Stock
    const { data: sourceData, error: sourceErr } = await db
      .from('godown_stock')
      .select('id, total_pcs, shade_code, accessory_name')
      .eq('group_name', sourceGroup)
      .eq('item_category', category)
      .eq(col, identifier)
      .single();

    if (sourceErr || !sourceData) throw new Error('Source item not found in stock.');
    if (sourceData.total_pcs < shiftQuantity) {
      throw new Error(`Insufficient stock. Available: ${sourceData.total_pcs}, Requested: ${shiftQuantity}`);
    }

    // Step 2: Check Target Destination
    const { data: targetData, error: targetErr } = await db
      .from('godown_stock')
      .select('id, total_pcs')
      .eq('group_name', targetGroup)
      .eq('item_category', category)
      .eq(col, identifier)
      .single();

    // Step 3: Update Destination
    if (targetData) {
      // Target exists, add quantity
      const { error: updateTargetErr } = await db
        .from('godown_stock')
        .update({ total_pcs: targetData.total_pcs + shiftQuantity })
        .eq('id', targetData.id);
      if (updateTargetErr) throw new Error(`Target update failed: ${updateTargetErr.message}`);
    } else {
      // Target does not exist, insert new row
      const insertPayload: any = {
        group_name: targetGroup,
        item_category: category,
        shade_code: sourceData.shade_code,
        accessory_name: sourceData.accessory_name,
        total_pcs: shiftQuantity
      };

      const { error: insertTargetErr } = await db
        .from('godown_stock')
        .insert(insertPayload);
      if (insertTargetErr) throw new Error(`Target insert failed: ${insertTargetErr.message}`);
    }

    // Step 4: Update Source (Subtract quantity)
    const { error: updateSourceErr } = await db
      .from('godown_stock')
      .update({ total_pcs: sourceData.total_pcs - shiftQuantity })
      .eq('id', sourceData.id);
    
    if (updateSourceErr) throw new Error(`Source update failed: ${updateSourceErr.message}`);

    // Step 5: Logging (No stock_ledger update to preserve historical invoice integrity)
    await logAdminAction('SHIFT_STOCK_PARTIAL', 'godown_stock', {
      source_group: sourceGroup,
      target_group: targetGroup,
      item_category: category,
      identifier: identifier,
      quantity_shifted: shiftQuantity
    });

    revalidatePath('/inventory');
    revalidatePath('/dashboard');
    revalidatePath('/admin/spy-timeline');
    return { success: true, message: `Successfully shifted ${shiftQuantity} pcs of ${category} (${identifier}) from "${sourceGroup}" to "${targetGroup}".` };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// Shade Code Rename Action
export async function renameShadeCode(groupName: string, oldCode: string, newCode: string) {
  if (!groupName || !oldCode || !newCode) {
    return { success: false, error: 'Group Name, Old Code, and New Code are required.' };
  }

  const db = getFinanceClient();

  try {
    // CRITICAL SAFETY CHECK: Does the new code already exist in this group?
    const { data: existingCodes, error: checkErr } = await db
      .from('godown_stock')
      .select('id')
      .eq('group_name', groupName)
      .eq('shade_code', newCode)
      .limit(1);
      
    if (checkErr) throw new Error(`Safety check failed: ${checkErr.message}`);
    
    if (existingCodes && existingCodes.length > 0) {
      throw new Error(`"${newCode}" already exists in this group. You cannot have duplicate shade codes. Use the Shift/Merge tool instead.`);
    }

    // 1. Update godown_stock
    const { error: stockErr } = await db
      .from('godown_stock')
      .update({ shade_code: newCode })
      .eq('group_name', groupName)
      .eq('shade_code', oldCode);

    if (stockErr) throw new Error(`Stock update failed: ${stockErr.message}`);

    // 2. Update stock_ledger
    const { error: ledgerErr } = await db
      .from('stock_ledger')
      .update({ shade_code: newCode })
      .eq('group_name', groupName)
      .eq('shade_code', oldCode);

    if (ledgerErr) throw new Error(`Ledger update failed: ${ledgerErr.message}`);

    // Log the action
    await logAdminAction('RENAME_SHADE_CODE', 'godown_stock & stock_ledger', {
      group_name: groupName,
      old_shade_code: oldCode,
      new_shade_code: newCode
    });

    revalidatePath('/inventory');
    revalidatePath('/dashboard');
    revalidatePath('/admin/spy-timeline');
    return { success: true, message: `Successfully renamed shade "${oldCode}" to "${newCode}" in group ${groupName}.` };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

