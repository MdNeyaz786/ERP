'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import type { InvoicePreviewData } from '@/components/templates/InvoicePreview';
import type { ChallanPreviewData } from '@/components/templates/ChallanPreview';
import type { EstimatePreviewData } from '@/components/templates/EstimatePreview';
import { formatDocumentFileName } from '@/lib/utils/documentNaming';

export async function getDocumentExportData(
  docType: 'challan' | 'invoice' | 'estimate' | 'credit-note',
  id: string
): Promise<{
  type: 'challan' | 'invoice' | 'estimate' | 'credit-note';
  data: any;
  filename: string;
}> {
  const db = getFinanceClient();

  if (docType === 'challan') {
    const { data: challan, error } = await db
      .from('delivery_challans')
      .select('*, business_parties(*)')
      .eq('id', id)
      .single();

    if (error || !challan) throw new Error('Challan not found');

    const { data: ledgerItems } = await db
      .from('stock_ledger')
      .select('*')
      .eq('challan_id', id)
      .eq('transaction_type', 'OUTWARD');

    const { data: company } = challan.company_id
      ? await db.from('company_settings').select('*').eq('id', challan.company_id).maybeSingle()
      : await db.from('company_settings').select('*').eq('is_active', true).limit(1).maybeSingle();

    const challanData: ChallanPreviewData = {
      challan_number: challan.challan_number,
      created_at: challan.created_at,
      party_name: challan.business_parties?.party_name || challan.ship_to_name || 'Customer',
      party_phone: challan.business_parties?.phone || challan.ship_to_mobile || '',
      party_address: challan.business_parties?.address || challan.ship_to_address || '',
      party_gstin: challan.business_parties?.gstin || '',
      party_state: challan.business_parties?.state || 'Haryana',
      vehicle_no: challan.vehicle_no || '',
      ship_to_name: challan.ship_to_name || '',
      ship_to_mobile: challan.ship_to_mobile || '',
      ship_to_address: challan.ship_to_address || '',
      eway_bill_no: challan.eway_bill_no || '',
      visibility: challan.company_visibility,
      company: company || undefined,
      items: (ledgerItems || []).map((i: any) => ({
        shade_code: i.shade_code || '',
        group_name: i.group_name || '',
        item_category: i.item_category || '',
        accessory_name: i.accessory_name || null,
        quantity: Math.abs(Number(i.quantity ?? i.qty) || 0),
        price_per_unit: Number(i.rate ?? i.price_per_unit) || 0,
        gst_rate: Number(i.tax_pct ?? i.gst_rate) || 18,
        hsn_sac: i.hsn_sac || '',
      })),
    };

    return {
      type: 'challan',
      data: challanData,
      filename: `Challan_${challan.challan_number}`,
    };
  }

  if (docType === 'invoice') {
    const { data: invoice } = await db
      .from('tax_invoices')
      .select('*, delivery_challans(*, business_parties(*))')
      .eq('id', id)
      .maybeSingle();

    let inv = invoice;
    let challan = invoice?.delivery_challans;

    if (!inv) {
      // If passed id was a challan id, find linked invoice
      const { data: challanRow } = await db
        .from('delivery_challans')
        .select('*, business_parties(*), tax_invoices(*)')
        .eq('id', id)
        .maybeSingle();

      challan = challanRow;
      inv = Array.isArray(challanRow?.tax_invoices) ? challanRow?.tax_invoices[0] : challanRow?.tax_invoices;
    }

    const challanId = challan?.id || inv?.challan_id;
    const { data: ledgerItems } = await db
      .from('stock_ledger')
      .select('*')
      .eq('challan_id', challanId)
      .eq('transaction_type', 'OUTWARD');

    const companyId = inv?.company_id || challan?.company_id;
    const { data: company } = companyId
      ? await db.from('company_settings').select('*').eq('id', companyId).maybeSingle()
      : await db.from('company_settings').select('*').eq('is_active', true).limit(1).maybeSingle();

    const { data: receipts } = inv?.id
      ? await db.from('payment_receipts').select('amount').eq('invoice_id', inv.id)
      : { data: [] };

    const paidAmount = (receipts || []).reduce((sum: number, r: any) => sum + (Number(r.amount) || 0), 0);

    const items = (ledgerItems || []).map((i: any) => {
      const qty = Math.abs(Number(i.quantity ?? i.qty) || 0);
      const rate = Number(i.rate ?? i.price_per_unit) || 0;
      const taxPct = Number(i.tax_pct ?? i.gst_rate) || 18;
      const taxable = Number(i.taxable_value) || (qty * rate);
      const taxAmt = Number(i.tax_amount ?? i.tax_amt) || ((taxable * taxPct) / 100);
      return {
        item_name: `${i.group_name || ''} ${i.shade_code || ''}`.trim(),
        shade_code: i.shade_code,
        group_name: i.group_name,
        item_category: i.item_category,
        accessory_name: i.accessory_name,
        quantity: qty,
        qty: qty,
        price_per_unit: rate,
        rate: rate,
        gst_rate: taxPct,
        tax_pct: taxPct,
        taxable_value: taxable,
        tax_amount: taxAmt,
        tax_amt: taxAmt,
        total_amount: taxable + taxAmt,
        total: taxable + taxAmt,
        hsn_sac: i.hsn_sac || '',
        unit: i.unit || 'PCS',
      };
    });

    const totalTaxable = items.reduce((s: number, it: any) => s + (it.taxable_value || 0), 0);
    const totalTax = items.reduce((s: number, it: any) => s + (it.tax_amount || 0), 0);
    const grandTotal = Number(inv?.grand_total) || (totalTaxable + totalTax);

    const party = challan?.business_parties;
    const isInterState = inv?.is_inter_state ?? challan?.is_inter_state ?? false;

    const invoiceData: InvoicePreviewData = {
      invoice_no: inv?.invoice_no || `INV-${challan?.challan_number || id.slice(0, 6)}`,
      invoice_date: inv?.invoice_date || inv?.created_at || challan?.created_at,
      challan_number: challan?.challan_number,
      party_name: party?.party_name || challan?.ship_to_name || 'Customer',
      party_phone: party?.phone || challan?.ship_to_mobile || '',
      party_address: party?.address || challan?.ship_to_address || '',
      party_gstin: party?.gstin || '',
      party_state: party?.state || (isInterState ? 'Inter-State' : 'Haryana'),
      is_inter_state: isInterState,
      ship_to_name: challan?.ship_to_name || party?.party_name || '',
      ship_to_mobile: challan?.ship_to_mobile || party?.phone || '',
      ship_to_address: challan?.ship_to_address || party?.address || '',
      transport_name: challan?.transport_name || '',
      vehicle_no: challan?.vehicle_no || '',
      delivery_location: challan?.delivery_location || challan?.ship_to_address || '',
      paid_amount: paidAmount,
      eway_bill_no: inv?.eway_bill_no || challan?.eway_bill_no || '',
      company: company || undefined,
      items,
      totals: {
        total_taxable_value: totalTaxable,
        cgst_total: isInterState ? 0 : totalTax / 2,
        sgst_total: isInterState ? 0 : totalTax / 2,
        igst_total: isInterState ? totalTax : 0,
        total_tax_amount: totalTax,
        grand_total: grandTotal,
      },
    };

    return {
      type: 'invoice',
      data: invoiceData,
      filename: `Tax_Invoice_${inv?.invoice_no || challan?.challan_number || 'Doc'}`,
    };
  }

  if (docType === 'estimate') {
    const { data: estimate, error } = await db
      .from('sales_estimates')
      .select('*, business_parties(*)')
      .eq('id', id)
      .single();

    if (error || !estimate) throw new Error('Estimate not found');

    const estItems = Array.isArray(estimate.items) ? estimate.items : [];

    const { data: company } = estimate.company_id
      ? await db.from('company_settings').select('*').eq('id', estimate.company_id).maybeSingle()
      : await db.from('company_settings').select('*').eq('is_active', true).limit(1).maybeSingle();

    const party = estimate.business_parties;
    const isInterState = estimate.is_inter_state || false;

    const items = estItems.map((i: any) => ({
      item_id: i.item_id || i.id,
      name: i.item_name || i.name || `${i.group_name || ''} ${i.shade_code || ''}`.trim() || 'Item',
      shade_code: i.shade_code || '',
      group_name: i.group_name || '',
      item_category: i.item_category || '',
      accessory_name: i.accessory_name || undefined,
      qty: Number(i.qty || i.quantity || 0),
      rate: Number(i.rate || i.price_per_unit || 0),
      tax_pct: Number(i.tax_pct || i.gst_rate || 18),
      taxable_value: Number(i.taxable_value || ((Number(i.qty || 0)) * (Number(i.rate || 0)))),
      tax_amt: Number(i.tax_amt || i.tax_amount || 0),
      total: Number(i.total || i.total_amount || 0),
      hsn_sac: i.hsn_sac || '',
      unit: i.unit || 'PCS',
    }));

    const totalTaxable = Number(estimate.total_taxable_value) || items.reduce((s: number, it: any) => s + (it.taxable_value || 0), 0);
    const totalTax = Number(estimate.total_tax_amount) || items.reduce((s: number, it: any) => s + (it.tax_amt || 0), 0);
    const grandTotal = Number(estimate.grand_total) || (totalTaxable + totalTax);

    const estimateData: EstimatePreviewData = {
      estimate_no: estimate.estimate_no,
      estimate_date: estimate.estimate_date || estimate.created_at,
      party_name: party?.party_name || 'Customer',
      party_phone: party?.phone || '',
      party_address: party?.address || '',
      party_gstin: party?.gstin || '',
      party_state: party?.state || (isInterState ? 'Inter-State' : 'Haryana'),
      is_inter_state: isInterState,
      notes: estimate.notes || '',
      visibility: estimate.company_visibility,
      items,
      totals: {
        total_taxable_value: totalTaxable,
        cgst_total: isInterState ? 0 : totalTax / 2,
        sgst_total: isInterState ? 0 : totalTax / 2,
        igst_total: isInterState ? totalTax : 0,
        total_tax_amount: totalTax,
        round_off: Number(estimate.round_off) || 0,
        grand_total: grandTotal,
      },
      company: company || undefined,
    };

    return {
      type: 'estimate',
      data: estimateData,
      filename: `Quotation_${estimate.estimate_no}`,
    };
  }

  throw new Error(`Unsupported document type: ${docType}`);
}
