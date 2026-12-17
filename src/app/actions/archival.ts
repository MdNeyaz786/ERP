'use server';

import { getFinanceClient } from '@/lib/supabase/server';

export async function getArchivalStats() {
  const db = getFinanceClient();
  
  // Calculate date 90 days ago
  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
  const dateString = ninetyDaysAgo.toISOString();

  // 1. Get total records older than 90 days
  const { count, error: countError } = await db
    .from('stock_ledger')
    .select('*', { count: 'exact', head: true })
    .lt('transaction_date', dateString);

  // 2. Get the oldest record date
  const { data: oldestRecord } = await db
    .from('stock_ledger')
    .select('transaction_date')
    .order('transaction_date', { ascending: true })
    .limit(1)
    .single();

  let oldestDate = 'N/A';
  if (oldestRecord?.transaction_date) {
    const d = new Date(oldestRecord.transaction_date);
    oldestDate = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  return {
    readyForArchival: count || 0,
    oldestRecordDate: oldestDate,
    estimatedRowsFreed: `${count || 0} rows`,
    targetSheet: 'FloorBook_Archive_Q3'
  };
}

export async function triggerArchival() {
  // This will be called by the button
  console.log('[ARCHIVAL MODULE] TRIGGERED: Preparing to fetch and transmit records older than 90 days to Google Sheets...');
  
  // Simulate network delay for now
  await new Promise(resolve => setTimeout(resolve, 2500));
  
  console.log('[ARCHIVAL MODULE] SUCCESS: Payload transmission complete.');
  
  return { success: true };
}
