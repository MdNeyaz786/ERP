// ============================================================
// DELIVERY CHALLAN PDF GENERATION ROUTE: /api/challans/[id]/pdf
// Generates Official Delivery Challan matching company's exact stationary layout
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { renderToBuffer, renderToStream, Document, Page, Text, View, StyleSheet, Image, Font } from '@react-pdf/renderer';
import React from 'react';
import { getFinanceClient, getAuthClient } from '@/lib/supabase/server';
import { format } from 'date-fns';
import fs from 'fs';
import path from 'path';
import { parseVisibilityFromSearchParams, type CompanyVisibilityConfig, DEFAULT_COMPANY_VISIBILITY } from '@/types/companyVisibility';

// Register Roboto font to support the Rupee (₹) symbol properly
Font.register({
  family: 'Roboto',
  fonts: [
    { src: 'https://fonts.gstatic.com/s/roboto/v30/KFOmCnqEu92Fr1Me5Q.ttf', fontWeight: 400 },
    { src: 'https://fonts.gstatic.com/s/roboto/v30/KFOlCnqEu92Fr1MmWUlvAw.ttf', fontWeight: 700 }
  ]
});

// ── PDF Stylesheet (Exact Company Stationary Grid) ──────────
const S = StyleSheet.create({
  page: {
    fontFamily: 'Roboto',
    fontSize: 7.5,
    color: '#000000',
    paddingVertical: 14,
    paddingHorizontal: 18,
    backgroundColor: '#ffffff',
  },
  docTitle: {
    fontSize: 11.5,
    fontWeight: 700,
    textAlign: 'center',
    marginBottom: 4,
    color: '#000000',
  },
  outerBox: {
    borderWidth: 0.8,
    borderColor: '#000000',
  },
  // ROW 1: Header
  row1: {
    flexDirection: 'row',
    borderBottomWidth: 0.8,
    borderBottomColor: '#000000',
    minHeight: 75,
  },
  companyLeft: {
    width: '50%',
    padding: 6,
    flexDirection: 'row',
    borderRightWidth: 0.8,
    borderRightColor: '#000000',
    gap: 8,
    alignItems: 'center',
  },
  logoImage: {
    width: 50,
    height: 50,
    objectFit: 'contain',
  },
  logoBox: {
    width: 48,
    height: 48,
    borderWidth: 1,
    borderColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: {
    fontSize: 16,
    fontWeight: 700,
    color: '#000000',
  },
  companyTextCol: {
    flex: 1,
  },
  companyName: {
    fontSize: 10.5,
    fontWeight: 700,
    textTransform: 'uppercase',
    color: '#000000',
    marginBottom: 2,
  },
  companyLineBold: {
    fontSize: 7.5,
    fontWeight: 700,
    color: '#000000',
    lineHeight: 1.3,
  },
  companyLine: {
    fontSize: 7.5,
    color: '#000000',
    lineHeight: 1.3,
  },
  metaCol: {
    width: '50%',
    flexDirection: 'column',
  },
  metaRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.8,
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
    borderRightWidth: 0.8,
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
    color: '#000000',
  },
  metaValue: {
    fontSize: 8,
    fontWeight: 700,
    color: '#000000',
  },
  // ROW 2: Parties
  row2: {
    flexDirection: 'row',
    borderBottomWidth: 0.8,
    borderBottomColor: '#000000',
    minHeight: 70,
  },
  partyLeft: {
    width: '50%',
    padding: 5,
    borderRightWidth: 0.8,
    borderRightColor: '#000000',
  },
  partyRight: {
    width: '50%',
    padding: 5,
  },
  sectionTitle: {
    fontSize: 7.5,
    color: '#000000',
    marginBottom: 2,
  },
  partyName: {
    fontSize: 9,
    fontWeight: 700,
    textTransform: 'uppercase',
    color: '#000000',
    marginBottom: 2,
  },
  // ROW 3: Table
  tableContainer: {
    borderBottomWidth: 0.8,
    borderBottomColor: '#000000',
    flexDirection: 'column',
  },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 0.8,
    borderBottomColor: '#000000',
    backgroundColor: '#ffffff',
    minHeight: 25,
  },
  tableRow: {
    flexDirection: 'row',
    minHeight: 18,
    borderBottomWidth: 0.8,
    borderBottomColor: '#000000',
  },
  fillerRow: {
    flexDirection: 'row',
    minHeight: 15,
  },
  tableFooter: {
    flexDirection: 'row',
    borderTopWidth: 0.8,
    borderTopColor: '#000000',
    borderBottomWidth: 0.8,
    borderBottomColor: '#000000',
    backgroundColor: '#ffffff',
    minHeight: 19,
  },
  th: {
    fontSize: 7.5,
    fontWeight: 700,
    color: '#000000',
    paddingHorizontal: 3,
    paddingVertical: 4,
  },
  td: {
    fontSize: 7.5,
    color: '#000000',
    paddingHorizontal: 3,
    paddingVertical: 3,
  },
  colSr: { width: '4%', textAlign: 'center', borderRightWidth: 0.8, borderRightColor: '#000000' },
  colDesc: { width: '56%', borderRightWidth: 0.8, borderRightColor: '#000000' },
  colHsn: { width: '18%', textAlign: 'center', borderRightWidth: 0.8, borderRightColor: '#000000' },
  colQty: { width: '22%', textAlign: 'center' },
  colFiller: { borderRightWidth: 0.8, borderRightColor: '#000000' },

  // Footer: Bank & Terms
  row6: {
    flexDirection: 'row',
    borderBottomWidth: 0.8,
    borderBottomColor: '#000000',
    minHeight: 52,
  },
  bankLeft: {
    width: '50%',
    padding: 5,
    borderRightWidth: 0.8,
    borderRightColor: '#000000',
  },
  bankLine: {
    fontSize: 7.5,
    color: '#000000',
    lineHeight: 1.25,
    marginBottom: 4,
  },
  termsRight: {
    width: '50%',
    padding: 5,
  },
  boldHead: {
    fontSize: 8,
    fontWeight: 700,
    color: '#000000',
    marginBottom: 3,
  },
  // ROW 7: Signatures
  row7: {
    flexDirection: 'row',
    minHeight: 65,
  },
  sigLeft: {
    width: '50%',
    padding: 5,
    borderRightWidth: 0.8,
    borderRightColor: '#000000',
  },
  sigRight: {
    width: '50%',
    padding: 5,
    paddingBottom: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  sigLineItem: {
    marginTop: 8,
  }
});

