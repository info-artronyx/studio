'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, InventoryItem, User } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import dynamic from 'next/dynamic';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DollarSign, PackageCheck, Hourglass, TrendingUp, PackageX, AlertTriangle, PieChart as PieChartIcon, ShoppingBag } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import Autoplay from 'embla-carousel-autoplay';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';


const DataTable = dynamic(() => import('@/app/dashboard/data-table').then(mod => mod.DataTable), {
  loading: () => <Skeleton className="h-96 w-full" />,
  ssr: false
});

type DropshipperDashboardPageProps = {
  user: User | null; // This prop will be passed from the layout
};

const StatCard = ({ title, value, icon: Icon, isCurrency = false, count, small = false, note }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean; count?: number, small?: boolean, note?: string }) => (
    <div className={cn(!small && "p-6")}>
        <div className="flex items-center justify-between pb-1">
            <h3 className={cn("font-medium tracking-tight text-muted-foreground", small ? "text-sm" : "text-base")}>{title}</h3>
            <Icon className={cn("h-4 w-4 text-muted-foreground text-primary")} />
        </div>
        <div className={cn("font-bold", small ? "text-2xl" : "text-3xl")}>
            {isCurrency ? `৳${value.toLocaleString()}` : value}
        </div>
        {count !== undefined && <p className="text-xs text-muted-foreground mt-1">{count} orders</p>}
        {note && <p className="text-xs text-muted-foreground mt-1">{note}</p>}
    </div>
  );


export default function DropshipperDashboardPage({ user }: DropshipperDashboardPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  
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
      setLoading(false);
    }, (error) => {
        console.error("Error fetching orders:", error);
        setLoading(false);
    });

    const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
        setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
    });

    return () => {
      unsubOrders();
      unsubInventory();
    };
  }, [user]);

  const dropshipSummary = useMemo(() => {
    const monthStart = new Date(new Date().setDate(1));
    const currentMonthOrders = orders.filter(order => new Date(order.date) >= monthStart);

    const totalOrders = currentMonthOrders.length;
    const deliveredOrders = currentMonthOrders.filter(o => o.deliveryStatus === 'Delivered');
    const returnedOrders = currentMonthOrders.filter(o => o.deliveryStatus === 'Returned');
    const totalValue = deliveredOrders.reduce((sum, o) => sum + o.sellPrice, 0);
    const deliveredCount = deliveredOrders.length;
    const pendingCount = currentMonthOrders.filter(o => ['Processing', 'Sent to Courier', 'Confirmed'].includes(o.deliveryStatus)).length;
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
  ].filter(item => item.value > 0);

  const COLORS = ['#16a34a', '#f59e0b', '#ef4444'];


  return (
    <div className="flex min-h-screen w-full flex-col">
        <header className="flex flex-col items-center justify-center py-6">
            <h1 className="text-4xl font-bold tracking-tighter flex items-center gap-2">
              <ShoppingBag className="h-8 w-8 text-primary"/>
              DROPTROИYX
            </h1>
             <p className="text-xs text-muted-foreground flex items-center gap-1.5 font-gebola">
                by
                <span className="text-lg -ml-1">
                    <span className="text-primary">artronyx.</span>
                </span>
            </p>
        </header>

        <main className="flex flex-1 flex-col gap-4 py-4">
            {loading ? (
                <>
                    <Skeleton className="h-24 w-full mb-4" />
                    <Skeleton className="h-96 w-full" />
                </>
            ) : (
                <>
                    <div className="rounded-2xl border-border/30 bg-card/10 text-card-foreground transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm">
                        <Carousel
                            opts={{ align: "start", loop: true }}
                            plugins={[Autoplay({ delay: 4000, stopOnInteraction: true })]}
                            className="w-full"
                        >
                            <CarouselContent className="md:-ml-2">
                                <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Your Profit (This Month)" value={dropshipSummary.totalResellerProfit} icon={DollarSign} isCurrency={true} /></CarouselItem>
                                <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Total Sales Value" value={dropshipSummary.totalValue} icon={TrendingUp} count={dropshipSummary.totalOrders} isCurrency={true} /></CarouselItem>
                                <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Delivered" value={dropshipSummary.deliveredCount} icon={PackageCheck} isCurrency={false} /></CarouselItem>
                                <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Pending" value={dropshipSummary.pendingCount} icon={Hourglass} isCurrency={false} /></CarouselItem>
                                <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Cancelled" value={dropshipSummary.cancelledCount} icon={PackageX} isCurrency={false} /></CarouselItem>
                                <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Return Penalty" value={dropshipSummary.returnPenalty} icon={AlertTriangle} isCurrency={true} count={dropshipSummary.returnedCount} note="200tk per return" /></CarouselItem>
                            </CarouselContent>
                        </Carousel>
                    </div>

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


                    <DataTable
                        orders={orders}
                        selectedRows={selectedRows}
                        setSelectedRows={setSelectedRows}
                        expenses={[]}
                        inventory={inventory}
                        orderTypeFilter="dropship"
                        user={user}
                    />
                </>
            )}
        </main>
    </div>
  );
}
