import React from 'react';
import { getAuthClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import LoginForm from '@/app/login/LoginForm';
import { Suspense } from 'react';

export const metadata = {
  title: 'Secure Login | Floor Book',
  description: 'Restricted internal access portal.',
};

export default async function RootLoginPage() {
  // Check if an active authenticated session exists
  const supabase = await getAuthClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (user) {
    // If logged in, send to internal dashboard immediately
    redirect('/dashboard');
  }

  // If not logged in, render the clean login UI
  return (
    <div className="min-h-screen bg-[#06090e] flex flex-col items-center justify-center p-4 relative overflow-hidden font-sans">
      {/* Top Ambient Glow matching current aesthetic */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-gradient-to-b from-amber-500/10 via-amber-500/5 to-transparent blur-[140px] pointer-events-none" />
      
      <div className="w-full max-w-md relative z-10">
        <Suspense fallback={<div className="flex justify-center p-8"><span className="text-white text-sm">Loading login...</span></div>}>
          <LoginForm />
        </Suspense>
      </div>

      <div className="absolute bottom-6 text-[10px] text-slate-600 font-mono text-center w-full z-10">
        &copy; {new Date().getFullYear()} Floor Book B2B Accounting Portal. Confidential.
      </div>
    </div>
  );
}
