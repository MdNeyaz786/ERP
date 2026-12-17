'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export interface SubmitDamagePayload {
  group_name: string;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  damage_qty: number;
  damage_origin: string;
  damage_note: string;
}

export async function processDamage(payload: SubmitDamagePayload) {
  if (!payload.damage_note || payload.damage_note.trim() === '') {
    return { success: false, error: 'Damage note is mandatory' };
  }
  if (!payload.damage_origin) {
    return { success: false, error: 'Damage origin is mandatory' };
  }
  if (!payload.damage_qty || payload.damage_qty <= 0) {
    return { success: false, error: 'Invalid damage quantity' };
  }

  const db = getFinanceClient();

  try {
    // 1. Fetch current stock item to obtain primary ID and pricing defaults
    let fetchQuery = db
      .from('godown_stock')
      .select('id, total_pcs, default_price, default_gst, hsn_code, group_category, purchase_rate')
      .eq('group_name', payload.group_name)
      .eq('shade_code', payload.shade_code)
      .eq('item_category', payload.item_category);
    
    if (payload.accessory_name) {
      fetchQuery = fetchQuery.eq('accessory_name', payload.accessory_name);
    } else {
      fetchQuery = fetchQuery.or('accessory_name.is.null,accessory_name.eq.""');
    }

    const { data: currentStock, error: stockFetchErr } = await fetchQuery.maybeSingle();

    if (stockFetchErr || !currentStock) {
      return { success: false, error: 'Item not found in master stock' };
    }

    // 2. ATOMIC DECREMENT VIA POSTGRES RPC (Prevents TOCTOU Race Conditions)
    const { data: updatedStock, error: rpcErr } = await db.rpc('decrement_godown_stock', {
      p_item_id: currentStock.id,
      p_qty: payload.damage_qty,
    });

    if (rpcErr) {
      return {
        success: false,
        error: rpcErr.message || 'Atomic stock deduction failed. Insufficient inventory.',
      };
    }

    // 3. Log transaction to stock_ledger
    const unitPrice = currentStock.default_price || 0;
    const totalAmount = payload.damage_qty * unitPrice;

    const { error: ledgerErr } = await db.from('stock_ledger').insert({
      transaction_type: 'DAMAGE_DEDUCTION',
      group_name: payload.group_name,
      group_category: currentStock.group_category || 'Uncategorized',
      shade_code: payload.shade_code,
      item_category: payload.item_category,
      accessory_name: payload.accessory_name,
      quantity: payload.damage_qty,
      price_per_unit: unitPrice,
      purchase_rate_per_unit: currentStock.purchase_rate || 0,
      gst_rate: currentStock.default_gst,
      total_amount: totalAmount,
      hsn_sac: currentStock.hsn_code,
      remarks: `Origin: ${payload.damage_origin} | Note: ${payload.damage_note}`,
    });

    if (ledgerErr) throw new Error(`Ledger Error: ${ledgerErr.message}`);

    revalidatePath('/inventory/damage');
    revalidatePath('/inventory/matrix');
    revalidatePath('/dashboard');
    
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'An error occurred processing damage entry.' };
  }
}
