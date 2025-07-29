'use client';
import { useState } from 'react';
import type { Order } from '@/types';
import { initialOrders } from '@/lib/data';

import Header from '@/components/dashboard/header';
import AnalyticsSection from '@/components/dashboard/analytics-section';
import { DataTable } from '@/components/dashboard/data-table';

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  return (
    <div className="flex min-h-screen w-full flex-col bg-muted/40">
      <Header orders={orders} />
      <main className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
        <AnalyticsSection orders={orders} />
        <DataTable
          orders={orders}
          setOrders={setOrders}
          selectedRows={selectedRows}
          setSelectedRows={setSelectedRows}
        />
      </main>
    </div>
  );
}
