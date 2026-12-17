'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export interface BusinessPartyRecord {
  id: string;
  party_name: string;
  phone: string | null;
  address: string | null;
  gstin: string | null;
  state: string | null;
  created_at: string;
  challan_count?: number;
  estimate_count?: number;
}

export interface GlobalSearchPartyItem {
  id: string;
  party_name: string;
  phone: string | null;
  address: string | null;
  gstin: string | null;
  state: string | null;
}

/**
 * Global Search for Navbar to lookup parties by name, phone, gstin, state, or address
 */
export async function searchGlobalParties(query: string): Promise<GlobalSearchPartyItem[]> {
  if (!query || query.trim().length === 0) return [];
  const cleanQ = query.trim();
  const db = getFinanceClient();

  try {
    const { data, error } = await db
      .from('business_parties')
      .select('id, party_name, phone, address, gstin, state')
      .or(`party_name.ilike.%${cleanQ}%,phone.ilike.%${cleanQ}%,gstin.ilike.%${cleanQ}%,address.ilike.%${cleanQ}%,state.ilike.%${cleanQ}%`)
      .order('party_name', { ascending: true })
      .limit(10);

    if (error) {
      console.error('searchGlobalParties error:', error);
      throw new Error(error.message || 'Database party search query failed');
    }

    return (data || []).map((p: any) => ({
      id: p.id,
      party_name: p.party_name,
      phone: p.phone,
      address: p.address,
      gstin: p.gstin,
      state: p.state,
    }));
  } catch (err: any) {
    console.error('searchGlobalParties exception:', err);
    throw err;
  }
}

export interface UpdatePartyPayload {
  party_name: string;
  phone?: string | null;
  address?: string | null;
  gstin?: string | null;
  state?: string | null;
}

/**
 * Fetch all parties with optional search filtering and transaction stats
 */
export async function getAdminParties(searchQuery?: string): Promise<BusinessPartyRecord[]> {
  const db = getFinanceClient();

  let query = db
    .from('business_parties')
    .select(`
      id,
      party_name,
      phone,
      address,
      gstin,
      state,
      created_at
    `)
    .order('party_name', { ascending: true });

  if (searchQuery && searchQuery.trim().length > 0) {
    const q = searchQuery.trim();
    query = query.or(`party_name.ilike.%${q}%,phone.ilike.%${q}%,gstin.ilike.%${q}%,state.ilike.%${q}%,address.ilike.%${q}%`);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Failed to fetch business parties:', error);
    throw new Error('Failed to fetch business parties');
  }

  if (!data) return [];

  // Fetch count of delivery challans per party to display activity stats
  const partyIds = data.map((p) => p.id);
  const challanCountMap = new Map<string, number>();

  if (partyIds.length > 0) {
    const { data: challans } = await db
      .from('delivery_challans')
      .select('party_id')
      .in('party_id', partyIds);

    if (challans) {
      for (const ch of challans) {
        if (ch.party_id) {
          challanCountMap.set(ch.party_id, (challanCountMap.get(ch.party_id) || 0) + 1);
        }
      }
    }
  }

  return data.map((p) => ({
    ...p,
    challan_count: challanCountMap.get(p.id) || 0,
  }));
}

/**
 * Update an existing business party details
 */
export async function updateBusinessParty(
  partyId: string,
  payload: UpdatePartyPayload
): Promise<{ success: boolean; party?: BusinessPartyRecord; error?: string }> {
  if (!partyId) {
    return { success: false, error: 'Party ID is required' };
  }

  if (!payload.party_name || payload.party_name.trim().length === 0) {
    return { success: false, error: 'Party Name is required' };
  }

  const db = getFinanceClient();

  const formattedGstin = payload.gstin?.trim() ? payload.gstin.trim().toUpperCase() : null;
  const formattedPhone = payload.phone?.trim() ? payload.phone.trim() : null;

  const { data, error } = await db
    .from('business_parties')
    .update({
      party_name: payload.party_name.trim(),
      phone: formattedPhone,
      address: payload.address?.trim() || null,
      gstin: formattedGstin,
      state: payload.state?.trim() || null,
    })
    .eq('id', partyId)
    .select()
    .single();

  if (error) {
    console.error('Failed to update business party:', error);
    return { success: false, error: error.message || 'Failed to update party details' };
  }

  revalidatePath('/admin/parties');
  revalidatePath('/sales/ledger');
  revalidatePath('/sales/register');
  revalidatePath('/inventory/outward');
  revalidatePath('/sales/estimates');

  return { success: true, party: data };
}

/**
 * Delete a business party (with foreign key safety check)
 */
export async function deleteBusinessParty(
  partyId: string
): Promise<{ success: boolean; error?: string }> {
  if (!partyId) {
    return { success: false, error: 'Party ID is required' };
  }

  const db = getFinanceClient();

  // Check if linked with delivery_challans
  const { data: linkedChallans } = await db
    .from('delivery_challans')
    .select('id')
    .eq('party_id', partyId)
    .limit(1);

  if (linkedChallans && linkedChallans.length > 0) {
    return {
      success: false,
      error: 'Cannot delete this party because transactions / delivery challans are linked to it.',
    };
  }

  // Check if linked with estimates
  const { data: linkedEstimates } = await db
    .from('estimates')
    .select('id')
    .eq('party_id', partyId)
    .limit(1);

  if (linkedEstimates && linkedEstimates.length > 0) {
    return {
      success: false,
      error: 'Cannot delete this party because quotation estimates are linked to it.',
    };
  }

  const { error } = await db
    .from('business_parties')
    .delete()
    .eq('id', partyId);

  if (error) {
    console.error('Failed to delete business party:', error);
    return { success: false, error: error.message || 'Failed to delete party' };
  }

  revalidatePath('/admin/parties');
  revalidatePath('/sales/ledger');
  return { success: true };
}
