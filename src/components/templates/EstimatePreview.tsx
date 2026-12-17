'use client';

import React from 'react';
import type { EstimateItem } from '@/app/actions/estimates';
import { type CompanyVisibilityConfig, DEFAULT_COMPANY_VISIBILITY } from '@/types/companyVisibility';
import { formatIndianCurrency } from '@/lib/utils/currency';

export interface EstimatePreviewData {
  estimate_no: string;
  estimate_date?: string;
  party_name: string;
  party_phone?: string;
  party_address?: string;
  party_gstin?: string;
  party_state?: string;
  is_inter_state?: boolean;
  notes?: string;
  visibility?: Partial<CompanyVisibilityConfig>;
  items: EstimateItem[];
  totals: {
    total_taxable_value: number;
    cgst_total?: number;
    sgst_total?: number;
    igst_total?: number;
    total_tax_amount: number;
    round_off: number;
    grand_total: number;
  };
  company?: {
    company_name: string;
    address: string;
    phone: string;
    email: string;
    gstin: string;
    state: string;
    logo_url?: string | null;
    bank_name: string;
    account_no: string;
    ifsc?: string;
    ifsc_code?: string;
    holder_name?: string;
    account_holder?: string;
    upi_id?: string;
  };
}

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

  return `${str.trim()} Only`;
}

