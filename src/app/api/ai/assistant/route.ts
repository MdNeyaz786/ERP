import { NextRequest, NextResponse } from 'next/server';
import { getAuthClient, getFinanceClient } from '@/lib/supabase/server';
import { runAIAssistant } from '@/lib/ai/groqClient';

export async function POST(req: NextRequest) {
  try {
    // 1. Strict Supabase Authentication Guard
    const authClient = await getAuthClient();
    const { data: userData, error: authError } = await authClient.auth.getUser();

    if (authError || !userData?.user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session missing or expired.' },
        { status: 401 }
      );
    }

    const userId = userData.user.id;
    const financeDb = getFinanceClient();

    // 2. Parse request payload
    const body = await req.json();
    const { message, history, stream } = body;

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return NextResponse.json(
        { error: 'Message cannot be empty.' },
        { status: 400 }
      );
    }

    const cleanUserText = message.trim();

    // 3. Immediately save user message to Supabase ai_chat_messages
    try {
      await financeDb.from('ai_chat_messages').insert({
        user_id: userId,
        sender: 'user',
        message_text: cleanUserText,
      });
    } catch (saveUserErr) {
      console.warn('[AI Chat] Could not persist user message:', saveUserErr);
    }

    // If client explicitly requests non-streaming JSON (stream === false)
    if (stream === false) {
      const result = await runAIAssistant(cleanUserText, history || []);
      try {
        await financeDb.from('ai_chat_messages').insert({
          user_id: userId,
          sender: 'assistant',
          message_text: result.replyText,
          draft_data: result.draftForm || null,
        });
      } catch (saveAiErr) {
        console.warn('[AI Chat] Could not persist assistant response:', saveAiErr);
      }
      return NextResponse.json(result);
    }

    // 4. SSE Streaming for Live Step Progress & Instant Feedback
    const encoder = new TextEncoder();
    const customReadable = new ReadableStream({
      async start(controller) {
        try {
          const result = await runAIAssistant(
            cleanUserText,
            history || [],
            (stepProgress) => {
              // Send live progress event
              const eventPayload = `data: ${JSON.stringify({ type: 'step', ...stepProgress })}\n\n`;
              controller.enqueue(encoder.encode(eventPayload));
            }
          );

          // Persist assistant message & draft card to Supabase
          try {
            await financeDb.from('ai_chat_messages').insert({
              user_id: userId,
              sender: 'assistant',
              message_text: result.replyText,
              draft_data: result.draftForm || null,
            });
          } catch (saveAiErr) {
            console.warn('[AI Chat] Could not persist assistant message in stream:', saveAiErr);
          }

          // Send final completion event with result
          const donePayload = `data: ${JSON.stringify({ type: 'done', ...result })}\n\n`;
          controller.enqueue(encoder.encode(donePayload));
        } catch (runErr: any) {
          const errPayload = `data: ${JSON.stringify({
            type: 'error',
            error: runErr?.message || 'Error occurred while processing assistant request.',
          })}\n\n`;
          controller.enqueue(encoder.encode(errPayload));
        } finally {
          controller.close();
        }
      },
    });

    return new Response(customReadable, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (error: any) {
    console.error('AI Assistant API Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error while processing AI request.' },
      { status: 500 }
    );
  }
}
