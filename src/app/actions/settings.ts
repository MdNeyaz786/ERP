'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import type { CompanySettings } from '@/types/erp';

export interface UpdateCompanySettingsPayload {
  company_name?: string;
  address?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  state?: string;
  logo_url?: string | null;
  bank_name?: string;
  account_no?: string;
  ifsc_code?: string;
  account_holder?: string;
  bank_details?: {
    bank_name?: string;
    account_no?: string;
    ifsc_code?: string;
    account_holder?: string;
    branch?: string;
  };
  upi_id?: string;
  terms_conditions?: string;
  eway_username?: string;
  eway_password?: string;
  is_active?: boolean;
}

const DEFAULT_COMPANY_FALLBACK: CompanySettings = {
  id: 1,
  company_name: 'FLOOR BOOK',
  address: '',
  phone: '',
  email: '',
  gstin: '',
  state: '06-Haryana',
  logo_url: null,
  bank_name: '',
  account_no: '',
  ifsc_code: '',
  account_holder: '',
  terms_conditions: '1. Goods once sold will not be taken back.\n2. Cartage as per actuals extra.',
  upi_id: '',
  is_active: true,
};

/**
 * Server Action: Fetch All Company Profiles
 */
export async function getAllCompanies(): Promise<CompanySettings[]> {
  try {
    const db = getFinanceClient();
    const { data, error } = await db
      .from('company_settings')
      .select('*')
      .order('id', { ascending: true });

    if (error) {
      console.error('Error fetching all companies:', error);
      return [DEFAULT_COMPANY_FALLBACK];
    }

    if (!data || data.length === 0) {
      // Auto seed default row
      await db.from('company_settings').upsert(DEFAULT_COMPANY_FALLBACK);
      return [DEFAULT_COMPANY_FALLBACK];
    }

    return data.map((c) => ({
      ...c,
      is_active: c.is_active !== false,
    })) as CompanySettings[];
  } catch (err) {
    console.error('Unexpected error in getAllCompanies:', err);
    return [DEFAULT_COMPANY_FALLBACK];
  }
}

/**
 * Server Action: Fetch Active Company Profiles
 */
export async function getActiveCompanies(): Promise<CompanySettings[]> {
  try {
    const all = await getAllCompanies();
    const active = all.filter((c) => c.is_active !== false);
    return active.length > 0 ? active : all;
  } catch (err) {
    console.error('Unexpected error in getActiveCompanies:', err);
    return [DEFAULT_COMPANY_FALLBACK];
  }
}

/**
 * Server Action: Fetch Company Settings by ID (or first active company)
 */
export async function getCompanySettings(id?: number): Promise<CompanySettings | null> {
  try {
    const db = getFinanceClient();
    let query = db.from('company_settings').select('*');

    if (id) {
      query = query.eq('id', id);
    } else {
      query = query.order('id', { ascending: true }).limit(1);
    }

    const { data, error } = await query.maybeSingle();

    if (error || !data) {
      if (!id || id === 1) {
        return DEFAULT_COMPANY_FALLBACK;
      }
      return null;
    }

    return {
      ...data,
      is_active: data.is_active !== false,
    } as CompanySettings;
  } catch (err) {
    console.error('Unexpected error in getCompanySettings:', err);
    return DEFAULT_COMPANY_FALLBACK;
  }
}

/**
 * Server Action: Create a New Company Profile
 */
export async function createCompany(payload: UpdateCompanySettingsPayload) {
  try {
    const db = getFinanceClient();

    // Find next available ID
    const { data: existing } = await db
      .from('company_settings')
      .select('id')
      .order('id', { ascending: false })
      .limit(1);

    const nextId = existing && existing.length > 0 ? Number(existing[0].id) + 1 : 1;

    const newCompanyData = {
      id: nextId,
      company_name: payload.company_name?.trim() || 'New Company',
      address: payload.address?.trim() || '',
      phone: payload.phone?.trim() || '',
      email: payload.email?.trim() || '',
      gstin: payload.gstin?.trim() || '',
      state: payload.state?.trim() || '06-Haryana',
      logo_url: payload.logo_url || null,
      bank_name: payload.bank_name?.trim() || '',
      account_no: payload.account_no?.trim() || '',
      ifsc_code: payload.ifsc_code?.trim() || '',
      account_holder: payload.account_holder?.trim() || '',
      upi_id: payload.upi_id?.trim() || '',
      terms_conditions: payload.terms_conditions?.trim() || '',
      eway_username: payload.eway_username?.trim() || '',
      eway_password: payload.eway_password?.trim() || '',
      is_active: payload.is_active !== false,
    };

    const { data, error } = await db
      .from('company_settings')
      .insert(newCompanyData)
      .select('*')
      .single();

    if (error) {
      console.error('Error creating company profile:', error);
      return { success: false, error: error.message };
    }

    revalidatePath('/admin/settings');
    revalidatePath('/sales', 'layout');
    revalidatePath('/inventory', 'layout');

    return { success: true, data: data as CompanySettings };
  } catch (err: any) {
    console.error('Unexpected error creating company profile:', err);
    return { success: false, error: err?.message || 'Failed to create company profile' };
  }
}

