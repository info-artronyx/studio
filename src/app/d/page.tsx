'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, InventoryItem, User, Reseller, Expense } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DollarSign, Package, TrendingUp, AlertTriangle, PieChart as PieChartIcon, PackageCheck, Hourglass, PackageX, RotateCcw, Megaphone } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import Autoplay from 'embla-carousel-autoplay';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import DropshipperInventoryTable from '@/components/dashboard/dropshipper-inventory-table';
import { DataTable } from '@/components/dashboard/data-table';


type DropshipperDashboardPageProps = {
  user: User | null;
  reseller: Reseller | null;
};

const StatCard = ({ title, value, icon: Icon, isCurrency = false, count, note, className }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean; count?: number, note?: string, className?: string }) => (
    <div className={cn("p-6 rounded-2xl h-full", className)}>
        <div className="flex items-center justify-between pb-1">
            <h3 className="font-medium tracking-tight text-white/80">{title}</h3>
            <Icon className="h-4 w-4 text-white/80" />
        </div>
        <div className="font-bold text-3xl text-white">
            {isCurrency ? `৳${value.toLocaleString()}` : value}
        </div>
        {count !== undefined && <p className="text-xs text-white/70 mt-1">{count} orders</p>}
        {note && <p className="text-xs text-white/70 mt-1">{note}</p>}
    </div>
  );


