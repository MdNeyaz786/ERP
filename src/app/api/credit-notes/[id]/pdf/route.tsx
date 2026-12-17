// ============================================================
// CREDIT NOTE PDF GENERATION ROUTE: /api/credit-notes/[id]/pdf
// Generates Official GST Credit Note Voucher
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { renderToBuffer, Document, Page, Text, View, StyleSheet, Image, Font } from '@react-pdf/renderer';
import React from 'react';
import { getFinanceClient } from '@/lib/supabase/server';
import { format } from 'date-fns';
import fs from 'fs';
import path from 'path';

// Register Roboto font to support the Rupee (₹) symbol properly
Font.register({
  family: 'Roboto',
  fonts: [
    { src: 'https://fonts.gstatic.com/s/roboto/v30/KFOmCnqEu92Fr1Me5Q.ttf', fontWeight: 400 },
    { src: 'https://fonts.gstatic.com/s/roboto/v30/KFOlCnqEu92Fr1MmWUlvAw.ttf', fontWeight: 700 }
  ]
});

// ── Utility: Number to Words ──────────────(Indian Numbering) ──────────
function amountToWords(num: number): string {
  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const integerPart = Math.floor(Math.abs(Number(num) || 0));
  if (integerPart === 0) return 'Zero Rupees Only';

  const strNum = integerPart.toString();
  if (strNum.length > 9) return `Rupees ${integerPart} Only`;
  const n = ('000000000' + strNum).slice(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return `Rupees ${integerPart} Only`;

  let str = '';
  const getTens = (grp: string) => {
    const numGrp = Number(grp);
    if (numGrp === 0) return '';
    if (numGrp < 20) return a[numGrp];
    return b[Number(grp[0])] + (grp[1] === '0' ? '' : ' ' + a[Number(grp[1])]);
  };

  if (n[1] !== '00') str += getTens(n[1]) + 'Crore ';
  if (n[2] !== '00') str += getTens(n[2]) + 'Lakh ';
  if (n[3] !== '00') str += getTens(n[3]) + 'Thousand ';
  if (n[4] !== '0')  str += getTens('0' + n[4]) + 'Hundred ';
  if (n[5] !== '00') str += (str !== '' ? 'and ' : '') + getTens(n[5]);

  return `Rupees ${str.trim()} Only`;
}

// ── PDF Stylesheet ──────────────────────────────────────────
const S = StyleSheet.create({
  page: {
    fontFamily: 'Roboto',
    fontSize: 8,
    paddingHorizontal: 20,
    paddingVertical: 20,
    backgroundColor: '#FFFFFF',
  },
  docTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 6,
    textTransform: 'uppercase',
    color: '#000000',
    letterSpacing: 0.5,
  },
  outerBox: {
    borderWidth: 1,
    borderColor: '#000000',
  },
  headerGrid: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  companyCol: {
    width: '50%',
    flexDirection: 'row',
    padding: 6,
    borderRightWidth: 1,
    borderRightColor: '#000000',
    alignItems: 'center',
  },
  logoImage: {
    width: 44,
    height: 44,
    marginRight: 6,
    objectFit: 'contain',
  },
  companyTextCol: {
    flex: 1,
  },
  companyName: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#000000',
    marginBottom: 2,
  },
  companyText: {
    fontSize: 7,
    color: '#222222',
    lineHeight: 1.25,
  },
  metaCol: {
    width: '50%',
    flexDirection: 'column',
  },
  metaRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    minHeight: 20,
  },
  metaRowLast: {
    flexDirection: 'row',
    minHeight: 20,
  },
  metaCellLeft: {
    width: '50%',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRightWidth: 1,
    borderRightColor: '#000000',
    justifyContent: 'center',
  },
  metaCellRight: {
    width: '50%',
    paddingHorizontal: 6,
    paddingVertical: 3,
    justifyContent: 'center',
  },
  metaCellFull: {
    width: '100%',
    paddingHorizontal: 6,
    paddingVertical: 3,
    justifyContent: 'center',
  },
  metaLabel: {
    fontSize: 6.5,
    color: '#444444',
  },
  metaVal: {
    fontSize: 8.5,
    fontWeight: 'bold',
    color: '#000000',
    marginTop: 0.5,
  },
  partySection: {
    padding: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    backgroundColor: '#FAFAFA',
  },
  partyTitle: {
    fontSize: 7,
    fontWeight: 'bold',
    color: '#555555',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  partyName: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#000000',
    marginBottom: 2,
  },
  partyText: {
    fontSize: 7.5,
    color: '#222222',
    lineHeight: 1.25,
  },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    backgroundColor: '#F3F4F6',
    minHeight: 20,
    alignItems: 'center',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    minHeight: 22,
    alignItems: 'center',
  },
  tableTotalRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    backgroundColor: '#F9FAFB',
    minHeight: 22,
    alignItems: 'center',
  },
  colSr: { width: '8%', textAlign: 'center', fontSize: 7.5, fontWeight: 'bold' },
  colDesc: { width: '52%', paddingHorizontal: 6, fontSize: 7.5, fontWeight: 'bold' },
  colInvRef: { width: '20%', paddingHorizontal: 6, fontSize: 7.5, fontWeight: 'bold' },
  colAmt: { width: '20%', textAlign: 'right', paddingRight: 6, fontSize: 7.5, fontWeight: 'bold' },

  cellSr: { width: '8%', textAlign: 'center', fontSize: 7.5 },
  cellDesc: { width: '52%', paddingHorizontal: 6, fontSize: 7.5 },
  cellInvRef: { width: '20%', paddingHorizontal: 6, fontSize: 7.5 },
  cellAmt: { width: '20%', textAlign: 'right', paddingRight: 6, fontSize: 8, fontWeight: 'bold' },

  wordsRow: {
    padding: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    backgroundColor: '#FFFFFF',
  },
  footerSection: {
    flexDirection: 'row',
    minHeight: 70,
  },
  notesCol: {
    width: '60%',
    padding: 8,
    borderRightWidth: 1,
    borderRightColor: '#000000',
  },
  signCol: {
    width: '40%',
    padding: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    textAlign: 'center',
  },
});

