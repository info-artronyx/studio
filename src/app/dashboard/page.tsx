'use client';
import { useState, useMemo } from 'react';
import type { Order, Expense, CashTransaction, InventoryItem, UserRole } from '@/types';
import { initialOrders, initialExpenses, initialCashTransactions, initialInventory } from '@/lib/data';

import Header from '@/components/dashboard/header';
import AnalyticsSection from '@/components/dashboard/analytics-section';
import { DataTable } from '@/components/dashboard/data-table';
import ExpensesSection from '@/components/dashboard/expenses-section';
import CashFlowSection from '@/components/dashboard/cash-flow-section';
import InventorySection from '@/components/dashboard/inventory-section';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { subDays } from 'date-fns';

// This would come from your authentication context in a real app
const MOCK_USER_ROLE: UserRole = 'Admin'; 

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>(initialCashTransactions);
  const [inventory, setInventory] = useState<InventoryItem[]>(initialInventory);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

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


  const totalExpenses = filteredData.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const cashBalance = filteredData.cashTransactions.reduce((balance, t) => balance + (t.type === 'reserve' ? t.amount : -t.amount), 0);

  return (
    <div className="flex min-h-screen w-full flex-col bg-muted/40">
      <Header orders={orders} />
      <main className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
        {MOCK_USER_ROLE === 'Admin' && (
           <AnalyticsSection orders={filteredData.orders} totalExpenses={totalExpenses} cashBalance={cashBalance} />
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
              setOrders={setOrders}
              selectedRows={selectedRows}
              setSelectedRows={setSelectedRows}
              expenses={filteredData.expenses}
              inventory={inventory}
              setInventory={setInventory}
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
