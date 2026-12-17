import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import EstimatesClient from './EstimatesClient';
import { Loader2 } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Estimates | Floor Book',
};

export default function EstimatesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col items-center justify-center text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin text-amber-500 mb-2" />
          <p className="text-xs font-semibold">Loading Quotations...</p>
        </div>
      }
    >
      <EstimatesClient />
    </Suspense>
  );
}
