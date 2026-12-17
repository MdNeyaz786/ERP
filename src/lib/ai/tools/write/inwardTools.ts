import { getFinanceClient } from '@/lib/supabase/server';
import { createActionToken } from '@/lib/ai/security';
import type { FormDraftData, FormItemDraft } from './challanTools';

export interface InwardCategoryItemInput {
  item_category: string;
  quantity: number;
  price_per_unit?: number;
}

/**
 * Tool: Draft Inward Stock Transaction (Add / Restock Items to Godown)
 * - If user gives shade without category, queries and lists all existing categories so user has 0 confusion.
 * - Supports single-category or multi-category restock with pre-flight live stock calculations.
 * - NEVER mutates database directly; generates an HMAC action token.
 */
export async function draftInwardStockTool(args: {
  shade_code: string;
  quantity?: number;
  group_name?: string;
  item_category?: string;
  items?: InwardCategoryItemInput[];
  price_per_unit?: number;
  gst_rate?: number;
  vendor_name?: string;
  vendor_bill_no?: string;
}) {
  const cleanShade = (args.shade_code || '').trim().toUpperCase();

  if (!cleanShade) {
    return {
      success: false,
      error: 'Godown me maal add karne ke liye shade code batayein (Jaise: FP412).',
    };
  }

  const db = getFinanceClient();

  // 1. Fetch all existing categories for this shade code from godown_stock
  const { data: existingRows } = await db
    .from('godown_stock')
    .select('*')
    .eq('shade_code', cleanShade);

  const groupName =
    args.group_name?.trim() ||
    existingRows?.[0]?.group_name ||
    (cleanShade.startsWith('FP') ? 'Fluted Panel' : 'Stock');

  // Build target items list to inward
  const targets: InwardCategoryItemInput[] = [];

  if (Array.isArray(args.items) && args.items.length > 0) {
    for (const it of args.items) {
      if (it.item_category && it.quantity > 0) {
        targets.push({
          item_category: it.item_category.trim(),
          quantity: Math.floor(it.quantity),
          price_per_unit: it.price_per_unit,
        });
      }
    }
  } else if (args.item_category && args.quantity && args.quantity > 0) {
    targets.push({
      item_category: args.item_category.trim(),
      quantity: Math.floor(args.quantity),
      price_per_unit: args.price_per_unit,
    });
  }

  // 2. If NO category was specified, clarify all registered categories for this shade to eliminate confusion
  if (targets.length === 0) {
    if (existingRows && existingRows.length > 0) {
      const catList = existingRows
        .map((r) => `• **${r.item_category}**: Current stock ${r.total_pcs || 0} pcs`)
        .join('\n');

      return {
        success: false,
        requires_clarification: true,
        group_name: groupName,
        shade_code: cleanShade,
        categories: existingRows.map((r) => ({
          category: r.item_category,
          current_pcs: r.total_pcs || 0,
        })),
        error: `Shade **${cleanShade}** (${groupName}) godown me registered hai:\n${catList}\n\nAapko kis category me kitne pieces add karne hain? (Jaise: *"50 piece Panel"* ya *"20 L-Profile"*).`,
      };
    } else {
      return {
        success: false,
        requires_user_action: 'PROVIDE_ITEM_DETAILS',
        error: `Shade **${cleanShade}** godown me nahi mila. Naya item register karne ke liye batayein:\n• **Product Group** (Jaise Fluted Panel)\n• **Categories & Pieces** (Panel 100 pcs, L-Profile 0 pcs, etc.)`,
      };
    }
  }

  // 3. Assemble FormItemDraft array with live available_pcs for each category
  const draftItems: FormItemDraft[] = [];

  for (const t of targets) {
    const existing = existingRows?.find(
      (r) => r.item_category.toLowerCase() === t.item_category.toLowerCase()
    );

    const price = t.price_per_unit ?? existing?.default_price ?? args.price_per_unit ?? 0;
    const availablePcs = existing?.total_pcs || 0;

    draftItems.push({
      group_name: groupName,
      shade_code: cleanShade,
      item_category: existing?.item_category || t.item_category,
      accessory_name: existing?.accessory_name || null,
      quantity: t.quantity,
      available_pcs: availablePcs,
      price_per_unit: price,
      total_amount: t.quantity * price,
    });
  }

  const totalQuantity = draftItems.reduce((s, i) => s + i.quantity, 0);
  const grandTotal = draftItems.reduce((s, i) => s + i.total_amount, 0);

  // 4. Generate HMAC Action Token
  const payloadData = {
    action: 'INWARD_STOCK',
    shade_code: cleanShade,
    group_name: groupName,
    items: draftItems.map((i) => ({
      group_name: i.group_name,
      shade_code: i.shade_code,
      item_category: i.item_category,
      accessory_name: i.accessory_name,
      quantity: i.quantity,
      price_per_unit: i.price_per_unit,
      gst_rate: args.gst_rate || 18,
      hsn_sac: (args as any).hsn_sac || '',
    })),
    total_quantity: totalQuantity,
    grand_total: grandTotal,
    vendor_name: args.vendor_name || 'Direct Factory Inward',
    vendor_bill_no: args.vendor_bill_no || '',
  };

  const { token, expiresAt } = createActionToken('INWARD_STOCK', payloadData);

  const draftForm: FormDraftData = {
    actionType: 'INWARD_STOCK',
    title: 'Stock Inward Entry (Restock)',
    notes: `Shade: ${cleanShade} • Group: ${groupName}`,
    items: draftItems,
    total_quantity: totalQuantity,
    grand_total: grandTotal,
    actionToken: token,
    expiresAt,
    createdAt: Date.now(),
  };

  const spokenList = draftItems
    .map((i) => `${i.item_category} me +${i.quantity} pcs (Total: ${i.available_pcs + i.quantity} pcs)`)
    .join(', ');

  return {
    success: true,
    requires_user_action: 'CONFIRM_DRAFT',
    draft: draftForm,
    spoken_summary: `${cleanShade} (${groupName}): ${spokenList} add karne ka draft taiyar hai. Confirm karein?`,
  };
}
