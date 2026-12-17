'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export interface InvoicePaymentRecord {
  id: string;
  receipt_no: string;
  amount: number;
  payment_mode: string;
  payment_date: string;
  reference_no?: string | null;
  notes?: string | null;
}

export interface DetailedPaymentRecord extends InvoicePaymentRecord {
  invoice_no?: string | null;
  challan_number?: number | null;
}

export interface LedgerLineItem {
  id: string;
  group_name: string;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  quantity: number;
  unit?: string;
  price_per_unit: number;
  gst_rate: number;
  total_amount: number;
  hsn_sac?: string | null;
}

export interface DispatchedGoodsItem {
  id: string;
  date: string;
  challan_id: string;
  challan_number: number;
  invoice_id?: string | null;
  invoice_no?: string | null;
  group_name: string;
  shade_code: string;
  item_category: string;
  accessory_name?: string | null;
  quantity: number;
  unit?: string;
  price_per_unit: number;
  total_amount: number;
  gst_rate: number;
  vehicle_no?: string | null;
  ship_to_name?: string | null;
}

export interface KhataStatementRow {
  id: string;
  date: string;
  type: 'DISPATCH' | 'PAYMENT';
  doc_no: string;
  ref_no?: string | null;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  payment_mode?: string;
  challan_id?: string | null;
  invoice_id?: string | null;
}

export interface LedgerDocumentItem {
  id: string; // tax_invoices id OR challan id
  doc_type: 'CHALLAN' | 'INVOICE';
  doc_no: string; // e.g. "CH-0075" or "INV-122706"
  date: string;
  challan_id: string;
  challan_number: number;
  invoice_id?: string | null;
  invoice_no?: string | null;
  grand_total: number;
  total_taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  paid_amount: number;
  pending_amount: number;
  status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'DISPATCHED' | 'BILLED';
  payments: InvoicePaymentRecord[];
  items_count: number;
  total_qty: number;
  items_summary?: string;
  items?: LedgerLineItem[];
  vehicle_no?: string | null;
  ship_to_name?: string | null;
  notes?: string | null;
  // Aliases for backwards compatibility with existing UI
  invoice_date?: string;
}

// For backwards compatibility
export type InvoiceLedgerItem = LedgerDocumentItem;

export interface PartyLedgerResult {
  party: {
    id: string;
    party_name: string;
    phone?: string | null;
    address?: string | null;
    gstin?: string | null;
    state?: string | null;
  } | null;
  documents: LedgerDocumentItem[];
  invoices: LedgerDocumentItem[];
  challans: LedgerDocumentItem[];
  all_payments: DetailedPaymentRecord[];
  dispatched_goods: DispatchedGoodsItem[];
  khata_statement: KhataStatementRow[];
  total_billed: number;
  total_paid: number;
  total_cash_paid: number;
  total_online_paid: number;
  total_pending: number;
  total_challans_count: number;
  total_invoices_count: number;
}

// ─────────────────────────────────────────────────────────────
// Action: Fetch all parties for the select dropdown/search
// ─────────────────────────────────────────────────────────────
export async function getPartiesForLedger() {
  const db = getFinanceClient();
  const { data, error } = await db
    .from('business_parties')
    .select('id, party_name, phone, gstin, state, address')
    .order('party_name', { ascending: true });

  if (error) {
    console.error('Failed to fetch parties for ledger:', error);
    return [];
  }
  return data ?? [];
}