interface CreditNotePdfProps {
  receipt: any;
  party: any;
  company: any;
  invoice: any;
  logoBase64?: string;
}

function CreditNoteDocument({ receipt, party, company, invoice, logoBase64 }: CreditNotePdfProps) {
  const dateStr = receipt.payment_date
    ? format(new Date(receipt.payment_date), 'dd-MM-yyyy')
    : format(new Date(), 'dd-MM-yyyy');

  const amount = Number(receipt.amount) || 0;

  return (
    <Document title={`Credit_Note_${receipt.receipt_no}`} author={company.company_name || 'Goals Enterprises'}>
      <Page size="A4" style={S.page}>
        <Text style={S.docTitle}>Credit Note / Return Voucher</Text>

        <View style={S.outerBox}>
          {/* Header Grid */}
          <View style={S.headerGrid}>
            {/* Company Info */}
            <View style={S.companyCol}>
              {logoBase64 ? (
                <Image src={logoBase64} style={S.logoImage} />
              ) : null}
              <View style={S.companyTextCol}>
                <Text style={S.companyName}>{company.company_name || 'GOALS ENTERPRISES'}</Text>
                <Text style={S.companyText}>{company.address || 'SHOP NO 07 SIKANDERPUR GURUGRAM\nHARYANA PIN CODE -122002'}</Text>
                <Text style={S.companyText}>Phone: {company.phone || '-'}</Text>
                <Text style={S.companyText}>GSTIN: {company.gstin || '-'}</Text>
                <Text style={S.companyText}>State: {company.state || '06-Haryana'}</Text>
              </View>
            </View>

            {/* Metadata Right Grid */}
            <View style={S.metaCol}>
              <View style={S.metaRow}>
                <View style={S.metaCellLeft}>
                  <Text style={S.metaLabel}>Credit Note No.</Text>
                  <Text style={S.metaVal}>{receipt.receipt_no}</Text>
                </View>
                <View style={S.metaCellRight}>
                  <Text style={S.metaLabel}>Date</Text>
                  <Text style={S.metaVal}>{dateStr}</Text>
                </View>
              </View>

              <View style={S.metaRow}>
                <View style={S.metaCellLeft}>
                  <Text style={S.metaLabel}>Original Invoice No.</Text>
                  <Text style={S.metaVal}>{invoice?.invoice_no || '-'}</Text>
                </View>
                <View style={S.metaCellRight}>
                  <Text style={S.metaLabel}>Invoice Date</Text>
                  <Text style={S.metaVal}>
                    {invoice?.invoice_date ? format(new Date(invoice.invoice_date), 'dd-MM-yyyy') : '-'}
                  </Text>
                </View>
              </View>

              <View style={S.metaRowLast}>
                <View style={S.metaCellFull}>
                  <Text style={S.metaLabel}>Reference / Challan</Text>
                  <Text style={S.metaVal}>{receipt.reference_no || 'Sales Return'}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Party Section */}
          <View style={S.partySection}>
            <Text style={S.partyTitle}>Issued To (Buyer / Party)</Text>
            <Text style={S.partyName}>{party.party_name || 'Customer'}</Text>
            {party.address ? <Text style={S.partyText}>Address: {party.address}</Text> : null}
            {party.phone ? <Text style={S.partyText}>Phone: {party.phone}</Text> : null}
            {party.gstin ? <Text style={S.partyText}>GSTIN: {party.gstin}</Text> : null}
            <Text style={S.partyText}>State: {party.state || '06-Haryana'}</Text>
          </View>

          {/* Table Header */}
          <View style={S.tableHeader}>
            <Text style={S.colSr}>#</Text>
            <Text style={S.colDesc}>Description of Adjustment</Text>
            <Text style={S.colInvRef}>Against Document</Text>
            <Text style={S.colAmt}>Credit Amount</Text>
          </View>

          {/* Table Row */}
          <View style={S.tableRow}>
            <Text style={S.cellSr}>1</Text>
            <Text style={S.cellDesc}>{receipt.notes || 'Sales Return Stock Credit'}</Text>
            <Text style={S.cellInvRef}>{invoice?.invoice_no ? `Tax Invoice #${invoice.invoice_no}` : (receipt.reference_no || '-')}</Text>
            <Text style={S.cellAmt}>Rs. {amount.toFixed(2)}</Text>
          </View>

          {/* Table Total */}
          <View style={S.tableTotalRow}>
            <Text style={S.colSr}> </Text>
            <Text style={S.colDesc}>Total Credit Adjustment</Text>
            <Text style={S.colInvRef}> </Text>
            <Text style={S.colAmt}>Rs. {amount.toFixed(2)}</Text>
          </View>

          {/* Amount In Words */}
          <View style={S.wordsRow}>
            <Text style={{ fontSize: 7, color: '#555555' }}>Amount in Words</Text>
            <Text style={{ fontSize: 8.5, fontWeight: 'bold', marginTop: 1.5, color: '#000000' }}>
              {amountToWords(amount)}
            </Text>
          </View>

          {/* Footer Section: Notes & Signatory */}
          <View style={S.footerSection}>
            <View style={S.notesCol}>
              <Text style={{ fontSize: 7.5, fontWeight: 'bold', color: '#333333', marginBottom: 2 }}>Terms & Notes:</Text>
              <Text style={{ fontSize: 7, color: '#444444', lineHeight: 1.3 }}>
                1. This Credit Note represents financial credit issued for returned merchandise.{"\n"}
                2. The amount has been credited against the referenced Tax Invoice in the party ledger.{"\n"}
                3. Subject to Sikanderpur / Gurugram Jurisdiction.
              </Text>
            </View>
            <View style={S.signCol}>
              <Text style={{ fontSize: 7.5, fontWeight: 'bold', color: '#000000' }}>
                For {company.company_name || 'GOALS ENTERPRISES'}
              </Text>
              <Text style={{ fontSize: 7.5, fontWeight: 'bold', color: '#000000' }}>Authorized Signatory</Text>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}

