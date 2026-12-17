'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import type { TransactionType } from '@/types/erp';

export interface ReturnLineItem {
  ledger_id: string; // The original outward ledger row ID
  group_name: string;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  dispatched_qty: number;
  already_returned_qty: number;
  remaining_eligible_qty: number;
  allow_excess: boolean;
  actual_physically_dispatched?: number;
  return_qty: number;
  condition: 'RESTOCK' | 'DAMAGED';
  price_per_unit: number;
  gst_rate: number;
  hsn_sac?: string;
}

export interface SubmitReturnPayload {
  challan_id: string;
  challan_number: number;
  party_id?: string;
  invoice_id?: string | null;
  return_reason: string;
  items: ReturnLineItem[];
}

/**
 * Find a Challan and its dispatched items, along with linked Invoice if present
 */
export async function searchChallanForReturn(challanNo: number) {
  const db = getFinanceClient();
  
  // 1. Find Challan with linked business_parties and tax_invoices
  const { data: challan, error: challanErr } = await db
    .from('delivery_challans')
    .select(`
      id, challan_number, created_at, party_id,
      business_parties ( id, party_name, phone ),
      tax_invoices ( id, invoice_no, grand_total, status )
    `)
    .eq('challan_number', challanNo)
    .maybeSingle();

  if (challanErr || !challan) {
    return { success: false, error: 'Challan not found' };
  }

  // Check if invoice exists and is not cancelled
  const invoiceList = Array.isArray(challan.tax_invoices) ? challan.tax_invoices : (challan.tax_invoices ? [challan.tax_invoices] : []);
  const activeInvoice = invoiceList.find((inv: any) => inv.status !== 'CANCELLED');
  const invoiceId = activeInvoice?.id || null;
  const invoiceNo = activeInvoice?.invoice_no || null;

  // 2. Find Outward Ledger Items for this Challan
  const { data: ledgerItems, error: ledgerErr } = await db
    .from('stock_ledger')
    .select('*')
    .eq('challan_id', challan.id)
    .eq('transaction_type', 'OUTWARD');

  if (ledgerErr) {
    return { success: false, error: 'Failed to fetch challan items' };
  }

  // 3. Find past Returns for this Challan
  const { data: pastReturns } = await db
    .from('stock_ledger')
    .select('shade_code, item_category, accessory_name, quantity')
    .eq('challan_id', challan.id)
    .in('transaction_type', ['RETURN_RESTOCKED', 'RETURN_DAMAGED']);

  // Map to calculate already returned per item
  const returnedMap = new Map<string, number>();
  if (pastReturns) {
    pastReturns.forEach(r => {
      const key = `${r.shade_code}|${r.item_category}|${r.accessory_name || ''}`;
      returnedMap.set(key, (returnedMap.get(key) || 0) + r.quantity);
    });
  }

  const enrichedItems = ledgerItems.map(item => {
    const key = `${item.shade_code}|${item.item_category}|${item.accessory_name || ''}`;
    const alreadyReturned = returnedMap.get(key) || 0;
    return {
      ...item,
      already_returned_qty: alreadyReturned
    };
  });

  return {
    success: true,
    challan: {
      id: challan.id,
      challan_number: challan.challan_number,
      date: challan.created_at,
      party_id: challan.party_id,
      party_name: (challan.business_parties as any)?.party_name || 'Unknown',
      party_phone: (challan.business_parties as any)?.phone || '',
      invoice_id: invoiceId,
      invoice_no: invoiceNo,
      is_billed: !!invoiceId,
    },
    items: enrichedItems
  };
}

/**
 * Process a Return (Universal Inventory Restock + Conditional Credit Note Linkage)
 */