// ─────────────────────────────────────────────────────────────
// Action: Get Bill-to-Bill Party Ledger (Both Challans & Invoices)
// ─────────────────────────────────────────────────────────────
export async function getPartyLedger(partyId: string): Promise<PartyLedgerResult> {
  if (!partyId) {
    return {
      party: null,
      documents: [],
      invoices: [],
      challans: [],
      all_payments: [],
      dispatched_goods: [],
      khata_statement: [],
      total_billed: 0,
      total_paid: 0,
      total_cash_paid: 0,
      total_online_paid: 0,
      total_pending: 0,
      total_challans_count: 0,
      total_invoices_count: 0,
    };
  }

  const db = getFinanceClient();

  // 1. Fetch Party Details
  const { data: party } = await db
    .from('business_parties')
    .select('id, party_name, phone, address, gstin, state')
    .eq('id', partyId)
    .maybeSingle();

  // 2. Fetch all Delivery Challans for this party along with linked tax_invoices
  const { data: challans, error: challanErr } = await db
    .from('delivery_challans')
    .select(`
      id,
      challan_number,
      created_at,
      party_id,
      vehicle_no,
      driver_name,
      notes,
      ship_to_name,
      ship_to_mobile,
      ship_to_address,
      tax_invoices (
        id,
        invoice_no,
        invoice_date,
        grand_total,
        total_taxable_value,
        cgst_total,
        sgst_total,
        igst_total,
        status,
        created_at
      )
    `)
    .eq('party_id', partyId)
    .order('created_at', { ascending: false });

  if (challanErr) {
    console.error('Error fetching challans for ledger:', challanErr);
  }

  const rawChallans = challans || [];
  const challanIds = rawChallans.map((c: any) => c.id);

  // 3. Fetch line items from stock_ledger for these challans
  const stockItemsMap = new Map<string, {
    total_amount: number;
    total_qty: number;
    items_count: number;
    summary: string;
    items: LedgerLineItem[];
  }>();

  if (challanIds.length > 0) {
    const { data: stockItems, error: stockErr } = await db
      .from('stock_ledger')
      .select('id, challan_id, group_name, shade_code, item_category, accessory_name, quantity, unit, price_per_unit, total_amount, gst_rate, hsn_sac')
      .in('challan_id', challanIds)
      .eq('transaction_type', 'OUTWARD');

    if (stockErr) {
      console.error('Error fetching stock items for ledger:', stockErr);
    }

    (stockItems || []).forEach((item: any) => {
      const cid = item.challan_id;
      const current = stockItemsMap.get(cid) || {
        total_amount: 0,
        total_qty: 0,
        items_count: 0,
        summary: '',
        items: [],
      };
      const qty = Math.abs(Number(item.quantity) || 0);
      const rate = Number(item.price_per_unit) || 0;
      const lineAmt = Number(item.total_amount) || (qty * rate);

      current.total_amount += lineAmt;
      current.total_qty += qty;
      current.items_count += 1;

      const name = item.accessory_name || `${item.item_category || ''} ${item.shade_code || ''}`.trim();
      if (!current.summary && name) current.summary = name;

      current.items.push({
        id: item.id,
        group_name: item.group_name || '',
        shade_code: item.shade_code || '',
        item_category: item.item_category || '',
        accessory_name: item.accessory_name || null,
        quantity: qty,
        unit: item.unit || 'pcs',
        price_per_unit: rate,
        gst_rate: Number(item.gst_rate) || 0,
        total_amount: lineAmt,
        hsn_sac: item.hsn_sac || null,
      });

      stockItemsMap.set(cid, current);
    });
  }

  // 4. Fetch all Payment Receipts for this party
  const { data: payments, error: paymentErr } = await db
    .from('payment_receipts')
    .select('*')
    .eq('party_id', partyId)
    .order('payment_date', { ascending: false });

  if (paymentErr) {
    console.error('Error fetching payments for ledger:', paymentErr);
  }

  const allPayments = payments || [];

  // 5. Build Challan and Invoice ledger items
  const challanEntries: LedgerDocumentItem[] = [];
  const invoiceEntries: LedgerDocumentItem[] = [];

  rawChallans.forEach((ch: any) => {
    const chInfo = stockItemsMap.get(ch.id) || {
      total_amount: 0,
      total_qty: 0,
      items_count: 0,
      summary: '',
      items: [],
    };
    const invList = Array.isArray(ch.tax_invoices) ? ch.tax_invoices : ch.tax_invoices ? [ch.tax_invoices] : [];
    const validInvoices = invList.filter((inv: any) => inv && inv.status !== 'CANCELLED');
    const primaryInvoice = validInvoices.length > 0 ? validInvoices[0] : null;

    // Delivery Challan Entry
    const challanDocNo = `CH-${ch.challan_number.toString().padStart(4, '0')}`;
    let challanStatus: 'PAID' | 'PARTIAL' | 'UNPAID' | 'DISPATCHED' | 'BILLED' = 'DISPATCHED';

    if (primaryInvoice) {
      challanStatus = 'BILLED';
    }

    challanEntries.push({
      id: ch.id,
      doc_type: 'CHALLAN',
      doc_no: challanDocNo,
      date: ch.created_at,
      invoice_date: ch.created_at,
      challan_id: ch.id,
      challan_number: ch.challan_number,
      invoice_id: primaryInvoice?.id || null,
      invoice_no: primaryInvoice?.invoice_no || null,
      grand_total: chInfo.total_amount,
      total_taxable_value: chInfo.total_amount,
      cgst_total: 0,
      sgst_total: 0,
      igst_total: 0,
      paid_amount: 0,
      pending_amount: primaryInvoice ? 0 : chInfo.total_amount,
      status: challanStatus,
      payments: [],
      items_count: chInfo.items_count,
      total_qty: chInfo.total_qty,
      items_summary: chInfo.summary,
      items: chInfo.items,
      vehicle_no: ch.vehicle_no,
      ship_to_name: ch.ship_to_name,
      notes: ch.notes,
    });

    // Tax Invoice Entries
    validInvoices.forEach((inv: any) => {
      let invGrandTotal = Number(inv.grand_total) || 0;
      // If invoice grand_total was recorded as 0, fallback to challan value
      if (invGrandTotal <= 0 && chInfo.total_amount > 0) {
        invGrandTotal = chInfo.total_amount;
      }

      // Match payment receipts for this specific invoice_id
      const linkedPayments: InvoicePaymentRecord[] = allPayments
        .filter((p: any) => p.invoice_id === inv.id)
        .map((p: any) => ({
          id: p.id,
          receipt_no: p.receipt_no,
          amount: Number(p.amount) || 0,
          payment_mode: p.payment_mode,
          payment_date: p.payment_date || p.created_at,
          reference_no: p.reference_no,
          notes: p.notes,
        }));

      const paidAmount = linkedPayments.reduce((sum, p) => sum + p.amount, 0);
      const pendingAmount = Math.max(0, invGrandTotal - paidAmount);

      let invoiceStatus: 'PAID' | 'PARTIAL' | 'UNPAID' = 'UNPAID';
      if (pendingAmount <= 0.01 && invGrandTotal > 0) {
        invoiceStatus = 'PAID';
      } else if (paidAmount > 0) {
        invoiceStatus = 'PARTIAL';
      }

      invoiceEntries.push({
        id: inv.id,
        doc_type: 'INVOICE',
        doc_no: inv.invoice_no || `INV-${ch.challan_number.toString().padStart(4, '0')}`,
        date: inv.invoice_date || ch.created_at,
        invoice_date: inv.invoice_date || ch.created_at,
        challan_id: ch.id,
        challan_number: ch.challan_number,
        invoice_id: inv.id,
        invoice_no: inv.invoice_no,
        grand_total: invGrandTotal,
        total_taxable_value: Number(inv.total_taxable_value) || invGrandTotal,
        cgst_total: Number(inv.cgst_total) || 0,
        sgst_total: Number(inv.sgst_total) || 0,
        igst_total: Number(inv.igst_total) || 0,
        paid_amount: paidAmount,
        pending_amount: pendingAmount,
        status: invoiceStatus,
        payments: linkedPayments,
        items_count: chInfo.items_count,
        total_qty: chInfo.total_qty,
        items_summary: chInfo.summary,
        items: chInfo.items,
        vehicle_no: ch.vehicle_no,
        ship_to_name: ch.ship_to_name,
        notes: ch.notes,
      });
    });
  });

  // Calculate totals
  const totalInvoiced = invoiceEntries.reduce((sum, inv) => sum + inv.grand_total, 0);
  const unbilledChallansTotal = challanEntries
    .filter((ch) => !ch.invoice_id)
    .reduce((sum, ch) => sum + ch.grand_total, 0);

  const totalBilled = totalInvoiced + unbilledChallansTotal;
  const totalPaid = invoiceEntries.reduce((sum, inv) => sum + inv.paid_amount, 0);
  const totalPending = Math.max(0, totalBilled - totalPaid);

  // Combined documents sorted descending by date
  const allDocuments = [...invoiceEntries, ...challanEntries].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  // 6. Build Dispatched Goods list (Itemized Dispatches)
  const allDispatchedGoods: DispatchedGoodsItem[] = [];
  rawChallans.forEach((ch: any) => {
    const chInfo = stockItemsMap.get(ch.id);
    if (!chInfo) return;

    const invList = Array.isArray(ch.tax_invoices) ? ch.tax_invoices : ch.tax_invoices ? [ch.tax_invoices] : [];
    const validInvoices = invList.filter((inv: any) => inv && inv.status !== 'CANCELLED');
    const primaryInvoice = validInvoices.length > 0 ? validInvoices[0] : null;

    chInfo.items.forEach((item) => {
      allDispatchedGoods.push({
        id: item.id,
        date: ch.created_at,
        challan_id: ch.id,
        challan_number: ch.challan_number,
        invoice_id: primaryInvoice?.id || null,
        invoice_no: primaryInvoice?.invoice_no || null,
        group_name: item.group_name,
        shade_code: item.shade_code,
        item_category: item.item_category,
        accessory_name: item.accessory_name,
        quantity: item.quantity,
        unit: item.unit,
        price_per_unit: item.price_per_unit,
        total_amount: item.total_amount,
        gst_rate: item.gst_rate,
        vehicle_no: ch.vehicle_no,
        ship_to_name: ch.ship_to_name,
      });
    });
  });
  allDispatchedGoods.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // 7. Map detailed payment records & calculate Cash vs Online
  const invoiceDocMap = new Map<string, { doc_no: string; challan_number: number }>();
  invoiceEntries.forEach((inv) => {
    invoiceDocMap.set(inv.id, { doc_no: inv.doc_no, challan_number: inv.challan_number });
  });

  const detailedPayments: DetailedPaymentRecord[] = allPayments.map((p: any) => {
    const linked = p.invoice_id ? invoiceDocMap.get(p.invoice_id) : undefined;
    return {
      id: p.id,
      receipt_no: p.receipt_no,
      amount: Number(p.amount) || 0,
      payment_mode: (p.payment_mode || 'UPI').toUpperCase(),
      payment_date: p.payment_date || p.created_at,
      reference_no: p.reference_no,
      notes: p.notes,
      invoice_no: linked?.doc_no || null,
      challan_number: linked?.challan_number || null,
    };
  });

  const totalCashPaid = detailedPayments
    .filter((p) => p.payment_mode === 'CASH')
    .reduce((sum, p) => sum + p.amount, 0);

  const totalOnlinePaid = detailedPayments
    .filter((p) => p.payment_mode !== 'CASH')
    .reduce((sum, p) => sum + p.amount, 0);

  // 8. Build Khata Statement (Chronological Running Balance)
  interface LedgerEvent {
    id: string;
    date: string;
    type: 'DISPATCH' | 'PAYMENT';
    doc_no: string;
    ref_no?: string | null;
    description: string;
    debit: number;
    credit: number;
    payment_mode?: string;
    challan_id?: string | null;
    invoice_id?: string | null;
  }

  const ledgerEvents: LedgerEvent[] = [];

  rawChallans.forEach((ch: any) => {
    const chInfo = stockItemsMap.get(ch.id) || { total_amount: 0, items_count: 0, summary: '', items: [] };
    const invList = Array.isArray(ch.tax_invoices) ? ch.tax_invoices : ch.tax_invoices ? [ch.tax_invoices] : [];
    const validInvoices = invList.filter((inv: any) => inv && inv.status !== 'CANCELLED');
    const primaryInvoice = validInvoices.length > 0 ? validInvoices[0] : null;

    const docNo = primaryInvoice?.invoice_no || `CH-${ch.challan_number.toString().padStart(4, '0')}`;
    const desc = chInfo.items_count > 0
      ? `Dispatched (${chInfo.items_count} items): ${chInfo.summary || 'Flooring materials'}`
      : 'Goods Dispatched';

    ledgerEvents.push({
      id: `disp-${ch.id}`,
      date: ch.created_at,
      type: 'DISPATCH',
      doc_no: docNo,
      ref_no: `Challan #${ch.challan_number}`,
      description: desc,
      debit: chInfo.total_amount,
      credit: 0,
      challan_id: ch.id,
      invoice_id: primaryInvoice?.id || null,
    });
  });

  detailedPayments.forEach((p) => {
    ledgerEvents.push({
      id: `pay-${p.id}`,
      date: p.payment_date,
      type: 'PAYMENT',
      doc_no: p.receipt_no,
      ref_no: p.reference_no ? `Ref: ${p.reference_no}` : p.invoice_no ? `Against ${p.invoice_no}` : null,
      description: `Payment Received (${p.payment_mode})${p.notes ? ` • ${p.notes}` : ''}`,
      debit: 0,
      credit: p.amount,
      payment_mode: p.payment_mode,
    });
  });

  // Sort chronological ascending (oldest first) to compute running balance
  ledgerEvents.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let runningBalance = 0;
  const khataStatement: KhataStatementRow[] = ledgerEvents.map((evt) => {
    runningBalance += (evt.debit - evt.credit);
    return {
      ...evt,
      balance: Math.max(0, runningBalance),
    };
  });

  // Return newest first for UI display
  khataStatement.reverse();

  return {
    party: party || null,
    documents: allDocuments,
    invoices: allDocuments, // Backwards compatible with existing pages that map `res.invoices`
    challans: challanEntries,
    all_payments: detailedPayments,
    dispatched_goods: allDispatchedGoods,
    khata_statement: khataStatement,
    total_billed: totalBilled,
    total_paid: totalPaid,
    total_cash_paid: totalCashPaid,
    total_online_paid: totalOnlinePaid,
    total_pending: totalPending,
    total_challans_count: challanEntries.length,
    total_invoices_count: invoiceEntries.length,
  };
}

