
'use client';
import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import type { Order, Expense, CashTransaction, InventoryItem, Supplier, Task, Reseller, User } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import MonthlySummary from '@/components/dashboard/monthly-summary';
import FraudReportSection from '@/components/dashboard/fraud-report-section';
import DashboardCashFlow from '@/components/dashboard/dashboard-cash-flow';
import TaskManager from '@/components/dashboard/task-manager';
import InventorySection from '@/components/dashboard/inventory-section';
import ExpensesSection from '@/components/dashboard/expenses-section';
import CashFlowSection from '@/components/dashboard/cash-flow-section';
import dynamic from 'next/dynamic';

const DataTable = dynamic(() => import('@/components/dashboard/data-table').then(mod => mod.DataTable), {
  loading: () => <Skeleton className="h-96 w-full" />,
  ssr: false
});

export default function DashboardPage({ user }: { user: User | null }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const activeTab = searchParams.get('tab') || 'orders';
  const shouldAddOrder = searchParams.get('add-order') === 'true';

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
    const unsubscribes = [
      onSnapshot(collection(db, 'orders'), snap => setOrders(snap.docs.map(d => ({id:d.id, ...d.data()} as Order)))),
      onSnapshot(collection(db, 'expenses'), snap => setExpenses(snap.docs.map(d => ({id:d.id, ...d.data()} as Expense)))),
      onSnapshot(collection(db, 'cashTransactions'), snap => setCashTransactions(snap.docs.map(d => ({id:d.id, ...d.data()} as CashTransaction)))),
      onSnapshot(collection(db, 'inventory'), snap => setInventory(snap.docs.map(d => ({id:d.id, ...d.data()} as InventoryItem)))),
      onSnapshot(collection(db, 'suppliers'), snap => setSuppliers(snap.docs.map(d => ({id:d.id, ...d.data()} as Supplier)))),
      onSnapshot(collection(db, 'tasks'), snap => setTasks(snap.docs.map(d => ({id:d.id, ...d.data()} as Task)))),
      onSnapshot(collection(db, 'dropshippers'), snap => setResellers(snap.docs.map(d => ({id:d.id, ...d.data()} as Reseller)))),
    ];
    setLoading(false);
    return () => unsubscribes.forEach(u => u());
  }, []);

  const handleTabChange = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', value);
    router.push(`/dashboard?${params.toString()}`);
  };

  if (loading) return <div className="p-8"><Skeleton className="h-20 w-full mb-4" /><Skeleton className="h-96 w-full" /></div>;

  return (
    <div className="flex flex-col gap-6 p-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2"><TaskManager tasks={tasks} isDashboardWidget /></div>
            <DashboardCashFlow transactions={cashTransactions} />
        </div>
        <MonthlySummary orders={orders} expenses={expenses} inventory={inventory} suppliers={suppliers} />
        
        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
            <TabsList className="hidden sm:inline-flex">
                <TabsTrigger value="orders">Orders</TabsTrigger>
                <TabsTrigger value="expense">Expense</TabsTrigger>
                <TabsTrigger value="inventory">Inventory</TabsTrigger>
                <TabsTrigger value="cashflow">Cashflow</TabsTrigger>
            </TabsList>
            
            <TabsContent value="orders" className="space-y-6">
                <div className="flex flex-col gap-6">
                    <Tabs defaultValue="retail">
                        <TabsList><TabsTrigger value="retail">Retail Orders</TabsTrigger><TabsTrigger value="dropship">Dropship</TabsTrigger></TabsList>
                        <TabsContent value="retail">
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
                        <TabsContent value="dropship">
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
                    <FraudReportSection />
                </div>
            </TabsContent>

            <TabsContent value="expense">
                <ExpensesSection expenses={expenses} setExpenses={setExpenses} />
            </TabsContent>

            <TabsContent value="inventory">
                <InventorySection inventory={inventory} setInventory={setInventory} />
            </TabsContent>

            <TabsContent value="cashflow">
                <CashFlowSection transactions={cashTransactions} />
            </TabsContent>
        </Tabs>
    </div>
  );
}