export default function DropshipperDashboardPage({ user, reseller }: DropshipperDashboardPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  
  useEffect(() => {
    if (!user?.id) {
        setLoading(false);
        return;
    }

    setLoading(true);

    const ordersQuery = query(collection(db, 'orders'), where('resellerId', '==', user.id));
    
    const unsubOrders = onSnapshot(ordersQuery, (snapshot) => {
      const fetchedOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      setOrders(fetchedOrders);
      if(inventory.length > 0) setLoading(false);
    }, (error) => {
        console.error("Error fetching orders:", error);
        setLoading(false);
    });

    const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
        setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
        if(orders.length > 0 || snapshot.docs.length > 0) setLoading(false);
    });

    return () => {
      unsubOrders();
      unsubInventory();
    };
  }, [user, inventory.length, orders.length]);

  const dropshipSummary = useMemo(() => {
    const monthStart = new Date(new Date().setDate(1));
    const currentMonthOrders = orders.filter(order => new Date(order.date) >= monthStart);

    const totalOrders = currentMonthOrders.length;
    const deliveredOrders = currentMonthOrders.filter(o => o.deliveryStatus === 'Delivered');
    const returnedOrders = currentMonthOrders.filter(o => o.deliveryStatus === 'Returned');
    
    const totalValue = currentMonthOrders.reduce((sum, o) => sum + o.sellPrice, 0);
    const deliveredCount = deliveredOrders.length;
    const pendingCount = currentMonthOrders.filter(o => ['Unapproved', 'Processing', 'Sent to Courier', 'Confirmed'].includes(o.deliveryStatus)).length;
    const cancelledCount = currentMonthOrders.filter(o => ['Cancelled', 'Failed'].includes(o.deliveryStatus)).length;
    
    const totalResellerProfit = deliveredOrders.reduce((sum, order) => {
      const items = order.items || [];
      const sellTotal = items.reduce((s, item) => s + ((item.price || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
      const resellerPriceTotal = items.reduce((s, item) => s + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
      return sum + (sellTotal - resellerPriceTotal);
    }, 0);
    
    const returnPenalty = returnedOrders.length * 200;
    const returnedCount = returnedOrders.length;


    return { totalOrders, totalValue, deliveredCount, pendingCount, cancelledCount, totalResellerProfit, returnPenalty, returnedCount };
  }, [orders]);
  
  const chartData = [
    { name: 'Delivered', value: dropshipSummary.deliveredCount },
    { name: 'Pending', value: dropshipSummary.pendingCount },
    { name: 'Cancelled', value: dropshipSummary.cancelledCount },
    { name: 'Returned', value: dropshipSummary.returnedCount },
  ].filter(item => item.value > 0);

  const COLORS = ['#16a34a', '#f59e0b', '#ef4444', '#facc15'];


  return (
    <div className="flex min-h-screen w-full flex-col">
        <main className="flex flex-1 flex-col gap-4 py-4">
            {loading ? (
                <>
                    <Skeleton className="h-24 w-full mb-4" />
                    <Skeleton className="h-96 w-full" />
                </>
            ) : (
                <>
                    <div className="mb-4">
                         <h2 className="text-2xl font-bold tracking-tight">Welcome to your Dashboard! 👋</h2>
                        <p className="text-muted-foreground">Here's your business snapshot for this month.</p>
                    </div>

                    <div>
                        <Carousel
                            opts={{ align: "start", loop: true }}
                            plugins={[Autoplay({ delay: 4000, stopOnInteraction: true })]}
                            className="w-full"
                        >
                            <CarouselContent className="-ml-4">
                                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Your Profit (This Month)" value={dropshipSummary.totalResellerProfit} icon={DollarSign} isCurrency={true} className="bg-gradient-to-br from-blue-500 to-indigo-600" /></CarouselItem>
                                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Total Order Value" value={dropshipSummary.totalValue} icon={TrendingUp} count={dropshipSummary.totalOrders} isCurrency={true} className="bg-gradient-to-br from-green-500 to-emerald-600" /></CarouselItem>
                                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Delivered" value={dropshipSummary.deliveredCount} icon={PackageCheck} isCurrency={false} className="bg-gradient-to-br from-cyan-500 to-sky-600" /></CarouselItem>
                                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Pending" value={dropshipSummary.pendingCount} icon={Hourglass} isCurrency={false} className="bg-gradient-to-br from-amber-500 to-orange-600" /></CarouselItem>
                                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Cancelled" value={dropshipSummary.cancelledCount} icon={PackageX} isCurrency={false} className="bg-gradient-to-br from-rose-500 to-pink-600" /></CarouselItem>
                                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Return Penalty" value={dropshipSummary.returnPenalty} icon={AlertTriangle} isCurrency={true} count={dropshipSummary.returnedCount} note="200tk per return" className="bg-gradient-to-br from-red-500 to-red-700" /></CarouselItem>
                            </CarouselContent>
                        </Carousel>
                    </div>

                    {reseller?.notice && (
                        <Alert variant="destructive" className="mt-4">
                            <Megaphone className="h-4 w-4" />
                            <AlertTitle>Notice Board</AlertTitle>
                            <AlertDescription>
                                {reseller.notice}
                            </AlertDescription>
                        </Alert>
                    )}


                    {chartData.length > 0 && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <PieChartIcon className="h-5 w-5 text-primary" />
                                    This Month's Order Status
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div style={{ width: '100%', height: 300 }}>
                                     <ResponsiveContainer>
                                        <PieChart>
                                            <Pie
                                                data={chartData}
                                                cx="50%"
                                                cy="50%"
                                                labelLine={false}
                                                outerRadius={100}
                                                innerRadius={60}
                                                fill="#8884d8"
                                                dataKey="value"
                                                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                            >
                                                {chartData.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                ))}
                                            </Pie>
                                            <Tooltip formatter={(value) => `${value} orders`} />
                                            <Legend />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                    
                    <Tabs defaultValue="orders" className="space-y-4">
                        <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="orders">Orders</TabsTrigger>
                            <TabsTrigger value="inventory">Inventory</TabsTrigger>
                        </TabsList>
                        <TabsContent value="orders">
                             <DataTable
                                orders={orders}
                                selectedRows={selectedRows}
                                setSelectedRows={setSelectedRows}
                                expenses={expenses}
                                inventory={inventory}
                                orderTypeFilter="dropship"
                                user={user}
                            />
                        </TabsContent>
                        <TabsContent value="inventory">
                            <DropshipperInventoryTable inventory={inventory} />
                        </TabsContent>
                    </Tabs>

                </>
            )}
        </main>
    </div>
  );
}