interface ChallanDocumentProps {
  challan: {
    id: string;
    challan_number: number;
    created_at: string;
    vehicle_no?: string | null;
    ship_to_name?: string | null;
    ship_to_mobile?: string | null;
    ship_to_address?: string | null;
    notes?: string | null;
  };
  party: {
    party_name: string;
    phone?: string | null;
    address?: string | null;
    gstin?: string | null;
    state?: string | null;
  };
  company: {
    company_name: string;
    address: string;
    phone: string;
    email: string;
    gstin: string;
    state: string;
    bank_name: string;
    account_no: string;
    ifsc_code: string;
    account_holder?: string;
    terms_conditions?: string;
  };
  items: Array<{
    group_name: string;
    shade_code: string;
    item_category: string;
    accessory_name?: string | null;
    quantity: number;
    price_per_unit: number;
    gst_rate: number;
    total_amount: number;
    hsn_sac?: string | null;
  }>;
  logoBase64?: string;
  visibility?: CompanyVisibilityConfig;
}

function OfficialChallanPdf({ challan, party, company, items, logoBase64, visibility }: ChallanDocumentProps) {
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

  const totalQty = items.reduce((s, i) => s + Number(i.quantity || 0), 0);

  const finalDealerName = party.party_name || challan.ship_to_name || 'Cash Customer';
  const finalShipToName = challan.ship_to_name || finalDealerName;
  const fillerHeight = Math.max(12, Math.min(85, 95 - (items.length * 9)));

  return (
    <Document
      title={`Delivery Challan ${challan.challan_number}`}
      author={company.company_name}
    >
      <Page size="A4" style={S.page}>
        
        <Text style={S.docTitle}>Delivery Challan</Text>

        <View style={S.outerBox}>

          <View style={S.row1}>
            <View style={S.companyLeft}>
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
                  <Text style={S.companyName}>{company.company_name}</Text>
                ) : null}
                {vis.showAddress ? (
                  <Text style={S.companyLineBold}>{company.address}</Text>
                ) : null}
                {vis.showPhone ? (
                  <Text style={S.companyLine}>Phone no.: {company.phone}</Text>
                ) : null}
                {vis.showEmail ? (
                  <Text style={S.companyLine}>Email: {company.email}</Text>
                ) : null}
                {vis.showGstin ? (
                  <>
                    <Text style={S.companyLine}>GSTIN: {company.gstin}</Text>
                    <Text style={S.companyLine}>State: {company.state}</Text>
                  </>
                ) : null}
              </View>
            </View>

            <View style={S.metaCol}>
              <View style={S.metaRow}>
                <View style={S.metaCellLeft}>
                  <Text style={S.metaLabel}>Challan No.</Text>
                  <Text style={S.metaValue}>{challan.challan_number}</Text>
                </View>
                <View style={S.metaCellRight}>
                  <Text style={S.metaLabel}>Date</Text>
                  <Text style={S.metaValue}>
                    {format(new Date(challan.created_at || new Date()), 'dd-MM-yyyy')}
                  </Text>
                </View>
              </View>

              <View style={S.metaRow}>
                <View style={S.metaCellLeft}>
                  <Text style={S.metaLabel}>Place of Supply</Text>
                  <Text style={S.metaValue}>{company.state}</Text>
                </View>
                <View style={S.metaCellRight}>
                  <Text style={S.metaLabel}>Transport Name</Text>
                  <Text style={S.metaValue}> </Text>
                </View>
              </View>

              <View style={S.metaRow}>
                <View style={S.metaCellLeft}>
                  <Text style={S.metaLabel}>Vehicle Number</Text>
                  <Text style={S.metaValue}>{challan.vehicle_no ? challan.vehicle_no.toUpperCase() : ''}</Text>
                </View>
                <View style={S.metaCellRight}>
                  <Text style={S.metaLabel}>Delivery Date</Text>
                  <Text style={S.metaValue}> </Text>
                </View>
              </View>

              <View style={S.metaRowLast}>
                <View style={S.metaCellFull}>
                  <Text style={S.metaLabel}>Delivery location</Text>
                  <Text style={[S.metaValue, { fontSize: 7.5, marginTop: 0.5, lineHeight: 1.25 }]}>
                    {challan.ship_to_address || ''}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <View style={S.row2}>
            <View style={S.partyLeft}>
              <Text style={S.sectionTitle}>Delivery Challan for</Text>
              <Text style={S.partyName}>{finalDealerName}</Text>
              {party.address && <Text style={S.companyLine}>{party.address}</Text>}
              <Text style={S.companyLine}>Contact No.: {party.phone || '-'}</Text>
              <Text style={S.companyLine}>GSTIN Number: {party.gstin || '-'}</Text>
              <Text style={S.companyLine}>State: {party.state || company.state}</Text>
            </View>

            <View style={S.partyRight}>
              <Text style={[S.sectionTitle, { fontWeight: 700 }]}>Ship To</Text>
              <Text style={S.companyLine}>Name - {finalShipToName}</Text>
              <Text style={S.companyLine}>Mob - {challan.ship_to_mobile || party.phone || '-'}</Text>
              {challan.ship_to_address && <Text style={S.companyLine}>Add - {challan.ship_to_address}</Text>}
            </View>
          </View>

          <View style={S.tableContainer}>
            <View style={S.tableHeader}>
              <Text style={[S.th, S.colSr]}>#</Text>
              <Text style={[S.th, S.colDesc]}>Description of Goods</Text>
              <Text style={[S.th, S.colHsn]}>HSN/ SAC</Text>
              <Text style={[S.th, S.colQty]}>Quantity</Text>
            </View>

            {items.map((item, idx) => {
              const qty = Number(item.quantity || 0);
              const desc = `${item.shade_code} ${item.group_name ? `(${item.group_name})` : ''} - ${
                item.item_category === 'Accessory' && item.accessory_name
                  ? item.accessory_name
                  : item.item_category
              }`;

              return (
                <View key={idx} style={S.tableRow}>
                  <Text style={[S.td, S.colSr]}>{idx + 1}</Text>
                  <Text style={[S.td, S.colDesc, { fontWeight: 700 }]}>{desc}</Text>
                  <Text style={[S.td, S.colHsn]}>{item.hsn_sac || ''}</Text>
                  <Text style={[S.td, S.colQty, { textAlign: 'right' }]}>{qty}</Text>
                </View>
              );
            })}

            <View style={[S.fillerRow, { minHeight: fillerHeight }]}>
              <View style={[S.colSr, S.colFiller]} />
              <View style={[S.colDesc, S.colFiller]} />
              <View style={[S.colHsn, S.colFiller]} />
              <View style={S.colQty} />
            </View>

            <View style={S.tableFooter}>
              <Text style={[S.th, { width: '78%', borderRightWidth: 0.8, borderRightColor: '#000000' }]}>Total Quantity</Text>
              <Text style={[S.th, S.colQty, { textAlign: 'right' }]}>{totalQty}</Text>
            </View>
          </View>

          <View style={S.row6}>
            <View style={S.bankLeft}>
              <Text style={S.boldHead}>Bank Details</Text>
              {vis.showBankDetails ? (
                <>
                  <Text style={S.bankLine}><Text style={{ fontWeight: 'bold' }}>Name: </Text>{company.bank_name}</Text>
                  <Text style={S.bankLine}><Text style={{ fontWeight: 'bold' }}>Account No.: </Text>{company.account_no}</Text>
                  <Text style={S.bankLine}><Text style={{ fontWeight: 'bold' }}>IFSC code: </Text>{company.ifsc_code}</Text>
                  <Text style={S.bankLine}><Text style={{ fontWeight: 'bold' }}>A/C Holder: </Text>{company.account_holder || company.company_name}</Text>
                </>
              ) : (
                <Text style={[S.bankLine, { fontStyle: 'italic', color: '#4b5563' }]}>
                  Bank & payment details provided upon order confirmation.
                </Text>
              )}
            </View>
            <View style={S.termsRight}>
              <Text style={S.boldHead}>Terms and conditions</Text>
              <Text style={S.companyLine}>{challan.notes || company.terms_conditions || 'Thank you for doing business with us.'}</Text>
            </View>
          </View>

          <View style={S.row7}>
            <View style={S.sigLeft}>
              <Text style={S.boldHead}>Delivered By:</Text>
              <Text style={[S.companyLine, S.sigLineItem]}>Name:</Text>
              <Text style={[S.companyLine, S.sigLineItem]}>Comment:</Text>
              <Text style={[S.companyLine, S.sigLineItem]}>Date:</Text>
              <Text style={[S.companyLine, S.sigLineItem]}>Signature:</Text>
            </View>
            <View style={S.sigRight}>
              {vis.showSignatory ? (
                <Text style={{ fontSize: 8, fontWeight: 700, width: '100%', textAlign: 'center' }}>For: {company.company_name}</Text>
              ) : (
                <Text style={{ fontSize: 8, fontWeight: 700, width: '100%', textAlign: 'center' }}> </Text>
              )}
              <Text style={{ fontSize: 7.5, fontWeight: 700, textAlign: 'center', width: '100%' }}>Authorized Signatory</Text>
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

    // 1. AUTHENTICATION CHECK
    const authSupabase = await getAuthClient();
    const { data: { user }, error: authErr } = await authSupabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Authentication required to download Delivery Challan.' },
        { status: 401 }
      );
    }

    const db = getFinanceClient();

    // 2. FETCH CHALLAN HEADER (Try by UUID id, or challan_number if number provided)
    let challanQuery = db.from('delivery_challans').select('*');
    const isNum = /^\d+$/.test(id);
    if (isNum) {
      challanQuery = challanQuery.or(`id.eq.${id},challan_number.eq.${Number(id)}`);
    } else {
      challanQuery = challanQuery.eq('id', id);
    }

    const { data: challan, error: challanError } = await challanQuery.single();

    if (challanError || !challan) {
      console.error('Challan fetch error:', challanError);
      return NextResponse.json({ error: 'Delivery Challan not found' }, { status: 404 });
    }

    // 3. FETCH PARTY DETAILS
    let partyData = {
      party_name: challan.ship_to_name || 'Customer',
      phone: challan.ship_to_mobile || '',
      address: challan.ship_to_address || '',
      gstin: '',
      state: ''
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
          state: party.state || ''
        };
      }
    }

    // 4. FETCH LINE ITEMS FROM STOCK LEDGER
    const { data: ledgerItems, error: ledgerErr } = await db
      .from('stock_ledger')
      .select('*')
      .eq('challan_id', challan.id)
      .eq('transaction_type', 'OUTWARD');

    if (ledgerErr || !ledgerItems) {
      console.error('Stock ledger items fetch error:', ledgerErr);
      return NextResponse.json({ error: 'Failed to fetch challan line items' }, { status: 500 });
    }

    // 5. FETCH COMPANY SETTINGS (Database record is primary Source of Truth)
    let finalCompanyId = challan && (challan as any).company_id ? Number((challan as any).company_id) : companyId;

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
      address: 'SHOP NO 07 SIKANDERPUR GURUGRAM HARYANA PIN CODE -122002',
      phone: '8851307560',
      email: 'goalsenterprisess@gmail.com',
      gstin: '06CLEPK4084K1ZV',
      state: '06-Haryana',
      logo_url: '/logo.png',
      bank_name: '',
      account_no: '',
      ifsc_code: '',
      account_holder: ''
    };

    // Determine effective visibility (URL query param takes precedence, else DB saved company_visibility, else DEFAULT)
    const hasExplicitQuery = Array.from(_request.nextUrl.searchParams.keys()).some(
      k => k.startsWith('show') || k === 'preset'
    );
    let effectiveVisibility = visibility;
    if (!hasExplicitQuery && challan && (challan as any).company_visibility) {
      effectiveVisibility = {
        ...DEFAULT_COMPANY_VISIBILITY,
        ...(challan as any).company_visibility,
      };
    }

    // 6. READ LOGO IMAGE AS BASE64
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

    // 7. RENDER PDF BUFFER
    const pdfBuffer = await renderToBuffer(
      <OfficialChallanPdf
        challan={challan}
        party={partyData}
        company={companyData}
        items={ledgerItems}
        logoBase64={logoBase64}
        visibility={effectiveVisibility}
      />
    );

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="Challan_${challan.challan_number}.pdf"`,
      },
    });
  } catch (err: any) {
    console.error('Challan PDF Generation Failed:', err);
    return NextResponse.json(
      { error: err.message || 'Internal server error while generating challan PDF' },
      { status: 500 }
    );
  }
}
