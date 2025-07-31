
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, CashTransaction, InventoryItem, UserRole, Supplier } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';

import Header from '@/components/dashboard/header';
import AnalyticsSection from '@/components/dashboard/analytics-section';
import { DataTable } from '@/components/dashboard/data-table';
import ExpensesSection from '@/components/dashboard/expenses-section';
import CashFlowSection from '@/components/dashboard/cash-flow-section';
import InventorySection from '@/components/dashboard/inventory-section';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { subDays } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';

// This would come from your authentication context in a real app
const MOCK_USER_ROLE: UserRole = 'Admin'; 

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  useEffect(() => {
    const unsubscribes = [
      onSnapshot(collection(db, 'orders'), (snapshot) => {
        setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
        setLoading(false);
      }),
      onSnapshot(collection(db, 'expenses'), (snapshot) => {
        setExpenses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Expense)));
      }),
      onSnapshot(collection(db, 'cashTransactions'), (snapshot) => {
        setCashTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CashTransaction)));
      }),
      onSnapshot(collection(db, 'inventory'), (snapshot) => {
        setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
      }),
    ];

    return () => unsubscribes.forEach(unsub => unsub());
  }, []);

  const filteredData = useMemo(() => {
    if (MOCK_USER_ROLE === 'Moderator') {
      const fifteenDaysAgo = subDays(new Date(), 15);
      return {
        orders: orders.filter(o => new Date(o.date) >= fifteenDaysAgo),
        expenses: expenses.filter(e => new Date(e.date) >= fifteenDaysAgo),
        cashTransactions: cashTransactions.filter(t => new Date(t.date) >= fifteenDaysAgo),
      };
    }
    return { orders, expenses, cashTransactions };
  }, [orders, expenses, cashTransactions]);

  const dashboardAnalyticsOrders = useMemo(() => {
    return filteredData.orders.filter(order => order.deliveryStatus === 'Delivered');
  }, [filteredData.orders]);

  const totalExpenses = filteredData.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const cashBalance = filteredData.cashTransactions.reduce((balance, t) => balance + (t.type === 'reserve' ? t.amount : -t.amount), 0);
  
  if(loading) {
    return (
        <div className="flex min-h-screen w-full flex-col bg-muted/40 p-4 sm:p-6">
            <Skeleton className="h-16 w-full mb-4" />
            <Skeleton className="h-32 w-full mb-4" />
            <Skeleton className="h-96 w-full" />
        </div>
    )
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-muted/40">
      <Header orders={orders} />
      <main className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
        {MOCK_USER_ROLE === 'Admin' && (
           <AnalyticsSection orders={dashboardAnalyticsOrders} totalExpenses={totalExpenses} cashBalance={cashBalance} />
        )}

        <Tabs defaultValue="orders">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="inventory">Inventory</TabsTrigger>
            <TabsTrigger value="expenses">Expenses</TabsTrigger>
            <TabsTrigger value="cash-flow">Cash Flow</TabsTrigger>
          </TabsList>
          <TabsContent value="orders">
            <DataTable
              orders={filteredData.orders}
              setOrders={setOrders} // This prop might be removed if all mutations happen inside DataTable
              selectedRows={selectedRows}
              setSelectedRows={setSelectedRows}
              expenses={filteredData.expenses}
              inventory={inventory}
              setInventory={setInventory} // This prop might be removed if all mutations happen inside Inventory section
            />
          </TabsContent>
          <TabsContent value="inventory">
            <InventorySection inventory={inventory} setInventory={setInventory} />
          </TabsContent>
          <TabsContent value="expenses">
            <ExpensesSection expenses={filteredData.expenses} setExpenses={setExpenses} />
          </TabsContent>
          <TabsContent value="cash-flow">
            <CashFlowSection transactions={filteredData.cashTransactions} setTransactions={setCashTransactions} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
