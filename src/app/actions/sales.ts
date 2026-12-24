'use server';

import { getFinanceClient } from '@/lib/supabase/server';

export type SalesRegisterRecord = {
  challan_id: string;
  challan_number: number;
  date: string;
  party_name: string;
  invoice_id: string | null;
  invoice_no: string | null;
  grand_total: number | null;
  status: 'Billed' | 'Challan Only' | 'Draft' | 'Cancelled';
  eway_bill_no: string | null;
  credit_note_id: string | null;
  credit_note_no: string | null;
  credit_note_amount: number | null;
  company_id?: number;
  company_name?: string;
  company_logo?: string | null;
  visibility_preset?: string | null;
};

export async function getSalesRegister(searchQuery?: string): Promise<SalesRegisterRecord[]> {
  const db = getFinanceClient();

  // Fetch companies for name and logo mapping
  const { data: companies } = await db.from('company_settings').select('id, company_name, logo_url, is_active');
  const companyMap = new Map<number, { name: string; logo: string | null; isActive: boolean }>();
  let defaultActiveId = 1;
  if (companies) {
    for (const c of companies) {
      companyMap.set(c.id, { name: c.company_name, logo: c.logo_url, isActive: c.is_active !== false });
      if (c.is_active !== false) {
        defaultActiveId = c.id;
      }
    }
  }

  // 1. Fetch challans along with their linked party and tax invoice
  let challanSelect = `
    id,
    challan_number,
    created_at,
    company_id,
    company_visibility,
    business_parties ( party_name ),
    tax_invoices ( id, invoice_no, grand_total, status, eway_bill_no, company_id )
  `;

  let { data, error }: any = await db
    .from('delivery_challans')
    .select(challanSelect)
    .order('created_at', { ascending: false })
    .limit(300);

  // Fallback if company_id / company_visibility columns do not exist yet on delivery_challans
  if (error && (error.message?.includes('company_id') || error.message?.includes('company_visibility'))) {
    const fallbackSelect = `
      id,
      challan_number,
      created_at,
      business_parties ( party_name ),
      tax_invoices ( id, invoice_no, grand_total, status, eway_bill_no )
    `;
    const retry: any = await db
      .from('delivery_challans')
      .select(fallbackSelect)
      .order('created_at', { ascending: false })
      .limit(300);
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    console.error('Failed to fetch sales register:', error);
    throw new Error('Failed to fetch sales register');
  }

  if (!data || data.length === 0) return [];

  // 2. Extract valid invoice IDs and challan IDs
  const invoiceIds = data
    .map((row: any) => {
      const invoice = Array.isArray(row.tax_invoices) ? row.tax_invoices[0] : row.tax_invoices;
      return invoice?.id;
    })
    .filter(Boolean);

  const challanIds = data.map((row: any) => row.id).filter(Boolean);

  const creditNoteMap = new Map<string, { id: string; receipt_no: string; amount: number }>();

  // A. Check payment_receipts for Credit Notes
  if (invoiceIds.length > 0) {
    const { data: creditNotes, error: cnErr } = await db
      .from('payment_receipts')
      .select('id, invoice_id, receipt_no, amount, payment_mode, reference_no')
      .or(`payment_mode.eq.CREDIT_NOTE,receipt_no.ilike.CN-%`)
      .in('invoice_id', invoiceIds);

    if (cnErr) {
      console.warn('Could not fetch credit notes for sales register:', cnErr);
    } else if (creditNotes) {
      creditNotes.forEach((cn: any) => {
        if (cn.invoice_id && !creditNoteMap.has(cn.invoice_id)) {
          creditNoteMap.set(cn.invoice_id, {
            id: cn.id,
            receipt_no: cn.receipt_no,
            amount: Number(cn.amount) || 0
          });
        }
      });
    }
  }

  // B. Also check stock_ledger for any returns processed on these challans
  const challanReturnMap = new Map<string, { id: string; receipt_no: string; amount: number }>();
  if (challanIds.length > 0) {
    const { data: stockReturns } = await db
      .from('stock_ledger')
      .select('id, challan_id, quantity, price_per_unit, gst_rate, total_amount')
      .in('challan_id', challanIds)
      .in('transaction_type', ['RETURN_RESTOCKED', 'RETURN_DAMAGED']);

    if (stockReturns && stockReturns.length > 0) {
      stockReturns.forEach((sr: any) => {
        if (sr.challan_id) {
          const itemAmt = Number(sr.total_amount) || (Number(sr.quantity) * Number(sr.price_per_unit) * (1 + (Number(sr.gst_rate) || 0) / 100));
          const existing = challanReturnMap.get(sr.challan_id) || {
            id: sr.challan_id,
            receipt_no: 'Credit Note',
            amount: 0
          };
          existing.amount += itemAmt;
          challanReturnMap.set(sr.challan_id, existing);
        }
      });
    }
  }

  // 3. Map to a clean, flat record format
  let records: SalesRegisterRecord[] = data.map((row: any) => {
    const partyName = row.business_parties?.party_name || 'Cash Customer';
    const invoice = Array.isArray(row.tax_invoices) ? row.tax_invoices[0] : row.tax_invoices;

    let status: SalesRegisterRecord['status'] = 'Challan Only';
    if (invoice) {
      if (invoice.status === 'GENERATED') status = 'Billed';
      else if (invoice.status === 'DRAFT') status = 'Draft';
      else if (invoice.status === 'CANCELLED') status = 'Cancelled';
      else status = 'Billed';
    }

    // Match credit note from payment_receipts first, or fallback to stock_ledger returns
    let cn = invoice?.id ? creditNoteMap.get(invoice.id) : null;
    if (!cn && challanReturnMap.has(row.id)) {
      const cr = challanReturnMap.get(row.id)!;
      cn = {
        id: row.id,
        receipt_no: `CN-${row.challan_number}`,
        amount: cr.amount
      };
    }

    // Resolve Company ID (from row.company_id, or invoice?.company_id, or defaultActiveId)
    let compId = row.company_id || invoice?.company_id;
    if (!compId) {
      compId = defaultActiveId;
    }
    const compInfo = companyMap.get(compId) || { name: 'Company Not Set', logo: null, isActive: true };

    // Resolve visibility preset if stored
    let visibilityPreset: string | null = null;
    if (row.company_visibility) {
      const v = row.company_visibility;
      if (!v.showPhone && !v.showEmail && !v.showAddress) {
        visibilityPreset = 'Direct Delivery';
      } else if (!v.showPhone && !v.showEmail) {
        visibilityPreset = 'Minimal';
      } else if (v.showPhone && v.showEmail && v.showAddress) {
        visibilityPreset = 'Official';
      } else {
        visibilityPreset = 'Custom';
      }
    }

    return {
      challan_id: row.id,
      challan_number: row.challan_number,
      date: row.created_at,
      party_name: partyName,
      invoice_id: invoice?.id || null,
      invoice_no: invoice?.invoice_no || null,
      grand_total: invoice?.grand_total || null,
      status,
      eway_bill_no: invoice?.eway_bill_no || null,
      credit_note_id: cn?.id || null,
      credit_note_no: cn?.receipt_no || null,
      credit_note_amount: cn?.amount || null,
      company_id: compId,
      company_name: compInfo.name,
      company_logo: compInfo.logo,
      visibility_preset: visibilityPreset,
    };
  });

  // 4. Client-side filtering if search query exists (robust across all joined fields)
  if (searchQuery && searchQuery.trim().length > 0) {
    const q = searchQuery.toLowerCase().trim();
    records = records.filter(r => 
      r.party_name.toLowerCase().includes(q) ||
      r.challan_number.toString().includes(q) ||
      (r.invoice_no && r.invoice_no.toLowerCase().includes(q)) ||
      (r.credit_note_no && r.credit_note_no.toLowerCase().includes(q))
    );
  }

  return records;
}
