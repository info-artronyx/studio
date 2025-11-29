
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, CashTransaction, InventoryItem, UserRole, SupplierPayment, Task, Supplier, User, Reseller } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where, limit } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { subDays, format, startOfMonth, endOfMonth } from 'date-fns';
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
  const [resellers, setResellers] = useState<Reseller[]>([]);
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
       onSnapshot(collection(db, 'resellers'), (snapshot) => {
        setResellers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller)));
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

  const dropshipOrders = useMemo(() => orders.filter(o => o.type === 'dropship'), [orders]);
  
  const currentMonthDropshipOrders = useMemo(() => {
    const now = new Date();
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);
    return dropshipOrders.filter(order => {
        const orderDate = new Date(order.date);
        return orderDate >= monthStart && orderDate <= monthEnd;
    });
  }, [dropshipOrders]);
  
  const dropshipSummary = useMemo(() => {
    const totalOrders = currentMonthDropshipOrders.length;
    const totalValue = currentMonthDropshipOrders.reduce((sum, o) => sum + o.sellPrice, 0);
    const deliveredCount = currentMonthDropshipOrders.filter(o => o.deliveryStatus === 'Delivered').length;
    const pendingCount = currentMonthDropshipOrders.filter(o => o.deliveryStatus === 'Processing' || o.deliveryStatus === 'Sent to Courier').length;
    const cancelledCount = currentMonthDropshipOrders.filter(o => o.deliveryStatus === 'Cancelled' || o.deliveryStatus === 'Returned').length;
    return { totalOrders, totalValue, deliveredCount, pendingCount, cancelledCount };
  }, [currentMonthDropshipOrders]);

  const topResellers = useMemo(() => {
      const resellerStats: {[key: string]: { name: string, deliveredCount: number, totalRevenue: number, totalProfit: number }} = {};
      
      resellers.forEach(r => {
        resellerStats[r.id] = { name: r.storeName, deliveredCount: 0, totalRevenue: 0, totalProfit: 0 };
      });

      currentMonthDropshipOrders.forEach(order => {
          if (order.resellerId && resellerStats[order.resellerId]) {
              if(order.deliveryStatus === 'Delivered'){
                resellerStats[order.resellerId].deliveredCount += 1;
                resellerStats[order.resellerId].totalRevenue += order.sellPrice;
                resellerStats[order.resellerId].totalProfit += order.profit;
              }
          }
      });
      
      return Object.values(resellerStats).sort((a,b) => b.totalRevenue - a.totalRevenue).slice(0, 5);
  }, [currentMonthDropshipOrders, resellers]);
  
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

  const StatCard = ({ title, value, icon: Icon, isCurrency = true, count }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean, count?: number }) => (
    <div className="p-6">
        <div className="flex items-center justify-between pb-2">
            <h3 className="text-sm font-medium tracking-tight text-muted-foreground">{title}</h3>
            <Icon className="h-4 w-4 text-muted-foreground text-primary" />
        </div>
        <div className="text-2xl font-bold">
            {isCurrency ? `৳${value.toLocaleString()}` : value}
        </div>
        {count !== undefined && <p className="text-xs text-muted-foreground mt-1">{count} orders</p>}
    </div>
  );
  
  const TopResellerCard = ({ name, deliveredCount, totalRevenue, totalProfit }: { name: string; deliveredCount: number; totalRevenue: number; totalProfit: number; }) => (
    <div className="p-6">
        <h3 className="text-lg font-semibold text-primary">{name}</h3>
        <Carousel
            opts={{ align: "start", loop: true }}
            plugins={[Autoplay({ delay: 3000, stopOnInteraction: true })]}
            className="w-full mt-4"
        >
            <CarouselContent>
                <CarouselItem><StatCard title="Delivered Orders" value={deliveredCount} icon={PackageCheck} isCurrency={false} /></CarouselItem>
                <CarouselItem><StatCard title="Total Revenue" value={totalRevenue} icon={TrendingUp} /></CarouselItem>
                <CarouselItem><StatCard title="Total Profit" value={totalProfit} icon={DollarSign} /></CarouselItem>
            </CarouselContent>
        </Carousel>
    </div>
  );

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
           <TabsContent value="dropshipping" className="space-y-4">
             <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <Card className="rounded-2xl border-border/30 bg-card/10 text-card-foreground transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm">
                <Carousel
                    opts={{ align: "start", loop: true }}
                    plugins={[Autoplay({ delay: 4000, stopOnInteraction: true })]}
                    className="w-full"
                >
                    <CarouselContent>
                        <CarouselItem><StatCard title="Total Orders (This Month)" value={dropshipSummary.totalValue} icon={TrendingUp} count={dropshipSummary.totalOrders} /></CarouselItem>
                        <CarouselItem><StatCard title="Delivered" value={dropshipSummary.deliveredCount} icon={PackageCheck} isCurrency={false} /></CarouselItem>
                        <CarouselItem><StatCard title="Pending" value={dropshipSummary.pendingCount} icon={Hourglass} isCurrency={false} /></CarouselItem>
                        <CarouselItem><StatCard title="Cancelled/Returned" value={dropshipSummary.cancelledCount} icon={PackageX} isCurrency={false} /></CarouselItem>
                    </CarouselContent>
                </Carousel>
              </Card>

               <Card className="lg:col-span-2 rounded-2xl border-border/30 bg-card/10 text-card-foreground transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm">
                 <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" /> Top 5 Resellers (This Month)</CardTitle>
                 </CardHeader>
                 <CardContent>
                    <Carousel
                        opts={{ align: "start" }}
                        className="w-full"
                    >
                        <CarouselContent>
                            {topResellers.map(reseller => (
                                <CarouselItem key={reseller.name} className="md:basis-1/2 lg:basis-1/3">
                                  <TopResellerCard {...reseller} />
                                </CarouselItem>
                            ))}
                        </CarouselContent>
                         {topResellers.length > 3 && <CarouselPrevious className="-left-4" />}
                         {topResellers.length > 3 && <CarouselNext className="-right-4" />}
                    </Carousel>
                 </CardContent>
              </Card>
          </div>
          <Card>
            <CardHeader>
                <CardTitle>Dropshipping Orders</CardTitle>
                <CardDescription>All orders placed by your resellers.</CardDescription>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Invoice ID</TableHead>
                            <TableHead>Reseller</TableHead>
                            <TableHead>Product(s)</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Profit</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {dropshipOrders.slice(0, 10).map(order => {
                           const reseller = resellers.find(r => r.id === order.resellerId);
                           return (
                            <TableRow key={order.id}>
                                <TableCell>{order.invoiceId}</TableCell>
                                <TableCell>{reseller?.storeName || 'N/A'}</TableCell>
                                <TableCell>{order.items.map(i => i.name).join(', ')}</TableCell>
                                <TableCell>{order.deliveryStatus}</TableCell>
                                <TableCell className="text-right font-semibold text-green-500">৳{order.profit.toLocaleString()}</TableCell>
                            </TableRow>
                           )
                        })}
                    </TableBody>
                </Table>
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

    