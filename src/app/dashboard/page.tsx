'use client';
import { useState } from 'react';
import type { Order, Expense, CashTransaction, InventoryItem } from '@/types';
import { initialOrders, initialExpenses, initialCashTransactions, initialInventory } from '@/lib/data';

import Header from '@/components/dashboard/header';
import AnalyticsSection from '@/components/dashboard/analytics-section';
import { DataTable } from '@/components/dashboard/data-table';
import ExpensesSection from '@/components/dashboard/expenses-section';
import CashFlowSection from '@/components/dashboard/cash-flow-section';
import InventorySection from '@/components/dashboard/inventory-section';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>(initialCashTransactions);
  const [inventory, setInventory] = useState<InventoryItem[]>(initialInventory);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  const totalExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const cashBalance = cashTransactions.reduce((balance, t) => balance + (t.type === 'reserve' ? t.amount : -t.amount), 0);

  return (
    <div className="flex min-h-screen w-full flex-col bg-muted/40">
      <Header orders={orders} />
      <main className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
        <AnalyticsSection orders={orders} totalExpenses={totalExpenses} cashBalance={cashBalance} />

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
              setOrders={setOrders}
              selectedRows={selectedRows}
              setSelectedRows={setSelectedRows}
              expenses={expenses}
              inventory={inventory}
              setInventory={setInventory}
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