// ── Route Handler ───────────────────────────────────────────
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const db = getFinanceClient();

    // 1. Fetch payment_receipts record or fallback to Challan returns
    let receipt: any = null;
    let party: any = null;
    let invoice: any = null;

    const { data: directReceipt } = await db
      .from('payment_receipts')
      .select('*')
      .or(`id.eq.${id},receipt_no.eq.${id}`)
      .maybeSingle();

    if (directReceipt) {
      receipt = directReceipt;
      if (receipt.party_id) {
        const { data: p } = await db.from('business_parties').select('*').eq('id', receipt.party_id).maybeSingle();
        party = p;
      }
      if (receipt.invoice_id) {
        const { data: inv } = await db.from('tax_invoices').select('*').eq('id', receipt.invoice_id).maybeSingle();
        invoice = inv;
      }
    } else {
      // Fallback: Check if id is a Delivery Challan ID
      const { data: challan } = await db
        .from('delivery_challans')
        .select(`
          id, challan_number, created_at, party_id,
          business_parties ( * ),
          tax_invoices ( * )
        `)
        .or(`id.eq.${id},challan_number.eq.${Number(id) || 0}`)
        .maybeSingle();

      if (challan) {
        party = challan.business_parties;
        const invList = Array.isArray(challan.tax_invoices) ? challan.tax_invoices : (challan.tax_invoices ? [challan.tax_invoices] : []);
        invoice = invList[0] || null;

        // Fetch returns from stock_ledger
        const { data: stockReturns } = await db
          .from('stock_ledger')
          .select('*')
          .eq('challan_id', challan.id)
          .in('transaction_type', ['RETURN_RESTOCKED', 'RETURN_DAMAGED']);

        const totalReturnAmt = (stockReturns || []).reduce((acc: number, item: any) => {
          const itemAmt = Number(item.total_amount) || (Number(item.quantity) * Number(item.price_per_unit) * (1 + (Number(item.gst_rate) || 0) / 100));
          return acc + itemAmt;
        }, 0);

        receipt = {
          receipt_no: `CN-${challan.challan_number}`,
          payment_date: (stockReturns && stockReturns[0]?.created_at) || challan.created_at,
          amount: totalReturnAmt,
          reference_no: `Return on Challan #${challan.challan_number}`,
          notes: `Sales Return Adjustment for Challan #${challan.challan_number}`,
        };
      }
    }

    if (!receipt) {
      return NextResponse.json({ error: 'Credit Note record not found' }, { status: 404 });
    }

    // 3. Fetch Company Settings
    const { data: companyRow } = await db
      .from('company_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    const company = companyRow || {
      company_name: 'GOALS ENTERPRISES',
      address: 'SHOP NO 07 SIKANDERPUR GURUGRAM\nHARYANA PIN CODE -122002',
      phone: '8851307560',
      email: 'goalsenterprisess@gmail.com',
      gstin: '06CLEPK4084K1ZV',
      state: '06-Haryana',
    };

    // 4. Logo Base64
    let logoBase64: string | undefined;
    try {
      const logoPath = path.join(process.cwd(), 'public', 'logo.png');
      if (fs.existsSync(logoPath)) {
        const logoBuffer = fs.readFileSync(logoPath);
        logoBase64 = `data:image/png;base64,${logoBuffer.toString('base64')}`;
      }
    } catch (e) {
      console.warn('Could not read logo for Credit Note PDF:', e);
    }

    // 5. Render PDF Buffer
    const buffer = await renderToBuffer(
      <CreditNoteDocument
        receipt={receipt}
        party={party || {}}
        company={company}
        invoice={invoice}
        logoBase64={logoBase64}
      />
    );

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="Credit_Note_${receipt.receipt_no}.pdf"`,
      },
    });
  } catch (err: any) {
    console.error('Error generating Credit Note PDF:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
