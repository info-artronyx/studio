
'use client';
import { useState, useEffect } from 'react';
import type { Order, Expense, CashTransaction, InventoryItem, Supplier, Reseller, User } from '@/types';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import MonthlySummary from '@/components/dashboard/monthly-summary';
import FraudReportSection from '@/components/dashboard/fraud-report-section';
import DashboardCashFlow from '@/components/dashboard/dashboard-cash-flow';
import AnalyticsSection from '@/components/dashboard/analytics-section';
import dynamic from 'next/dynamic';

const DataTable = dynamic(() => import('@/components/dashboard/data-table').then(mod => mod.DataTable), {
  loading: () => <Skeleton className="h-[400px] w-full rounded-[5px]" />,
  ssr: false
});

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
        if (firebaseUser) {
            const userDocSnap = await getDoc(doc(db, "users", firebaseUser.uid));
            if (userDocSnap.exists()) {
                setUser({ id: userDocSnap.id, ...userDocSnap.data() } as User);
            }
        }
    });

    const unsubs: (() => void)[] = [];

    unsubs.push(onSnapshot(collection(db, 'orders'), snap => {
      setOrders(snap.docs.map(d => ({id:d.id, ...d.data()} as Order)));
      setLoading(false);
    }));

    const collections = [
      { name: 'expenses', setter: setExpenses },
      { name: 'cashTransactions', setter: setCashTransactions },
      { name: 'inventory', setter: setInventory },
      { name: 'dropshippers', setter: setResellers }
    ];

    collections.forEach(col => {
      unsubs.push(onSnapshot(collection(db, col.name), snap => {
        col.setter(snap.docs.map(d => ({id:d.id, ...d.data()} as any)));
      }));
    });

    return () => {
        unsubscribeAuth();
        unsubs.forEach(unsub => unsub());
    };
  }, []);

  if (loading && orders.length === 0) {
    return (
      <div className="flex flex-col gap-6 p-4 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-48 lg:col-span-2 rounded-[5px]" />
          <Skeleton className="h-48 rounded-[5px]" />
        </div>
        <Skeleton className="h-96 w-full rounded-[5px]" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 p-4 pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
                <MonthlySummary orders={orders} expenses={expenses} inventory={inventory} suppliers={[]} />
            </div>
            <div className="h-full">
                <DashboardCashFlow transactions={cashTransactions} />
            </div>
        </div>
        
        <div className="flex flex-col gap-0 mt-2">
            <Tabs defaultValue="retail">
                <div className="flex items-center justify-between mb-4">
                    <TabsList className="w-full grid grid-cols-2 bg-muted/30 border p-1 rounded-[5px] gap-1">
                        <TabsTrigger value="retail" className="rounded-[3px]">Retail</TabsTrigger>
                        <TabsTrigger value="dropship" className="rounded-[3px]">DROPX</TabsTrigger>
                    </TabsList>
                </div>
                <TabsContent value="retail" className="mt-0">
                    <DataTable 
                        orders={orders} 
                        selectedRows={selectedRows} 
                        setSelectedRows={setSelectedRows} 
                        inventory={inventory} 
                        resellers={resellers} 
                        user={user} 
                        orderTypeFilter="retail" 
                    />
                </TabsContent>
                <TabsContent value="dropship" className="mt-0">
                    <DataTable 
                        orders={orders} 
                        selectedRows={selectedRows} 
                        setSelectedRows={setSelectedRows} 
                        inventory={inventory} 
                        resellers={resellers} 
                        user={user} 
                        orderTypeFilter="dropship" 
                    />
                </TabsContent>
            </Tabs>
            
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-2">
                <FraudReportSection />
            </div>
        </div>

        <div className="mt-4 border-t border-primary/10 pt-6">
            <div className="mb-4">
                <h3 className="text-2xl font-black tracking-tighter text-primary uppercase">Market Intelligence</h3>
                <p className="text-xs text-muted-foreground">Sales velocity and performance analytics.</p>
            </div>
            <AnalyticsSection orders={orders} inventory={inventory} />
        </div>
    </div>
  );
}
