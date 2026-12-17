'use client';

import { useEffect } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { signOut } from '@/app/actions/login';

export default function SessionWatcher({ 
  userId, 
  currentSessionId 
}: { 
  userId: string, 
  currentSessionId: string 
}) {
  useEffect(() => {
    if (!userId || !currentSessionId) return;

    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_FINANCE_SUPABASE_ANON_KEY!
    );

    const channel = supabase.channel(`user-${userId}`);

    channel
      .on(
        'broadcast',
        { event: 'new_login' },
        async (payload) => {
          // If a new login occurs and the session ID doesn't match this device, kick them out
          if (payload.payload?.sessionId && payload.payload.sessionId !== currentSessionId) {
            console.warn('Session terminated: New login detected from another device.');
            await signOut();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, currentSessionId]);

  return null;
}
