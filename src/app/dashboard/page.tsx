
'use client';
import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import type { Order, Expense, CashTransaction, InventoryItem, Supplier, Task, Reseller, User } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, limit } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import MonthlySummary from '@/components/dashboard/monthly-summary';
import FraudReportSection from '@/components/dashboard/fraud-report-section';
import DashboardCashFlow from '@/components/dashboard/dashboard-cash-flow';
import TaskManager from '@/components/dashboard/task-manager';
import InventorySection from '@/components/dashboard/inventory-section';
import ExpensesSection from '@/components/dashboard/expenses-section';
import CashFlowSection from '@/components/dashboard/cash-flow-section';
import AnalyticsSection from '@/components/dashboard/analytics-section';
import dynamic from 'next/dynamic';

const DataTable = dynamic(() => import('@/components/dashboard/data-table').then(mod => mod.DataTable), {
  loading: () => <Skeleton className="h-[400px] w-full rounded-xl" />,
  ssr: false
});

export default function DashboardPage({ user }: { user: User | null }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const activeTab = searchParams.get('tab') || 'orders';

  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  useEffect(() => {
    const unsubs: (() => void)[] = [];

    const setupListeners = () => {
      unsubs.push(onSnapshot(collection(db, 'orders'), snap => {
        setOrders(snap.docs.map(d => ({id:d.id, ...d.data()} as Order)));
        setLoading(false);
      }));

      const collections = [
        { name: 'expenses', setter: setExpenses },
        { name: 'cashTransactions', setter: setCashTransactions },
        { name: 'inventory', setter: setInventory },
        { name: 'suppliers', setter: setSuppliers },
        { name: 'tasks', setter: setTasks },
        { name: 'dropshippers', setter: setResellers }
      ];

      collections.forEach(col => {
        unsubs.push(onSnapshot(collection(db, col.name), snap => {
          col.setter(snap.docs.map(d => ({id:d.id, ...d.data()} as any)));
        }));
      });
    };

    setupListeners();
    return () => unsubs.forEach(unsub => unsub());
  }, []);

  const handleTabChange = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', value);
    router.push(`/dashboard?${params.toString()}`, { scroll: false });
  };

  if (loading && orders.length === 0) {
    return (
      <div className="flex flex-col gap-6 p-4 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-48 lg:col-span-2 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
        </div>
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-4 pb-24">
        {/* Top Intelligence Grid: Optimized for Desktop Density */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
                <TaskManager tasks={tasks} isDashboardWidget />
            </div>
            <div className="h-full">
                <DashboardCashFlow transactions={cashTransactions} />
            </div>
        </div>

        {/* Global Summary Carousel */}
        <MonthlySummary orders={orders} expenses={expenses} inventory={inventory} suppliers={suppliers} />
        
        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
            <TabsList className="hidden sm:inline-flex bg-muted/50 border mb-4 rounded-xl p-1">
                <TabsTrigger value="orders" className="rounded-lg px-8">Order Manifest</TabsTrigger>
                <TabsTrigger value="expense" className="rounded-lg px-8">Operating Expense</TabsTrigger>
                <TabsTrigger value="inventory" className="rounded-lg px-8">Stock Ledger</TabsTrigger>
                <TabsTrigger value="cashflow" className="rounded-lg px-8">Capital Flow</TabsTrigger>
            </TabsList>
            
            <TabsContent value="orders" className="space-y-6 mt-0">
                <div className="flex flex-col gap-6">
                    <Tabs defaultValue="retail">
                        <div className="flex items-center justify-between mb-4">
                            <TabsList className="bg-muted/30 border p-1 rounded-xl">
                                <TabsTrigger value="retail" className="rounded-lg">Retail Stream</TabsTrigger>
                                <TabsTrigger value="dropship" className="rounded-lg">Dropship Stream</TabsTrigger>
                            </TabsList>
                        </div>
                        <TabsContent value="retail" className="mt-0">
                            <DataTable 
                                orders={orders} 
                                selectedRows={selectedRows} 
                                setSelectedRows={setSelectedRows} 
                                expenses={expenses} 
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
                                expenses={expenses} 
                                inventory={inventory} 
                                resellers={resellers} 
                                user={user} 
                                orderTypeFilter="dropship" 
                            />
                        </TabsContent>
                    </Tabs>
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                        <FraudReportSection />
                    </div>
                </div>
            </TabsContent>

            <TabsContent value="expense" className="mt-0">
                <ExpensesSection expenses={expenses} setExpenses={setExpenses} />
            </TabsContent>

            <TabsContent value="inventory" className="mt-0">
                <InventorySection inventory={inventory} setInventory={setInventory} />
            </TabsContent>

            <TabsContent value="cashflow" className="mt-0">
                <CashFlowSection transactions={cashTransactions} />
            </TabsContent>
        </Tabs>

        {/* Predictive Analytics & Market Intelligence */}
        <div className="mt-8 border-t border-primary/10 pt-10">
            <div className="mb-8">
                <h3 className="text-3xl font-black tracking-tighter text-primary">Market Intelligence</h3>
                <p className="text-muted-foreground">AI-driven performance metrics and sales velocity analytics.</p>
            </div>
            <AnalyticsSection orders={orders} inventory={inventory} />
        </div>
    </div>
  );
}
