
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, CashTransaction, InventoryItem, UserRole, SupplierPayment, Task } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where, limit } from 'firebase/firestore';
import { DataTable } from '@/components/dashboard/data-table';
import ExpensesSection from '@/components/dashboard/expenses-section';
import CashFlowSection from '@/components/dashboard/cash-flow-section';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { subDays, format, startOfMonth, endOfMonth } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import MonthlySummary from '@/components/dashboard/monthly-summary';
import { BarChart, LineChart } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ResponsiveContainer, BarChart as RechartsBarChart, LineChart as RechartsLineChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, Bar, Line, AreaChart, Area } from 'recharts';
import { ChartContainer, ChartTooltipContent } from '@/components/ui/chart';
import InventorySection from '@/components/dashboard/inventory-section';
import AnalyticsSection from '@/components/dashboard/analytics-section';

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

  const { totalExpenses, cashBalance, todaysSales, suppliersDue } = useMemo(() => {
      const today = format(new Date(), 'yyyy-MM-dd');
      const todaysSales = orders
          .filter(o => o.date === today && (o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer'))
          .reduce((sum, o) => sum + o.sellPrice, 0);

      const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

      const cashBalance = cashTransactions.reduce((balance, t) => {
          if (t.type === 'reserve') return balance + t.amount;
          if (['withdraw', 'supplier_payment', 'manual_expense'].includes(t.type)) return balance - t.amount;
          return balance;
      }, 0);

      const totalDueToSuppliers = orders
          .filter(o => o.deliveryStatus === 'Delivered' && o.supplierName)
          .reduce((sum, o) => sum + o.purchasePrice, 0);
      const totalPaidToSuppliers = supplierPayments.reduce((sum, p) => sum + p.amount, 0);
      const suppliersDue = totalDueToSuppliers - totalPaidToSuppliers;

      return { totalExpenses, cashBalance, todaysSales, suppliersDue };
  }, [orders, expenses, cashTransactions, supplierPayments]);
  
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
           <>
              <AnalyticsSection orders={orders} totalExpenses={totalExpenses} cashBalance={cashBalance} todaysSales={todaysSales} supplierPayments={supplierPayments} />
              <MonthlySummary orders={orders} expenses={expenses} inventory={inventory} />
           </>
        )}
        
        <div className="grid grid-cols-1 gap-4">
            <div className="space-y-4">
                 <div className="hidden md:grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><BarChart className="h-5 w-5" /> Sales vs Expenses</CardTitle>
                            <CardDescription>This month's daily sales and expenses.</CardDescription>
                        </CardHeader>
                        <CardContent>
                             <ChartContainer config={{}} className="w-full h-[250px]">
                                <AreaChart data={chartData} margin={{ left: -20, right: 10 }}>
                                    <defs>
                                        <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.8}/>
                                            <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0}/>
                                        </linearGradient>
                                        <linearGradient id="colorExpenses" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="hsl(var(--chart-2))" stopOpacity={0.8}/>
                                            <stop offset="95%" stopColor="hsl(var(--chart-2))" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="hsl(var(--border)/0.5)" />
                                    <XAxis dataKey="date" tick={{ fontSize: 12 }} tickMargin={5} axisLine={false} tickLine={false} />
                                    <YAxis tickFormatter={(val) => `৳${Number(val)/1000}k`} tick={{ fontSize: 12 }} axisLine={false} tickLine={false}/>
                                    <Tooltip content={<ChartTooltipContent formatter={(value) => `৳${Number(value).toLocaleString()}`} />} cursor={{ stroke: 'hsl(var(--neon-magenta))', strokeWidth: 1, strokeDasharray: '3 3' }}/>
                                    <Legend />
                                    <Area type="monotone" dataKey="sales" strokeWidth={2} stroke="hsl(var(--chart-1))" fill="url(#colorSales)" name="Sales" />
                                    <Area type="monotone" dataKey="expenses" strokeWidth={2} stroke="hsl(var(--chart-2))" fill="url(#colorExpenses)" name="Expenses" />
                                </AreaChart>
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
                                <AreaChart data={chartData} margin={{ left: -20, right: 10 }}>
                                    <defs>
                                        <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="hsl(var(--electric-yellow))" stopOpacity={0.8}/>
                                            <stop offset="95%" stopColor="hsl(var(--electric-yellow))" stopOpacity={0.1}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border)/0.5)"/>
                                    <XAxis dataKey="date" tick={{ fontSize: 12 }} tickMargin={5} axisLine={false} tickLine={false} />
                                    <YAxis tickFormatter={(val) => `৳${Number(val)/1000}k`} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                                    <Tooltip content={<ChartTooltipContent formatter={(value) => `৳${Number(value).toLocaleString()}`} />} cursor={{ stroke: 'hsl(var(--electric-yellow))', strokeWidth: 1, strokeDasharray: '3 3' }}/>
                                    <Legend />
                                    <Area type="monotone" dataKey="profit" strokeWidth={3} stroke="hsl(var(--electric-yellow))" fill="url(#colorProfit)" name="Profit" />
                                </AreaChart>
                            </ChartContainer>
                        </CardContent>
                    </Card>
                </div>
                 <Tabs defaultValue="orders">
                  <TabsList>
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
        </div>
      </main>
    </div>
  );
}
