'use server';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { createHash } from 'crypto';

export type UserProfile = {
  id: string;
  email: string | null;
  name: string | null;
  avatar_url: string | null;
  role: string | null;
};

export async function getUserRole() {
  const cookieStore = await cookies();
  
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_FINANCE_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {}
      },
    }
  );

  const { data } = await supabase.auth.getUser();
  return data?.user?.user_metadata?.role || data?.user?.app_metadata?.role || null;
}

export async function getUserProfile(): Promise<UserProfile | null> {
  const cookieStore = await cookies();
  
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_FINANCE_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {}
      },
    }
  );

  const { data } = await supabase.auth.getUser();
  if (!data?.user) return null;

  const user = data.user;
  const meta = user.user_metadata || {};
  
  const email = user.email || null;
  const name = meta.full_name || meta.name || (email ? email.split('@')[0] : 'User');
  const gravatarUrl = email
    ? `https://www.gravatar.com/avatar/${createHash('md5').update(email.trim().toLowerCase()).digest('hex')}?s=96&d=404`
    : null;
  const avatar_url = meta.avatar_url || meta.picture || gravatarUrl;
  const role = meta.role || user.app_metadata?.role || 'STAFF';

  return {
    id: user.id,
    email,
    name,
    avatar_url,
    role,
  };
}