export async function processReturn(payload: SubmitReturnPayload) {
  if (!payload.return_reason || payload.return_reason.trim() === '') {
    return { success: false, error: 'Return reason is mandatory' };
  }
  if (!payload.items || payload.items.length === 0) {
    return { success: false, error: 'No items selected for return' };
  }

  const db = getFinanceClient();

  // Validate quantities first
  for (const item of payload.items) {
    if (item.allow_excess) {
      if (!item.actual_physically_dispatched || item.actual_physically_dispatched <= item.dispatched_qty) {
        return { success: false, error: `Actual physically dispatched quantity must be greater than system dispatched quantity for ${item.shade_code}` };
      }
      const maxReturnable = item.actual_physically_dispatched - item.already_returned_qty;
      if (item.return_qty > maxReturnable) {
        return { success: false, error: `Return quantity cannot exceed max returnable quantity (actual dispatched - already returned) for ${item.shade_code}` };
      }
    } else {
      if (item.return_qty > item.remaining_eligible_qty) {
        return { success: false, error: `Return quantity for ${item.shade_code} exceeds remaining eligible quantity` };
      }
    }
  }

  try {
    let totalReturnCreditAmount = 0;
    let createdReceiptId: string | null = null;
    let createdReceiptNo: string | null = null;

    for (const item of payload.items) {
      let fetchQuery = db
        .from('godown_stock')
        .select('id, total_pcs, group_category, purchase_rate')
        .eq('group_name', item.group_name)
        .eq('shade_code', item.shade_code)
        .eq('item_category', item.item_category);
      
      if (item.accessory_name) {
        fetchQuery = fetchQuery.eq('accessory_name', item.accessory_name);
      } else {
        fetchQuery = fetchQuery.is('accessory_name', null);
      }
      const { data: currentStock } = await fetchQuery.maybeSingle();
      const groupCategory = currentStock?.group_category || 'Uncategorized';
      const purchaseRate = currentStock?.purchase_rate || 0;

      if (item.allow_excess && item.actual_physically_dispatched) {
        const unrecordedDispatch = item.actual_physically_dispatched - item.dispatched_qty;
        if (unrecordedDispatch > 0) {
          // 1. Insert DISPATCH_CORRECTION
          const correctionAmount = unrecordedDispatch * item.price_per_unit;
          const { error: corrErr } = await db.from('stock_ledger').insert({
            transaction_type: 'DISPATCH_CORRECTION',
            group_name: item.group_name,
            group_category: groupCategory,
            shade_code: item.shade_code,
            item_category: item.item_category,
            accessory_name: item.accessory_name,
            quantity: unrecordedDispatch,
            price_per_unit: item.price_per_unit,
            purchase_rate_per_unit: purchaseRate,
            gst_rate: item.gst_rate,
            total_amount: correctionAmount,
            hsn_sac: item.hsn_sac,
            remarks: `Correction for unrecorded excess dispatch on Challan #${payload.challan_number}`,
            challan_id: payload.challan_id
          });
          
          if (corrErr) throw new Error(`Correction Ledger Error: ${corrErr.message}`);

          // 2. Deduct from godown_stock
          if (currentStock) {
             const newQty = currentStock.total_pcs - unrecordedDispatch;
             await db.from('godown_stock').update({ total_pcs: newQty }).eq('id', currentStock.id);
          }
        }
      }

      if (item.return_qty <= 0) continue;

      const type: TransactionType = item.condition === 'RESTOCK' ? 'RETURN_RESTOCKED' : 'RETURN_DAMAGED';
      const taxableAmount = item.return_qty * item.price_per_unit;
      const totalAmountWithGst = taxableAmount * (1 + (item.gst_rate || 0) / 100);

      totalReturnCreditAmount += totalAmountWithGst;

      // 1. Insert Stock Ledger Entry (Universal Action)
      const { error: ledgerErr } = await db.from('stock_ledger').insert({
        transaction_type: type,
        group_name: item.group_name,
        group_category: groupCategory,
        shade_code: item.shade_code,
        item_category: item.item_category,
        accessory_name: item.accessory_name,
        quantity: item.return_qty,
        price_per_unit: item.price_per_unit,
        purchase_rate_per_unit: purchaseRate,
        gst_rate: item.gst_rate,
        total_amount: taxableAmount,
        hsn_sac: item.hsn_sac,
        remarks: `Original Challan #${payload.challan_number}: ${payload.return_reason}`,
        challan_id: payload.challan_id
      });

      if (ledgerErr) throw new Error(`Ledger Error: ${ledgerErr.message}`);

      // 2. Restock in Godown if applicable
      if (item.condition === 'RESTOCK') {
        if (currentStock) {
          const newQty = currentStock.total_pcs + item.return_qty;
          await db.from('godown_stock').update({ total_pcs: newQty }).eq('id', currentStock.id);
        } else {
          await db.from('godown_stock').insert({
            group_name: item.group_name,
            group_category: groupCategory,
            shade_code: item.shade_code,
            item_category: item.item_category,
            accessory_name: item.accessory_name,
            total_pcs: item.return_qty,
            default_price: item.price_per_unit,
            purchase_rate: purchaseRate,
            default_gst: item.gst_rate,
            hsn_code: item.hsn_sac
          });
        }
      }
    }

    // ── CONDITIONAL FINANCIAL ACTION (Smart Linkage) ────────────
    // If an invoice_id is linked (Billed Dispatch), issue a Credit Note entry in payment_receipts
    // to reduce party balance / pending invoice balance.
    // If invoice_id is NULL (Challan Only), SKIP financial adjustment entirely!
    if (payload.invoice_id && totalReturnCreditAmount > 0) {
      let finalPartyId = payload.party_id;
      if (!finalPartyId) {
        const { data: chl } = await db
          .from('delivery_challans')
          .select('party_id')
          .eq('id', payload.challan_id)
          .maybeSingle();
        finalPartyId = chl?.party_id;
      }

      if (finalPartyId) {
        const datePrefix = new Date().toISOString().slice(2, 10).replace(/-/g, '');
        const randomSuffix = Math.floor(1000 + Math.random() * 9000);
        const receipt_no = `CN-${datePrefix}-${randomSuffix}`;

        const { data: receiptData, error: cnErr } = await db.from('payment_receipts').insert({
          party_id: finalPartyId,
          invoice_id: payload.invoice_id,
          receipt_no,
          amount: Number(totalReturnCreditAmount.toFixed(2)),
          payment_mode: 'CREDIT_NOTE',
          payment_date: new Date().toISOString(),
          reference_no: `Return on Challan #${payload.challan_number}`,
          notes: `Credit Note for Sales Return (${payload.items.length} items): ${payload.return_reason}`,
        }).select('id, receipt_no').single();

        if (cnErr) {
          console.error('Failed to log Credit Note in payment_receipts:', cnErr);
        } else if (receiptData) {
          createdReceiptId = receiptData.id;
          createdReceiptNo = receiptData.receipt_no;
        }
      }
    }

    revalidatePath('/inventory/return');
    revalidatePath('/inventory/matrix');
    revalidatePath('/dashboard');
    revalidatePath('/sales/ledger');
    revalidatePath('/sales/register');
    
    return {
      success: true,
      creditNoteIssued: !!payload.invoice_id,
      receiptId: createdReceiptId,
      receiptNo: createdReceiptNo,
      creditAmount: payload.invoice_id ? Number(totalReturnCreditAmount.toFixed(2)) : 0
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export const processSalesReturn = processReturn;

/**
 * Multi-criteria search for Challans
 */
export async function searchChallans(criteria: {
  challan_no?: string;
  party_name?: string;
  date?: string;
}) {
  const db = getFinanceClient();

  let query = db
    .from('delivery_challans')
    .select(`
      id, challan_number, created_at, vehicle_no,
      business_parties!inner ( party_name ),
      tax_invoices ( id, invoice_no, status )
    `)
    .order('created_at', { ascending: false })
    .limit(50);

  if (criteria.challan_no) {
    query = query.eq('challan_number', parseInt(criteria.challan_no));
  }

  if (criteria.party_name) {
    query = query.ilike('business_parties.party_name', `%${criteria.party_name}%`);
  }

  if (criteria.date) {
    const startDate = new Date(criteria.date);
    startDate.setHours(0, 0, 0, 0);
    
    const endDate = new Date(criteria.date);
    endDate.setHours(23, 59, 59, 999);

    query = query
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString());
  }

  const { data, error } = await query;

  if (error) {
    return { success: false, error: error.message };
  }

  return {
    success: true,
    data: data.map((c: any) => {
      const invList = Array.isArray(c.tax_invoices) ? c.tax_invoices : (c.tax_invoices ? [c.tax_invoices] : []);
      const activeInv = invList.find((inv: any) => inv.status !== 'CANCELLED');

      return {
        id: c.id,
        challan_number: c.challan_number,
        date: c.created_at,
        party_name: c.business_parties?.party_name || 'Unknown',
        vehicle_no: c.vehicle_no,
        invoice_id: activeInv?.id || null,
        invoice_no: activeInv?.invoice_no || null,
        is_billed: !!activeInv
      };
    })
  };
}
