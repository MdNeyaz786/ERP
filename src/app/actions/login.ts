'use server';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { randomUUID } from 'crypto';

export async function signInWithPassword(formData: FormData) {
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;

  if (!email || !password) {
    return { success: false, error: 'Email and password are required.' };
  }

  const cookieStore = await cookies();
  
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_FINANCE_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: any }[]) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set({ name, value, ...options });
          });
        },
      },
    }
  );

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { success: false, error: 'Invalid credentials.' };
  }

  // Create a strict device session ID for realtime kick-out
  const deviceSessionId = randomUUID();
  
  // Save it as a strictly protected HTTP-only cookie
  cookieStore.set('erp_device_session_id', deviceSessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 86400 * 7, // 7 days
  });

  // Save the login timestamp for the 24h strict limit
  cookieStore.set('erp_session_start', Date.now().toString(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 86400, // 24 hours
  });

  // We will return success so the client can broadcast the new login event
  return { 
    success: true, 
    userId: data.user.id,
    deviceSessionId 
  };
}

export async function signOut() {
  const cookieStore = await cookies();
  
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_FINANCE_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: any }[]) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set({ name, value, ...options });
          });
        },
      },
    }
  );

  await supabase.auth.signOut();
  cookieStore.delete('erp_device_session_id');
  cookieStore.delete('erp_session_start');

  redirect('/');
}