/**
 * Server Action: Update Company Profile by ID
 */
export async function updateCompany(id: number, payload: UpdateCompanySettingsPayload) {
  try {
    const db = getFinanceClient();

    const updateData: Record<string, any> = {
      ...(payload.company_name !== undefined && { company_name: payload.company_name }),
      ...(payload.address !== undefined && { address: payload.address }),
      ...(payload.phone !== undefined && { phone: payload.phone }),
      ...(payload.email !== undefined && { email: payload.email }),
      ...(payload.gstin !== undefined && { gstin: payload.gstin }),
      ...(payload.state !== undefined && { state: payload.state }),
      ...(payload.logo_url !== undefined && { logo_url: payload.logo_url }),
      ...(payload.upi_id !== undefined && { upi_id: payload.upi_id }),
      ...(payload.terms_conditions !== undefined && { terms_conditions: payload.terms_conditions }),
      ...(payload.eway_username !== undefined && { eway_username: payload.eway_username }),
      ...(payload.eway_password !== undefined && { eway_password: payload.eway_password }),
      ...(payload.is_active !== undefined && { is_active: payload.is_active }),
    };

    if (payload.bank_details) {
      if (payload.bank_details.bank_name !== undefined) updateData.bank_name = payload.bank_details.bank_name;
      if (payload.bank_details.account_no !== undefined) updateData.account_no = payload.bank_details.account_no;
      if (payload.bank_details.ifsc_code !== undefined) updateData.ifsc_code = payload.bank_details.ifsc_code;
      if (payload.bank_details.account_holder !== undefined) updateData.account_holder = payload.bank_details.account_holder;
    } else {
      if (payload.bank_name !== undefined) updateData.bank_name = payload.bank_name;
      if (payload.account_no !== undefined) updateData.account_no = payload.account_no;
      if (payload.ifsc_code !== undefined) updateData.ifsc_code = payload.ifsc_code;
      if (payload.account_holder !== undefined) updateData.account_holder = payload.account_holder;
    }

    const { data, error } = await db
      .from('company_settings')
      .update(updateData)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      console.error('Error updating company settings:', error);
      return { success: false, error: error.message };
    }

    revalidatePath('/admin/settings');
    revalidatePath('/sales', 'layout');
    revalidatePath('/inventory', 'layout');

    return { success: true, data: data as CompanySettings };
  } catch (err: any) {
    console.error('Unexpected error updating company settings:', err);
    return { success: false, error: err?.message || 'Failed to update company settings' };
  }
}

/**
 * Server Action: Legacy wrapper for updateCompanySettings (ID 1 default)
 */
export async function updateCompanySettings(payload: UpdateCompanySettingsPayload) {
  return updateCompany(1, payload);
}

/**
 * Server Action: Toggle Company Active Status
 */
export async function toggleCompanyActive(id: number, isActive: boolean) {
  try {
    const db = getFinanceClient();
    const { error } = await db
      .from('company_settings')
      .update({ is_active: isActive })
      .eq('id', id);

    if (error) throw error;

    revalidatePath('/admin/settings');
    revalidatePath('/sales', 'layout');
    revalidatePath('/inventory', 'layout');

    return { success: true };
  } catch (err: any) {
    console.error('Error toggling company active status:', err);
    return { success: false, error: err?.message || 'Failed to toggle active status' };
  }
}

/**
 * Server Action: Delete Company Profile
 */
export async function deleteCompany(id: number) {
  try {
    const db = getFinanceClient();

    // Check count first
    const { count, error: countErr } = await db
      .from('company_settings')
      .select('*', { count: 'exact', head: true });

    if (count && count <= 1) {
      return { success: false, error: 'Cannot delete the only company profile. At least one company must exist.' };
    }

    const { error } = await db
      .from('company_settings')
      .delete()
      .eq('id', id);

    if (error) throw error;

    revalidatePath('/admin/settings');
    revalidatePath('/sales', 'layout');
    revalidatePath('/inventory', 'layout');

    return { success: true };
  } catch (err: any) {
    console.error('Error deleting company profile:', err);
    return { success: false, error: err?.message || 'Failed to delete company profile' };
  }
}
