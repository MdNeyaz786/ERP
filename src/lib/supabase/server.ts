import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

/**
 * 1. AUTH SUPABASE CLIENT (Finance Supabase Auth)
 * Connects to the Finance Supabase project using @supabase/ssr with cookies
 * to read session and user.user_metadata.role / user.app_metadata.role.
 */
export async function getAuthClient() {
  const cookieStore = await cookies();

  const supabaseUrl = process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL || 'https://placeholder.supabase.co';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_FINANCE_SUPABASE_ANON_KEY || 'placeholder-anon-key';
  let cookieDomain = process.env.SUPABASE_COOKIE_DOMAIN || undefined;
  if (cookieDomain === 'localhost') cookieDomain = undefined;

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, {
              ...options,
              ...(cookieDomain ? { domain: cookieDomain } : {}),
            });
          });
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if you have middleware refreshing user sessions.
        }
      },
    },
  });
}

/**
 * 2. FINANCE SUPABASE CLIENT (Dedicated Finance DB)
 * Connects to the dedicated accounting database using Service Role key
 * for elevated queries, ledger records, and PIN validation against `portal_access_keys`.
 */
export function getFinanceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL || 'https://placeholder-finance.supabase.co';
  const serviceRoleKey = process.env.FINANCE_SUPABASE_SERVICE_ROLE_KEY || 'placeholder-service-key';

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
