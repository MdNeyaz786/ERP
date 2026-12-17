// ============================================================
// ESTIMATE / QUOTATION PDF GENERATION ROUTE: /api/estimates/[id]/pdf
// Generates Official Estimate PDF using @react-pdf/renderer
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
  Image,
  Font
} from '@react-pdf/renderer';
import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import { getFinanceClient } from '@/lib/supabase/server';
import { parseVisibilityFromSearchParams, type CompanyVisibilityConfig, DEFAULT_COMPANY_VISIBILITY } from '@/types/companyVisibility';
import { formatIndianCurrency } from '@/lib/utils/currency';

// Register Roboto font to support the Rupee (₹) symbol properly
Font.register({
  family: 'Roboto',
  fonts: [
    { src: 'https://fonts.gstatic.com/s/roboto/v30/KFOmCnqEu92Fr1Me5Q.ttf', fontWeight: 400 },
    { src: 'https://fonts.gstatic.com/s/roboto/v30/KFOlCnqEu92Fr1MmWUlvAw.ttf', fontWeight: 700 }
  ]
});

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
    fontFamily: 'Roboto',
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
  metaTopGrid: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    minHeight: 22,
  },
  metaTopBox: {
    width: '50%',
    paddingHorizontal: 5,
    paddingVertical: 3,
    justifyContent: 'center',
  },
  metaTopBoxRight: {
    width: '50%',
    paddingHorizontal: 5,
    paddingVertical: 3,
    borderLeftWidth: 1,
    borderLeftColor: '#000000',
    justifyContent: 'center',
  },
  metaBottomBox: {
    paddingHorizontal: 5,
    paddingVertical: 3,
    minHeight: 22,
    justifyContent: 'center',
  },
  metaLabel: {
    fontSize: 7,
    color: '#333333',
  },
  metaVal: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#000000',
    marginTop: 1.5,
  },
  buyerBox: {
    padding: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  buyerTitle: {
    fontSize: 7,
    color: '#333333',
  },
  buyerName: {
    fontSize: 9.5,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    marginTop: 2,
    marginBottom: 2,
  },
  buyerText: {
    fontSize: 7.5,
    color: '#000000',
    lineHeight: 1.3,
    marginBottom: 0.5,
  },

  // ── Table Seamless Grid Styles ────────────────────────────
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
    height: 60, // Exactly 3 items height of continuous blank space
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  totalRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    minHeight: 18,
  },

  // Column Cells (Each cell handles borderRight stretching 100% height)
  colSr: { width: '4%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 4 },
  colDesc: { width: '40%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 4, paddingHorizontal: 4 },
  colQty: { width: '10%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 4, paddingRight: 4 },
  colUnit: { width: '8%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 4 },
  colRate: { width: '11%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 4, paddingRight: 4 },
  colGst: { width: '12%', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#000000', paddingVertical: 4, paddingRight: 4 },
  colAmt: { width: '15%', justifyContent: 'center', paddingVertical: 4, paddingRight: 4 },

  // Typography inside cells
  thText: { fontSize: 8.5, fontWeight: 'bold' },
  thTextCenter: { fontSize: 8.5, fontWeight: 'bold', textAlign: 'center' },
  thTextRight: { fontSize: 8.5, fontWeight: 'bold', textAlign: 'right' },

  cellCenter: { fontSize: 8.5, textAlign: 'center' },
  cellRight: { fontSize: 8.5, textAlign: 'right' },
  cellDescBold: { fontSize: 8.5, fontWeight: 'bold' },
  cellDescSub: { fontSize: 6.5, color: '#4b5563', marginTop: 1 },
  cellGstSub: { fontSize: 6.5, textAlign: 'right', marginTop: 0.5 },

  // Words & Amount
  summaryGrid: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  wordsCol: {
    width: '50%',
    padding: 6,
    borderRightWidth: 1,
    borderRightColor: '#000000',
    justifyContent: 'center',
  },
  amountsCol: {
    width: '50%',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  amountsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  amountsTotalBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 3.5,
    alignItems: 'center',
  },

  // ── HSN Tax Table Seamless 2-Row Header ───────────────────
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

  // HSN Data and Total Rows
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

  // Footer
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
  bankLabel: {
    fontSize: 7.5,
    fontWeight: 'bold',
    color: '#000000',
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

function EstimatePdfDocument({
  estimate,
  party,
  company,
  terms,
  logoBase64,
  qrCodeBase64,
  visibility,
}: {
  estimate: any;
  party: any;
  company: any;
  terms?: string;
  logoBase64?: string;
  qrCodeBase64?: string;
  visibility?: CompanyVisibilityConfig;
}) {
  const vis = visibility || {
    showLogo: true,
    showCompanyName: true,
    showAddress: true,
    showPhone: true,
    showEmail: true,
    showGstin: true,
    showBankDetails: true,
    showSignatory: true,
  };
  const items: any[] = estimate.items || [];
  const dateStr = estimate.created_at
    ? new Date(estimate.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-')
    : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-');

  const totalQty = items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  const totalGst = items.reduce((sum, item) => {
    const taxAmt = Number(item.tax_amt) || ((Number(item.qty) * Number(item.rate) * Number(item.tax_pct)) / 100) || 0;
    return sum + taxAmt;
  }, 0);

  const grandTotal = Number(estimate.grand_total) || 0;
  const taxableTotal = Number(estimate.total_taxable_value) || (grandTotal - totalGst);
  const isInterState = estimate.is_inter_state ?? (party.state ? !party.state.toLowerCase().includes('haryana') : false);

  // Group HSN for Tax summary table (Always populate even if HSN is blank)
  const hsnMap = new Map<string, { hsn: string; taxable: number; rate: number; taxAmt: number }>();
  if (items.length > 0) {
    items.forEach((item) => {
      const hsn = item.hsn_sac || '';
      const rate = Number(item.tax_pct) || 18;
      const taxable = Number(item.taxable_value) || (Number(item.qty) * Number(item.rate));
      const taxAmt = Number(item.tax_amt) || ((taxable * rate) / 100);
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
    <Document title={`Estimate_${estimate.estimate_no}`} author="Goals Enterprises">
      <Page size="A4" style={S.page}>
        <Text style={S.docTitle}>Estimate</Text>

        <View style={S.outerBox}>
          {/* Header Box */}
          <View style={S.headerGrid}>
            {/* Company Info */}
            <View style={S.companyCol}>
              {vis.showLogo ? (
                logoBase64 ? (
                  <Image src={logoBase64} style={S.logoImage} />
                ) : (
                  <View style={S.logoBox}>
                    <Text style={S.logoText}>GE</Text>
                  </View>
                )
              ) : null}
              <View style={S.companyTextCol}>
                {vis.showCompanyName ? (
                  <Text style={S.companyName}>{company.company_name || 'GOALS ENTERPRISES'}</Text>
                ) : null}
                {vis.showAddress ? (
                  <Text style={S.companyText}>{company.address || 'SHOP NO 07 SIKANDERPUR GURUGRAM\nHARYANA PIN CODE -122002'}</Text>
                ) : null}
                {vis.showPhone ? (
                  <Text style={S.companyText}>Phone no.: {company.phone || '8851307560'}</Text>
                ) : null}
                {vis.showEmail ? (
                  <Text style={S.companyText}>Email: {company.email || 'goalsenterprisess@gmail.com'}</Text>
                ) : null}
                {vis.showGstin ? (
                  <>
                    <Text style={S.companyText}>GSTIN: {company.gstin || '06CLEPK4084K1ZV'}</Text>
                    <Text style={S.companyText}>State: {company.state || '06-Haryana'}</Text>
                  </>
                ) : null}
              </View>
            </View>

            {/* Meta Info */}
            <View style={S.metaCol}>
              <View style={S.metaTopGrid}>
                <View style={S.metaTopBox}>
                  <Text style={S.metaLabel}>Estimate No.</Text>
                  <Text style={S.metaVal}>{estimate.estimate_no}</Text>
                </View>
                <View style={S.metaTopBoxRight}>
                  <Text style={S.metaLabel}>Date</Text>
                  <Text style={S.metaVal}>{dateStr}</Text>
                </View>
              </View>
              <View style={S.metaBottomBox}>
                <Text style={S.metaLabel}>Place of Supply</Text>
                <Text style={S.metaVal}>{party.state || '06-Haryana'}</Text>
              </View>
            </View>
          </View>

          {/* Estimate For (Buyer) */}
          <View style={S.buyerBox}>
            <Text style={S.buyerTitle}>Estimate For</Text>
            <Text style={S.buyerName}>{party.party_name || 'Valued Customer'}</Text>
            {party.address ? <Text style={S.buyerText}>{party.address}</Text> : null}
            {party.phone ? <Text style={S.buyerText}>Contact No.: {party.phone}</Text> : null}
            {party.gstin ? <Text style={S.buyerText}>GSTIN Number: {party.gstin}</Text> : null}
            <Text style={S.buyerText}>State: {party.state || '06-Haryana'}</Text>
          </View>

          {/* Goods Table Header */}
          <View style={S.tableHeader}>
            <View style={S.colSr}><Text style={S.thTextCenter}>#</Text></View>
            <View style={S.colDesc}><Text style={S.thText}>Description of Goods</Text></View>
            <View style={S.colQty}><Text style={S.thTextRight}>Quantity</Text></View>
            <View style={S.colUnit}><Text style={S.thTextCenter}>Unit</Text></View>
            <View style={S.colRate}><Text style={S.thTextRight}>Price/ unit</Text></View>
            <View style={S.colGst}><Text style={S.thTextRight}>GST</Text></View>
            <View style={S.colAmt}><Text style={S.thTextRight}>Amount</Text></View>
          </View>

          {/* Goods Items */}
          {items.map((item, idx) => {
            const taxable = Number(item.taxable_value) || (Number(item.qty) * Number(item.rate));
            const taxAmt = Number(item.tax_amt) || ((taxable * (Number(item.tax_pct) || 18)) / 100);
            const amount = Number(item.total) || (taxable + taxAmt);

            return (
              <View key={idx} style={S.tableRow}>
                <View style={S.colSr}><Text style={S.cellCenter}>{idx + 1}</Text></View>
                <View style={S.colDesc}>
                  <Text style={S.cellDescBold}>{item.name}</Text>
                </View>
                <View style={S.colQty}><Text style={S.cellRight}>{item.qty}</Text></View>
                <View style={S.colUnit}><Text style={S.cellCenter}>{item.unit || 'pcs'}</Text></View>
                <View style={S.colRate}><Text style={S.cellRight}>{formatIndianCurrency(Number(item.rate))}</Text></View>
                <View style={S.colGst}>
                  <Text style={S.cellRight}>{formatIndianCurrency(taxAmt)}</Text>
                  <Text style={S.cellGstSub}>({item.tax_pct}%)</Text>
                </View>
                <View style={S.colAmt}><Text style={S.cellRight}>{formatIndianCurrency(amount)}</Text></View>
              </View>
            );
          })}

          {/* Continuous Blank Space with Vertical Lines (No Horizontal Stripes) */}
          <View style={S.emptySpaceBox}>
            <View style={S.colSr}><Text> </Text></View>
            <View style={S.colDesc}><Text> </Text></View>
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
            <View style={S.colQty}><Text style={S.thTextRight}>{totalQty}</Text></View>
            <View style={S.colUnit}><Text> </Text></View>
            <View style={S.colRate}><Text> </Text></View>
            <View style={S.colGst}><Text style={S.thTextRight}>{formatIndianCurrency(totalGst)}</Text></View>
            <View style={S.colAmt}><Text style={S.thTextRight}>{formatIndianCurrency(grandTotal)}</Text></View>
          </View>

          {/* Words & Summary Grid */}
          <View style={S.summaryGrid}>
            <View style={S.wordsCol}>
              <Text style={{ fontSize: 7, color: '#333333' }}>Estimate Amount In Words</Text>
              <Text style={{ fontSize: 8, fontWeight: 'bold', marginTop: 3, textTransform: 'capitalize', lineHeight: 1.3 }}>
                {amountToWords(grandTotal)}
              </Text>
            </View>
            <View style={S.amountsCol}>
              <View style={S.amountsRow}>
                <Text style={{ fontSize: 7.5, color: '#000000' }}>Sub Total</Text>
                <Text style={{ fontSize: 7.5, color: '#000000', textAlign: 'right' }}>{formatIndianCurrency(taxableTotal)}</Text>
              </View>
              <View style={S.amountsTotalBox}>
                <Text style={{ fontWeight: 'bold', fontSize: 8, color: '#000000' }}>Total</Text>
                <Text style={{ fontWeight: 'bold', fontSize: 8, color: '#000000', textAlign: 'right' }}>{formatIndianCurrency(grandTotal)}</Text>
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
                <Text style={{ fontSize: 7.5, textAlign: 'right' }}>{formatIndianCurrency(h.taxable)}</Text>
              </View>
              <View style={S.hsnCellRate}>
                <Text style={{ fontSize: 7.5 }}>{h.rate.toFixed(1)}%</Text>
              </View>
              <View style={S.hsnCellTaxAmt}>
                <Text style={{ fontSize: 7.5, textAlign: 'right' }}>{formatIndianCurrency(h.taxAmt)}</Text>
              </View>
              <View style={S.hsnCellTotalTax}>
                <Text style={{ fontSize: 7.5, textAlign: 'right' }}>{formatIndianCurrency(h.taxAmt)}</Text>
              </View>
            </View>
          ))}

          {/* HSN Total Row */}
          <View style={S.hsnRow}>
            <View style={S.hsnCellHsn}>
              <Text style={[S.thText, { textAlign: 'center' }]}>Total</Text>
            </View>
            <View style={S.hsnCellTaxable}>
              <Text style={[S.thTextRight]}>{formatIndianCurrency(taxableTotal)}</Text>
            </View>
            <View style={S.hsnCellRate}>
              <Text> </Text>
            </View>
            <View style={S.hsnCellTaxAmt}>
              <Text style={[S.thTextRight]}>{formatIndianCurrency(totalGst)}</Text>
            </View>
            <View style={S.hsnCellTotalTax}>
              <Text style={[S.thTextRight]}>{formatIndianCurrency(totalGst)}</Text>
            </View>
          </View>

          {/* Footer Box */}
          <View style={S.footerGrid}>
            {/* Bank Details */}
            <View style={S.bankCol}>
              <Text style={S.sectionTitle}>Bank Details</Text>
              {vis.showBankDetails ? (
                (() => {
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
                              Scan to Pay {formatIndianCurrency(grandTotal)}
                            </Text>
                          </View>
                        ) : null}
                        <View style={{ flex: 1, justifyContent: 'center' }}>
                          {company.bank_name ? (
                            <Text style={S.bankLine}>
                              <Text style={S.bankLabel}>Name: </Text>
                              {company.bank_name}
                            </Text>
                          ) : null}
                          {company.account_no ? (
                            <Text style={S.bankLine}>
                              <Text style={S.bankLabel}>Account No.: </Text>
                              {company.account_no}
                            </Text>
                          ) : null}
                          {company.ifsc_code ? (
                            <Text style={S.bankLine}>
                              <Text style={S.bankLabel}>IFSC code: </Text>
                              {company.ifsc_code}
                            </Text>
                          ) : null}
                          {company.account_holder ? (
                            <Text style={S.bankLine}>
                              <Text style={S.bankLabel}>A/C Holder: </Text>
                              {company.account_holder}
                            </Text>
                          ) : null}
                          {hasUpi ? (
                            <Text style={S.bankLine}>
                              <Text style={S.bankLabel}>UPI ID: </Text>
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
                            <Text style={S.bankLabel}>UPI ID: </Text>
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
                    <Text style={[S.termsLine, { fontStyle: 'italic', marginTop: 3, color: '#64748b', lineHeight: 1.3 }]}>
                      Payment terms as mutually agreed. Please contact billing entity for bank transfer or settlement details.
                    </Text>
                  );
                })()
              ) : (
                <Text style={[S.termsLine, { fontStyle: 'italic', marginTop: 3, color: '#64748b' }]}>
                  Bank & payment details provided upon order confirmation.
                </Text>
              )}
            </View>

            {/* Terms and Conditions */}
            <View style={S.termsCol}>
              <Text style={S.sectionTitle}>Terms and conditions</Text>
              {terms ? (
                <Text style={S.termsText}>{terms}</Text>
              ) : (
                <View style={{ marginTop: 1 }}>
                  <Text style={S.termsLine}>1) 100% Advance On Confirmation of order.</Text>
                  <Text style={S.termsLine}>2) Goods Once Sold Will Not Be Taken Back.</Text>
                  <Text style={S.termsLine}>3) Cartage, As Per Actual Bill Charges Extra.</Text>
                  <Text style={S.termsLine}>4) Final billing Will be done on the boxes/sheets/panels.</Text>
                </View>
              )}
            </View>

            {/* Signatory */}
            <View style={S.signCol}>
              {vis.showSignatory ? (
                <>
                  <Text style={S.signFor}>For: {company.company_name || 'GOALS ENTERPRISES'}</Text>
                  <Text style={S.signAuth}>Authorized Signatory</Text>
                </>
              ) : (
                <Text style={[S.termsLine, { fontStyle: 'italic', color: '#64748b' }]}>
                  Computer generated estimate.
                </Text>
              )}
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
    const { visibility, companyId } = parseVisibilityFromSearchParams(_request.nextUrl.searchParams);
    const db = getFinanceClient();

    // Fetch Estimate
    const { data: estimate, error: estErr } = await db
      .from('sales_estimates')
      .select('*')
      .eq('id', id)
      .single();

    if (estErr || !estimate) {
      return NextResponse.json({ error: 'Estimate not found' }, { status: 404 });
    }

    // Fetch Party Details
    let partyData: any = {
      party_name: 'Valued Customer',
      phone: '',
      address: '',
      gstin: '',
      state: '06-Haryana',
    };

    if (estimate.party_id) {
      const { data: party } = await db
        .from('business_parties')
        .select('*')
        .eq('id', estimate.party_id)
        .maybeSingle();

      if (party) {
        partyData = party;
      }
    }

    // Company Settings (Database record is primary Source of Truth)
    let finalCompanyId = estimate && (estimate as any).company_id ? Number((estimate as any).company_id) : companyId;

    let companySettings: any = null;
    if (finalCompanyId) {
      const { data } = await db.from('company_settings').select('*').eq('id', finalCompanyId).maybeSingle();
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

    // Determine effective visibility (URL query param takes precedence, else DB saved company_visibility, else DEFAULT)
    const hasExplicitQuery = Array.from(_request.nextUrl.searchParams.keys()).some(
      k => k.startsWith('show') || k === 'preset'
    );
    let effectiveVisibility = visibility;
    if (!hasExplicitQuery && estimate && (estimate as any).company_visibility) {
      effectiveVisibility = {
        ...DEFAULT_COMPANY_VISIBILITY,
        ...(estimate as any).company_visibility,
      };
    }

    // Read Logo Image as base64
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

    // Generate Dynamic UPI QR Code Base64 (Only if upi_id is explicitly provided!)
    const upiId = (companyData.upi_id || '').trim();
    const companyName = companyData.company_name || 'Enterprise';
    let qrCodeBase64: string | undefined;
    try {
      const grandTotal = Number(estimate.grand_total) || 0;
      if (grandTotal > 0 && upiId) {
        const upiString = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(companyName)}&am=${grandTotal.toFixed(2)}&cu=INR&tn=Estimate%20${estimate.estimate_no}`;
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

    // Render PDF buffer
    const pdfBuffer = await renderToBuffer(
      <EstimatePdfDocument
        estimate={estimate}
        party={partyData}
        company={companyData}
        terms={estimate.notes || companyData.terms_conditions}
        logoBase64={logoBase64}
        qrCodeBase64={qrCodeBase64}
        visibility={effectiveVisibility}
      />
    );

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="Estimate_${estimate.estimate_no}.pdf"`,
      },
    });
  } catch (err: any) {
    console.error('Estimate PDF Generation Failed:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to generate estimate PDF' },
      { status: 500 }
    );
  }
}
