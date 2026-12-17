import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getFinanceClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    // =========================================================================
    // 1. AUTHENTICATION & AUTHORIZATION (Strict Server-Side Validation)
    // =========================================================================
    const cookieStore = await cookies();

    const supabaseUrl = process.env.NEXT_PUBLIC_FINANCE_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_FINANCE_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      console.error('[Archival API Security Error] Supabase environment variables missing.');
      return NextResponse.json(
        { error: 'Server misconfiguration: Authentication keys missing.' },
        { status: 500 }
      );
    }

    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Handle server-side context where cookies might be immutable
          }
        },
      },
    });

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Authentication is required to access the archival endpoint.' },
        { status: 401 }
      );
    }

    // Extract role from user metadata or app metadata
    const userRole = (
      user.user_metadata?.role ||
      user.app_metadata?.role ||
      ''
    ).toString().toUpperCase();

    const allowedRoles = ['ADMIN', 'ACCOUNTANT', 'ADMINISTRATOR'];
    if (!allowedRoles.includes(userRole)) {
      console.warn(`[Archival API Security Alert] User ${user.email} (${user.id}) with role "${userRole}" attempted unauthorized access.`);
      return NextResponse.json(
        { error: 'Unauthorized: Insufficient privileges. Access is restricted to ADMIN or ACCOUNTANT roles.' },
        { status: 401 }
      );
    }

    // =========================================================================
    // 2. SERVICE ROLE DB CLIENT (Bypasses RLS for Elevated Data Operations)
    // =========================================================================
    const db = getFinanceClient();

    // Calculate cutoff timestamp (90 days ago)
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90);
    const cutoffIso = cutoffDate.toISOString();

    console.log(`[Archival API] Authorized user ${user.email} (${userRole}) initiated archival for records older than ${cutoffIso}`);

    // =========================================================================
    // 3. FETCH OLD DATA (stock_ledger records older than 90 days)
    // =========================================================================
    let { data: recordsToArchive, error: fetchError } = await db
      .from('stock_ledger')
      .select('*')
      .lt('transaction_date', cutoffIso);

    // Fallback in case schema uses created_at instead of transaction_date
    if (fetchError && (fetchError.code === '42703' || fetchError.message?.includes('transaction_date'))) {
      const fallbackResult = await db
        .from('stock_ledger')
        .select('*')
        .lt('created_at', cutoffIso);
      recordsToArchive = fallbackResult.data;
      fetchError = fallbackResult.error;
    }

    if (fetchError) {
      console.error('[Archival API DB Error] Failed to query stock_ledger:', fetchError);
      return NextResponse.json(
        { error: `Database fetch failed: ${fetchError.message}` },
        { status: 500 }
      );
    }

    // If no records need archiving, exit gracefully
    if (!recordsToArchive || recordsToArchive.length === 0) {
      return NextResponse.json(
        { message: 'No records to archive' },
        { status: 200 }
      );
    }

    // =========================================================================
    // 4. EXTERNAL WEBHOOK TRANSMISSION (Google Sheets)
    // =========================================================================
    const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL || process.env.GOOGLE_SCRIPT_WEBHOOK_URL;
    if (!webhookUrl) {
      console.error('[Archival API Error] Webhook URL environment variable (GOOGLE_SHEETS_WEBHOOK_URL) is not defined.');
      return NextResponse.json(
        { error: 'Server configuration error: GOOGLE_SHEETS_WEBHOOK_URL is not set.' },
        { status: 500 }
      );
    }

    const webhookPayload = {
      type: 'STOCK_LEDGER_ARCHIVE',
      archived_at: new Date().toISOString(),
      triggered_by: user.email || user.id,
      records_count: recordsToArchive.length,
      records: recordsToArchive,
    };

    let webhookResponse: Response;
    try {
      webhookResponse = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(webhookPayload),
      });
    } catch (networkError: any) {
      console.error('[Archival API Network Error] Failed to connect to Google Sheets webhook:', networkError);
      return NextResponse.json(
        { error: `Webhook transmission failed: ${networkError.message}. No records were deleted.` },
        { status: 500 }
      );
    }

    // =========================================================================
    // 5. ATOMIC VERIFICATION & CONDITIONAL DELETION
    // =========================================================================
    if (webhookResponse.status !== 200 && !webhookResponse.ok) {
      const responseText = await webhookResponse.text().catch(() => 'No response body');
      console.error(`[Archival API Webhook Error] Google Sheets Webhook returned non-200 status (${webhookResponse.status}):`, responseText);
      return NextResponse.json(
        { error: `Google Sheets webhook rejected the archival payload with HTTP status ${webhookResponse.status}. Aborting database deletion.` },
        { status: 500 }
      );
    }

    // Webhook confirmed 200 OK — Proceed with deleting the EXACT transmitted IDs
    const idsToDelete = recordsToArchive
      .map((record: any) => record.id)
      .filter(Boolean);

    if (idsToDelete.length === 0) {
      return NextResponse.json(
        { message: 'Records transmitted successfully, but no valid IDs found for deletion.' },
        { status: 200 }
      );
    }

    const { error: deleteError } = await db
      .from('stock_ledger')
      .delete()
      .in('id', idsToDelete);

    if (deleteError) {
      console.error('[Archival API Critical DB Error] Webhook succeeded, but deletion from stock_ledger failed:', deleteError);
      return NextResponse.json(
        {
          error: `Archival transmission succeeded, but local purge failed: ${deleteError.message}. Records remain preserved in DB.`,
        },
        { status: 500 }
      );
    }

    console.log(`[Archival API Success] Successfully archived and purged ${idsToDelete.length} records from stock_ledger.`);

    return NextResponse.json(
      {
        success: true,
        message: `Successfully archived and purged ${idsToDelete.length} records.`,
        archived_count: idsToDelete.length,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('[Archival API Fatal Error] Unexpected exception in POST handler:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error occurred during archival process.' },
      { status: 500 }
    );
  }
}
