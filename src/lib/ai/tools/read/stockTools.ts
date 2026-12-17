import { getFinanceClient } from '@/lib/supabase/server';

function codeDistance(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 3) return 999;
  const dp: number[][] = [];
  for (let i = 0; i <= la; i++) dp[i] = [i];
  for (let j = 0; j <= lb; j++) dp[0][j] = j;
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[la][lb];
}

/**
 * Tool: Check Live Godown Stock by shade code, item name, or category
 */
export async function checkStockTool(query: string, category?: string) {
  const cleanQ = query.trim().toUpperCase();
  const db = getFinanceClient();

  let stockQuery = db
    .from('godown_stock')
    .select('id, group_name, shade_code, item_category, accessory_name, total_pcs, default_price, default_gst, default_hsn, hsn_code')
    .eq('is_active', true);

  if (category && category.trim()) {
    stockQuery = stockQuery.ilike('item_category', `%${category.trim()}%`);
  }

  // Exact or pattern search across shade code, group name, accessory name
  stockQuery = stockQuery.or(
    `shade_code.ilike.%${cleanQ}%,group_name.ilike.%${cleanQ}%,accessory_name.ilike.%${cleanQ}%`
  );

  const { data, error } = await stockQuery.limit(20);

  if (error || !data || data.length === 0) {
    // 1. Try broad search without spaces/dashes (e.g. "FP 4 12" -> "FP412")
    const strippedCode = cleanQ.replace(/[^A-Z0-9]/g, '');
    if (strippedCode.length >= 2) {
      const { data: fallbackData } = await db
        .from('godown_stock')
        .select('id, group_name, shade_code, item_category, accessory_name, total_pcs, default_price, default_gst, default_hsn, hsn_code')
        .ilike('shade_code', `%${strippedCode}%`)
        .eq('is_active', true)
        .limit(10);

      if (fallbackData && fallbackData.length > 0) {
        return {
          found: true,
          count: fallbackData.length,
          items: fallbackData.map((item) => ({
            shade_code: item.shade_code,
            group_name: item.group_name,
            category: item.item_category,
            accessory: item.accessory_name || 'Standard',
            available_stock: item.total_pcs || 0,
            unit_rate: item.default_price || 0,
            gst_pct: item.default_gst || 18,
            hsn: item.default_hsn || item.hsn_code || '',
          })),
          note: `Exact code '${query}' nahi mila, lekin milte-julte shades mile hain.`,
        };
      }

      // 2. Fuzzy / Voice-Confusion Shade Code Fallback (e.g. "FB412" -> "FP412", "any 420" -> "NA420")
      const { data: allItems } = await db
        .from('godown_stock')
        .select('id, group_name, shade_code, item_category, accessory_name, total_pcs, default_price, default_gst, default_hsn, hsn_code')
        .eq('is_active', true)
        .limit(500);

      if (allItems && allItems.length > 0) {
        const digitsQ = strippedCode.replace(/[^0-9]/g, '');
        const scored = allItems
          .map((item) => {
            const code = (item.shade_code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (!code) return { item, score: 0 };
            const digitsT = code.replace(/[^0-9]/g, '');
            const dist = codeDistance(strippedCode, code);
            let score = Math.max(0, 1 - dist / Math.max(strippedCode.length, code.length));
            // Boost when numeric part matches exactly (e.g. FB412 vs FP412)
            if (digitsQ.length >= 2 && digitsQ === digitsT) {
              score = Math.max(score, 0.8);
            }
            return { item, score };
          })
          .filter((x) => x.score >= 0.65)
          .sort((a, b) => b.score - a.score)
          .slice(0, 8);

        if (scored.length > 0) {
          return {
            found: true,
            count: scored.length,
            items: scored.map(({ item }) => ({
              shade_code: item.shade_code,
              group_name: item.group_name,
              category: item.item_category,
              accessory: item.accessory_name || 'Standard',
              available_stock: item.total_pcs || 0,
              unit_rate: item.default_price || 0,
              gst_pct: item.default_gst || 18,
              hsn: item.default_hsn || item.hsn_code || '',
            })),
            note: `Voice/spelling match se '${query}' ke kareebi shade codes mile hain.`,
          };
        }
      }
    }

    return {
      found: false,
      count: 0,
      items: [],
      message: `Godown me '${query}' shade code ka koi item nahi mila.`,
    };
  }

  return {
    found: true,
    count: data.length,
    items: data.map((item) => ({
      shade_code: item.shade_code,
      group_name: item.group_name,
      category: item.item_category,
      accessory: item.accessory_name || 'Standard',
      available_stock: item.total_pcs || 0,
      unit_rate: item.default_price || 0,
      gst_pct: item.default_gst || 18,
      hsn: item.default_hsn || item.hsn_code || '',
    })),
  };
}

/**
 * Tool: Check All Items and Stock in a Product Group (e.g. "Fluted Panel", "Luxe Panel")
 */
export async function checkGroupItemsTool(group_name: string, category?: string) {
  const cleanGroup = group_name.trim();
  const db = getFinanceClient();

  let query = db
    .from('godown_stock')
    .select('id, group_name, shade_code, item_category, accessory_name, total_pcs, default_price, default_gst, hsn_code')
    .ilike('group_name', `%${cleanGroup}%`)
    .eq('is_active', true);

  if (category && category.trim()) {
    query = query.ilike('item_category', `%${category.trim()}%`);
  }

  const { data, error } = await query.order('shade_code', { ascending: true }).limit(50);

  if (error || !data || data.length === 0) {
    return {
      found: false,
      group_name: cleanGroup,
      count: 0,
      items: [],
      message: `'${cleanGroup}' group me koi items nahi mile.`,
    };
  }

  const totalPcsInGroup = data.reduce((sum, item) => sum + (item.total_pcs || 0), 0);

  return {
    found: true,
    group_name: cleanGroup,
    total_distinct_items: data.length,
    total_pcs_available: totalPcsInGroup,
    items: data.map((item) => ({
      shade_code: item.shade_code,
      category: item.item_category,
      accessory: item.accessory_name || 'Standard',
      available_stock: item.total_pcs || 0,
      unit_rate: item.default_price || 0,
    })),
  };
}