export default function EstimatePreview({
  data,
  visibility,
  id,
}: {
  data: EstimatePreviewData;
  visibility?: Partial<CompanyVisibilityConfig>;
  id?: string;
}) {
  const vis: CompanyVisibilityConfig = {
    ...DEFAULT_COMPANY_VISIBILITY,
    ...(data.visibility || {}),
    ...(visibility || {}),
  };

  const company = {
    company_name: data.company?.company_name || 'FLOOR BOOK',
    address: data.company?.address || '',
    phone: data.company?.phone || '',
    email: data.company?.email || '',
    gstin: data.company?.gstin || '',
    state: data.company?.state || '06-Haryana',
    logo_url: data.company?.logo_url || null,
    bank_name: data.company?.bank_name || '',
    account_no: data.company?.account_no || '',
    ifsc: data.company?.ifsc_code || data.company?.ifsc || '',
    holder_name: data.company?.account_holder || data.company?.holder_name || '',
    upi_id: data.company?.upi_id || '',
  };

  const isInterState = data.is_inter_state || false;
  const totalQty = data.items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  const grandTotal = data.totals.grand_total;
  const taxableTotal = data.totals.total_taxable_value;
  const totalGst = data.totals.total_tax_amount;

  // Group items by HSN
  const hsnGrouped = new Map<string, { hsn: string; taxable: number; rate: number; taxAmt: number }>();
  if (data.items.length > 0) {
    data.items.forEach((item) => {
      const hsn = item.hsn_sac || '';
      const rate = Number(item.tax_pct) || 18;
      const taxable = Number(item.taxable_value) || (Number(item.qty) * Number(item.rate));
      const taxAmt = Number(item.tax_amt) || ((taxable * rate) / 100);
      const key = `${hsn}_${rate}`;
      const existing = hsnGrouped.get(key) || { hsn, taxable: 0, rate, taxAmt: 0 };
      existing.taxable += taxable;
      existing.taxAmt += taxAmt;
      hsnGrouped.set(key, existing);
    });
  } else {
    hsnGrouped.set('default', { hsn: '', taxable: taxableTotal, rate: 18, taxAmt: totalGst });
  }
  const hsnList = Array.from(hsnGrouped.values());

  const dateStr = data.estimate_date
    ? new Date(data.estimate_date).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-')
    : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-');

  return (
    <div
      id={id}
      className="w-full max-w-full bg-white p-2.5 sm:p-4 text-black text-[8px] sm:text-[9px] font-sans leading-tight shadow-none border-none box-border select-none overflow-hidden"
      style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
    >
      {/* Top Document Title */}
      <h1 className="text-center font-bold text-[14px] sm:text-[16px] text-black mb-2 tracking-wide">
        Quotation (Estimate)
      </h1>

      {/* Main Outer Box */}
      <div className="border border-black bg-white">
        {/* ROW 1: Header (Company Left | Meta Grid Right) */}
        <div className="flex border-b border-black">
          {/* Company Details (Left 50%) */}
          <div className="w-1/2 p-2 border-r border-black flex items-center gap-2.5 min-h-[75px]">
            {vis.showLogo && company.logo_url && (
              <img
                src={company.logo_url}
                alt={company.company_name}
                className="w-12 h-12 object-contain shrink-0"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            )}
            <div className="flex-1 min-w-0">
              {vis.showCompanyName && (
                <h3 className="font-bold text-[10.5px] text-black uppercase tracking-tight truncate">
                  {company.company_name}
                </h3>
              )}
              {vis.showAddress && (
                <p className="font-bold text-[8px] text-black whitespace-pre-line leading-tight">
                  {company.address}
                </p>
              )}
              {vis.showPhone && (
                <p className="text-[8px] text-black">Contact: {company.phone}</p>
              )}
              {vis.showEmail && (
                <p className="text-[8px] text-black">Email: {company.email}</p>
              )}
              {vis.showGstin && (
                <>
                  <p className="text-[8px] text-black">GSTIN: {company.gstin}</p>
                  <p className="text-[8px] text-black">State: {company.state}</p>
                </>
              )}
            </div>
          </div>

          {/* Meta Grid (Right 50%) */}
          <div className="w-1/2 flex flex-col justify-between text-[8px]">
            {/* Row 1: Estimate No & Date */}
            <div className="flex border-b border-black flex-1 min-h-[22px]">
              <div className="w-1/2 p-1.5 border-r border-black flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Estimate No.</span>
                <span className="font-bold text-[8.5px] text-black">{data.estimate_no}</span>
              </div>
              <div className="w-1/2 p-1.5 flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Date</span>
                <span className="font-bold text-[8.5px] text-black">{dateStr}</span>
              </div>
            </div>

            {/* Row 2: Place of Supply */}
            <div className="p-1.5 flex flex-col justify-center flex-1 min-h-[22px]">
              <span className="text-[7px] text-gray-700">Place of Supply</span>
              <span className="font-bold text-[8.5px] text-black">{data.party_state || 'Haryana'}</span>
            </div>
          </div>
        </div>

        {/* ROW 2: Buyer / Party Details */}
        <div className="p-2 border-b border-black text-[8px]">
          <span className="text-[8.5px] font-bold text-black block mb-1">Quotation For (Party Details)</span>
          <p className="font-bold text-[9.5px] uppercase text-black mb-0.5">{data.party_name}</p>
          {data.party_phone && <p className="text-black">Contact No.: {data.party_phone}</p>}
          {data.party_gstin && <p className="text-black">GSTIN Number: {data.party_gstin}</p>}
          {data.party_address && <p className="text-black">Address: {data.party_address}</p>}
          <p className="text-black">State: {data.party_state || 'Haryana'}</p>
        </div>

        {/* Goods / Items Table (HSN column removed per user request for clean quotation format) */}
        <table className="w-full text-left border-collapse text-[9.5px] leading-snug">
          <thead>
            <tr className="border-b border-black font-bold text-black bg-gray-50/50">
              <th className="py-2 px-1 border-r border-black w-[4%] text-center">#</th>
              <th className="py-2 px-2.5 border-r border-black w-[40%] text-left">Description of Goods</th>
              <th className="py-2 px-1.5 border-r border-black w-[10%] text-right">Quantity</th>
              <th className="py-2 px-1.5 border-r border-black w-[8%] text-center">Unit</th>
              <th className="py-2 px-2 border-r border-black w-[11%] text-right">Price/ unit</th>
              <th className="py-2 px-2 border-r border-black w-[12%] text-right">GST</th>
              <th className="py-2 px-2.5 w-[15%] text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item, idx) => {
              const qty = Number(item.qty) || 0;
              const rate = Number(item.rate) || 0;
              const taxPct = Number(item.tax_pct) || 18;
              const taxable = Number(item.taxable_value) || (qty * rate);
              const taxAmt = Number(item.tax_amt) || ((taxable * taxPct) / 100);
              const amount = Number(item.total) || (taxable + taxAmt);

              return (
                <tr key={idx} className="border-b border-black text-black">
                  <td className="py-1.5 px-1 border-r border-black text-center">{idx + 1}</td>
                  <td className="py-1.5 px-2.5 border-r border-black text-left font-bold text-[10px]">
                    {(() => {
                      const itemName = item.name || (item as any).item_name || '';
                      const shade = item.shade_code || '';
                      if (shade && !itemName.toLowerCase().includes(shade.toLowerCase())) {
                        return `${itemName} (${shade})`;
                      }
                      return itemName;
                    })()}
                  </td>
                  <td className="py-1.5 px-1.5 border-r border-black text-right font-medium">{qty}</td>
                  <td className="py-1.5 px-1.5 border-r border-black text-center">{item.unit || 'pcs'}</td>
                  <td className="py-1.5 px-2 border-r border-black text-right font-medium">{formatIndianCurrency(rate)}</td>
                  <td className="py-1.5 px-2 border-r border-black text-right">
                    <span className="font-medium">{formatIndianCurrency(taxAmt)}</span>
                    <span className="block text-[7px] text-gray-600">({taxPct.toFixed(1)}%)</span>
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-bold">{formatIndianCurrency(amount)}</td>
                </tr>
              );
            })}

            {/* Continuous Blank Space with Vertical Lines */}
            <tr className="h-10 border-b border-black">
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td>&nbsp;</td>
            </tr>

            {/* Items Total Row */}
            <tr className="font-bold border-b border-black text-black bg-white text-[10px]">
              <td className="py-2 px-1 border-r border-black text-center"></td>
              <td className="py-2 px-2.5 border-r border-black font-extrabold text-[10.5px]">Total</td>
              <td className="py-2 px-1.5 border-r border-black text-right font-extrabold text-[10.5px]">{totalQty}</td>
              <td className="py-2 px-1.5 border-r border-black"></td>
              <td className="py-2 px-2 border-r border-black"></td>
              <td className="py-2 px-2 border-r border-black text-right font-extrabold">{formatIndianCurrency(totalGst)}</td>
              <td className="py-2 px-2.5 text-right font-extrabold text-[10.5px]">{formatIndianCurrency(grandTotal)}</td>
            </tr>
          </tbody>
        </table>

        {/* Amount in Words & Totals Summary */}
        <div className="flex border-b border-black text-[8.5px]">
          {/* Left: Words (60%) */}
          <div className="w-[60%] p-2.5 border-r border-black flex flex-col justify-center">
            <span className="text-[7.5px] text-gray-700 block uppercase tracking-wider font-semibold">Quotation Amount In Words</span>
            <p className="font-bold text-black capitalize mt-0.5 leading-snug text-[9.5px]">
              {amountToWords(grandTotal)}
            </p>
          </div>

          {/* Right: Amounts (40%) */}
          <div className="w-[40%] flex flex-col text-[8.5px]">
            <div className="py-1.5 px-2.5 border-b border-black flex justify-between">
              <span className="text-black">Sub Total</span>
              <span className="text-black font-medium">{formatIndianCurrency(taxableTotal)}</span>
            </div>
            <div className="py-1.5 px-2.5 border-b border-black flex justify-between">
              <span className="text-black">Tax Amount</span>
              <span className="text-black font-medium">{formatIndianCurrency(totalGst)}</span>
            </div>
            <div className="py-2 px-2.5 flex justify-between items-center font-bold text-[10px]">
              <span className="text-black font-extrabold">Grand Total</span>
              <span className="text-black font-extrabold text-[10.5px]">{formatIndianCurrency(grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* HSN / SAC Tax Breakdown Table */}
        <div>
          <table className="w-full text-left text-[8px] border-collapse">
            <thead>
              <tr className="border-b border-black font-bold text-black bg-white">
                <th rowSpan={2} className="py-1 px-2 border-r border-black w-[20%] text-center align-middle">HSN/ SAC</th>
                <th rowSpan={2} className="py-1 px-2 border-r border-black w-[25%] text-center align-middle">Taxable amount</th>
                <th colSpan={2} className="py-0.5 px-2 border-r border-black w-[30%] text-center">
                  {isInterState ? 'IGST' : 'CGST + SGST'}
                </th>
                <th rowSpan={2} className="py-1 px-2 w-[25%] text-center align-middle">Total Tax Amount</th>
              </tr>
              <tr className="border-b border-black font-bold text-black bg-white text-[7.5px]">
                <th className="py-0.5 px-1 border-r border-black text-center w-[15%]">Rate</th>
                <th className="py-0.5 px-1 border-r border-black text-center w-[15%]">Amount</th>
              </tr>
            </thead>
            <tbody>
              {hsnList.map((h, i) => (
                <tr key={i} className="border-b border-black text-black">
                  <td className="py-1 px-2 border-r border-black text-left">{h.hsn || '-'}</td>
                  <td className="py-1 px-2 border-r border-black text-right">{formatIndianCurrency(h.taxable)}</td>
                  <td className="py-1 px-1 border-r border-black text-center">{h.rate.toFixed(1)}%</td>
                  <td className="py-1 px-2 border-r border-black text-right">{formatIndianCurrency(h.taxAmt)}</td>
                  <td className="py-1 px-2 text-right">{formatIndianCurrency(h.taxAmt)}</td>
                </tr>
              ))}
              <tr className="font-bold text-black bg-white border-b border-black">
                <td className="py-1 px-2 border-r border-black text-center font-bold">Total</td>
                <td className="py-1 px-2 border-r border-black text-right">{formatIndianCurrency(taxableTotal)}</td>
                <td className="py-1 px-1 border-r border-black"></td>
                <td className="py-1 px-2 border-r border-black text-right">{formatIndianCurrency(totalGst)}</td>
                <td className="py-1 px-2 text-right">{formatIndianCurrency(totalGst)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Footer 3-Column Box (Bank Details, Terms, Signature) */}
        <div className="flex text-[8px] leading-tight">
          {/* Column 1: Bank Details (35%) */}
          <div className="w-[35%] p-2 border-r border-black">
            <span className="font-bold text-[8.5px] text-black block mb-1">Bank Details</span>
            {vis.showBankDetails ? (
              <div className="text-[7.5px] text-black space-y-0.5">
                {company.bank_name && <p><span className="font-bold">Name: </span>{company.bank_name}</p>}
                {company.account_no && <p><span className="font-bold">Account No.: </span>{company.account_no}</p>}
                {company.ifsc && <p><span className="font-bold">IFSC code: </span>{company.ifsc}</p>}
                {company.holder_name && <p><span className="font-bold">A/C Holder: </span>{company.holder_name}</p>}
                {company.upi_id && <p><span className="font-bold">UPI ID: </span>{company.upi_id}</p>}
              </div>
            ) : (
              <p className="text-[7px] text-gray-500 italic">Bank details hidden per visibility settings.</p>
            )}
          </div>

          {/* Column 2: Terms and Conditions (37%) */}
          <div className="w-[37%] p-2 border-r border-black text-black">
            <span className="font-bold text-[8.5px] text-black block mb-1">Terms and conditions</span>
            {data.notes ? (
              <p className="text-[7px] leading-tight text-gray-800 whitespace-pre-line">{data.notes}</p>
            ) : (
              <div className="text-[7px] leading-tight text-gray-800 space-y-0.5">
                <p>1) 100% Advance On Confirmation of order.</p>
                <p>2) Goods Once Sold Will Not Be Taken Back.</p>
                <p>3) Quotation valid for 15 days from issue date.</p>
                <p>4) Cartage , As Per Actual Bill Charges Extra.</p>
              </div>
            )}
          </div>

          {/* Column 3: Signatory (28%) */}
          <div className="w-[28%] p-2 pb-2.5 flex flex-col justify-between items-center text-center min-h-[75px]">
            <span className="font-bold text-[8px] text-black">
              For: {vis.showCompanyName ? company.company_name : 'Floor Book'}
            </span>
            <div>
              <span className="text-[8px] text-black font-bold block">Authorized Signatory</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
