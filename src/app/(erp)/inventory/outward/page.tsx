import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import OutwardClient from './OutwardClient';
import { Loader2 } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Create Dispatch/Bill | Floor Book',
};

export default function OutwardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col items-center justify-center text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-2" />
          <p className="text-xs font-semibold">Loading Outward Dispatch...</p>
        </div>
      }
    >
      <OutwardClient />
    </Suspense>
  );
}
