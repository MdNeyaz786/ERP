import { getFinanceClient } from '@/lib/supabase/server';
import { createActionToken } from '@/lib/ai/security';
import { searchPartyTool } from '@/lib/ai/tools/read/partyTools';
import type { FormItemDraft, FormDraftData } from './challanTools';
import type { EstimateItem } from '@/app/actions/estimates';

/**
 * Tool: Draft Sales Estimate (Kaccha Bill / Quotation)
 * Reuses the exact HSN/SAC and GST calculation logic from src/app/actions/estimates.ts.
 * NEVER mutates database directly; generates an HMAC action token and draft preview.
 */
export async function draftEstimateTool(args: {
  party_name: string;
  party_id?: string;
  items: Array<{
    shade_code?: string;
    item_name?: string;
    item_category?: string;
    quantity: number;
    price_per_unit?: number;
    gst_rate?: number;
    hsn_sac?: string;
    unit?: string;
  }>;
  notes?: string;
}) {
  const db = getFinanceClient();

  // 1. Resolve Party
  let party = null;
  if (args.party_id) {
    const { data } = await db.from('business_parties').select('*').eq('id', args.party_id).single();
    party = data;
  } else {
    const partyRes = await searchPartyTool(args.party_name);
    if (!partyRes.found || partyRes.parties.length === 0) {
      if (partyRes.has_similar && partyRes.similar_parties && partyRes.similar_parties.length > 0) {
        return {
          success: false,
          requires_user_action: 'SIMILAR_PARTY_SUGGESTION',
          party_name: args.party_name,
          similar_parties: partyRes.similar_parties,
          pending_items: args.items,
          error: partyRes.message,
        };
      }
      return {
        success: false,
        requires_user_action: 'CREATE_OR_SELECT_PARTY',
        error: `Customer '${args.party_name}' nahi mila. Quotation / Estimate banane ke liye customer hona zaroori hai.`,
      };
    }
    if (partyRes.parties.length > 1) {
      return {
        success: false,
        requires_user_action: 'DISAMBIGUATE_PARTY',
        parties: partyRes.parties,
        error: `'${args.party_name}' naam se multiple parties mili hain. Kripya confirm karein: ${partyRes.parties.map((p: any) => p.party_name).join(', ')}`,
      };
    }
    party = partyRes.parties[0];
  }

  // 2. Resolve Items & Apply GST / HSN Calculation Logic matching estimates.ts
  // Estimates do NOT require godown stock and support custom items/services seamlessly.
  const draftFormItems: FormItemDraft[] = [];
  const estimateItemsPayload: EstimateItem[] = [];

  for (const item of args.items) {
    const rawShade = (item.shade_code || '').trim().toUpperCase();
    const itemName = (item.item_name || '').trim();

    // Check if shade exists in godown stock
    let stockData: any = null;
    if (rawShade && rawShade !== 'CUSTOM') {
      let query = db
        .from('godown_stock')
        .select('*')
        .eq('shade_code', rawShade)
        .eq('is_active', true);

      if (item.item_category) {
        query = query.ilike('item_category', item.item_category.trim());
      }
      const { data } = await query.maybeSingle();
      stockData = data;
    }

    // Determine if custom item or regular catalog item
    const isCustom = !stockData || rawShade === 'CUSTOM' || !rawShade || Boolean(itemName && !rawShade);

    const groupName = stockData?.group_name || (isCustom ? 'Custom / Service' : (item.item_category || 'Panel'));
    const category = item.item_category || stockData?.item_category || (isCustom ? 'Custom' : 'Panel');

    let displayName = itemName;
    if (!displayName) {
      if (rawShade && rawShade !== 'CUSTOM') {
        displayName = stockData ? `${groupName} - ${rawShade} (${category})` : `${rawShade} (${category})`;
      } else {
        displayName = 'Custom Item';
      }
    }

    const shadeBadge = (rawShade && rawShade !== 'CUSTOM') ? rawShade : (isCustom ? 'CUSTOM' : 'ITEM');
    const rate = item.price_per_unit !== undefined ? Number(item.price_per_unit) : (stockData?.default_price || 0);
    const qty = Math.max(1, Number(item.quantity) || 1);
    const taxPct = item.gst_rate !== undefined ? Number(item.gst_rate) : (stockData?.default_gst ?? 18);
    const hsnSac = item.hsn_sac || stockData?.default_hsn || stockData?.hsn_code || '';
    const unit = item.unit || stockData?.unit || 'PCS';

    // Calculation matching estimates.ts:
    const taxableValue = Math.round((qty * rate) * 100) / 100;
    const taxAmt = Math.round((taxableValue * (taxPct / 100)) * 100) / 100;
    const itemTotal = Math.round((taxableValue + taxAmt) * 100) / 100;

    draftFormItems.push({
      name: displayName,
      group_name: groupName,
      shade_code: shadeBadge,
      item_category: category,
      accessory_name: stockData?.accessory_name || null,
      quantity: qty,
      available_pcs: stockData?.total_pcs || 0,
      price_per_unit: rate,
      total_amount: itemTotal,
      gst_rate: taxPct,
      hsn_sac: hsnSac,
      unit,
      is_custom: isCustom,
    });

    estimateItemsPayload.push({
      name: displayName,
      shade_code: (rawShade && rawShade !== 'CUSTOM') ? rawShade : undefined,
      group_name: groupName,
      item_category: category,
      accessory_name: stockData?.accessory_name || undefined,
      qty,
      rate,
      taxable_value: taxableValue,
      tax_pct: taxPct,
      tax_amt: taxAmt,
      total: itemTotal,
      hsn_sac: hsnSac,
      unit,
    });
  }

  const totalTaxable = Math.round(estimateItemsPayload.reduce((s, i) => s + i.taxable_value, 0) * 100) / 100;
  const totalTax = Math.round(estimateItemsPayload.reduce((s, i) => s + i.tax_amt, 0) * 100) / 100;
  const grandTotal = Math.round((totalTaxable + totalTax) * 100) / 100;
  const totalQty = estimateItemsPayload.reduce((s, i) => s + i.qty, 0);

  const payloadData = {
    party_id: party.id,
    party_name: party.party_name,
    party_phone: party.phone || '',
    party_address: party.address || '',
    notes: args.notes || '',
    total_taxable_value: totalTaxable,
    total_tax_amount: totalTax,
    grand_total: grandTotal,
    items: estimateItemsPayload,
  };

  const { token, expiresAt } = createActionToken('SALES_ESTIMATE', payloadData);

  const draftForm: FormDraftData = {
    actionType: 'SALES_ESTIMATE',
    title: 'Sales Estimate / Quotation Draft',
    party_id: party.id,
    party_name: party.party_name,
    party_phone: party.phone || '',
    party_address: party.address || '',
    items: draftFormItems,
    total_quantity: totalQty,
    grand_total: grandTotal,
    actionToken: token,
    expiresAt,
    createdAt: Date.now(),
  };

  return {
    success: true,
    requires_user_action: 'CONFIRM_DRAFT',
    draft: draftForm,
    spoken_summary: `${party.party_name} ke liye ₹${grandTotal.toLocaleString('en-IN')} ka estimate quotation draft taiyar hai (${totalQty} pcs). Kya ise save karein?`,
  };
}