// ─────────────────────────────────────────────────────────────
// Action: Record a Payment Receipt for a Specific Bill (Bill-to-Bill)
// ─────────────────────────────────────────────────────────────
export async function recordPayment(payload: {
  party_id: string;
  invoice_id: string;
  amount: number;
  payment_mode: 'CASH' | 'UPI' | 'BANK' | 'CHEQUE';
  payment_date?: string;
  reference_no?: string;
  notes?: string;
}) {
  const db = getFinanceClient();

  if (!payload.party_id) throw new Error('Party is required');
  if (!payload.invoice_id) throw new Error('Invoice ID is required for Bill-to-Bill settlement');
  
  const payAmt = Number(payload.amount);
  if (isNaN(payAmt) || payAmt <= 0) throw new Error('Amount must be greater than zero');
  if (!payload.payment_mode) throw new Error('Payment mode is required');

  // 1. Fetch Target Invoice
  const { data: invoice, error: invErr } = await db
    .from('tax_invoices')
    .select('id, invoice_no, grand_total, status')
    .eq('id', payload.invoice_id)
    .single();

  if (invErr || !invoice) throw new Error('Tax invoice not found');
  if (invoice.status === 'CANCELLED') throw new Error('Cannot record payment for a cancelled invoice');

  // 2. Fetch existing payments against this bill
  const { data: existingPayments, error: payErr } = await db
    .from('payment_receipts')
    .select('amount')
    .eq('invoice_id', payload.invoice_id);

  if (payErr) throw new Error(payErr.message);

  const existingPaid = (existingPayments || []).reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingAmount = Number(invoice.grand_total) - existingPaid;

  // Strict validation: cannot pay more than pending bill balance
  if (payAmt > pendingAmount + 0.05) {
    throw new Error(
      `Payment amount (₹${payAmt.toFixed(2)}) exceeds the pending bill balance of ₹${pendingAmount.toFixed(2)}.`
    );
  }

  // 3. Auto-generate Receipt No: REC-YYMMDD-XXXX
  const datePrefix = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const receipt_no = `REC-${datePrefix}-${randomSuffix}`;

  // 4. Insert payment record
  const { data, error } = await db
    .from('payment_receipts')
    .insert({
      party_id: payload.party_id,
      invoice_id: payload.invoice_id,
      receipt_no,
      amount: payAmt,
      payment_mode: payload.payment_mode,
      payment_date: payload.payment_date || new Date().toISOString(),
      reference_no: payload.reference_no?.trim() || null,
      notes: payload.notes?.trim() || null,
    })
    .select('*')
    .single();

  if (error) {
    console.error('Failed to record bill payment receipt:', error);
    throw new Error(error.message || 'Failed to record payment');
  }

  revalidatePath('/sales/ledger');
  revalidatePath('/sales/register');

  return data;
}
