import { NextRequest, NextResponse } from 'next/server';
import { getAuthClient, getFinanceClient } from '@/lib/supabase/server';

/**
 * GET /api/ai/chat-history
 * Fetch the last 50 conversational messages for the authenticated user.
 * Guarantees 100% isolation between User A and User B.
 */
export async function GET() {
  try {
    const authClient = await getAuthClient();
    const { data: userData, error: authError } = await authClient.auth.getUser();

    if (authError || !userData?.user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session missing or expired.' },
        { status: 401 }
      );
    }

    const userId = userData.user.id;
    const db = getFinanceClient();

    const { data, error } = await db
      .from('ai_chat_messages')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      // If table is not yet created in Supabase, return empty list gracefully
      if (error.code === '42P01') {
        return NextResponse.json({ success: true, messages: [] });
      }
      console.warn('[AI Chat History] Fetch error:', error);
      return NextResponse.json({ success: true, messages: [] });
    }

    // Format and return in chronological order
    const formatted = (data || []).reverse().map((row: any) => ({
      id: row.id,
      sender: row.sender,
      text: row.message_text,
      draftForm: row.draft_data || null,
      confirmedReceipt: row.receipt_data || null,
      created_at: row.created_at,
    }));

    return NextResponse.json({ success: true, messages: formatted });
  } catch (err: any) {
    console.error('[AI Chat History GET Error]:', err);
    return NextResponse.json({ success: true, messages: [] });
  }
}

/**
 * POST /api/ai/chat-history
 * Save a new chat message for the authenticated user and prune messages beyond 50.
 */
export async function POST(req: NextRequest) {
  try {
    const authClient = await getAuthClient();
    const { data: userData, error: authError } = await authClient.auth.getUser();

    if (authError || !userData?.user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session missing or expired.' },
        { status: 401 }
      );
    }

    const userId = userData.user.id;
    const body = await req.json();
    const { sender, text, draftForm, confirmedReceipt } = body;

    if (!sender || !text) {
      return NextResponse.json(
        { error: 'sender and text are required fields.' },
        { status: 400 }
      );
    }

    const db = getFinanceClient();

    // 1. Insert new message record
    const { error: insertError } = await db.from('ai_chat_messages').insert({
      user_id: userId,
      sender,
      message_text: text,
      draft_data: draftForm || null,
      receipt_data: confirmedReceipt || null,
    });

    if (insertError) {
      if (insertError.code === '42P01') {
        // Table not yet created in Supabase - return ok so client localStorage still works
        return NextResponse.json({ success: true, pendingMigration: true });
      }
      console.warn('[AI Chat History] Insert error:', insertError);
      return NextResponse.json({ success: false, error: insertError.message });
    }

    // 2. Auto-prune messages beyond 50 for this user
    try {
      const { data: recent50 } = await db
        .from('ai_chat_messages')
        .select('id')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (recent50 && recent50.length >= 50) {
        const keepIds = recent50.map((r: any) => r.id);
        await db
          .from('ai_chat_messages')
          .delete()
          .eq('user_id', userId)
          .not('id', 'in', `(${keepIds.map((id: string) => `"${id}"`).join(',')})`);
      }
    } catch (pruneErr) {
      console.warn('[AI Chat History Prune Error]:', pruneErr);
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[AI Chat History POST Error]:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to save message' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/ai/chat-history
 * Clear all chat history for the authenticated user.
 */
export async function DELETE() {
  try {
    const authClient = await getAuthClient();
    const { data: userData, error: authError } = await authClient.auth.getUser();

    if (authError || !userData?.user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session missing or expired.' },
        { status: 401 }
      );
    }

    const userId = userData.user.id;
    const db = getFinanceClient();

    const { error } = await db.from('ai_chat_messages').delete().eq('user_id', userId);

    if (error && error.code !== '42P01') {
      console.warn('[AI Chat History DELETE Error]:', error);
      return NextResponse.json({ success: false, error: error.message });
    }

    return NextResponse.json({ success: true, message: 'Chat history cleared.' });
  } catch (err: any) {
    console.error('[AI Chat History DELETE Error]:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to clear chat' },
      { status: 500 }
    );
  }
}
