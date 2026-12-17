'use client';

import React from 'react';
import { QrCode } from 'lucide-react';

export interface InvoicePreviewData {
  invoice_no: string;
  invoice_date?: string;
  challan_number?: number | string;
  party_name: string;
  party_phone?: string;
  party_address?: string;
  party_gstin?: string;
  party_state?: string;
  is_inter_state?: boolean;

  ship_to_name?: string;
  ship_to_mobile?: string;
  ship_to_address?: string;
  transport_name?: string;
  vehicle_no?: string;
  delivery_location?: string;
  payment_mode?: string;
  paid_amount?: number;
  notes?: string;
  eway_bill_no?: string;

  company?: any;
  items: Array<{
    item_name?: string;
    shade_code?: string;
    group_name?: string;
    item_category?: string;
    accessory_name?: string | null;
    quantity?: number;
    qty?: number;
    price_per_unit?: number;
    rate?: number;
    gst_rate?: number;
    tax_pct?: number;
    taxable_value?: number;
    tax_amount?: number;
    tax_amt?: number;
    total_amount?: number;
    total?: number;
    hsn_sac?: string;
    unit?: string;
  }>;
  totals: {
    total_taxable_value: number;
    cgst_total?: number;
    sgst_total?: number;
    igst_total?: number;
    total_tax_amount?: number;
    round_off?: number;
    grand_total: number;
  };
}

// ── Helper for Numbers to Words (Indian Numbering) ──────────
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

