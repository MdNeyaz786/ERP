import { getFinanceClient } from '@/lib/supabase/server';
import { createActionToken } from '@/lib/ai/security';
import { searchPartyTool } from '@/lib/ai/tools/read/partyTools';

export interface FormItemDraft {
  name?: string;
  group_name: string;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  quantity: number;
  available_pcs: number;
  price_per_unit: number;
  total_amount: number;
  gst_rate?: number;
  hsn_sac?: string;
  unit?: string;
  is_custom?: boolean;
}

export interface FormDraftData {
  actionType:
    | 'OUTWARD_CHALLAN'
    | 'OUTWARD_INVOICE'
    | 'SALES_ESTIMATE'
    | 'INWARD_STOCK'
    | 'CREATE_PARTY'
    | 'RECORD_PAYMENT'
    | 'CREATE_ITEM';
  title: string;
  party_id?: string;
  party_name?: string;
  party_phone?: string;
  party_address?: string;
  ship_to_name?: string;
  ship_to_mobile?: string;
  ship_to_address?: string;
  vehicle_no?: string;
  notes?: string;
  items?: FormItemDraft[];
  shade_code?: string;
  group_name?: string;
  hsn_code?: string;
  total_quantity?: number;
  grand_total?: number;
  is_invoice_required?: boolean;
  payment_mode?: string;
  invoice_id?: string;
  invoice_no?: string;
  actionToken: string;
  expiresAt?: number;
  createdAt?: number;
}

const ALLOWED_GST_RATES = [0, 5, 12, 18, 28];

/**
 * Tool: Draft Outward Delivery Challan with pre-flight godown stock verification
 * NEVER mutates database directly. Validates and generates HMAC action token.
 */
