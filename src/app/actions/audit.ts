'use server';

import { getFinanceClient } from '@/lib/supabase/server';
import { unstable_noStore as noStore } from 'next/cache';

export async function getAuditLogs(limit = 100) {
  noStore();
  const db = getFinanceClient();

  try {
    const { data, error } = await db
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching audit logs:', error);
      return { success: false, error: error.message };
    }

    return { success: true, logs: data || [] };
  } catch (error: any) {
    console.error('Server error fetching audit logs:', error);
    return { success: false, error: error.message };
  }
}

export type AIAuditRecord = {
  id: string | number;
  user_id: string;
  user_role: string;
  action_type: string;
  target: string;
  details: {
    user_email?: string;
    action_type?: string;
    document_number?: string;
    document_id?: string;
    party_name?: string;
    amount?: number;
    summary?: string;
    source?: string;
    view_url?: string;
    download_url?: string;
    timestamp?: string;
  };
  created_at: string;
};

export async function getAIAuditLogs(limit = 150): Promise<{
  success: boolean;
  logs?: AIAuditRecord[];
  error?: string;
}> {
  noStore();
  const db = getFinanceClient();

  try {
    const { data, error } = await db
      .from('audit_logs')
      .select('*')
      .ilike('action_type', 'AI_%')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching AI audit logs:', error);
      return { success: false, error: error.message };
    }

    return { success: true, logs: (data || []) as AIAuditRecord[] };
  } catch (error: any) {
    console.error('Server error fetching AI audit logs:', error);
    return { success: false, error: error.message };
  }
}
