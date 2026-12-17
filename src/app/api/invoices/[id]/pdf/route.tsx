// ============================================================
// TAX INVOICE PDF GENERATION ROUTE: /api/invoices/[id]/pdf
// Generates Official Indian GST Tax Invoice using @react-pdf/renderer
// Server-side only
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import React from 'react';
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Image
} from '@react-pdf/renderer';
import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import { getFinanceClient } from '@/lib/supabase/server';

// ── Helper: Numbers to Words (Indian Numbering) ─────────────
function amountToWords(num: number): string {
  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const integerPart = Math.floor(Math.abs(Number(num) || 0));
  const decimalPart = Math.round((Math.abs(Number(num) || 0) - integerPart) * 100);

  if (integerPart === 0 && decimalPart === 0) return 'Zero Rupees Only';

  const strNum = integerPart.toString();
  let str = '';
  if (strNum.length > 9) {
    str = `Rupees ${integerPart}`;
  } else {
    const n = ('000000000' + strNum).slice(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
    if (n) {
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
      str = str.trim() ? `${str.trim()} Rupees` : '';
    }
  }

  if (decimalPart > 0) {
    const getTens = (val: number) => {
      if (val < 20) return a[val];
      return b[Math.floor(val / 10)] + (val % 10 !== 0 ? ' ' + a[val % 10] : '');
    };
    str += (str ? ' and ' : '') + `${getTens(decimalPart).trim()} Paisa`;
  }

  return `${str.trim()} only`;
}

// ── PDF Stylesheet ──────────────────────────────────────────
const S = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    fontSize: 8,
    color: '#000000',
    paddingVertical: 16,
    paddingHorizontal: 20,
    backgroundColor: '#ffffff',
  },
  docTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 6,
  },
  outerBox: {
    borderWidth: 1,
    borderColor: '#000000',
  },

  // Header Grid
  headerGrid: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  companyCol: {
    width: '50%',
    padding: 5,
    borderRightWidth: 1,
    borderRightColor: '#000000',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  logoImage: {
    width: 44,
    height: 44,
    objectFit: 'contain',
  },
  logoBox: {
    width: 44,
    height: 44,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: {
    color: '#dc2626',
    fontSize: 18,
    fontWeight: 'bold',
  },
  companyTextCol: {
    flex: 1,
  },
  companyName: {
    fontSize: 10.5,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  companyText: {
    fontSize: 7.5,
    color: '#000000',
    lineHeight: 1.3,
    marginBottom: 0.5,
  },
  metaCol: {
    width: '50%',
    flexDirection: 'column',
  },
  metaRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    minHeight: 18,
  },
  metaRowLast: {
    flexDirection: 'row',
    minHeight: 18,
  },
  metaCellLeft: {
    width: '50%',
    paddingHorizontal: 5,
    paddingVertical: 2.5,
    borderRightWidth: 1,
    borderRightColor: '#000000',
    justifyContent: 'center',
  },
  metaCellRight: {
    width: '50%',
    paddingHorizontal: 5,
    paddingVertical: 2.5,
    justifyContent: 'center',
  },
  metaCellFull: {
    width: '100%',
    paddingHorizontal: 5,
    paddingVertical: 3,
    justifyContent: 'center',
  },
  metaLabel: {
    fontSize: 7,
    color: '#333333',
  },
  metaVal: {
    fontSize: 8.5,
    fontWeight: 'bold',
    color: '#000000',
    marginTop: 0.5,
  },

  // Bill To & Ship To Section
  partiesSection: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  billToCol: {
    width: '50%',
    padding: 5,
    borderRightWidth: 1,
    borderRightColor: '#000000',
  },
  shipToCol: {
    width: '50%',
    padding: 5,
  },
  partyTitle: {
    fontSize: 8.5,
    fontWeight: 'bold',
    color: '#000000',
    marginBottom: 2,
  },
  partyName: {
    fontSize: 9.5,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  partyText: {
    fontSize: 7.5,
    color: '#000000',
    lineHeight: 1.3,
    marginBottom: 0.5,
  },

  // Table Grid Styles
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    minHeight: 18,
  },
  emptySpaceBox: {
    flexDirection: 'row',
    height: 50,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  totalRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    minHeight: 18,
  },

  // Column Cells (Vertical border stretches 100% height)
  colSr: { width: '4%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 3 },
  colDesc: { width: '31%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 3, paddingHorizontal: 4 },
  colHsn: { width: '11%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 3 },
  colQty: { width: '8%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 3, paddingRight: 4 },
  colUnit: { width: '7%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 3 },
  colRate: { width: '11%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 3, paddingRight: 4 },
  colGst: { width: '13%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 3, paddingRight: 4 },
  colAmt: { width: '15%', justifyContent: 'center', paddingVertical: 3, paddingRight: 4 },

  // Typography inside cells
  thText: { fontSize: 7.5, fontWeight: 'bold' },
  thTextCenter: { fontSize: 7.5, fontWeight: 'bold', textAlign: 'center' },
  thTextRight: { fontSize: 7.5, fontWeight: 'bold', textAlign: 'right' },

  cellCenter: { fontSize: 7.5, textAlign: 'center' },
  cellRight: { fontSize: 7.5, textAlign: 'right' },
  cellDescBold: { fontSize: 7.5, fontWeight: 'bold' },
  cellDescSub: { fontSize: 6, color: '#4b5563', marginTop: 1 },
  cellGstSub: { fontSize: 6, textAlign: 'right', marginTop: 0.5 },

  // Words & Amounts Grid
  summaryGrid: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  wordsCol: {
    width: '50%',
    borderRightWidth: 1,
    borderRightColor: '#000000',
    flexDirection: 'column',
  },
  wordsTopBox: {
    padding: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    flex: 1,
    justifyContent: 'center',
  },
  paymentModeBox: {
    padding: 5,
    justifyContent: 'center',
  },
  amountsCol: {
    width: '50%',
    flexDirection: 'column',
  },
  amountsTopBox: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  amountsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    fontSize: 8,
  },
  amountsRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    fontSize: 8,
  },

  // HSN Tax Table 2-Row Seamless Header
  hsnHeaderContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    height: 26,
  },
  hsnColHsnHeader: {
    width: '20%',
    borderRightWidth: 1,
    borderRightColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hsnColTaxableHeader: {
    width: '25%',
    borderRightWidth: 1,
    borderRightColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hsnColTaxHeaderGroup: {
    width: '30%',
    borderRightWidth: 1,
    borderRightColor: '#000000',
    flexDirection: 'column',
  },
  hsnTaxTopBox: {
    flex: 1,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hsnTaxSubRow: {
    flex: 1,
    flexDirection: 'row',
  },
  hsnTaxSubCellRate: {
    width: '50%',
    borderRightWidth: 1,
    borderRightColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hsnTaxSubCellAmt: {
    width: '50%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hsnColTotalTaxHeader: {
    width: '25%',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // HSN Data Rows
  hsnRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    minHeight: 16,
  },
  hsnCellHsn: {
    width: '20%',
    borderRightWidth: 1,
    borderRightColor: '#000000',
    justifyContent: 'center',
    paddingLeft: 5,
  },
  hsnCellTaxable: {
    width: '25%',
    borderRightWidth: 1,
    borderRightColor: '#000000',
    justifyContent: 'center',
    paddingRight: 5,
  },
  hsnCellRate: {
    width: '15%',
    borderRightWidth: 1,
    borderRightColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hsnCellTaxAmt: {
    width: '15%',
    borderRightWidth: 1,
    borderRightColor: '#000000',
    justifyContent: 'center',
    paddingRight: 5,
  },
  hsnCellTotalTax: {
    width: '25%',
    justifyContent: 'center',
    paddingRight: 5,
  },

  // Footer Section
  footerGrid: {
    flexDirection: 'row',
    minHeight: 80,
  },
  bankCol: {
    width: '35%',
    padding: 5,
    borderRightWidth: 1,
    borderRightColor: '#000000',
    alignSelf: 'stretch',
  },
  termsCol: {
    width: '37%',
    padding: 5,
    borderRightWidth: 1,
    borderRightColor: '#000000',
    alignSelf: 'stretch',
  },
  signCol: {
    width: '28%',
    padding: 5,
    paddingBottom: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    textAlign: 'center',
    alignSelf: 'stretch',
  },
  sectionTitle: {
    fontSize: 8,
    fontWeight: 'bold',
    marginBottom: 2.5,
  },
  bankLine: {
    fontSize: 7.5,
    color: '#000000',
    lineHeight: 1.35,
    marginBottom: 1,
  },
  termsText: {
    fontSize: 7,
    color: '#000000',
    lineHeight: 1.35,
  },
  termsLine: {
    fontSize: 7,
    color: '#000000',
    lineHeight: 1.3,
    marginBottom: 1.5,
  },
  signFor: {
    fontSize: 7.5,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  signAuth: {
    fontSize: 8,
    fontWeight: 'bold',
    textAlign: 'center',
  },
});

interface InvoicePdfProps {
  invoice: any;
  challan: any;
  party: any;
  company: any;
  items: any[];
  paidAmount: number;
  pendingAmount: number;
  terms?: string;
  logoBase64?: string;
  qrCodeBase64?: string;
  ewayBillNo?: string;
  ewayQrBase64?: string;
}

function TaxInvoicePdfDocument({
  invoice,
  challan,
  party,
  company,
  items,
  paidAmount,
  pendingAmount,
  terms,
  logoBase64,
  qrCodeBase64,
  ewayBillNo,
  ewayQrBase64,
}: InvoicePdfProps) {
  const dateStr = invoice.created_at
    ? new Date(invoice.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-')
    : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-');

  const totalQty = items.reduce((sum, item) => sum + (Number(item.quantity ?? item.qty) || 0), 0);
  const totalGst = items.reduce((sum, item) => {
    const qty = Number(item.quantity ?? item.qty) || 0;
    const rate = Number(item.rate) || 0;
    const taxPct = Number(item.tax_pct) || 18;
    const taxAmt = Number(item.tax_amount ?? item.tax_amt) || ((qty * rate * taxPct) / 100) || 0;
    return sum + taxAmt;
  }, 0);

  const grandTotal = Number(invoice.grand_total) || 0;
  const taxableTotal = Number(invoice.total_taxable_value) || (grandTotal - totalGst);
  const isInterState = invoice.is_inter_state ?? (challan.is_inter_state ?? (party.state ? !party.state.toLowerCase().includes('haryana') : false));
  const finalTerms = terms || challan.notes || company.terms_conditions || '';

  // Group HSN
  const hsnMap = new Map<string, { hsn: string; taxable: number; rate: number; taxAmt: number }>();
  if (items.length > 0) {
    items.forEach((item) => {
      const hsn = item.hsn_sac || '';
      const rate = Number(item.tax_pct) || 18;
      const qty = Number(item.quantity ?? item.qty) || 0;
      const itemRate = Number(item.rate) || 0;
      const taxable = Number(item.taxable_value) || (qty * itemRate);
      const taxAmt = Number(item.tax_amount ?? item.tax_amt) || ((taxable * rate) / 100);
      const key = `${hsn}_${rate}`;
      const existing = hsnMap.get(key) || { hsn, taxable: 0, rate, taxAmt: 0 };
      existing.taxable += taxable;
      existing.taxAmt += taxAmt;
      hsnMap.set(key, existing);
    });
  } else {
    hsnMap.set('default', { hsn: '', taxable: taxableTotal, rate: 18, taxAmt: totalGst });
  }
  const hsnList = Array.from(hsnMap.values());

  return (
    <Document title={`Tax_Invoice_${invoice.invoice_no}`} author="Goals Enterprises">
      <Page size="A4" style={S.page}>
        <Text style={S.docTitle}>Tax Invoice</Text>

        <View style={S.outerBox}>
          {/* Header Box */}
          <View style={S.headerGrid}>
            {/* Company Info */}
            <View style={S.companyCol}>
              {logoBase64 ? (
                <Image src={logoBase64} style={S.logoImage} />
              ) : (
                <View style={S.logoBox}>
                  <Text style={S.logoText}>GE</Text>
                </View>
              )}
              <View style={S.companyTextCol}>
                <Text style={S.companyName}>{company.company_name || 'GOALS ENTERPRISES'}</Text>
                <Text style={S.companyText}>{company.address || 'SHOP NO 07 SIKANDERPUR GURUGRAM\nHARYANA PIN CODE -122002'}</Text>
                <Text style={S.companyText}>Phone no.: {company.phone || '8851307560'}</Text>
                <Text style={S.companyText}>Email: {company.email || 'goalsenterprisess@gmail.com'}</Text>
                <Text style={S.companyText}>GSTIN: {company.gstin || '06CLEPK4084K1ZV'}</Text>
                <Text style={S.companyText}>State: {company.state || '06-Haryana'}</Text>
              </View>
            </View>

            {/* Meta 4-Row Grid */}
            <View style={S.metaCol}>
              {/* Row 1 */}
              <View style={S.metaRow}>
                <View style={S.metaCellLeft}>
                  <Text style={S.metaLabel}>Invoice No.</Text>
                  <Text style={S.metaVal}>{invoice.invoice_no}</Text>
                </View>
                <View style={S.metaCellRight}>
                  <Text style={S.metaLabel}>Date</Text>
                  <Text style={S.metaVal}>{dateStr}</Text>
                </View>
              </View>

              {/* Row 2 */}
              <View style={S.metaRow}>
                <View style={S.metaCellLeft}>
                  <Text style={S.metaLabel}>Place of Supply</Text>
                  <Text style={S.metaVal}>{party.state || challan.delivery_location || '06-Haryana'}</Text>
                </View>
                <View style={S.metaCellRight}>
                  <Text style={S.metaLabel}>Transport Name</Text>
                  <Text style={S.metaVal}>{challan.transport_name || ''}</Text>
                </View>
              </View>

              {/* Row 3: E-Way Bill No + QR & Vehicle Number */}
              {ewayBillNo ? (
                <View style={S.metaRow}>
                  <View style={[S.metaCellLeft, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 1.5 }]}>
                    <View style={{ flex: 1, paddingRight: 3 }}>
                      <Text style={S.metaLabel}>E-Way Bill No.</Text>
                      <Text style={[S.metaVal, { fontSize: 7.5, letterSpacing: 0.3, marginTop: 0.5 }]}>{ewayBillNo}</Text>
                    </View>
                    {ewayQrBase64 ? (
                      <Image src={ewayQrBase64} style={{ width: 32, height: 32, objectFit: 'contain' }} />
                    ) : null}
                  </View>
                  <View style={S.metaCellRight}>
                    <Text style={S.metaLabel}>Vehicle Number</Text>
                    <Text style={S.metaVal}>{challan.vehicle_no || invoice.vehicle_no || ''}</Text>
                  </View>
                </View>
              ) : (
                <View style={S.metaRow}>
                  <View style={S.metaCellLeft}>
                    <Text style={S.metaLabel}>Vehicle Number</Text>
                    <Text style={S.metaVal}>{challan.vehicle_no || invoice.vehicle_no || ''}</Text>
                  </View>
                  <View style={S.metaCellRight}>
                    <Text style={S.metaLabel}>Delivery Date</Text>
                    <Text style={S.metaVal}>{dateStr}</Text>
                  </View>
                </View>
              )}

              {/* Row 4: Full Width Delivery location */}
              <View style={S.metaRowLast}>
                <View style={S.metaCellFull}>
                  <Text style={S.metaLabel}>Delivery location</Text>
                  <Text style={[S.metaVal, { fontSize: 7.5, marginTop: 0.5, lineHeight: 1.25 }]}>
                    {challan.delivery_location || challan.ship_to_address || ''}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Bill To & Ship To Section */}
          <View style={S.partiesSection}>
            {/* Bill To */}
            <View style={S.billToCol}>
              <Text style={S.partyTitle}>Bill To</Text>
              <Text style={S.partyName}>{party.party_name || 'Customer'}</Text>
              {party.phone ? <Text style={S.partyText}>Contact No.: {party.phone}</Text> : null}
              {party.gstin ? <Text style={S.partyText}>GSTIN Number: {party.gstin}</Text> : null}
              <Text style={S.partyText}>State: {party.state || '06-Haryana'}</Text>
            </View>

            {/* Ship To */}
            <View style={S.shipToCol}>
              <Text style={S.partyTitle}>Ship To</Text>
              <Text style={S.partyText}>Name - {challan.ship_to_name || party.party_name || 'Customer'}</Text>
              {(challan.ship_to_mobile || party.phone) ? (
                <Text style={S.partyText}>Mob - {challan.ship_to_mobile || party.phone}</Text>
              ) : null}
              {(challan.ship_to_address || party.address) ? (
                <Text style={S.partyText}>Add - {challan.ship_to_address || party.address}</Text>
              ) : null}
            </View>
          </View>

          {/* Goods Table Header */}
          <View style={S.tableHeader}>
            <View style={S.colSr}><Text style={S.thTextCenter}>#</Text></View>
            <View style={S.colDesc}><Text style={S.thText}>Description of Goods</Text></View>
            <View style={S.colHsn}><Text style={S.thTextCenter}>HSN/ SAC</Text></View>
            <View style={S.colQty}><Text style={S.thTextRight}>Quantity</Text></View>
            <View style={S.colUnit}><Text style={S.thTextCenter}>Unit</Text></View>
            <View style={S.colRate}><Text style={S.thTextRight}>Price/ unit</Text></View>
            <View style={S.colGst}><Text style={S.thTextRight}>GST</Text></View>
            <View style={S.colAmt}><Text style={S.thTextRight}>Amount</Text></View>
          </View>

          {/* Goods Items */}
          {items.map((item, idx) => {
            const qty = Number(item.quantity ?? item.qty) || 0;
            const rate = Number(item.rate) || 0;
            const taxPct = Number(item.tax_pct) || 18;
            const taxable = Number(item.taxable_value) || (qty * rate);
            const taxAmt = Number(item.tax_amount ?? item.tax_amt) || ((taxable * taxPct) / 100);
            const amount = Number(item.total_amount ?? item.total) || (taxable + taxAmt);

            return (
              <View key={idx} style={S.tableRow}>
                <View style={S.colSr}><Text style={S.cellCenter}>{idx + 1}</Text></View>
                <View style={S.colDesc}>
                  <Text style={S.cellDescBold}>{item.item_name ?? item.name}</Text>
                  {item.shade_code ? <Text style={S.cellDescSub}>({item.shade_code})</Text> : null}
                </View>
                <View style={S.colHsn}><Text style={S.cellCenter}>{item.hsn_sac || ''}</Text></View>
                <View style={S.colQty}><Text style={S.cellRight}>{qty}</Text></View>
                <View style={S.colUnit}><Text style={S.cellCenter}>{item.unit || 'pcs'}</Text></View>
                <View style={S.colRate}><Text style={S.cellRight}>Rs. {rate.toFixed(2)}</Text></View>
                <View style={S.colGst}>
                  <Text style={S.cellRight}>Rs. {taxAmt.toFixed(2)}</Text>
                  <Text style={S.cellGstSub}>({taxPct.toFixed(1)}%)</Text>
                </View>
                <View style={S.colAmt}><Text style={S.cellRight}>Rs. {amount.toFixed(2)}</Text></View>
              </View>
            );
          })}

          {/* Continuous Blank Space with Vertical Lines (No Horizontal Stripes) */}
          <View style={S.emptySpaceBox}>
            <View style={S.colSr}><Text> </Text></View>
            <View style={S.colDesc}><Text> </Text></View>
            <View style={S.colHsn}><Text> </Text></View>
            <View style={S.colQty}><Text> </Text></View>
            <View style={S.colUnit}><Text> </Text></View>
            <View style={S.colRate}><Text> </Text></View>
            <View style={S.colGst}><Text> </Text></View>
            <View style={S.colAmt}><Text> </Text></View>
          </View>

          {/* Table Totals Row */}
          <View style={S.totalRow}>
            <View style={S.colSr}><Text> </Text></View>
            <View style={S.colDesc}><Text style={S.thText}>Total</Text></View>
            <View style={S.colHsn}><Text> </Text></View>
            <View style={S.colQty}><Text style={S.thTextRight}>{totalQty}</Text></View>
            <View style={S.colUnit}><Text> </Text></View>
            <View style={S.colRate}><Text> </Text></View>
            <View style={S.colGst}><Text style={S.thTextRight}>Rs. {totalGst.toFixed(2)}</Text></View>
            <View style={S.colAmt}><Text style={S.thTextRight}>Rs. {grandTotal.toFixed(2)}</Text></View>
          </View>

          {/* Words, Payment Mode & Amounts Grid */}
          <View style={S.summaryGrid}>
            {/* Left: Words & Payment Mode */}
            <View style={S.wordsCol}>
              <View style={S.wordsTopBox}>
                <Text style={{ fontSize: 7, color: '#333333' }}>Invoice Amount In Words</Text>
                <Text style={{ fontSize: 8, fontWeight: 'bold', marginTop: 2, textTransform: 'capitalize', lineHeight: 1.3 }}>
                  {amountToWords(grandTotal)}
                </Text>
              </View>
              <View style={S.paymentModeBox}>
                <Text style={{ fontSize: 7, color: '#333333' }}>Payment Mode</Text>
                <Text style={{ fontSize: 8.5, fontWeight: 'bold', color: '#000000', marginTop: 1 }}>
                  {challan.payment_mode || 'Credit'}
                </Text>
              </View>
            </View>

            {/* Right: Amounts (Sub Total, Total, Received, Balance) */}
            <View style={S.amountsCol}>
              <View style={S.amountsTopBox}>
                <Text style={{ fontWeight: 'bold', fontSize: 7.5, color: '#000000' }}>Amounts</Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
                  <Text style={{ fontSize: 7.5 }}>Sub Total</Text>
                  <Text style={{ fontSize: 7.5 }}>Rs. {taxableTotal.toFixed(2)}</Text>
                </View>
              </View>
              <View style={S.amountsRow}>
                <Text style={{ fontWeight: 'bold', fontSize: 8 }}>Total</Text>
                <Text style={{ fontWeight: 'bold', fontSize: 8 }}>Rs. {grandTotal.toFixed(2)}</Text>
              </View>
              <View style={S.amountsRow}>
                <Text style={{ fontSize: 7.5 }}>Received</Text>
                <Text style={{ fontSize: 7.5 }}>Rs. {paidAmount.toFixed(2)}</Text>
              </View>
              <View style={S.amountsRowLast}>
                <Text style={{ fontWeight: 'bold', fontSize: 8 }}>Balance</Text>
                <Text style={{ fontWeight: 'bold', fontSize: 8 }}>Rs. {pendingAmount.toFixed(2)}</Text>
              </View>
            </View>
          </View>

          {/* HSN / SAC Tax Summary (Unified 2-Row Header - Seamless Vertical Lines) */}
          <View style={S.hsnHeaderContainer}>
            <View style={S.hsnColHsnHeader}>
              <Text style={S.thText}>HSN/ SAC</Text>
            </View>
            <View style={S.hsnColTaxableHeader}>
              <Text style={S.thText}>Taxable amount</Text>
            </View>
            <View style={S.hsnColTaxHeaderGroup}>
              <View style={S.hsnTaxTopBox}>
                <Text style={S.thText}>{isInterState ? 'IGST' : 'CGST + SGST'}</Text>
              </View>
              <View style={S.hsnTaxSubRow}>
                <View style={S.hsnTaxSubCellRate}>
                  <Text style={S.thText}>Rate</Text>
                </View>
                <View style={S.hsnTaxSubCellAmt}>
                  <Text style={S.thText}>Amount</Text>
                </View>
              </View>
            </View>
            <View style={S.hsnColTotalTaxHeader}>
              <Text style={S.thText}>Total Tax Amount</Text>
            </View>
          </View>

          {/* HSN Rows */}
          {hsnList.map((h, i) => (
            <View key={i} style={S.hsnRow}>
              <View style={S.hsnCellHsn}>
                <Text style={{ fontSize: 7.5 }}>{h.hsn || '-'}</Text>
              </View>
              <View style={S.hsnCellTaxable}>
                <Text style={{ fontSize: 7.5, textAlign: 'right' }}>Rs. {h.taxable.toFixed(2)}</Text>
              </View>
              <View style={S.hsnCellRate}>
                <Text style={{ fontSize: 7.5 }}>{h.rate.toFixed(1)}%</Text>
              </View>
              <View style={S.hsnCellTaxAmt}>
                <Text style={{ fontSize: 7.5, textAlign: 'right' }}>Rs. {h.taxAmt.toFixed(2)}</Text>
              </View>
              <View style={S.hsnCellTotalTax}>
                <Text style={{ fontSize: 7.5, textAlign: 'right' }}>Rs. {h.taxAmt.toFixed(2)}</Text>
              </View>
            </View>
          ))}

          {/* HSN Total Row */}
          <View style={S.hsnRow}>
            <View style={S.hsnCellHsn}>
              <Text style={[S.thText, { textAlign: 'center' }]}>Total</Text>
            </View>
            <View style={S.hsnCellTaxable}>
              <Text style={[S.thTextRight]}>Rs. {taxableTotal.toFixed(2)}</Text>
            </View>
            <View style={S.hsnCellRate}>
              <Text> </Text>
            </View>
            <View style={S.hsnCellTaxAmt}>
              <Text style={S.thTextRight}>Rs. {totalGst.toFixed(2)}</Text>
            </View>
            <View style={S.hsnCellTotalTax}>
              <Text style={S.thTextRight}>Rs. {totalGst.toFixed(2)}</Text>
            </View>
          </View>

          {/* Footer Box */}
          <View style={S.footerGrid}>
            {/* Bank Details */}
            <View style={S.bankCol}>
              <Text style={S.sectionTitle}>Bank Details</Text>
              {(() => {
                const hasBank = Boolean(
                  (company.bank_name && company.bank_name.trim()) ||
                  (company.account_no && company.account_no.trim()) ||
                  (company.ifsc_code && company.ifsc_code.trim()) ||
                  (company.account_holder && company.account_holder.trim())
                );
                const hasUpi = Boolean(company.upi_id && company.upi_id.trim());

                if (hasBank) {
                  return (
                    <View style={{ flexDirection: 'row', gap: 5, marginTop: 1 }}>
                      {qrCodeBase64 ? (
                        <View style={{ alignItems: 'center' }}>
                          <Image src={qrCodeBase64} style={{ width: 44, height: 44 }} />
                          <Text style={{ fontSize: 4.5, fontWeight: 'bold', color: '#047857', marginTop: 1 }}>
                            Scan to Pay Rs. {grandTotal.toFixed(2)}
                          </Text>
                        </View>
                      ) : null}
                      <View style={{ flex: 1, justifyContent: 'center' }}>
                        {company.bank_name ? (
                          <Text style={S.bankLine}>
                            <Text style={{ fontWeight: 'bold' }}>Name: </Text>
                            {company.bank_name}
                          </Text>
                        ) : null}
                        {company.account_no ? (
                          <Text style={S.bankLine}>
                            <Text style={{ fontWeight: 'bold' }}>Account No.: </Text>
                            {company.account_no}
                          </Text>
                        ) : null}
                        {company.ifsc_code ? (
                          <Text style={S.bankLine}>
                            <Text style={{ fontWeight: 'bold' }}>IFSC code: </Text>
                            {company.ifsc_code}
                          </Text>
                        ) : null}
                        {company.account_holder ? (
                          <Text style={S.bankLine}>
                            <Text style={{ fontWeight: 'bold' }}>A/C Holder: </Text>
                            {company.account_holder}
                          </Text>
                        ) : null}
                        {hasUpi ? (
                          <Text style={S.bankLine}>
                            <Text style={{ fontWeight: 'bold' }}>UPI ID: </Text>
                            {company.upi_id}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  );
                }

                if (hasUpi) {
                  return (
                    <View style={{ flexDirection: 'row', gap: 5, marginTop: 1 }}>
                      {qrCodeBase64 ? (
                        <View style={{ alignItems: 'center' }}>
                          <Image src={qrCodeBase64} style={{ width: 44, height: 44 }} />
                          <Text style={{ fontSize: 4.5, fontWeight: 'bold', color: '#047857', marginTop: 1 }}>
                            Scan to Pay Rs. {grandTotal.toFixed(2)}
                          </Text>
                        </View>
                      ) : null}
                      <View style={{ flex: 1, justifyContent: 'center' }}>
                        <Text style={{ fontSize: 5.5, fontWeight: 'bold', color: '#1e293b' }}>
                          UPI Payment Accepted
                        </Text>
                        <Text style={[S.bankLine, { marginTop: 1.5 }]}>
                          <Text style={{ fontWeight: 'bold' }}>UPI ID: </Text>
                          {company.upi_id}
                        </Text>
                        <Text style={{ fontSize: 4.5, color: '#64748b', marginTop: 1 }}>
                          Scan QR or transfer directly to the UPI ID above.
                        </Text>
                      </View>
                    </View>
                  );
                }

                return (
                  <Text style={{ fontSize: 5, color: '#64748b', fontStyle: 'italic', marginTop: 3, lineHeight: 1.3 }}>
                    Payment terms as mutually agreed. Please contact billing entity for bank transfer or settlement details.
                  </Text>
                );
              })()}
            </View>

            {/* Terms and Conditions */}
            <View style={S.termsCol}>
              <Text style={S.sectionTitle}>Terms and conditions</Text>
              {finalTerms ? (
                <Text style={S.termsText}>{finalTerms}</Text>
              ) : (
                <View style={{ marginTop: 1 }}>
                  <Text style={S.termsLine}>1) 100% Advance On Confirmation of order.</Text>
                  <Text style={S.termsLine}>2) Goods Once Sold Will Not Be Taken Back</Text>
                  <Text style={S.termsLine}>3) Cartage , As Per Actual Bill Charges Extra.</Text>
                  <Text style={S.termsLine}>4) Final billing Will be done on the boxes/sheets/panel.</Text>
                </View>
              )}
            </View>

            {/* Signatory */}
            <View style={S.signCol}>
              <Text style={S.signFor}>For: {company.company_name || 'GOALS ENTERPRISES'}</Text>
              <Text style={S.signAuth}>Authorized Signatory</Text>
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

    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    const isNum = /^\d+$/.test(id);

    let invoice: any = null;
    let challan: any = null;

    if (isUUID) {
      // 1. Try finding in tax_invoices by id or challan_id
      const { data: inv } = await db
        .from('tax_invoices')
        .select('*')
        .or(`id.eq.${id},challan_id.eq.${id}`)
        .maybeSingle();

      if (inv) {
        invoice = inv;
        const { data: ch } = await db
          .from('delivery_challans')
          .select('*')
          .eq('id', inv.challan_id)
          .maybeSingle();
        challan = ch;
      } else {
        // Maybe id is delivery_challan UUID directly
        const { data: ch } = await db
          .from('delivery_challans')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (ch) {
          challan = ch;
          const { data: invByCh } = await db
            .from('tax_invoices')
            .select('*')
            .eq('challan_id', ch.id)
            .maybeSingle();
          invoice = invByCh;
        }
      }
    } else if (isNum) {
      // Number like 18
      const numVal = Number(id);
      const { data: ch } = await db
        .from('delivery_challans')
        .select('*')
        .eq('challan_number', numVal)
        .maybeSingle();

      if (ch) {
        challan = ch;
        const { data: invByCh } = await db
          .from('tax_invoices')
          .select('*')
          .eq('challan_id', ch.id)
          .maybeSingle();
        invoice = invByCh;
      }

      if (!invoice) {
        const { data: invByNo } = await db
          .from('tax_invoices')
          .select('*')
          .or(`invoice_no.eq.${id},invoice_no.ilike.%${id}%`)
          .maybeSingle();

        if (invByNo) {
          invoice = invByNo;
          if (!challan) {
            const { data: ch } = await db
              .from('delivery_challans')
              .select('*')
              .eq('id', invByNo.challan_id)
              .maybeSingle();
            challan = ch;
          }
        }
      }
    } else {
      // String like INV-2526-0018
      const { data: invByNo } = await db
        .from('tax_invoices')
        .select('*')
        .or(`invoice_no.eq.${id},invoice_no.ilike.%${id}%`)
        .maybeSingle();

      if (invByNo) {
        invoice = invByNo;
        const { data: ch } = await db
          .from('delivery_challans')
          .select('*')
          .eq('id', invByNo.challan_id)
          .maybeSingle();
        challan = ch;
      }
    }

    if (!challan && !invoice) {
      return NextResponse.json({ error: 'Tax Invoice or linked Delivery Challan not found' }, { status: 404 });
    }

    // Default challan if not found
    if (!challan) {
      challan = {
        id: invoice.challan_id,
        challan_number: invoice.invoice_no,
        created_at: invoice.created_at,
        is_inter_state: invoice.is_inter_state,
      };
    }

    // Fetch line items from stock_ledger
    const challanId = challan.id || invoice.challan_id;
    const { data: ledgerItems } = await db
      .from('stock_ledger')
      .select('*')
      .eq('challan_id', challanId)
      .eq('transaction_type', 'OUTWARD');

    const items = ledgerItems || [];

    // Synthesize invoice if only challan exists
    if (!invoice) {
      const calcTaxable = items.reduce((sum: number, i: any) => sum + (Number(i.taxable_value) || (Number(i.quantity ?? i.qty) * Number(i.rate))), 0);
      const calcTax = items.reduce((sum: number, i: any) => sum + (Number(i.tax_amount ?? i.tax_amt) || ((Number(i.quantity ?? i.qty) * Number(i.rate) * Number(i.tax_pct || 18)) / 100)), 0);
      invoice = {
        id: challan.id,
        challan_id: challan.id,
        invoice_no: `INV-${challan.challan_number}`,
        invoice_date: challan.created_at,
        total_taxable_value: calcTaxable,
        total_tax_amount: calcTax,
        grand_total: calcTaxable + calcTax,
        created_at: challan.created_at,
        is_inter_state: challan.is_inter_state,
      };
    } else if (!invoice.grand_total || Number(invoice.grand_total) === 0) {
      const calcTaxable = items.reduce((sum: number, i: any) => sum + (Number(i.taxable_value) || (Number(i.quantity ?? i.qty) * Number(i.rate))), 0);
      const calcTax = items.reduce((sum: number, i: any) => sum + (Number(i.tax_amount ?? i.tax_amt) || ((Number(i.quantity ?? i.qty) * Number(i.rate) * Number(i.tax_pct || 18)) / 100)), 0);
      invoice.total_taxable_value = calcTaxable;
      invoice.total_tax_amount = calcTax;
      invoice.grand_total = calcTaxable + calcTax;
    }

    // Fetch Party Details
    let partyData = {
      party_name: challan.ship_to_name || 'Customer',
      phone: challan.ship_to_mobile || '',
      address: challan.ship_to_address || '',
      gstin: '',
      state: '06-Haryana'
    };

    if (challan.party_id) {
      const { data: party } = await db
        .from('business_parties')
        .select('*')
        .eq('id', challan.party_id)
        .maybeSingle();

      if (party) {
        partyData = {
          party_name: party.party_name,
          phone: party.phone || challan.ship_to_mobile || '',
          address: party.address || challan.ship_to_address || '',
          gstin: party.gstin || '',
          state: party.state || '06-Haryana'
        };
      }
    }

    // Fetch linked payments (receipts)
    let paidAmount = 0;
    if (invoice.id) {
      const { data: receipts } = await db
        .from('payment_receipts')
        .select('amount')
        .eq('invoice_id', invoice.id);
      paidAmount = (receipts || []).reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    }
    const grandTotal = Number(invoice.grand_total) || 0;
    const pendingAmount = Math.max(0, grandTotal - paidAmount);

    // 1. Determine company_id from the database record FIRST (Source of Truth)
    let companyId: number | undefined;
    if ((invoice as any).company_id) {
      companyId = Number((invoice as any).company_id);
    } else if (challan && (challan as any).company_id) {
      companyId = Number((challan as any).company_id);
    }

    // 2. If not saved in database record, fallback to URL searchParams
    if (!companyId) {
      const compIdStr = _request.nextUrl.searchParams.get('companyId');
      if (compIdStr && !isNaN(Number(compIdStr))) {
        companyId = Number(compIdStr);
      }
    }

    // Fetch company settings
    let companySettings: any = null;
    if (companyId) {
      const { data } = await db.from('company_settings').select('*').eq('id', companyId).maybeSingle();
      companySettings = data;
    }

    // Only if company settings not found by id, query active company
    if (!companySettings) {
      const { data: activeRows } = await db
        .from('company_settings')
        .select('*')
        .eq('is_active', true)
        .order('id', { ascending: false })
        .limit(1);
      if (activeRows && activeRows.length > 0) {
        companySettings = activeRows[0];
      }
    }

    // If still null, fallback to first company row
    if (!companySettings) {
      const { data: fallbackRow } = await db.from('company_settings').select('*').order('id', { ascending: true }).limit(1).maybeSingle();
      companySettings = fallbackRow;
    }

    const companyData = companySettings || {
      company_name: 'GOALS ENTERPRISES',
      address: 'SHOP NO 07 SIKANDERPUR GURUGRAM\nHARYANA PIN CODE -122002',
      phone: '8851307560',
      email: 'goalsenterprisess@gmail.com',
      gstin: '06CLEPK4084K1ZV',
      state: '06-Haryana',
      logo_url: '/logo.png',
      bank_name: '',
      account_no: '',
      ifsc_code: '',
      account_holder: '',
      upi_id: '',
    };

    // Read Logo image as Base64
    let logoBase64: string | undefined;
    if (companyData.logo_url && (companyData.logo_url.startsWith('data:') || companyData.logo_url.startsWith('http'))) {
      logoBase64 = companyData.logo_url;
    } else {
      try {
        const logoPath = path.join(process.cwd(), 'public', 'logo.png');
        if (fs.existsSync(logoPath)) {
          const fileBuffer = fs.readFileSync(logoPath);
          logoBase64 = `data:image/png;base64,${fileBuffer.toString('base64')}`;
        }
      } catch (e) {
        console.warn('Could not read logo.png:', e);
      }
    }

    // Dynamic UPI QR Code Base64 (Only if upi_id is explicitly present!)
    const upiId = (companyData.upi_id || '').trim();
    const companyName = companyData.company_name || 'Enterprise';
    let qrCodeBase64: string | undefined;
    try {
      if (grandTotal > 0 && upiId) {
        const upiString = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(companyName)}&am=${grandTotal.toFixed(2)}&cu=INR&tn=Invoice%20${invoice.invoice_no}`;
        qrCodeBase64 = await QRCode.toDataURL(upiString, {
          margin: 1,
          width: 120,
          color: {
            dark: '#000000',
            light: '#ffffff',
          },
        });
      }
    } catch (e) {
      console.warn('Could not generate UPI QR Code:', e);
    }

    // Dynamic E-Way Bill QR Code Base64
    const finalEwayNo = invoice.eway_bill_no || challan.eway_bill_no || challan.eway_bill_number || '';
    let ewayQrBase64: string | undefined;
    if (finalEwayNo) {
      try {
        const vehicleStr = challan.vehicle_no || invoice.vehicle_no || '-';
        const ewayPayload = `E-WAY BILL VERIFICATION\nE-Way No: ${finalEwayNo}\nInvoice: ${invoice.invoice_no}\nVehicle: ${vehicleStr}\nSupplier: ${companyData.company_name} (GSTIN: ${companyData.gstin})\nPortal: https://ewaybillgst.gov.in`;

        ewayQrBase64 = await QRCode.toDataURL(ewayPayload, {
          margin: 1,
          width: 140,
          color: { dark: '#000000', light: '#ffffff' }
        });
      } catch (e) {
        console.warn('Could not generate E-Way QR Code:', e);
      }
    }

    // Render PDF Buffer
    const pdfBuffer = await renderToBuffer(
      <TaxInvoicePdfDocument
        invoice={invoice}
        challan={challan}
        party={partyData}
        company={companyData}
        items={items}
        paidAmount={paidAmount}
        pendingAmount={pendingAmount}
        terms={challan.notes || companyData.terms_conditions}
        logoBase64={logoBase64}
        qrCodeBase64={qrCodeBase64}
        ewayBillNo={finalEwayNo}
        ewayQrBase64={ewayQrBase64}
      />
    );

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="Tax_Invoice_${invoice.invoice_no}.pdf"`,
      },
    });
  } catch (err: any) {
    console.error('Invoice PDF Generation Failed:', err);
    return NextResponse.json(
      { error: err.message || 'Internal server error while generating invoice PDF' },
      { status: 500 }
    );
  }
}
