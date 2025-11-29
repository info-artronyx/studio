'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, CashTransaction, InventoryItem, UserRole, SupplierPayment, Task, Supplier, User } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where, limit } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { subDays, format, startOfMonth, endOfMonth } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import MonthlySummary from '@/components/dashboard/monthly-summary';
import { BarChart, LineChart } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ResponsiveContainer, BarChart as RechartsBarChart, LineChart as RechartsLineChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, Bar, Line, AreaChart, Area } from 'recharts';
import { ChartContainer, ChartTooltipContent } from '@/components/ui/chart';
import AnalyticsSection from '@/components/dashboard/analytics-section';
import DashboardCashFlow from '@/components/dashboard/dashboard-cash-flow';
import FraudReportSection from '@/components/dashboard/fraud-report-section';
import dynamic from 'next/dynamic';

const DataTable = dynamic(() => import('@/components/dashboard/data-table').then(mod => mod.DataTable), {
  loading: () => <Skeleton className="h-96 w-full" />,
  ssr: false
});
const InventorySection = dynamic(() => import('@/components/dashboard/inventory-section'), {
  loading: () => <Skeleton className="h-96 w-full" />,
  ssr: false
});
const ExpensesSection = dynamic(() => import('@/components/dashboard/expenses-section'), {
  loading: () => <Skeleton className="h-96 w-full" />,
  ssr: false
});
const CashFlowSection = dynamic(() => import('@/components/dashboard/cash-flow-section'), {
  loading: () => <Skeleton className="h-96 w-full" />,
  ssr: false
});


type DashboardPageProps = {
  user: User | null;
};

export default function DashboardPage({ user }: DashboardPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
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
       onSnapshot(collection(db, 'suppliers'), (snapshot) => {
        setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
      }),
      onSnapshot(collection(db, 'tasks'), (snapshot) => {
        setTasks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task)));
      }),
      onSnapshot(collection(db, 'supplierPayments'), (snapshot) => {
        setSupplierPayments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SupplierPayment)));
      }),
    ];

    return () => unsubscribes.forEach(unsub => unsub());
  }, []);
  
  const { monthlyOrders, monthlyExpenses, chartData } = useMemo(() => {
    const monthStart = startOfMonth(new Date());
    const today = new Date();

    const monthlyOrders = orders.filter(order => {
        const orderDate = new Date(order.date);
        return orderDate >= monthStart && orderDate <= today;
    });

    const monthlyExpenses = expenses.filter(expense => {
        const expenseDate = new Date(expense.date);
        return expenseDate >= monthStart && expenseDate <= today;
    });

    const dataByDay: { [key: string]: { date: string, sales: number, expenses: number, profit: number } } = {};

    for (let i = 0; i < today.getDate(); i++) {
        const day = new Date(monthStart);
        day.setDate(monthStart.getDate() + i);
        const formattedDate = format(day, 'MMM dd');
        dataByDay[formattedDate] = { date: formattedDate, sales: 0, expenses: 0, profit: 0 };
    }

    monthlyOrders.forEach(order => {
        if (order.deliveryStatus === 'Delivered' || order.deliveryStatus === 'Walk-in Customer') {
            const formattedDate = format(new Date(order.date), 'MMM dd');
            if(dataByDay[formattedDate]) {
                dataByDay[formattedDate].sales += order.sellPrice;
                dataByDay[formattedDate].profit += order.profit;
            }
        }
    });
    
    monthlyExpenses.forEach(expense => {
        const formattedDate = format(new Date(expense.date), 'MMM dd');
        if(dataByDay[formattedDate]) {
           dataByDay[formattedDate].expenses += expense.amount;
        }
    });

    return { monthlyOrders, monthlyExpenses, chartData: Object.values(dataByDay) };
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
       <Tabs defaultValue="artronyx" className="space-y-4">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="artronyx">Artronyx</TabsTrigger>
            <TabsTrigger value="dropshipping">Dropshipping / Reselling</TabsTrigger>
            <TabsTrigger value="wholesale">Wholesale</TabsTrigger>
          </TabsList>
          <TabsContent value="artronyx" className="space-y-4">
              <main className="flex flex-1 flex-col gap-4 py-4">
                  <MonthlySummary orders={monthlyOrders} expenses={monthlyExpenses} inventory={inventory} suppliers={suppliers} tasks={tasks} />
                   <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <DashboardCashFlow transactions={cashTransactions} />
                         <Card className="md:col-span-2">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2"><LineChart className="h-5 w-5" /> Profit vs Expense</CardTitle>
                                <CardDescription>This month's daily profit and expense comparison.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                 <ChartContainer config={{
                                    profit: { label: "Profit", color: "hsl(var(--chart-2))" },
                                    expenses: { label: "Expense", color: "hsl(var(--chart-1))" },
                                 }} className="w-full h-[250px]">
                                    <AreaChart data={chartData} margin={{ left: -20, right: 10 }}>
                                        <defs>
                                            <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="hsl(var(--chart-2))" stopOpacity={0.8}/>
                                                <stop offset="95%" stopColor="hsl(var(--chart-2))" stopOpacity={0.1}/>
                                            </linearGradient>
                                             <linearGradient id="colorExpense" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.8}/>
                                                <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0.1}/>
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border)/0.5)"/>
                                        <XAxis dataKey="date" tick={{ fontSize: 12 }} tickMargin={5} axisLine={false} tickLine={false} />
                                        <YAxis tickFormatter={(val) => `৳${Number(val)/1000}k`} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                                        <Tooltip content={<ChartTooltipContent formatter={(value) => `৳${Number(value).toLocaleString()}`} />} cursor={{ stroke: 'hsl(var(--chart-2))', strokeWidth: 1, strokeDasharray: '3 3' }}/>
                                        <Legend />
                                        <Area type="monotone" dataKey="profit" strokeWidth={3} stroke="hsl(var(--chart-2))" fill="url(#colorProfit)" name="Profit" />
                                        <Area type="monotone" dataKey="expenses" strokeWidth={3} stroke="hsl(var(--chart-1))" fill="url(#colorExpense)" name="Expense" />
                                    </AreaChart>
                                </ChartContainer>
                            </CardContent>
                        </Card>
                    </div>
                    <FraudReportSection />
                
                    <div className="grid grid-cols-1 gap-4">
                        <div className="space-y-4">
                             <Tabs defaultValue="orders">
                              <TabsList className="grid w-full h-auto grid-cols-2 md:grid-cols-4 md:w-full">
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

                            <AnalyticsSection orders={orders} inventory={inventory} />
                        </div>
                    </div>
              </main>
          </TabsContent>
           <TabsContent value="dropshipping">
            <Card>
              <CardHeader>
                <CardTitle>Dropshipping / Reselling Dashboard</CardTitle>
                <CardDescription>
                  Manage your resellers, their orders, and view performance metrics.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                 <p className="text-center text-muted-foreground p-8">Coming Soon!</p>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="wholesale">
            <Card>
              <CardHeader>
                <CardTitle>Wholesale Dashboard</CardTitle>
                <CardDescription>
                  Manage wholesale clients and bulk orders.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-center text-muted-foreground p-8">Coming Soon!</p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
    </div>
  );
}