export async function draftOutwardChallanTool(args: {
  party_name: string;
  party_id?: string;
  ship_to_name?: string;
  ship_to_mobile?: string;
  ship_to_address?: string;
  items: Array<{
    shade_code: string;
    item_category?: string;
    quantity: number;
    price_per_unit?: number;
    gst_rate?: number;
    hsn_sac?: string;
  }>;
  vehicle_no?: string;
  is_invoice_required?: boolean;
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
        party_name: args.party_name,
        pending_items: args.items,
        error: `Customer '${args.party_name}' system me registered nahi mila. Pehle naya client add karein ya sahi naam batayein.`,
      };
    }
    if (partyRes.parties.length > 1) {
      return {
        success: false,
        requires_user_action: 'DISAMBIGUATE_PARTY',
        parties: partyRes.parties,
        pending_items: args.items,
        error: `'${args.party_name}' naam se ${partyRes.parties.length} parties mili hain. Kripya confirm karein kiske naam pe challan banana hai: ${partyRes.parties.map((p: any) => p.party_name).join(', ')}`,
      };
    }
    party = partyRes.parties[0];
  }

  // Ship To defaults to Bill To if not specified
  const shipToName = (args.ship_to_name || party.party_name || '').trim();
  const shipToMobile = (args.ship_to_mobile || party.phone || '').trim();
  const shipToAddress = (args.ship_to_address || party.address || '').trim();

  // 2. Resolve Items & Pre-flight Stock Check
  const draftItems: FormItemDraft[] = [];
  const stockErrors: string[] = [];

  for (const requestedItem of args.items) {
    const cleanShade = requestedItem.shade_code.trim().toUpperCase();

    let query = db
      .from('godown_stock')
      .select('*')
      .eq('shade_code', cleanShade)
      .eq('is_active', true);

    if (requestedItem.item_category) {
      query = query.ilike('item_category', requestedItem.item_category.trim());
    }

    const { data: matchedStocks } = await query;

    if (!matchedStocks || matchedStocks.length === 0) {
      stockErrors.push(`Shade code '${cleanShade}' godown me nahi mila.`);
      continue;
    }

    // If multiple categories exist and category wasn't specified
    if (matchedStocks.length > 1 && !requestedItem.item_category) {
      const availableOptions = matchedStocks.map((s: any) => `${s.item_category} (${s.total_pcs} pcs available)`).join(', ');
      stockErrors.push(`Shade '${cleanShade}' me multiple categories hain: ${availableOptions}. Kripya category batayein.`);
      continue;
    }

    const stock = matchedStocks[0];
    const available = stock.total_pcs || 0;
    const reqQty = Math.floor(requestedItem.quantity || 0);

    // Quantity strictly > 0
    if (reqQty <= 0) {
      stockErrors.push(`'${stock.shade_code}' ke liye quantity 0 se badi honi chahiye.`);
      continue;
    }

    // Stock shortage check
    if (reqQty > available) {
      stockErrors.push(
        `'${stock.shade_code} - ${stock.item_category}' ka sirf ${available} pcs godown me available hai, jabki aapne ${reqQty} pcs maanga hai.`
      );
      continue;
    }

    const rate = requestedItem.price_per_unit !== undefined ? requestedItem.price_per_unit : (stock.default_price || 0);
    const rawGst = requestedItem.gst_rate !== undefined ? Number(requestedItem.gst_rate) : (stock.default_gst || 18);
    const gstRate = ALLOWED_GST_RATES.includes(rawGst) ? rawGst : 18;
    const hsn = (requestedItem.hsn_sac !== undefined ? requestedItem.hsn_sac : (stock.hsn_code || '')).trim();

    draftItems.push({
      group_name: stock.group_name,
      shade_code: stock.shade_code,
      item_category: stock.item_category,
      accessory_name: stock.accessory_name || null,
      quantity: reqQty,
      available_pcs: available,
      price_per_unit: rate,
      gst_rate: gstRate,
      hsn_sac: hsn,
      unit: 'pcs',
      total_amount: reqQty * rate,
    });
  }

  if (stockErrors.length > 0) {
    return {
      success: false,
      requires_user_action: 'STOCK_OR_ITEM_ISSUE',
      errors: stockErrors,
      error: stockErrors.join(' | '),
    };
  }

  const grandTotal = draftItems.reduce((sum, item) => sum + item.total_amount, 0);
  const totalQty = draftItems.reduce((sum, item) => sum + item.quantity, 0);

  const payloadData = {
    party_id: party.id,
    party_name: party.party_name,
    party_phone: party.phone || '',
    party_address: party.address || '',
    ship_to_name: shipToName,
    ship_to_mobile: shipToMobile,
    ship_to_address: shipToAddress,
    vehicle_number: args.vehicle_no || '',
    notes: args.notes || '',
    is_invoice_required: args.is_invoice_required || false,
    items: draftItems.map((item) => ({
      group_name: item.group_name,
      shade_code: item.shade_code,
      item_category: item.item_category,
      accessory_name: item.accessory_name,
      quantity: item.quantity,
      unit: 'pcs',
      available_pcs: item.available_pcs,
      price_per_unit: item.price_per_unit,
      gst_rate: item.gst_rate ?? 18,
      hsn_sac: item.hsn_sac || '',
      total_amount: item.total_amount,
    })),
  };

  const { token, expiresAt } = createActionToken('OUTWARD_CHALLAN', payloadData);

  const draftForm: FormDraftData = {
    actionType: 'OUTWARD_CHALLAN',
    title: 'Outward Delivery Challan Draft',
    party_id: party.id,
    party_name: party.party_name,
    party_phone: party.phone || '',
    party_address: party.address || '',
    ship_to_name: shipToName,
    ship_to_mobile: shipToMobile,
    ship_to_address: shipToAddress,
    vehicle_no: args.vehicle_no || '',
    items: draftItems,
    total_quantity: totalQty,
    grand_total: grandTotal,
    is_invoice_required: args.is_invoice_required || false,
    actionToken: token,
    expiresAt,
    createdAt: Date.now(),
  };

  const itemsSummary = draftItems.length === 1
    ? `${draftItems[0].shade_code} (${draftItems[0].quantity} pcs)`
    : `${draftItems.length} items (${totalQty} pcs total)`;

  return {
    success: true,
    requires_user_action: 'CONFIRM_DRAFT',
    draft: draftForm,
    spoken_summary: `${party.party_name} ke liye ${itemsSummary} ka challan draft taiyar hai. Total amount ₹${grandTotal.toLocaleString('en-IN')}. Kya ise confirm kar du?`,
  };
}

/**
 * Tool: Draft GST Tax Invoice & Outward Challan (Pakka Bill)
 */
export async function draftTaxInvoiceTool(args: {
  party_name: string;
  party_id?: string;
  ship_to_name?: string;
  ship_to_mobile?: string;
  ship_to_address?: string;
  items: Array<{
    shade_code: string;
    item_category?: string;
    quantity: number;
    price_per_unit?: number;
    gst_rate?: number;
    hsn_sac?: string;
  }>;
  vehicle_no?: string;
  notes?: string;
}) {
  const challanRes = await draftOutwardChallanTool({
    ...args,
    is_invoice_required: true,
  });

  if (!challanRes.success || !challanRes.draft) {
    return challanRes;
  }

  // Update draft form properties for Tax Invoice
  const { token, expiresAt } = createActionToken('OUTWARD_INVOICE', {
    ...challanRes.draft,
    is_invoice_required: true,
  });

  const taxDraft: FormDraftData = {
    ...challanRes.draft,
    actionType: 'OUTWARD_INVOICE',
    title: 'GST Tax Invoice & Challan Draft',
    is_invoice_required: true,
    actionToken: token,
    expiresAt,
    createdAt: Date.now(),
  };

  return {
    success: true,
    requires_user_action: 'CONFIRM_DRAFT',
    draft: taxDraft,
    spoken_summary: `${taxDraft.party_name} ke liye ₹${taxDraft.grand_total?.toLocaleString('en-IN')} ka Pakka Bill aur Challan draft taiyar hai. Kya confirm kar du?`,
  };
}
