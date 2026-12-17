   'use client';

import React from 'react';
import { type CompanyVisibilityConfig, DEFAULT_COMPANY_VISIBILITY } from '@/types/companyVisibility';

export interface ChallanPreviewData {
  challan_number: number | string;
  created_at?: string;
  party_name: string;
  party_phone?: string;
  party_address?: string;
  party_gstin?: string;
  party_state?: string;
  vehicle_no?: string;
  ship_to_name?: string;
  ship_to_mobile?: string;
  ship_to_address?: string;
  notes?: string;
  eway_bill_no?: string;
  visibility?: Partial<CompanyVisibilityConfig>;
  company?: any;
  items: Array<{
    shade_code: string;
    group_name?: string;
    item_category?: string;
    accessory_name?: string | null;
    quantity: number;
    price_per_unit?: number;
    gst_rate?: number;
    hsn_sac?: string;
  }>;
}

export default function ChallanPreview({
  data,
  visibility,
  id,
}: {
  data: ChallanPreviewData;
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
    ifsc_code: data.company?.ifsc_code || '',
    account_holder: data.company?.account_holder || 'Floor Book',
  };

  const totalQty = data.items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);

  const finalDealerName = data.party_name || 'Cash Customer';
  const finalShipToName = data.ship_to_name || finalDealerName;

  const dateStr = data.created_at
    ? new Date(data.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-')
    : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-');

  return (
    <div
      id={id}
      className="w-full max-w-full bg-white p-2.5 sm:p-4 text-black text-[8px] sm:text-[9px] font-sans leading-tight shadow-none border-none box-border select-none overflow-hidden"
      style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
    >
      {/* Top Document Title */}
      <h1 className="text-center font-bold text-[14px] sm:text-[16px] text-black mb-2 tracking-wide">
        Delivery Challan
      </h1>

      {/* Main Boxed Border */}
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
                <p className="text-[8px] text-black">Phone no.: {company.phone}</p>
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
            {/* Row 1: Challan No & Date */}
            <div className="flex border-b border-black flex-1 min-h-[22px]">
              <div className="w-1/2 p-1.5 border-r border-black flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Challan No.</span>
                <span className="font-bold text-[8.5px] text-black">{data.challan_number}</span>
              </div>
              <div className="w-1/2 p-1.5 flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Date</span>
                <span className="font-bold text-[8.5px] text-black">{dateStr}</span>
              </div>
            </div>

            {/* Row 2: Place of Supply & Vehicle No */}
            <div className="flex border-b border-black flex-1 min-h-[22px]">
              <div className="w-1/2 p-1.5 border-r border-black flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Place of Supply</span>
                <span className="font-bold text-[8.5px] text-black">{data.party_state || '06-Haryana'}</span>
              </div>
              <div className="w-1/2 p-1.5 flex flex-col justify-center">
                <span className="text-[7px] text-gray-700">Vehicle Number</span>
                <span className="font-bold text-[8.5px] text-black uppercase">{data.vehicle_no || '-'}</span>
              </div>
            </div>

            {/* Row 3: Delivery Location */}
            <div className="p-1.5 flex flex-col justify-center flex-1 min-h-[22px]">
              <span className="text-[7px] text-gray-700">Delivery location</span>
              <span className="font-bold text-[8px] text-black leading-tight break-words uppercase">
                {data.ship_to_address || data.party_address || '-'}
              </span>
            </div>
          </div>
        </div>

        {/* ROW 2: Parties (50% Bill To | 50% Ship To) */}
        <div className="flex border-b border-black text-[8px]">
          {/* Bill To */}
          <div className="w-1/2 p-2 border-r border-black">
            <span className="text-[8.5px] font-bold text-black block mb-1">Bill To</span>
            <p className="font-bold text-[9.5px] uppercase text-black mb-0.5">{finalDealerName}</p>
            {data.party_phone && <p className="text-black">Contact No.: {data.party_phone}</p>}
            {data.party_gstin && <p className="text-black">GSTIN Number: {data.party_gstin}</p>}
            <p className="text-black">State: {data.party_state || '06-Haryana'}</p>
          </div>

          {/* Ship To */}
          <div className="w-1/2 p-2">
            <span className="text-[8.5px] font-bold text-black block mb-1">Ship To</span>
            <p className="text-black font-bold uppercase">{finalShipToName}</p>
            {(data.ship_to_mobile || data.party_phone) && (
              <p className="text-black">Mob - {data.ship_to_mobile || data.party_phone}</p>
            )}
            {(data.ship_to_address || data.party_address) && (
              <p className="text-black">Add - {data.ship_to_address || data.party_address}</p>
            )}
          </div>
        </div>

        {/* ROW 3: Table */}
        <table className="w-full text-left border-collapse text-[8px]">
          <thead>
            <tr className="border-b border-black font-bold text-black bg-white">
              <th className="py-1 px-1 border-r border-black w-[4%] text-center">#</th>
              <th className="py-1 px-2 border-r border-black w-[56%] text-left">Description of Goods</th>
              <th className="py-1 px-1 border-r border-black w-[18%] text-center">HSN/SAC</th>
              <th className="py-1 px-1 w-[22%] text-center">Quantity</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item, idx) => {
              const qty = Number(item.quantity) || 0;

              return (
                <tr key={idx} className="border-b border-black text-black">
                  <td className="py-1 px-1 border-r border-black text-center">{idx + 1}</td>
                  <td className="py-1 px-2 border-r border-black text-left font-bold">
                    {item.shade_code} {item.group_name ? `(${item.group_name})` : ''}
                  </td>
                  <td className="py-1 px-1 border-r border-black text-center">{item.hsn_sac || '-'}</td>
                  <td className="py-1 px-1 border-r border-black text-center">{qty}</td>
                </tr>
              );
            })}

            {/* Continuous Blank Space with Vertical Lines */}
            <tr style={{ height: `${Math.max(16, 60 - data.items.length * 6)}px` }} className="border-b border-black">
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
              <td className="border-r border-black">&nbsp;</td>
            </tr>

            <tr className="font-bold border-b border-black text-black bg-white">
              <td colSpan={3} className="py-1 px-2 border-r border-black font-bold">Total Quantity</td>
              <td className="py-1 px-1 text-center font-bold">{totalQty}</td>
            </tr>
          </tbody>
        </table>

        {/* Footer 3-Column Box (Bank Details, Terms, Signature) */}
        <div className="flex text-[8px] leading-tight">
          {/* Bank Details (35%) */}
          <div className="w-[35%] p-2 border-r border-black">
            <span className="font-bold text-[8.5px] text-black block mb-1">Bank Details</span>
            {vis.showBankDetails ? (
              <div className="text-[7.5px] text-black space-y-0.5">
                <p><span className="font-bold">Name: </span>{company.bank_name}</p>
                <p><span className="font-bold">Account No.: </span>{company.account_no}</p>
                <p><span className="font-bold">IFSC code: </span>{company.ifsc_code}</p>
                <p><span className="font-bold">A/C Holder: </span>{company.account_holder}</p>
              </div>
            ) : (
              <p className="text-[7px] text-gray-500 italic">Bank details hidden per visibility settings.</p>
            )}
          </div>

          {/* Terms & Conditions (37%) */}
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

          {/* Signatory (28%) */}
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
