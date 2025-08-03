
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, CashTransaction, InventoryItem, UserRole, Supplier, SupplierPayment } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where, limit } from 'firebase/firestore';

import AnalyticsSection from '@/components/dashboard/analytics-section';
import { DataTable } from '@/components/dashboard/data-table';
import ExpensesSection from '@/components/dashboard/expenses-section';
import CashFlowSection from '@/components/dashboard/cash-flow-section';
import InventorySection from '@/components/dashboard/inventory-section';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { subDays, format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';


// This would come from your authentication context in a real app
const MOCK_USER_ROLE: UserRole = 'Admin'; 

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  useEffect(() => {
    const today = format(new Date(), 'yyyy-MM-dd');
    
    const ordersQuery = query(collection(db, 'orders'), where("date", "==", today));
    const expensesQuery = query(collection(db, 'expenses'), where("date", "==", today));
    const cashTransactionsQuery = query(collection(db, 'cashTransactions'), where("date", "==", today));
    const supplierPaymentsQuery = query(collection(db, 'supplierPayments'), where("date", "==", today));
    
    const unsubscribes = [
      onSnapshot(ordersQuery, (snapshot) => {
        setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
        setLoading(false);
      }),
      onSnapshot(expensesQuery, (snapshot) => {
        setExpenses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Expense)));
      }),
      onSnapshot(cashTransactionsQuery, (snapshot) => {
        setCashTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CashTransaction)));
      }),
      onSnapshot(collection(db, 'inventory'), (snapshot) => {
        setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
      }),
      onSnapshot(supplierPaymentsQuery, (snapshot) => {
        setSupplierPayments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SupplierPayment)));
      }),
    ];

    return () => unsubscribes.forEach(unsub => unsub());
  }, []);
  

  const todaysSales = useMemo(() => {
      return orders
          .reduce((sum, o) => sum + o.sellPrice, 0);
  }, [orders]);


  const dashboardAnalyticsOrders = useMemo(() => {
    return orders.filter(order => order.deliveryStatus === 'Delivered');
  }, [orders]);

  const totalExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  
  const cashBalance = useMemo(() => {
    return cashTransactions.reduce((balance, t) => {
        if (t.type === 'reserve') {
            return balance + t.amount;
        } else if (t.type === 'withdraw' || t.type === 'supplier_payment' || t.type === 'manual_expense') {
            return balance - t.amount;
        }
        return balance;
    }, 0);
  }, [cashTransactions]);
  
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
      
      <main className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
        {MOCK_USER_ROLE === 'Admin' && (
           <AnalyticsSection 
              orders={dashboardAnalyticsOrders} 
              totalExpenses={totalExpenses} 
              cashBalance={cashBalance} 
              todaysSales={todaysSales}
              supplierPayments={supplierPayments}
            />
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
              orders={orders}
              setOrders={setOrders} // This prop might be removed if all mutations happen inside DataTable
              selectedRows={selectedRows}
              setSelectedRows={setSelectedRows}
              expenses={expenses}
              inventory={inventory}
              setInventory={setInventory} // This prop might be removed if all mutations happen inside Inventory section
            />
          </TabsContent>
          <TabsContent value="inventory">
            <InventorySection inventory={inventory} setInventory={setInventory} />
          </TabsContent>
          <TabsContent value="expenses">
            <ExpensesSection expenses={expenses} setExpenses={setExpenses} />
          </TabsContent>
          <TabsContent value="cash-flow">
            <CashFlowSection transactions={cashTransactions} setTransactions={setCashTransactions} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
