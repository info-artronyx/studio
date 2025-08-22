
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, CashTransaction, InventoryItem, UserRole, SupplierPayment, Task } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where, limit } from 'firebase/firestore';
import AnalyticsSection from '@/components/dashboard/analytics-section';
import { DataTable } from '@/components/dashboard/data-table';
import ExpensesSection from '@/components/dashboard/expenses-section';
import CashFlowSection from '@/components/dashboard/cash-flow-section';
import InventorySection from '@/components/dashboard/inventory-section';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { subDays, format, startOfMonth, endOfMonth } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import MonthlySummary from '@/components/dashboard/monthly-summary';
import TaskManager from '@/components/dashboard/task-manager';
import { BarChart, LineChart } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ResponsiveContainer, BarChart as RechartsBarChart, LineChart as RechartsLineChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, Bar, Line } from 'recharts';
import { ChartContainer, ChartTooltipContent } from '@/components/ui/chart';

// This would come from your authentication context in a real app
const MOCK_USER_ROLE: UserRole = 'Admin'; 

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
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
      onSnapshot(collection(db, 'supplierPayments'), (snapshot) => {
        setSupplierPayments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SupplierPayment)));
      }),
      onSnapshot(collection(db, 'tasks'), (snapshot) => {
        setTasks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task)));
      }),
    ];

    return () => unsubscribes.forEach(unsub => unsub());
  }, []);
  
  const chartData = useMemo(() => {
    const monthStart = startOfMonth(new Date());
    const dataByDay: { [key: string]: { date: string, sales: number, expenses: number, profit: number } } = {};

    for (let i = 0; i < new Date().getDate(); i++) {
        const day = new Date(monthStart);
        day.setDate(monthStart.getDate() + i);
        const formattedDate = format(day, 'MMM dd');
        dataByDay[formattedDate] = { date: formattedDate, sales: 0, expenses: 0, profit: 0 };
    }

    orders.forEach(order => {
        const orderDate = new Date(order.date);
        if (orderDate >= monthStart && order.deliveryStatus === 'Delivered') {
            const formattedDate = format(orderDate, 'MMM dd');
            if(dataByDay[formattedDate]) {
                dataByDay[formattedDate].sales += order.sellPrice;
                dataByDay[formattedDate].profit += order.profit;
            }
        }
    });
    
    expenses.forEach(expense => {
        const expenseDate = new Date(expense.date);
        if (expenseDate >= monthStart) {
             const formattedDate = format(expenseDate, 'MMM dd');
             if(dataByDay[formattedDate]) {
                dataByDay[formattedDate].expenses += expense.amount;
             }
        }
    });

    return Object.values(dataByDay);
  }, [orders, expenses]);

  
  if(loading) {
    return (
        <div className="flex min-h-screen w-full flex-col p-4 sm:p-6">
            <Skeleton className="h-24 w-full mb-4" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <Skeleton className="h-64 w-full" />
                <Skeleton className="h-64 w-full" />
            </div>
            <Skeleton className="h-96 w-full" />
        </div>
    )
  }

  return (
    <div className="flex min-h-screen w-full flex-col">
      <main className="flex flex-1 flex-col gap-4 py-4">
        {MOCK_USER_ROLE === 'Admin' && (
           <MonthlySummary orders={orders} expenses={expenses} inventory={inventory} />
        )}
        
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-3 space-y-4">
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><BarChart className="h-5 w-5" /> Sales vs Expenses</CardTitle>
                            <CardDescription>This month's daily sales and expenses.</CardDescription>
                        </CardHeader>
                        <CardContent>
                             <ChartContainer config={{}} className="w-full h-[250px]">
                                <RechartsBarChart data={chartData}>
                                    <CartesianGrid vertical={false} />
                                    <XAxis dataKey="date" tick={{ fontSize: 12 }} tickMargin={5} />
                                    <YAxis tickFormatter={(val) => `${Number(val)/1000}k`} />
                                    <Tooltip content={<ChartTooltipContent formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />} />
                                    <Legend />
                                    <Bar dataKey="sales" fill="hsl(var(--chart-1))" name="Sales" radius={[4, 4, 0, 0]} />
                                    <Bar dataKey="expenses" fill="hsl(var(--chart-2))" name="Expenses" radius={[4, 4, 0, 0]} />
                                </RechartsBarChart>
                            </ChartContainer>
                        </CardContent>
                    </Card>
                     <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><LineChart className="h-5 w-5" /> Profit Trend</CardTitle>
                            <CardDescription>This month's daily profit trend.</CardDescription>
                        </CardHeader>
                        <CardContent>
                             <ChartContainer config={{}} className="w-full h-[250px]">
                                <RechartsLineChart data={chartData}>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis dataKey="date" tick={{ fontSize: 12 }} tickMargin={5} />
                                    <YAxis tickFormatter={(val) => `${Number(val)/1000}k`} />
                                    <Tooltip content={<ChartTooltipContent formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />} />
                                    <Legend />
                                    <Line type="monotone" dataKey="profit" stroke="hsl(var(--chart-1))" strokeWidth={2} name="Profit" />
                                </RechartsLineChart>
                            </ChartContainer>
                        </CardContent>
                    </Card>
                </div>
                 <Tabs defaultValue="orders">
                  <TabsList className="h-auto flex-wrap justify-start sm:justify-center">
                    <TabsTrigger value="orders">Orders</TabsTrigger>
                    <TabsTrigger value="inventory">Inventory</TabsTrigger>
                    <TabsTrigger value="expenses">Expenses</TabsTrigger>
                    <TabsTrigger value="cash-flow">Cash Flow</TabsTrigger>
                  </TabsList>
                  <TabsContent value="orders">
                    <DataTable
                      orders={orders}
                      selectedRows={selectedRows}
                      setSelectedRows={setSelectedRows}
                      expenses={expenses}
                      inventory={inventory}
                    />
                  </TabsContent>
                  <TabsContent value="inventory">
                    <InventorySection inventory={inventory} setInventory={setInventory} />
                  </TabsContent>
                  <TabsContent value="expenses">
                    <ExpensesSection expenses={expenses} setExpenses={setExpenses} />
                  </TabsContent>
                  <TabsContent value="cash-flow">
                    <CashFlowSection transactions={cashTransactions} />
                  </TabsContent>
                </Tabs>
            </div>
            <div className="lg:col-span-2">
                 <TaskManager tasks={tasks} />
            </div>
        </div>
      </main>
    </div>
  );
}
