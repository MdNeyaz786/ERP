import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Initialize response object
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  if (process.env.NODE_ENV === 'development' && pathname === '/admin-bypass') {
    return NextResponse.next();
  }

  // =========================================================================
  // STEP 1: SUPABASE NATIVE AUTH CHECK
  // =========================================================================
  const supabaseUrl = process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_FINANCE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    // If env vars are not set, allow bypass for initial setup
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const user = data?.user || null;

  // =========================================================================
  // STEP 1.5: STRICT 24-HOUR SESSION KILL SWITCH
  // =========================================================================
  const sessionStartCookie = request.cookies.get('erp_session_start')?.value;
  let isSessionExpired = false;

  if (user && pathname !== '/') {
    if (!sessionStartCookie) {
      isSessionExpired = true;
    } else {
      const startTime = parseInt(sessionStartCookie, 10);
      if (isNaN(startTime) || Date.now() - startTime > 86400000) {
        isSessionExpired = true;
      }
    }

    if (isSessionExpired) {
      await supabase.auth.signOut();
      const redirectUrl = new URL('/', request.url);
      const res = NextResponse.redirect(redirectUrl);
      res.cookies.delete('erp_session_start');
      res.cookies.delete('erp_device_session_id');
      return res;
    }
  }

  if (!user) {
    // If not authenticated and not on /, redirect to /
    if (pathname !== '/') {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return response;
  }

  // If already authenticated and user navigates to /, send to dashboard
  if (pathname === '/') {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  // Temporarily block Sales Register, including direct URLs.
  const temporarilyBlockedPaths = ['/sales/register'];
  if (temporarilyBlockedPaths.some((blockedPath) => pathname === blockedPath || pathname.startsWith(`${blockedPath}/`))) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  // =========================================================================
  // STEP 2: ROLE-BASED ACCESS CONTROL (RBAC) FOR /admin
  // =========================================================================
  if (pathname.startsWith('/admin')) {
    const rawRole = user.user_metadata?.role || user.app_metadata?.role || '';
    const userRole = rawRole.toString().toUpperCase();
    
    // If user is not an ADMIN, redirect them to the dashboard
    if (userRole !== 'ADMIN' && userRole !== 'ADMINISTRATOR') {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - api (API routes, unless you want to protect them here too, but /login needs API access)
     * - public files (images, icons, etc.)
     */
    '/((?!_next/static|_next/image|favicon.ico|api|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
