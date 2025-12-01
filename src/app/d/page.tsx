'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, InventoryItem, User, Reseller } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import MonthlySummary from '@/components/dashboard/monthly-summary';
import dynamic from 'next/dynamic';

const DataTable = dynamic(() => import('@/app/dashboard/data-table').then(mod => mod.DataTable), {
  loading: () => <Skeleton className="h-96 w-full" />,
  ssr: false
});

type DropshipperDashboardPageProps = {
  user: User | null;
};

export default function DropshipperDashboardPage({ user }: DropshipperDashboardPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  
  useEffect(() => {
    if (!user) return;

    // For dropshippers, we filter orders by their user ID matching the resellerId
    const ordersQuery = query(collection(db, 'orders'), where('resellerId', '==', user.id));
    const unsubOrders = onSnapshot(ordersQuery, (snapshot) => {
      setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      setLoading(false);
    });

    const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
        setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
    });

    return () => {
      unsubOrders();
      unsubInventory();
    };
  }, [user]);

  const { monthlyOrders } = useMemo(() => {
    const monthStart = new Date(new Date().setDate(1));
    const monthlyOrders = orders.filter(order => new Date(order.date) >= monthStart);
    return { monthlyOrders };
  }, [orders]);

  if(loading) {
    return (
        <div className="flex min-h-screen w-full flex-col p-4 sm:p-6">
            <Skeleton className="h-24 w-full mb-4" />
            <Skeleton className="h-96 w-full" />
        </div>
    )
  }

  return (
    <div className="flex min-h-screen w-full flex-col">
        <header className="flex flex-col items-center justify-center py-6">
            <h1 className="text-4xl font-bold tracking-tighter">DROPTROИYX</h1>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
                by 
                <span className="font-gebola text-lg">
                    <span className="text-primary">a.</span>
                </span>
            </p>
        </header>

        <main className="flex flex-1 flex-col gap-4 py-4">
            <MonthlySummary orders={monthlyOrders} expenses={[]} inventory={[]} suppliers={[]} tasks={[]} />
            <DataTable
                orders={orders}
                selectedRows={selectedRows}
                setSelectedRows={setSelectedRows}
                expenses={[]}
                inventory={inventory}
                orderTypeFilter="dropship"
                user={user}
            />
        </main>
    </div>
  );
}
