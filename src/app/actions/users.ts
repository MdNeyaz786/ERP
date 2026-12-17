'use server';

import { revalidatePath } from 'next/cache';
import { getAuthClient, getFinanceClient } from '@/lib/supabase/server';

export type ErpUserRole = 'ADMIN' | 'ACCOUNTANT' | 'STAFF';

export interface ErpUserRecord {
  id: string;
  email: string;
  full_name: string;
  role: ErpUserRole;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
}

const VALID_ROLES: ErpUserRole[] = ['ADMIN', 'ACCOUNTANT', 'STAFF'];

function normalizeRole(raw: unknown): ErpUserRole {
  const upper = (raw || '').toString().trim().toUpperCase();
  if (upper === 'ADMIN' || upper === 'ADMINISTRATOR' || upper === 'SUPERADMIN') return 'ADMIN';
  if (upper === 'ACCOUNTANT') return 'ACCOUNTANT';
  return 'STAFF';
}

/**
 * Ensures the caller is an authenticated ADMIN in Finance Supabase Auth.
 */
async function requireAdmin(): Promise<{ ok: true; adminId: string } | { ok: false; error: string }> {
  const auth = await getAuthClient();
  const { data, error } = await auth.auth.getUser();
  if (error || !data?.user) {
    return { ok: false, error: 'Unauthorized: Please sign in again.' };
  }

  const rawRole = data.user.user_metadata?.role || data.user.app_metadata?.role || '';
  const upperRole = rawRole.toString().toUpperCase();
  if (upperRole !== 'ADMIN' && upperRole !== 'ADMINISTRATOR') {
    return { ok: false, error: 'Forbidden: Only ADMIN users can manage ERP accounts.' };
  }

  return { ok: true, adminId: data.user.id };
}

/**
 * Fetch all users from Finance Supabase Auth.
 */
export async function listErpUsers(): Promise<{
  success: boolean;
  users?: ErpUserRecord[];
  error?: string;
}> {
  try {
    const guard = await requireAdmin();
    if (!guard.ok) return { success: false, error: guard.error };

    const db = getFinanceClient();
    const { data, error } = await db.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });

    if (error) {
      return { success: false, error: error.message || 'Failed to fetch users.' };
    }

    const users: ErpUserRecord[] = (data?.users || [])
      .map((u) => {
        const meta = u.user_metadata || {};
        const appMeta = u.app_metadata || {};
        const email = u.email || '';
        const fullName =
          meta.full_name ||
          meta.name ||
          (email ? email.split('@')[0] : 'ERP User');

        return {
          id: u.id,
          email,
          full_name: fullName,
          role: normalizeRole(meta.role || appMeta.role),
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at || null,
          email_confirmed_at: u.email_confirmed_at || null,
        };
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return { success: true, users };
  } catch (err: any) {
    console.error('listErpUsers error:', err);
    return { success: false, error: err?.message || 'Unexpected error fetching users.' };
  }
}

/**
 * Create a new ERP user account in Finance Supabase Auth with role & password.
 */
export async function createErpUser(payload: {
  full_name?: string;
  email: string;
  password: string;
  role: ErpUserRole;
}): Promise<{ success: boolean; user?: ErpUserRecord; error?: string }> {
  try {
    const guard = await requireAdmin();
    if (!guard.ok) return { success: false, error: guard.error };

    const email = (payload.email || '').trim().toLowerCase();
    const password = payload.password || '';
    const fullName = (payload.full_name || '').trim() || (email ? email.split('@')[0] : 'ERP User');
    const role = (payload.role || '').toString().toUpperCase() as ErpUserRole;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    if (password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }
    if (!VALID_ROLES.includes(role)) {
      return { success: false, error: 'Invalid role selected. Must be ADMIN, ACCOUNTANT, or STAFF.' };
    }

    const db = getFinanceClient();
    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role,
      },
      app_metadata: {
        role,
      },
    });

    if (error || !data?.user) {
      return { success: false, error: error?.message || 'Failed to create user account.' };
    }

    revalidatePath('/admin/users');

    return {
      success: true,
      user: {
        id: data.user.id,
        email: data.user.email || email,
        full_name: fullName,
        role,
        created_at: data.user.created_at,
        last_sign_in_at: data.user.last_sign_in_at || null,
        email_confirmed_at: data.user.email_confirmed_at || null,
      },
    };
  } catch (err: any) {
    console.error('createErpUser error:', err);
    return { success: false, error: err?.message || 'Unexpected error creating user.' };
  }
}

/**
 * Reset or change any user's password in Finance Supabase Auth.
 */
export async function resetErpUserPassword(payload: {
  userId: string;
  newPassword: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const guard = await requireAdmin();
    if (!guard.ok) return { success: false, error: guard.error };

    const userId = (payload.userId || '').trim();
    const newPassword = payload.newPassword || '';

    if (!userId) {
      return { success: false, error: 'User ID is required.' };
    }
    if (newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters long.' };
    }

    const db = getFinanceClient();
    const { error } = await db.auth.admin.updateUserById(userId, {
      password: newPassword,
    });

    if (error) {
      return { success: false, error: error.message || 'Failed to update password.' };
    }

    revalidatePath('/admin/users');
    return { success: true };
  } catch (err: any) {
    console.error('resetErpUserPassword error:', err);
    return { success: false, error: err?.message || 'Unexpected error updating password.' };
  }
}