export default function InvoicePreview({ data, id }: { data: InvoicePreviewData; id?: string }) {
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
    ifsc: data.company?.ifsc_code || (data.company as any)?.ifsc || '',
    holder_name: data.company?.account_holder || (data.company as any)?.holder_name || '',
    upi_id: data.company?.upi_id || '',
  };

  const isInterState = data.is_inter_state ?? (data.party_state ? !data.party_state.toLowerCase().includes('haryana') : false);
  const totalQty = data.items.reduce((sum, item) => sum + (Number(item.quantity ?? item.qty) || 0), 0);
  const grandTotal = data.totals.grand_total;
  const paidAmount = Number(data.paid_amount) || 0;
  const pendingAmount = Math.max(0, grandTotal - paidAmount);

  const totalGstAmt = data.items.reduce((sum, item) => {
    const qty = Number(item.quantity ?? item.qty) || 0;
    const rate = Number(item.rate ?? item.price_per_unit) || 0;
    const taxPct = Number(item.tax_pct ?? item.gst_rate) || 18;
    const taxAmt = Number(item.tax_amount ?? item.tax_amt) || ((qty * rate * taxPct) / 100) || 0;
    return sum + taxAmt;
  }, 0);

  const taxableTotal = data.totals.total_taxable_value || (grandTotal - totalGstAmt);

  // Group items by HSN for Tax summary table
  const hsnGrouped = new Map<string, { hsn: string; taxable: number; rate: number; taxAmt: number }>();
  if (data.items.length > 0) {
    data.items.forEach((item) => {
      const hsn = item.hsn_sac || '';
      const rate = Number(item.tax_pct ?? item.gst_rate) || 18;
      const qty = Number(item.quantity ?? item.qty) || 0;
      const rateVal = Number(item.rate ?? item.price_per_unit) || 0;
      const taxable = Number(item.taxable_value) || (qty * rateVal);
      const taxAmt = Number(item.tax_amount ?? item.tax_amt) || ((taxable * rate) / 100);
      const key = `${hsn}_${rate}`;
      const existing = hsnGrouped.get(key) || { hsn, taxable: 0, rate, taxAmt: 0 };
      existing.taxable += taxable;
      existing.taxAmt += taxAmt;
      hsnGrouped.set(key, existing);
    });
  } else {
    hsnGrouped.set('default', { hsn: '', taxable: taxableTotal, rate: 18, taxAmt: totalGstAmt });
  }
  const hsnList = Array.from(hsnGrouped.values());

  const dateStr = data.invoice_date
    ? new Date(data.invoice_date).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-')
    : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-');

  return (
    <div
      id={id}
      className="w-full max-w-full bg-white p-2.5 sm:p-4 text-black text-[8px] sm:text-[9px] font-sans leading-tight shadow-none border-none box-border select-none overflow-hidden"
      style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
    >
      {/* Title */}
      <h1 className="text-center font-bold text-[14px] sm:text-[16px] text-black mb-2 tracking-wide">
        Tax Invoice
      </h1>

      {/* Main Outer Box */}
      <div className="border border-black bg-white">
        {/* Top Header Box (Company on Left, Meta on Right) */}
        <div className="flex border-b border-black">
          {/* Company Details (50%) */}
          <div className="w-1/2 p-2 border-r border-black flex items-center gap-2.5">
            {company.logo_url && (
              <img
                src={company.logo_url}
                alt={company.company_name}
                className="w-12 h-12 object-contain shrink-0"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            )}
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-[10.5px] text-black uppercase tracking-tight truncate">
                {company.company_name}
              </h3>
              <p className="font-bold text-[8px] text-black whitespace-pre-line leading-tight">
                {company.address}
              </p>
              <p className="text-[8px] text-black">Phone no.: {company.phone}</p>
              <p className="text-[8px] text-black">Email: {company.email}</p>
              <p className="text-[8px] text-black">GSTIN: {company.gstin}</p>
              <p className="text-[8px] text-black">State: {company.state}</p>
            </div>
          </div>

          {/* Meta 4-Row Grid (50%) */}
          <div className="w-1/2 flex flex-col justify-between text-[8px]">
            {/* Row 1: Invoice No & Date */}
            <div className="flex border-b border-black flex-1 min-h-[22px]">
              <div className="w-1/2 p-1.5 border-r border-black flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Invoice No.</span>
                <span className="font-bold text-[8.5px] text-black">{data.invoice_no}</span>
              </div>
              <div className="w-1/2 p-1.5 flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Date</span>
                <span className="font-bold text-[8.5px] text-black">{dateStr}</span>
              </div>
            </div>

            {/* Row 2: Place of Supply & Transport Name */}
            <div className="flex border-b border-black flex-1 min-h-[22px]">
              <div className="w-1/2 p-1.5 border-r border-black flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Place of Supply</span>
                <span className="font-bold text-[8.5px] text-black">{data.party_state || 'Haryana'}</span>
              </div>
              <div className="w-1/2 p-1.5 flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Transport Name</span>
                <span className="font-bold text-[8.5px] text-black">{data.transport_name || '-'}</span>
              </div>
            </div>

            {/* Row 3: Vehicle Number & Delivery Date */}
            <div className="flex border-b border-black flex-1 min-h-[22px]">
              <div className="w-1/2 p-1.5 border-r border-black flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Vehicle Number</span>
                <span className="font-bold text-[8.5px] text-black uppercase">{data.vehicle_no || '-'}</span>
              </div>
              <div className="w-1/2 p-1.5 flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Delivery Date</span>
                <span className="font-bold text-[8.5px] text-black">{dateStr}</span>
              </div>
            </div>

            {/* Row 4: Full Width Delivery location */}
            <div className="p-1.5 flex flex-col justify-center flex-1 min-h-[22px]">
              <span className="text-[7px] text-gray-700">Delivery location</span>
              <span className="font-bold text-[8px] text-black leading-tight break-words uppercase">
                {data.delivery_location || data.ship_to_address || '-'}
              </span>
            </div>
          </div>
        </div>

        {/* Bill To & Ship To Section (50% / 50%) */}
        <div className="flex border-b border-black text-[8px]">
          {/* Bill To */}
          <div className="w-1/2 p-2 border-r border-black">
            <span className="text-[8.5px] font-bold text-black block mb-1">Bill To</span>
            <p className="font-bold text-[9.5px] uppercase text-black mb-0.5">{data.party_name}</p>
            {data.party_phone && <p className="text-black">Contact No.: {data.party_phone}</p>}
            {data.party_gstin && <p className="text-black">GSTIN Number: {data.party_gstin}</p>}
            <p className="text-black">State: {data.party_state || '06-Haryana'}</p>
          </div>

          {/* Ship To */}
          <div className="w-1/2 p-2">
            <span className="text-[8.5px] font-bold text-black block mb-1">Ship To</span>
            <p className="text-black">Name - {data.ship_to_name || data.party_name}</p>
            {(data.ship_to_mobile || data.party_phone) && (
              <p className="text-black">Mob - {data.ship_to_mobile || data.party_phone}</p>
            )}
            {(data.ship_to_address || data.party_address) && (
              <p className="text-black">Add - {data.ship_to_address || data.party_address}</p>
            )}
          </div>
        </div>

        {/* Goods / Items Table */}
        <table className="w-full text-left border-collapse text-[8px]">
          <thead>
            <tr className="border-b border-black font-bold text-black bg-white">
              <th className="py-1 px-1 border-r border-black w-[4%] text-center">#</th>
              <th className="py-1 px-2 border-r border-black w-[31%] text-left">Description of Goods</th>
              <th className="py-1 px-1 border-r border-black w-[11%] text-center">HSN/ SAC</th>
              <th className="py-1 px-1 border-r border-black w-[8%] text-right">Quantity</th>
              <th className="py-1 px-1 border-r border-black w-[7%] text-center">Unit</th>
              <th className="py-1 px-1 border-r border-black w-[11%] text-right">Price/ unit</th>
              <th className="py-1 px-1 border-r border-black w-[13%] text-right">GST</th>
              <th className="py-1 px-2 w-[15%] text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item, idx) => {
              const qty = Number(item.quantity ?? item.qty) || 0;
              const rate = Number(item.rate ?? item.price_per_unit) || 0;
              const taxPct = Number(item.tax_pct ?? item.gst_rate) || 18;
              const taxable = Number(item.taxable_value) || (qty * rate);
              const taxAmt = Number(item.tax_amount ?? item.tax_amt) || ((taxable * taxPct) / 100);
              const amount = Number(item.total_amount ?? item.total) || (taxable + taxAmt);

              return (
                <tr key={idx} className="border-b border-black text-black">
                  <td className="py-1 px-1 border-r border-black text-center">{idx + 1}</td>
                  <td className="py-1 px-2 border-r border-black text-left">
                    <p className="font-bold text-[8px] text-black">
                      {item.item_name || (item.shade_code ? `(${item.shade_code})` : '')}
                    </p>
                    {item.shade_code && item.item_name && item.item_name !== item.shade_code && (
                      <p className="text-[6.5px] text-gray-600">({item.shade_code})</p>
                    )}
                  </td>
                  <td className="py-1 px-1 border-r border-black text-center">{item.hsn_sac || ''}</td>
                  <td className="py-1 px-1 border-r border-black text-right">{qty}</td>
                  <td className="py-1 px-1 border-r border-black text-center">{item.unit || 'pcs'}</td>
                  <td className="py-1 px-1 border-r border-black text-right">Rs. {rate.toFixed(2)}</td>
                  <td className="py-1 px-1 border-r border-black text-right">
                    <span>Rs. {taxAmt.toFixed(2)}</span>
                    <span className="block text-[6.5px] text-gray-600">({taxPct.toFixed(1)}%)</span>
                  </td>
                  <td className="py-1 px-2 text-right">Rs. {amount.toFixed(2)}</td>
                </tr>
              );
            })}

            {/* Continuous Blank Space with Vertical Lines */}
            <tr className="h-12 border-b border-black">
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td>&nbsp;</td>
            </tr>

            {/* Items Total Row */}
            <tr className="font-bold border-b border-black text-black bg-white">
              <td className="py-1 px-1 border-r border-black text-center"></td>
              <td className="py-1 px-2 border-r border-black font-bold">Total</td>
              <td className="py-1 px-1 border-r border-black"></td>
              <td className="py-1 px-1 border-r border-black text-right font-bold">{totalQty}</td>
              <td className="py-1 px-1 border-r border-black"></td>
              <td className="py-1 px-1 border-r border-black"></td>
              <td className="py-1 px-1 border-r border-black text-right">Rs. {totalGstAmt.toFixed(2)}</td>
              <td className="py-1 px-2 text-right font-bold">Rs. {grandTotal.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>

        {/* Amount in Words, Payment Mode & Amounts Summary */}
        <div className="flex border-b border-black text-[8px]">
          {/* Left: Words & Payment Mode (50%) */}
          <div className="w-1/2 border-r border-black flex flex-col justify-between">
            <div className="p-2 border-b border-black flex-1 flex flex-col justify-center">
              <span className="text-[7px] text-gray-700 block">Invoice Amount In Words</span>
              <p className="font-bold text-black capitalize mt-0.5 leading-tight text-[8.5px]">
                {amountToWords(grandTotal)}
              </p>
            </div>
            <div className="p-2">
              <span className="text-[7px] text-gray-700 block">Payment Mode</span>
              <p className="font-bold text-black mt-0.5 text-[8.5px]">{data.payment_mode || 'Credit'}</p>
            </div>
          </div>

          {/* Right: Amounts (Sub Total, Total, Received, Balance) (50%) */}
          <div className="w-1/2 flex flex-col text-[8px]">
            <div className="p-1.5 px-2 border-b border-black flex-1">
              <span className="font-bold text-black block text-[7.5px]">Amounts</span>
              <div className="flex justify-between mt-0.5 text-[8px]">
                <span className="text-black">Sub Total</span>
                <span className="text-black">Rs. {taxableTotal.toFixed(2)}</span>
              </div>
            </div>
            <div className="p-1 px-2 border-b border-black flex justify-between items-center font-bold text-[8.5px]">
              <span className="text-black">Total</span>
              <span className="text-black">Rs. {grandTotal.toFixed(2)}</span>
            </div>
            <div className="p-1 px-2 border-b border-black flex justify-between items-center text-[8px]">
              <span className="text-black">Received</span>
              <span className="text-black">Rs. {paidAmount.toFixed(2)}</span>
            </div>
            <div className="p-1 px-2 flex justify-between items-center font-bold text-[8.5px]">
              <span className="text-black">Balance</span>
              <span className="text-black">Rs. {pendingAmount.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* HSN / SAC Tax Breakdown Table */}
        <div className="border-b border-black">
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
                  <td className="py-1 px-2 border-r border-black text-right">Rs. {h.taxable.toFixed(2)}</td>
                  <td className="py-1 px-1 border-r border-black text-center">{h.rate.toFixed(1)}%</td>
                  <td className="py-1 px-2 border-r border-black text-right">Rs. {h.taxAmt.toFixed(2)}</td>
                  <td className="py-1 px-2 text-right">Rs. {h.taxAmt.toFixed(2)}</td>
                </tr>
              ))}
              <tr className="font-bold text-black bg-white">
                <td className="py-1 px-2 border-r border-black text-center font-bold">Total</td>
                <td className="py-1 px-2 border-r border-black text-right">
                  Rs. {taxableTotal.toFixed(2)}
                </td>
                <td className="py-1 px-1 border-r border-black"></td>
                <td className="py-1 px-2 border-r border-black text-right">
                  Rs. {totalGstAmt.toFixed(2)}
                </td>
                <td className="py-1 px-2 text-right">Rs. {totalGstAmt.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Footer 3-Column Box (Bank Details, Terms, Signature) */}
        <div className="flex text-[8px] leading-tight">
          {/* Column 1: Bank Details (35%) */}
          <div className="w-[35%] p-2 border-r border-black">
            <span className="font-bold text-[8.5px] text-black block mb-1">Bank Details</span>
            {(() => {
              const hasBank = Boolean(
                company.bank_name?.trim() ||
                company.account_no?.trim() ||
                company.ifsc?.trim() ||
                company.holder_name?.trim()
              );

              if (hasBank) {
                return (
                  <div className="text-[7.5px] text-black space-y-0.5">
                    {company.bank_name && <p><span className="font-bold">Name: </span>{company.bank_name}</p>}
                    {company.account_no && <p><span className="font-bold">Account No.: </span>{company.account_no}</p>}
                    {company.ifsc && <p><span className="font-bold">IFSC code: </span>{company.ifsc}</p>}
                    {company.holder_name && <p><span className="font-bold">A/C Holder: </span>{company.holder_name}</p>}
                    {company.upi_id && <p><span className="font-bold">UPI ID: </span>{company.upi_id}</p>}
                  </div>
                );
              }

              return (
                <p className="text-[7px] text-gray-600 italic leading-normal">
                  Payment terms as mutually agreed. Please contact billing entity for bank transfer or settlement details.
                </p>
              );
            })()}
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
                <p>3) Cartage , As Per Actual Bill Charges Extra.</p>
                <p>4) Final billing Will be done on the boxes/sheets/panel.</p>
              </div>
            )}
          </div>

          {/* Column 3: Signatory (28%) */}
          <div className="w-[28%] p-2 pb-2.5 flex flex-col justify-between items-center text-center min-h-[75px]">
            <span className="font-bold text-[8px] text-black">For: {company.company_name}</span>
            <div>
              <span className="text-[8px] text-black font-bold block">Authorized Signatory</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
