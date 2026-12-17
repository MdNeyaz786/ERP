'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { logAdminAction } from '@/app/actions/surgical';

export type GroupSummary = {
  group_name: string;
  unique_shades: number;
  items_count: number;
  total_pcs: number;
};

export type CategoryStat = {
  name: string;
  unique_shades: number;
  total_items: number;
  total_pcs: number;
  groups: string[];
  group_details: GroupSummary[];
};

/**
 * Fetch all distinct group categories with item counts and linked groups
 */
export async function getCategoryStats(): Promise<CategoryStat[]> {
  try {
    const db = getFinanceClient();
    const { data, error } = await db
      .from('godown_stock')
      .select('group_name, group_category, shade_code, total_pcs')
      .order('group_category', { ascending: true });

    if (error || !data) {
      console.error('Failed to fetch category stats:', error);
      return [];
    }

    const map = new Map<
      string,
      {
        total_items: number;
        total_pcs: number;
        shades: Set<string>;
        groupMap: Map<string, { items_count: number; total_pcs: number; shades: Set<string> }>;
      }
    >();

    for (const row of data) {
      const cat = (row.group_category || 'Uncategorized').trim();
      const existing = map.get(cat) || {
        total_items: 0,
        total_pcs: 0,
        shades: new Set<string>(),
        groupMap: new Map<string, { items_count: number; total_pcs: number; shades: Set<string> }>(),
      };

      const pcs = Number(row.total_pcs) || 0;
      existing.total_items += 1;
      existing.total_pcs += pcs;
      if (row.shade_code && row.shade_code.trim()) {
        existing.shades.add(row.shade_code.trim());
      }

      const grp = (row.group_name || 'No Group').trim();
      const grpStat = existing.groupMap.get(grp) || { items_count: 0, total_pcs: 0, shades: new Set<string>() };
      grpStat.items_count += 1;
      grpStat.total_pcs += pcs;
      if (row.shade_code && row.shade_code.trim()) {
        grpStat.shades.add(row.shade_code.trim());
      }
      existing.groupMap.set(grp, grpStat);

      map.set(cat, existing);
    }

    return Array.from(map.entries())
      .map(([name, stat]) => {
        const group_details: GroupSummary[] = Array.from(stat.groupMap.entries())
          .map(([group_name, g]) => ({
            group_name,
            unique_shades: g.shades.size,
            items_count: g.items_count,
            total_pcs: g.total_pcs,
          }))
          .sort((a, b) => a.group_name.localeCompare(b.group_name));

        return {
          name,
          unique_shades: stat.shades.size,
          total_items: stat.total_items,
          total_pcs: stat.total_pcs,
          groups: group_details.map((g) => g.group_name),
          group_details,
        };
      })
      .sort((a, b) => {
        if (a.name === 'Uncategorized') return 1;
        if (b.name === 'Uncategorized') return -1;
        return a.name.localeCompare(b.name);
      });
  } catch (err: any) {
    console.error('Unexpected error in getCategoryStats:', err);
    return [];
  }
}

/**
 * Rename an existing group_category to a new name.
 * If new name already exists, rejects and prompts user to use Merge instead.
 */
export async function renameGroupCategory(oldCategory: string, newCategory: string) {
  const cleanOld = (oldCategory || '').trim();
  const cleanNew = (newCategory || '').trim();

  if (!cleanOld) {
    return { success: false, error: 'Current category name is required.' };
  }
  if (!cleanNew) {
    return { success: false, error: 'New category name is required.' };
  }
  if (cleanOld.toLowerCase() === cleanNew.toLowerCase()) {
    return { success: false, error: 'The new category name is identical to the current name.' };
  }

  const db = getFinanceClient();

  try {
    // Check if cleanNew already exists
    const { data: existingRows } = await db
      .from('godown_stock')
      .select('id')
      .ilike('group_category', cleanNew)
      .limit(1);

    if (existingRows && existingRows.length > 0) {
      return {
        success: false,
        error: `Category "${cleanNew}" already exists in inventory! If you want to combine "${cleanOld}" into "${cleanNew}", please use the "Transfer & Merge" option.`,
      };
    }

    // Perform Update
    const { data, error } = await db
      .from('godown_stock')
      .update({ group_category: cleanNew })
      .eq('group_category', cleanOld)
      .select('id');

    if (error) {
      console.error('Rename category failed:', error);
      return { success: false, error: error.message || 'Failed to rename category in database.' };
    }

    const count = data?.length || 0;

    // Log admin audit action
    await logAdminAction('CATEGORY_RENAME', cleanOld, {
      from: cleanOld,
      to: cleanNew,
      affected_items: count,
    });

    // Revalidate relevant pages
    revalidatePath('/admin/categories');
    revalidatePath('/admin/inventory');
    revalidatePath('/inventory/inward');
    revalidatePath('/inventory/stock');

    return {
      success: true,
      message: `Category successfully renamed to "${cleanNew}" across ${count} items.`,
      affectedCount: count,
    };
  } catch (err: any) {
    console.error('Unexpected error in renameGroupCategory:', err);
    return { success: false, error: err.message || 'An unexpected error occurred.' };
  }
}

/**
 * Merge source category into target category.
 * All items in sourceCategory will be updated to targetCategory, eliminating sourceCategory.
 */
export async function mergeGroupCategories(sourceCategory: string, targetCategory: string) {
  const cleanSource = (sourceCategory || '').trim();
  const cleanTarget = (targetCategory || '').trim();

  if (!cleanSource) {
    return { success: false, error: 'Source category is required.' };
  }
  if (!cleanTarget) {
    return { success: false, error: 'Target category is required.' };
  }
  if (cleanSource.toLowerCase() === cleanTarget.toLowerCase()) {
    return { success: false, error: 'Source and target categories cannot be the same.' };
  }

  const db = getFinanceClient();

  try {
    // Check how many items exist in source
    const { data: sourceItems, error: sourceErr } = await db
      .from('godown_stock')
      .select('id')
      .eq('group_category', cleanSource);

    if (sourceErr) {
      return { success: false, error: `Failed to inspect source category: ${sourceErr.message}` };
    }

    const itemCount = sourceItems?.length || 0;
    if (itemCount === 0) {
      return { success: false, error: `No items found in source category "${cleanSource}".` };
    }

    // Perform Update: Move all items to cleanTarget
    const { data, error } = await db
      .from('godown_stock')
      .update({ group_category: cleanTarget })
      .eq('group_category', cleanSource)
      .select('id');

    if (error) {
      console.error('Merge categories failed:', error);
      return { success: false, error: error.message || 'Failed to merge categories in database.' };
    }

    const transferredCount = data?.length || 0;

    // Log admin audit action
    await logAdminAction('CATEGORY_MERGE', cleanSource, {
      source_category: cleanSource,
      target_category: cleanTarget,
      transferred_items: transferredCount,
    });

    // Revalidate relevant pages
    revalidatePath('/admin/categories');
    revalidatePath('/admin/inventory');
    revalidatePath('/inventory/inward');
    revalidatePath('/inventory/stock');

    return {
      success: true,
      message: `Successfully transferred ${transferredCount} items from "${cleanSource}" to "${cleanTarget}". "${cleanSource}" has been completely merged!`,
      transferredCount,
    };
  } catch (err: any) {
    console.error('Unexpected error in mergeGroupCategories:', err);
    return { success: false, error: err.message || 'An unexpected error occurred.' };
  }
}
