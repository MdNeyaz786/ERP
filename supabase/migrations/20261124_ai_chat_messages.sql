-- Migration: AI Chat History Table with 50-Message Auto-Pruning & RLS
-- Run this in your Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.ai_chat_messages (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL,
    sender TEXT NOT NULL CHECK (sender IN ('user', 'assistant')),
    message_text TEXT NOT NULL,
    draft_data JSONB DEFAULT NULL,
    receipt_data JSONB DEFAULT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for instant lookups per user ordered by time
CREATE INDEX IF NOT EXISTS idx_ai_chat_user_created ON public.ai_chat_messages(user_id, created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE public.ai_chat_messages ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own chat messages
CREATE POLICY "Users can only view their own chat messages"
    ON public.ai_chat_messages
    FOR SELECT
    USING (auth.uid() = user_id);

-- Policy: Users can only insert their own chat messages
CREATE POLICY "Users can insert their own chat messages"
    ON public.ai_chat_messages
    FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Policy: Users can only delete their own chat messages
CREATE POLICY "Users can delete their own chat messages"
    ON public.ai_chat_messages
    FOR DELETE
    USING (auth.uid() = user_id);

-- Function & Trigger: Automatically keep only the latest 50 messages per user
CREATE OR REPLACE FUNCTION prune_user_ai_chat_messages()
RETURNS TRIGGER AS $$
BEGIN
    DELETE FROM public.ai_chat_messages
    WHERE user_id = NEW.user_id
      AND id NOT IN (
          SELECT id FROM public.ai_chat_messages
          WHERE user_id = NEW.user_id
          ORDER BY created_at DESC
          LIMIT 50
      );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_prune_ai_chat_messages ON public.ai_chat_messages;
CREATE TRIGGER trigger_prune_ai_chat_messages
    AFTER INSERT ON public.ai_chat_messages
    FOR EACH ROW
    EXECUTE FUNCTION prune_user_ai_chat_messages();
