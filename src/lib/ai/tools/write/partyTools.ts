import { getFinanceClient } from '@/lib/supabase/server';
import { createActionToken } from '@/lib/ai/security';
import { checkExistingPartyByGstin } from '@/app/actions/outward';
import { searchPartyTool } from '@/lib/ai/tools/read/partyTools';
import type { FormDraftData } from './challanTools';

/**
 * Tool: Draft New Party / Client Record
 * Pre-checks duplicate GSTIN before drafting.
 * NEVER mutates database directly; generates an HMAC action token.
 */
export async function draftNewPartyTool(args: {
  party_name: string;
  phone?: string;
  address?: string;
  gstin?: string;
  state?: string;
}) {
  const cleanName = args.party_name ? args.party_name.trim() : '';

  // Validate that a genuine party name was provided
  const dummyNames = ['?', 'UNKNOWN', 'PARTY', 'CLIENT', 'NEW', 'NAYA', 'CUSTOMER'];
  if (!cleanName || cleanName.length < 2 || dummyNames.includes(cleanName.toUpperCase())) {
    return {
      success: false,
      requires_user_action: 'PROVIDE_PARTY_DETAILS',
      error: 'Naya customer add karne ke liye kripya yeh details batayein:\n• **Customer / Firm ka Naam** (Zaroori)\n• **Mobile Number**\n• **Address / Location**\n• **GSTIN** (Agar applicable ho)',
    };
  }

  // Check duplicate GST
  if (args.gstin && args.gstin.trim()) {
    const existing = await checkExistingPartyByGstin(args.gstin.trim().toUpperCase());
    if (existing) {
      return {
        success: false,
        error: `Yeh GSTIN number pehle se '${existing.party_name}' ke naam se registered hai.`,
      };
    }
  }

  const payloadData = {
    party_name: cleanName,
    phone: args.phone?.trim() || null,
    address: args.address?.trim() || null,
    gstin: args.gstin?.trim().toUpperCase() || null,
    state: args.state?.trim() || 'Haryana',
  };

  const { token, expiresAt } = createActionToken('CREATE_PARTY', payloadData);

  const draftForm: FormDraftData = {
    actionType: 'CREATE_PARTY',
    title: 'New Customer / Party Registration Draft',
    party_name: cleanName,
    party_phone: args.phone || '',
    party_address: args.address || '',
    actionToken: token,
    expiresAt,
    createdAt: Date.now(),
  };

  return {
    success: true,
    requires_user_action: 'CONFIRM_DRAFT',
    draft: draftForm,
    spoken_summary: `Naya client '${cleanName}' add karne ka draft ban gaya hai. Kya confirm kar du?`,
  };
}

/**
 * Tool: Draft Customer Payment Receipt (Jama Khata)
 * Resolves party, checks unpaid invoices, and creates a payment receipt draft with an HMAC token.
 */
export async function draftRecordPaymentTool(args: {
  party_name: string;
  party_id?: string;
  amount: number;
  payment_mode?: 'CASH' | 'UPI' | 'BANK' | 'CHEQUE';
  notes?: string;
}) {
  const db = getFinanceClient();

  let party = null;
  if (args.party_id) {
    const { data } = await db.from('business_parties').select('*').eq('id', args.party_id).single();
    party = data;
  } else {
    const partyRes = await searchPartyTool(args.party_name);
    if (!partyRes.found || partyRes.parties.length === 0) {
      return {
        success: false,
        error: `Customer '${args.party_name}' nahi mila. Kripya pehle client add karein ya sahi naam batayein.`,
      };
    }
    if (partyRes.parties.length > 1) {
      return {
        success: false,
        error: `'${args.party_name}' naam se multiple parties hain: ${partyRes.parties.map((p: any) => p.party_name).join(', ')}. Kripya exact party chunein.`,
      };
    }
    party = partyRes.parties[0];
  }

  const payAmt = Math.max(1, Math.round(Number(args.amount) || 0));
  const payMode = args.payment_mode || 'CASH';

  // Find unpaid invoices for this party
  const { data: invoices } = await db
    .from('tax_invoices')
    .select('id, invoice_no, grand_total, status')
    .eq('party_id', party.id)
    .neq('status', 'CANCELLED')
    .order('created_at', { ascending: true });

  let targetInvoiceId: string | undefined = undefined;
  let targetInvoiceNo: string | undefined = undefined;

  if (invoices && invoices.length > 0) {
    for (const inv of invoices) {
      const { data: pays } = await db.from('payment_receipts').select('amount').eq('invoice_id', inv.id);
      const paid = (pays || []).reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
      if (Number(inv.grand_total) - paid > 0) {
        targetInvoiceId = inv.id;
        targetInvoiceNo = inv.invoice_no;
        break;
      }
    }
  }

  const payload = {
    party_id: party.id,
    party_name: party.party_name,
    invoice_id: targetInvoiceId || null,
    invoice_no: targetInvoiceNo || null,
    amount: payAmt,
    payment_mode: payMode,
    notes: args.notes || '',
  };

  const { token, expiresAt } = createActionToken('RECORD_PAYMENT', payload);

  const draftForm: FormDraftData = {
    actionType: 'RECORD_PAYMENT',
    title: 'Customer Payment Receipt Draft',
    party_id: party.id,
    party_name: party.party_name,
    party_phone: party.phone || '',
    grand_total: payAmt,
    payment_mode: payMode,
    invoice_id: targetInvoiceId,
    invoice_no: targetInvoiceNo,
    notes: args.notes || (targetInvoiceNo ? `Settlement against Bill ${targetInvoiceNo}` : 'Customer Account Payment'),
    actionToken: token,
    expiresAt,
    createdAt: Date.now(),
  };

  return {
    success: true,
    requires_user_action: 'CONFIRM_DRAFT',
    draft: draftForm,
    spoken_summary: `${party.party_name} se ₹${payAmt.toLocaleString('en-IN')} ${payMode} jama karne ka draft ban gaya hai. Kya ise confirm kar du?`,
  };
}
