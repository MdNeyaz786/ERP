import { NextRequest, NextResponse } from 'next/server';
import { getAuthClient, getFinanceClient } from '@/lib/supabase/server';
import { verifyActionToken, markTokenConsumed } from '@/lib/ai/security';
import { submitOutwardChallan, createParty, checkExistingPartyByGstin } from '@/app/actions/outward';
import { createEstimate } from '@/app/actions/estimates';
import { submitInwardStock } from '@/app/actions/inward';
import { recordPayment } from '@/app/actions/ledger';

export async function POST(req: NextRequest) {
  try {
    // 1. Strict Supabase Authentication Guard
    const authClient = await getAuthClient();
    const { data: userData, error: authError } = await authClient.auth.getUser();

    if (authError || !userData?.user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session missing or expired.' },
        { status: 401 }
      );
    }

    const financeDb = getFinanceClient();

    // 2. Parse Token and optional user inline modifications
    const body = await req.json();
    const { actionToken, modifiedData } = body;

    if (!actionToken || typeof actionToken !== 'string') {
      return NextResponse.json(
        { error: 'Action token missing or invalid.' },
        { status: 400 }
      );
    }

    // 3. Cryptographic Token Verification (HMAC-SHA256, expiration, replay check)
    const verification = verifyActionToken(actionToken);
    if (!verification.valid || !verification.payload) {
      return NextResponse.json(
        { error: verification.error || 'Token verification failed.' },
        { status: 403 }
      );
    }

    const { actionType, data: originalData, draftId } = verification.payload;

    // 4. Safe Re-validation & Sanitization of User Inline Edits
    const finalData = { ...originalData };

    if (modifiedData && typeof modifiedData === 'object') {
      if (actionType === 'OUTWARD_CHALLAN' || actionType === 'OUTWARD_INVOICE') {
        if (Array.isArray(modifiedData.items) && modifiedData.items.length > 0) {
          const sanitizedItems = modifiedData.items.map((item: any) => {
            const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
            const rate = Math.max(0, Number(item.price_per_unit) || 0);
            return {
              group_name: item.group_name || 'Panel',
              shade_code: (item.shade_code || '').trim().toUpperCase(),
              item_category: item.item_category || 'Panel',
              accessory_name: item.accessory_name || null,
              quantity: qty,
              unit: item.unit || 'pcs',
              available_pcs: item.available_pcs ?? 0,
              price_per_unit: rate,
              total_amount: Math.round(qty * rate * 100) / 100,
            };
          });

          finalData.items = sanitizedItems;
          finalData.grand_total = Math.round(
            sanitizedItems.reduce((sum: number, i: any) => sum + i.total_amount, 0) * 100
          ) / 100;
        }

        if (typeof modifiedData.vehicle_no === 'string') {
          finalData.vehicle_number = modifiedData.vehicle_no.trim();
        }
      } else if (actionType === 'SALES_ESTIMATE') {
        if (Array.isArray(modifiedData.items) && modifiedData.items.length > 0) {
          const sanitizedEstimateItems = modifiedData.items.map((item: any) => {
            const qty = Math.max(1, Math.floor(Number(item.qty || item.quantity) || 1));
            const rate = Math.max(0, Number(item.rate || item.price_per_unit) || 0);
            const taxPct = Number(item.tax_pct ?? item.gst_rate ?? 18);
            const taxableValue = Math.round(qty * rate * 100) / 100;
            const taxAmt = Math.round(taxableValue * (taxPct / 100) * 100) / 100;
            const total = Math.round((taxableValue + taxAmt) * 100) / 100;

            const cleanShade = (item.shade_code || '').trim().toUpperCase();
            const itemName = (item.name || '').trim();
            const isCustom = Boolean(item.is_custom || cleanShade === 'CUSTOM' || !cleanShade);
            const displayName = itemName || (cleanShade && cleanShade !== 'CUSTOM' ? `${item.group_name || 'Panel'} - ${cleanShade} (${item.item_category || 'Panel'})` : 'Custom Item');

            return {
              name: displayName,
              shade_code: cleanShade && cleanShade !== 'CUSTOM' ? cleanShade : undefined,
              group_name: item.group_name || (isCustom ? 'Custom / Service' : 'Panel'),
              item_category: item.item_category || (isCustom ? 'Custom' : 'Panel'),
              accessory_name: item.accessory_name || undefined,
              qty,
              rate,
              taxable_value: taxableValue,
              tax_pct: taxPct,
              tax_amt: taxAmt,
              total,
              hsn_sac: item.hsn_sac || '',
              unit: item.unit || 'PCS',
            };
          });

          const totalTaxable = Math.round(
            sanitizedEstimateItems.reduce((s: number, i: any) => s + i.taxable_value, 0) * 100
          ) / 100;
          const totalTax = Math.round(
            sanitizedEstimateItems.reduce((s: number, i: any) => s + i.tax_amt, 0) * 100
          ) / 100;

          finalData.items = sanitizedEstimateItems;
          finalData.total_taxable_value = totalTaxable;
          finalData.total_tax_amount = totalTax;
          finalData.grand_total = Math.round((totalTaxable + totalTax) * 100) / 100;
        }
      } else if (actionType === 'INWARD_STOCK' || actionType === 'CREATE_ITEM') {
        if (modifiedData.shade_code && typeof modifiedData.shade_code === 'string') {
          finalData.shade_code = modifiedData.shade_code.trim().toUpperCase();
        }
        if (modifiedData.group_name && typeof modifiedData.group_name === 'string') {
          finalData.group_name = modifiedData.group_name.trim();
        }
        if (Array.isArray(modifiedData.items) && modifiedData.items.length > 0) {
          finalData.items = modifiedData.items.map((it: any) => {
            const q = Math.max(0, Math.floor(Number(it.quantity) || 0));
            const p = Math.max(0, Number(it.price_per_unit) || 0);
            return {
              ...it,
              shade_code: finalData.shade_code || it.shade_code,
              group_name: finalData.group_name || it.group_name,
              quantity: q,
              price_per_unit: p,
              total_amount: q * p,
            };
          });
          finalData.total_quantity = finalData.items.reduce((s: number, i: any) => s + i.quantity, 0);
          finalData.grand_total = finalData.items.reduce((s: number, i: any) => s + i.total_amount, 0);
        } else {
          const target = modifiedData.items?.[0] || modifiedData;
          const newQty = Math.max(0, Math.floor(Number(target.quantity ?? finalData.quantity) || 0));
          const newPrice = Math.max(0, Number(target.price_per_unit ?? finalData.price_per_unit) || 0);

          finalData.quantity = newQty;
          finalData.price_per_unit = newPrice;
          if (finalData.items && finalData.items[0]) {
            finalData.items[0].shade_code = finalData.shade_code || finalData.items[0].shade_code;
            finalData.items[0].group_name = finalData.group_name || finalData.items[0].group_name;
            finalData.items[0].quantity = newQty;
            finalData.items[0].price_per_unit = newPrice;
            finalData.items[0].total_amount = newQty * newPrice;
          }
          finalData.grand_total = newQty * newPrice;
        }
      } else if (actionType === 'CREATE_PARTY') {
        if (modifiedData.party_name && typeof modifiedData.party_name === 'string') {
          finalData.party_name = modifiedData.party_name.trim();
        }
        if (modifiedData.phone !== undefined) {
          finalData.phone = modifiedData.phone ? String(modifiedData.phone).trim() : null;
        }
        if (modifiedData.address !== undefined) {
          finalData.address = modifiedData.address ? String(modifiedData.address).trim() : null;
        }
        if (modifiedData.gstin !== undefined) {
          const cleanGst = modifiedData.gstin ? String(modifiedData.gstin).trim().toUpperCase() : null;
          if (cleanGst) {
            const existing = await checkExistingPartyByGstin(cleanGst);
            if (existing) {
              return NextResponse.json(
                { error: `Yeh GSTIN number pehle se '${existing.party_name}' ke naam se registered hai.` },
                { status: 400 }
              );
            }
          }
          finalData.gstin = cleanGst;
        }
      } else if (actionType === 'RECORD_PAYMENT') {
        if (modifiedData.amount) {
          const newAmt = Math.max(1, Math.round(Number(modifiedData.amount) || 0));
          finalData.amount = newAmt;
          finalData.grand_total = newAmt;
        }
        if (modifiedData.payment_mode) {
          const validModes = ['CASH', 'UPI', 'BANK', 'CHEQUE'];
          if (validModes.includes(modifiedData.payment_mode)) {
            finalData.payment_mode = modifiedData.payment_mode;
          }
        }
      }
    }

    let executionResult: any = null;
    let documentNumber = '';
    let documentId = '';
    let viewUrl = '';
    let downloadPdfUrl = '';

    // 5. Route to trusted server actions based on actionType
    if (actionType === 'OUTWARD_CHALLAN' || actionType === 'OUTWARD_INVOICE') {
      const isInvoice = actionType === 'OUTWARD_INVOICE' || Boolean(finalData.is_invoice_required);

      // Pre-flight live database stock verification: Block if requested qty exceeds godown stock
      const items = Array.isArray(finalData.items) ? finalData.items : [];
      for (const item of items) {
        const shadeCode = (item.shade_code || '').trim();
        const category = (item.item_category || '').trim();
        const reqQty = Number(item.quantity) || 0;

        if (reqQty <= 0) {
          return NextResponse.json(
            { error: `Item '${shadeCode}' ki quantity 0 se zyada honi chahiye.` },
            { status: 400 }
          );
        }

        let query = financeDb
          .from('godown_stock')
          .select('id, shade_code, item_category, total_pcs')
          .ilike('shade_code', shadeCode)
          .eq('is_active', true);

        if (category) {
          query = query.ilike('item_category', category);
        }

        const { data: stockRows } = await query;
        const availablePcs = stockRows?.[0]?.total_pcs ?? 0;

        if (reqQty > availablePcs) {
          return NextResponse.json(
            {
              error: `Stock kam hai: '${shadeCode}' (${category || 'Standard'}) ka godown me sirf ${availablePcs} pcs available hai, jabki ${reqQty} pcs maanga gaya hai.`,
            },
            { status: 400 }
          );
        }
      }

      const res = await submitOutwardChallan({
        ...finalData,
        vehicle_number: finalData.vehicle_number || finalData.vehicle_no || '',
        ship_to_name: finalData.ship_to_name || finalData.party_name,
        ship_to_mobile: finalData.ship_to_mobile || finalData.party_phone,
        ship_to_address: finalData.ship_to_address || finalData.party_address,
        is_invoice_required: isInvoice,
      });

      if (!res.success) {
        return NextResponse.json(
          { error: res.error || 'Challan creation failed during database transaction.' },
          { status: 400 }
        );
      }
      executionResult = res;
      const chNum = `CH-${(res.challan_number || 0).toString().padStart(4, '0')}`;
      documentNumber = res.invoice_number ? `${res.invoice_number} (${chNum})` : chNum;
      documentId = (res.invoiceId || res.challan_id || res.challanId || '').toString();
      viewUrl = res.invoiceId ? `/api/invoices/${res.invoiceId}/pdf` : `/api/challans/${res.challanId || res.challan_id}/pdf`;
      downloadPdfUrl = viewUrl;
    } else if (actionType === 'SALES_ESTIMATE') {
      const res = await createEstimate(finalData);
      if (!res.success) {
        return NextResponse.json(
          { error: 'Estimate creation failed during database transaction.' },
          { status: 400 }
        );
      }
      executionResult = res;
      documentNumber = res.estimateNo || 'EST-DRAFT';
      documentId = res.estimateId || '';
      viewUrl = `/api/estimates/${documentId}/pdf`;
      downloadPdfUrl = `/api/estimates/${documentId}/pdf`;
    } else if (actionType === 'INWARD_STOCK') {
      const itemsToInward = Array.isArray(finalData.items) && finalData.items.length > 0 ? finalData.items : [finalData];
      const results = [];

      for (const item of itemsToInward) {
        const qty = item.quantity || 0;
        if (qty > 0) {
          const res = await submitInwardStock({
            shade_code: item.shade_code || finalData.shade_code,
            group_name: item.group_name || finalData.group_name,
            item_category: item.item_category,
            accessory_name: item.accessory_name || null,
            quantity: qty,
            price_per_unit: item.price_per_unit || finalData.price_per_unit || 0,
            gst_rate: item.gst_rate || 18,
            hsn_sac: item.hsn_sac || '',
            vendor_name: finalData.vendor_name || 'Direct Factory Inward',
            vendor_bill_no: finalData.vendor_bill_no || '',
          });
          if (!res.success) {
            return NextResponse.json(
              { error: res.error || `Failed to inward ${item.item_category}` },
              { status: 400 }
            );
          }
          results.push(res);
        }
      }

      const firstShade = itemsToInward[0]?.shade_code || finalData.shade_code || 'STOCK';
      const inwardGroup = itemsToInward[0]?.group_name || finalData.group_name || '';
      executionResult = { success: true, count: results.length, shade: firstShade };
      documentNumber = `INWARD-${firstShade}`;
      viewUrl = inwardGroup
        ? `/inventory/matrix?group=${encodeURIComponent(inwardGroup)}&shade=${encodeURIComponent(firstShade)}`
        : `/inventory/matrix?shade=${encodeURIComponent(firstShade)}`;
    } else if (actionType === 'CREATE_ITEM') {
      const db = getFinanceClient();
      const items = Array.isArray(finalData.items) && finalData.items.length > 0 ? finalData.items : [];
      const createdShade = (finalData.shade_code || items[0]?.shade_code || 'NEW-ITEM').toUpperCase();
      const groupName = finalData.group_name || items[0]?.group_name || 'Fluted Panel';
      const fallbackHsn = (finalData.hsn_code || finalData.hsn_sac || '').trim();

      const results = [];
      for (const item of items) {
        const qty = item.quantity || 0;
        const itemHsn = (item.hsn_sac || fallbackHsn).trim();
        if (qty > 0) {
          // Inward pieces with full stock ledger tracking
          const res = await submitInwardStock({
            group_name: groupName,
            shade_code: createdShade,
            item_category: item.item_category,
            accessory_name: item.accessory_name || null,
            quantity: qty,
            price_per_unit: item.price_per_unit || finalData.default_price || 0,
            gst_rate: item.gst_rate || 18,
            hsn_sac: itemHsn,
            vendor_name: finalData.vendor_name || 'Initial Item Setup',
            notes: 'AI Copilot: Initial Item Setup',
          });
          if (!res.success) {
            return NextResponse.json(
              { error: res.error || `Failed to setup ${item.item_category}` },
              { status: 400 }
            );
          }
          results.push(res);
        } else {
          // If 0 pcs, register item in godown_stock with total_pcs: 0 so it exists in matrix
          const { error: insErr } = await db.from('godown_stock').insert({
            group_name: groupName,
            shade_code: createdShade,
            item_category: item.item_category,
            accessory_name: item.accessory_name || null,
            total_pcs: 0,
            default_price: item.price_per_unit || finalData.default_price || 0,
            default_gst: item.gst_rate || 18,
            hsn_code: itemHsn || null,
            is_active: true,
            group_category: finalData.group_category || 'Uncategorized',
          });
          if (insErr && insErr.code !== '23505') {
            console.warn('[CREATE_ITEM] 0-pcs row insertion warning:', insErr);
          }
        }
      }

      executionResult = { success: true, count: results.length, shade: createdShade };
      documentNumber = createdShade;
      viewUrl = `/inventory/matrix?group=${encodeURIComponent(groupName)}&shade=${encodeURIComponent(createdShade)}`;
    } else if (actionType === 'CREATE_PARTY') {
      const res = await createParty(finalData);
      executionResult = res;
      documentNumber = res.party_name;
      documentId = res.id;
      viewUrl = `/sales/ledger?partyId=${res.id}`;
    } else if (actionType === 'RECORD_PAYMENT') {
      const res = await recordPayment({
        party_id: finalData.party_id,
        invoice_id: finalData.invoice_id,
        amount: finalData.amount || finalData.grand_total,
        payment_mode: finalData.payment_mode || 'CASH',
        notes: finalData.notes,
      });
      executionResult = res;
      documentNumber = (res as any).receipt_no || 'REC-CONFIRMED';
      documentId = (res as any).id || '';
      viewUrl = `/sales/ledger?partyId=${finalData.party_id}`;
    } else {
      return NextResponse.json(
        { error: `Unknown action type: ${actionType}` },
        { status: 400 }
      );
    }

    // 6. Invalidate token so it cannot be reused (replay prevention)
    markTokenConsumed(draftId);

    // 7. Record in Audit Logs for Admin tracking
    try {
      const financeDb = getFinanceClient();
      const userEmail = userData.user.email || 'operator@floorbook.com';

      let summaryText = '';
      if (actionType === 'OUTWARD_CHALLAN' || actionType === 'OUTWARD_INVOICE') {
        const itemsStr = finalData.items
          ?.map((i: any) => `${i.quantity} pcs ${i.shade_code}`)
          .join(', ');
        summaryText = `${actionType === 'OUTWARD_INVOICE' ? 'Tax Invoice' : 'Challan'} ${documentNumber} for ${finalData.party_name} (${itemsStr || 'Items'}) • Total ₹${finalData.grand_total || 0}`;
      } else if (actionType === 'SALES_ESTIMATE') {
        const itemsStr = finalData.items
          ?.map((i: any) => `${i.qty || i.quantity} ${i.unit || 'pcs'} ${i.name || i.shade_code || 'Item'}`)
          .join(', ');
        summaryText = `Estimate ${documentNumber} for ${finalData.party_name} (${itemsStr || 'Items'}) • Total ₹${finalData.grand_total || 0}`;
      } else if (actionType === 'INWARD_STOCK') {
        const item = finalData.items?.[0] || finalData;
        summaryText = `Inward ${finalData.total_quantity || finalData.quantity || item.quantity || 0} pcs ${item.shade_code} to godown (${item.group_name || 'Stock'})`;
      } else if (actionType === 'CREATE_ITEM') {
        const shade = finalData.shade_code || finalData.items?.[0]?.shade_code || 'ITEM';
        const totalPcs = finalData.total_quantity || 0;
        summaryText = `Created new item ${shade} in godown (${finalData.group_name || 'Panel'}) with ${totalPcs} initial pcs`;
      } else if (actionType === 'CREATE_PARTY') {
        summaryText = `Registered new party ${finalData.party_name} (${finalData.phone || 'No phone'})`;
      } else if (actionType === 'RECORD_PAYMENT') {
        summaryText = `Recorded ₹${finalData.amount || finalData.grand_total} payment (${finalData.payment_mode || 'CASH'}) from ${finalData.party_name}`;
      }

      await financeDb.from('audit_logs').insert({
        user_id: userData.user.id,
        user_role: 'STAFF',
        action_type: `AI_${actionType}`,
        target: documentNumber || finalData.party_name || 'AI Action',
        details: {
          user_email: userEmail,
          action_type: actionType,
          document_number: documentNumber,
          document_id: documentId,
          party_name: finalData.party_name || '',
          amount: finalData.grand_total || finalData.amount || 0,
          summary: summaryText,
          source: 'Floor Book AI',
          view_url: viewUrl,
          download_url: downloadPdfUrl,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (auditErr) {
      console.warn('Failed to insert AI audit log:', auditErr);
    }

    const receiptData = {
      actionType,
      documentNumber,
      documentId,
      message: `${documentNumber} successfully created in Floor Book.`,
      viewUrl,
      downloadPdfUrl,
      timestamp: new Date().toISOString(),
    };

    // Update the corresponding message in ai_chat_messages to show receipt instead of pending draft
    try {
      const financeDb = getFinanceClient();
      const { data: latestDrafts } = await financeDb
        .from('ai_chat_messages')
        .select('id')
        .eq('user_id', userData.user.id)
        .eq('sender', 'assistant')
        .not('draft_data', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1);

      if (latestDrafts && latestDrafts[0]) {
        await financeDb
          .from('ai_chat_messages')
          .update({
            draft_data: null,
            receipt_data: receiptData,
          })
          .eq('id', latestDrafts[0].id);
      }
    } catch (msgErr) {
      console.warn('Failed to update ai_chat_messages with receipt:', msgErr);
    }

    return NextResponse.json({
      success: true,
      actionType,
      documentNumber,
      documentId,
      viewUrl,
      downloadPdfUrl,
      message: `${documentNumber} successfully created in Floor Book.`,
    });
  } catch (error: any) {
    console.error('Confirm Action API Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to execute confirmed action.' },
      { status: 500 }
    );
  }
}
