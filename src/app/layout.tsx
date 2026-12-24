import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import SessionWatcher from '@/components/auth/SessionWatcher';
import { ThemeProvider } from '@/components/providers/ThemeProvider';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: 'Internal Ledger Portal | Floor Book',
  description: 'Restricted access accounting & ledger control center for Floor Book B2B.',
  icons: {
    icon: '/floor-book-icon.png',
    shortcut: '/floor-book-icon.png',
    apple: '/floor-book-icon.png',
  },
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get('erp_device_session_id')?.value;
  
  let userId = null;
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_FINANCE_SUPABASE_ANON_KEY;
    if (supabaseUrl && supabaseKey) {
      const supabase = createServerClient(supabaseUrl, supabaseKey, {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: () => {},
        }
      });
      const { data } = await supabase.auth.getUser();
      userId = data?.user?.id;
    }
  } catch (err) {}
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <meta name="robots" content="noindex, nofollow, noarchive" />
        <meta name="googlebot" content="noindex, nofollow, noarchive" />
      </head>
      <body className="bg-slate-50 text-slate-900 dark:bg-[#06090e] dark:text-slate-100 font-sans antialiased min-h-screen selection:bg-blue-500/20 selection:text-blue-700 dark:selection:text-blue-300 transition-colors duration-300">
        <ThemeProvider>
          {userId && sessionId && (
            <SessionWatcher userId={userId} currentSessionId={sessionId} />
          )}
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
