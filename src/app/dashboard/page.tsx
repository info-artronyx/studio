
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, CashTransaction, InventoryItem, UserRole, Supplier, User, Dropshipper } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where, limit } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { subDays, format, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import MonthlySummary from '@/components/dashboard/monthly-summary';
import { BarChart, LineChart, Users, TrendingUp, PackageCheck, Hourglass, PackageX, DollarSign } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ResponsiveContainer, BarChart as RechartsBarChart, LineChart as RechartsLineChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, Bar, Line, AreaChart, Area } from 'recharts';
import { ChartContainer, ChartTooltipContent } from '@/components/ui/chart';
import AnalyticsSection from '@/components/dashboard/analytics-section';
import DashboardCashFlow from '@/components/dashboard/dashboard-cash-flow';
import FraudReportSection from '@/components/dashboard/fraud-report-section';
import dynamic from 'next/dynamic';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import Autoplay from "embla-carousel-autoplay";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';


const DataTable = dynamic(() => import('@/app/dashboard/data-table').then(mod => mod.DataTable), {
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
  const [supplierPayments, setSupplierPayments] = useState<any[]>([]);
  const [dropshippers, setDropshippers] = useState<Dropshipper[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [selectedDropshipRows, setSelectedDropshipRows] = useState<string[]>([]);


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
        setSupplierPayments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any)));
      }),
       onSnapshot(collection(db, 'dropshippers'), (snapshot) => {
        setDropshippers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Dropshipper)));
      }),
    ];

    return () => unsubscribes.forEach(unsub => unsub());
  }, []);
  
  const { monthlyOrders, monthlyExpenses, chartData, dropshipOrders, currentMonthDropshipOrders, userSpecificOrders } = useMemo(() => {
    const monthStart = startOfMonth(new Date());
    const today = new Date();

    const userSpecificOrders = user?.role === 'dropshipper' ? orders.filter(o => o.orderBy === user.id) : orders;

    const monthlyOrders = userSpecificOrders.filter(order => {
        const orderDate = new Date(order.date);
        return orderDate >= monthStart && orderDate <= today;
    });

    const monthlyExpenses = expenses.filter(expense => {
        const expenseDate = new Date(expense.date);
        return expenseDate >= monthStart && expenseDate <= today;
    });

    const dataByDay: { [key: string]: { date: string, sales: number, profit: number } } = {};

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
        if(expense.category !== 'Supplier Payment') {
                const date = format(new Date(expense.date), 'MMM dd');
                if (dataByDay[date]) {
                   dataByDay[date].profit -= expense.amount;
                }
            }
    });
    
    const allDropshipOrders = orders.filter(o => o.type === 'dropship');

    return { 
        monthlyOrders, 
        monthlyExpenses, 
        chartData: Object.values(dataByDay), 
        dropshipOrders: allDropshipOrders,
        currentMonthDropshipOrders: allDropshipOrders.filter(order => {
            const orderDate = new Date(order.date);
            return orderDate >= monthStart && orderDate <= today;
        }),
        userSpecificOrders,
    };
  }, [orders, expenses, user]);

  
  const dropshipSummary = useMemo(() => {
    const totalOrders = currentMonthDropshipOrders.length;
    const totalValue = currentMonthDropshipOrders.reduce((sum, o) => sum + o.sellPrice, 0);
    const deliveredCount = currentMonthDropshipOrders.filter(o => o.deliveryStatus === 'Delivered').length;
    const pendingCount = currentMonthDropshipOrders.filter(o => o.deliveryStatus === 'Processing' || o.deliveryStatus === 'Sent to Courier').length;
    const cancelledCount = currentMonthDropshipOrders.filter(o => o.deliveryStatus === 'Cancelled' || o.deliveryStatus === 'Returned').length;
    const totalArtronyxProfit = currentMonthDropshipOrders.filter(o => o.deliveryStatus === 'Delivered').reduce((sum, o) => sum + (o.profit || 0), 0);
    return { totalOrders, totalValue, deliveredCount, pendingCount, cancelledCount, totalArtronyxProfit };
  }, [currentMonthDropshipOrders]);

  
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

  const StatCard = ({ title, value, icon: Icon, isCurrency = true, count, small = false }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean; count?: number, small?: boolean }) => (
    <div className={cn(!small && "p-6")}>
        <div className="flex items-center justify-between pb-1">
            <h3 className={cn("font-medium tracking-tight text-muted-foreground", small ? "text-sm" : "text-base")}>{title}</h3>
            <Icon className={cn("h-4 w-4 text-muted-foreground text-primary")} />
        </div>
        <div className={cn("font-bold", small ? "text-2xl" : "text-3xl")}>
            {isCurrency ? `৳${value.toLocaleString()}` : value}
        </div>
        {count !== undefined && <p className="text-xs text-muted-foreground mt-1">{count} orders</p>}
    </div>
  );
  
  if (user?.role === 'dropshipper') {
    return (
         <div className="flex min-h-screen w-full flex-col">
            <main className="flex flex-1 flex-col gap-4 py-4">
                <MonthlySummary orders={monthlyOrders} expenses={[]} inventory={[]} suppliers={[]} tasks={[]} />
                 <DataTable
                  orders={userSpecificOrders}
                  selectedRows={selectedRows}
                  setSelectedRows={setSelectedRows}
                  expenses={[]}
                  inventory={inventory}
                />
            </main>
        </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col">
       <Tabs defaultValue="main" className="space-y-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="main">Main Dashboard</TabsTrigger>
            <TabsTrigger value="dropship">Dropship Dashboard</TabsTrigger>
          </TabsList>
          <TabsContent value="main" className="space-y-4">
              <main className="flex flex-1 flex-col gap-4 py-4">
                  <MonthlySummary orders={monthlyOrders} expenses={expenses} inventory={inventory} suppliers={suppliers} tasks={tasks} />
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
                                <TabsTrigger value="orders">Orders (This Month)</TabsTrigger>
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
           <TabsContent value="dropship" className="space-y-4">
             <div className="rounded-2xl border-border/30 bg-card/10 text-card-foreground transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm">
                <Carousel
                    opts={{ align: "start", loop: true }}
                    plugins={[Autoplay({ delay: 4000, stopOnInteraction: true })]}
                    className="w-full"
                >
                    <CarouselContent className="md:-ml-2">
                        <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Total Orders (This Month)" value={dropshipSummary.totalValue} icon={TrendingUp} count={dropshipSummary.totalOrders} /></CarouselItem>
                        <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Delivered" value={dropshipSummary.deliveredCount} icon={PackageCheck} isCurrency={false} /></CarouselItem>
                        <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Pending" value={dropshipSummary.pendingCount} icon={Hourglass} isCurrency={false} /></CarouselItem>
                        <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Cancelled/Returned" value={dropshipSummary.cancelledCount} icon={PackageX} isCurrency={false} /></CarouselItem>
                        <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Profit" value={dropshipSummary.totalArtronyxProfit} icon={DollarSign} /></CarouselItem>
                    </CarouselContent>
                </Carousel>
              </div>
            <DataTable
                orders={dropshipOrders}
                selectedRows={selectedDropshipRows}
                setSelectedRows={setSelectedDropshipRows}
                expenses={expenses}
                inventory={inventory}
                dropshippers={dropshippers}
                orderTypeFilter="dropship"
            />
          </TabsContent>
        </Tabs>
    </div>
  );
}
