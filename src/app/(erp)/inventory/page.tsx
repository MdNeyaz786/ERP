import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Master Stock | Floor Book',
};

export default function InventoryPage() {
  redirect('/admin/inventory');
}
