import { getFinanceClient } from '@/lib/supabase/server';
import { createActionToken } from '@/lib/ai/security';
import type { FormDraftData, FormItemDraft } from './challanTools';

export interface NewItemCategoryInput {
  item_category: string;
  quantity?: number;
  price_per_unit?: number;
}

export interface DraftNewItemArgs {
  shade_code: string;
  group_name?: string;
  categories?: NewItemCategoryInput[];
  default_price?: number;
  gst_rate?: number;
  hsn_sac?: string;
}

/**
 * Standard default categories for wall/ceiling panels in Floor Book.
 * Any category not explicitly set by the user will default to 0 pcs.
 */
const STANDARD_PANEL_CATEGORIES = ['Panel', 'L-Profile', 'U-Profile'];

/**
 * Tool: Draft New Item Creation & Multi-Category Stock Initialization
 * Validates metadata, checks if shade already exists in godown_stock,
 * defaults unprovided categories to 0 pcs, and generates an HMAC token.
 */
export async function draftNewItemTool(args: DraftNewItemArgs) {
  const cleanShade = (args.shade_code || '').trim().toUpperCase();
  const cleanHsn = (args.hsn_sac || '').trim();

  // 1. Validate shade code
  const dummyCodes = ['?', 'ITEM', 'NEW', 'SHADE', 'NAYA', 'UNKNOWN'];
  if (!cleanShade || cleanShade.length < 2 || dummyCodes.includes(cleanShade)) {
    return {
      success: false,
      requires_user_action: 'PROVIDE_ITEM_DETAILS',
      error:
        'Naya item add karne ke liye kripya yeh details batayein:\n• **Shade Code** (Jaise FP415, LP502)\n• **Product Group** (Jaise Fluted Panel, Luxe Panel)\n• **Categories & Pieces** (Jaise: Panel 100 pcs, L-Profile 0 pcs, U-Profile 0 pcs)\n*(Note: Jo category aap nahi batayenge wo by-default 0 pcs set ho jayegi)*',
    };
  }

  const db = getFinanceClient();

  // 2. Check if shade code already exists in godown_stock
  const { data: existingRows } = await db
    .from('godown_stock')
    .select('id, group_name, shade_code, item_category, total_pcs, default_price')
    .eq('shade_code', cleanShade);

  if (existingRows && existingRows.length > 0) {
    const groupName = existingRows[0].group_name || 'Stock';
    const catList = existingRows
      .map((r) => `• **${r.item_category}**: ${r.total_pcs || 0} pcs`)
      .join('\n');

    return {
      success: false,
      already_exists: true,
      error: `Shade **${cleanShade}** (${groupName}) pehle se godown me registered hai:\n${catList}\n\nAgar aapko isme naya stock add karna hai to batayein: *"FP412 me 50 panel inward karo"* ya piece add karne ko kahein.`,
    };
  }

  // 3. Infer Product Group if not specified
  let groupName = (args.group_name || '').trim();
  if (!groupName) {
    if (cleanShade.startsWith('FP')) groupName = 'Fluted Panel';
    else if (cleanShade.startsWith('LP')) groupName = 'Luxe Panel';
    else if (cleanShade.startsWith('CL')) groupName = 'Charcoal Louvers';
    else if (cleanShade.startsWith('WP')) groupName = 'Wall Panel';
    else groupName = 'Fluted Panel';
  }

  // 4. Multi-Category Assembly (Default omitted standard categories to 0 pcs)
  const userCatMap = new Map<string, { qty: number; rate: number }>();

  if (Array.isArray(args.categories) && args.categories.length > 0) {
    for (const c of args.categories) {
      if (c.item_category) {
        const normCat = c.item_category.trim();
        userCatMap.set(normCat.toLowerCase(), {
          qty: Math.max(0, Math.floor(Number(c.quantity) || 0)),
          rate: Math.max(0, Number(c.price_per_unit || args.default_price || 0)),
        });
      }
    }
  }

  // Build complete category list: standard 3 categories + any extra custom category user gave
  const finalCategories: Array<{ category: string; qty: number; rate: number }> = [];

  for (const stdCat of STANDARD_PANEL_CATEGORIES) {
    const existing = userCatMap.get(stdCat.toLowerCase());
    if (existing) {
      finalCategories.push({
        category: stdCat,
        qty: existing.qty,
        rate: existing.rate,
      });
      userCatMap.delete(stdCat.toLowerCase());
    } else {
      // Default to 0 pcs as requested by user
      finalCategories.push({
        category: stdCat,
        qty: 0,
        rate: args.default_price || 0,
      });
    }
  }

  // Add any remaining custom categories (e.g. Accessory)
  for (const [catLower, val] of userCatMap.entries()) {
    const displayCat = catLower.charAt(0).toUpperCase() + catLower.slice(1);
    finalCategories.push({
      category: displayCat,
      qty: val.qty,
      rate: val.rate,
    });
  }

  const items: FormItemDraft[] = finalCategories.map((fc) => ({
    group_name: groupName,
    shade_code: cleanShade,
    item_category: fc.category,
    quantity: fc.qty,
    available_pcs: 0,
    price_per_unit: fc.rate,
    total_amount: fc.qty * fc.rate,
  }));

  const totalQuantity = items.reduce((s, i) => s + i.quantity, 0);
  const grandTotal = items.reduce((s, i) => s + i.total_amount, 0);

  // 5. Generate HMAC Action Token
  const payloadData = {
    action: 'CREATE_ITEM',
    shade_code: cleanShade,
    group_name: groupName,
    items: items.map((i) => ({
      item_category: i.item_category,
      quantity: i.quantity,
      price_per_unit: i.price_per_unit,
      total_amount: i.total_amount,
      hsn_sac: cleanHsn,
    })),
    total_quantity: totalQuantity,
    grand_total: grandTotal,
    default_price: args.default_price || 0,
    gst_rate: args.gst_rate || 18,
    hsn_sac: cleanHsn,
  };

  const { token, expiresAt } = createActionToken('CREATE_ITEM', payloadData);

  const draftForm: FormDraftData = {
    actionType: 'CREATE_ITEM',
    title: 'New Item Creation & Setup',
    notes: `Product Group: ${groupName}`,
    shade_code: cleanShade,
    group_name: groupName,
    hsn_code: cleanHsn,
    items,
    total_quantity: totalQuantity,
    grand_total: grandTotal,
    actionToken: token,
    expiresAt,
    createdAt: Date.now(),
  };

  const catSummary = items.map((i) => `${i.item_category}: ${i.quantity} pcs`).join(', ');

  return {
    success: true,
    requires_user_action: 'CONFIRM_DRAFT',
    draft: draftForm,
    spoken_summary: `Naye item ${cleanShade} (${groupName}) ka registration draft taiyar hai: ${catSummary}. Kya confirm kar du?`,
  };
}
