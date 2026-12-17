import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import EstimateLedgerClient from './EstimateLedgerClient';
import { Loader2 } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Estimate Ledger | Floor Book',
  description: 'Audit history and ledger of sales estimates, client quotations, and billing totals.',
};

export default function EstimateLedgerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[80vh] flex flex-col items-center justify-center text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-2" />
          <p className="text-xs font-semibold">Loading Estimates Ledger...</p>
        </div>
      }
    >
      <EstimateLedgerClient />
    </Suspense>
  );
}
