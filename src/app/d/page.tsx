'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, User, Reseller, DropshipperWithdrawal } from '@/types';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query, where, doc, updateDoc, getDoc } from 'firebase/firestore';
import { useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { DollarSign, Package, TrendingUp, AlertTriangle, PieChart as PieChartIcon, PackageCheck, Hourglass, PackageX, RotateCcw, Megaphone, HandCoins } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import Autoplay from 'embla-carousel-autoplay';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import DropshipperOrderTable from '@/components/dashboard/dropshipper-order-table';


const StatCard = ({ title, value, icon: Icon, isCurrency = false, count, note, className }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean; count?: number, note?: string, className?: string }) => (
    <Card className={cn("p-6 rounded-2xl h-full backdrop-blur-xl bg-card/60 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg", className)}>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-0">
            <CardTitle className="text-sm font-medium">{title}</CardTitle>
            <Icon className="h-4 w-4 text-white/80" />
        </CardHeader>
        <CardContent className="p-0">
            <div className="text-2xl font-bold">
                {isCurrency ? `৳${value.toLocaleString()}` : value}
            </div>
            {count !== undefined && <p className="text-xs text-white/70">{count} orders</p>}
            {note && <p className="text-xs text-white/70 mt-1">{note}</p>}
        </CardContent>
    </Card>
);

export default function DropshipperDashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [reseller, setReseller] = useState<Reseller | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [withdrawals, setWithdrawals] = useState<DropshipperWithdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const searchParams = useSearchParams();
  const impersonatedId = searchParams.get('impersonate');


  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
        if (!firebaseUser) {
            setLoading(false);
            return;
        }

        const targetUserId = impersonatedId || firebaseUser.uid;

        const userDocRef = doc(db, 'users', targetUserId);
        const resellerDocRef = doc(db, 'dropshippers', targetUserId);

        const userDocSnap = await getDoc(userDocRef);
        const resellerDocSnap = await getDoc(resellerDocRef);

        if (userDocSnap.exists() && resellerDocSnap.exists()) {
            setUser({ id: userDocSnap.id, ...userDocSnap.data() } as User);
            setReseller({ id: resellerDocSnap.id, ...resellerDocSnap.data() } as Reseller);
        }
        // Don't set loading false here, let the data listeners do it.
    });
     return () => unsubscribeAuth();
  }, [impersonatedId]);


  useEffect(() => {
    if (!user?.id || !reseller?.id) return;
    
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
    
    const withdrawalsQuery = query(collection(db, 'dropshipperWithdrawals'), where('resellerId', '==', reseller.id));
    const unsubWithdrawals = onSnapshot(withdrawalsQuery, (snapshot) => {
        const fetchedWithdrawals = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DropshipperWithdrawal));
        setWithdrawals(fetchedWithdrawals);
    });

    return () => {
        unsubOrders();
        unsubWithdrawals();
    };
  }, [user?.id, reseller?.id]);

  const dropshipSummary = useMemo(() => {
    const monthStart = new Date(new Date().setDate(1));
    const currentMonthOrders = orders.filter(order => new Date(order.date) >= monthStart);
    const allDeliveredOrders = orders.filter(o => o.deliveryStatus === 'Delivered');

    const totalOrders = currentMonthOrders.length;
    const deliveredOrders = currentMonthOrders.filter(o => o.deliveryStatus === 'Delivered');
    const returnedOrders = currentMonthOrders.filter(o => o.deliveryStatus === 'Returned');
    
    const totalValue = currentMonthOrders.reduce((sum, o) => sum + o.sellPrice, 0);
    const deliveredCount = deliveredOrders.length;
    const pendingCount = currentMonthOrders.filter(o => ['Unapproved', 'Processing', 'Sent to Courier', 'Confirmed'].includes(o.deliveryStatus)).length;
    const cancelledCount = currentMonthOrders.filter(o => ['Cancelled', 'Failed'].includes(o.deliveryStatus)).length;
    
    const monthlyResellerProfit = deliveredOrders.reduce((sum, order) => {
      const items = order.items || [];
      const sellTotal = items.reduce((s, item) => s + ((item.price || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
      const resellerPriceTotal = items.reduce((s, item) => s + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
      return sum + (sellTotal - resellerPriceTotal);
    }, 0);
    
    const returnPenalty = returnedOrders.length * 200;
    const returnedCount = returnedOrders.length;

    const totalEarnings = allDeliveredOrders.reduce((sum, order) => {
        const sellTotal = (order.items || []).reduce((s, item) => s + ((item.price || 0) * (item.quantity || 0)), 0);
        const resellerPriceTotal = (order.items || []).reduce((s, item) => s + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
        return sum + (sellTotal - resellerPriceTotal);
    }, 0);

    const totalWithdrawn = withdrawals.reduce((sum, w) => sum + w.amount, 0);
    const currentBalance = totalEarnings - totalWithdrawn;

    return { totalOrders, totalValue, deliveredCount, pendingCount, cancelledCount, monthlyResellerProfit, returnPenalty, returnedCount, currentBalance, totalWithdrawn };
  }, [orders, withdrawals]);
  
  const statusChartData = [
    { name: 'Delivered', value: dropshipSummary.deliveredCount },
    { name: 'Pending', value: dropshipSummary.pendingCount },
    { name: 'Cancelled', value: dropshipSummary.cancelledCount },
    { name: 'Returned', value: dropshipSummary.returnedCount },
  ].filter(item => item.value > 0);

  const financialChartData = [
      { name: `This Month's Profit`, value: dropshipSummary.monthlyResellerProfit },
      { name: 'Balance', value: dropshipSummary.currentBalance },
  ].filter(item => item.value > 0);

  const COLORS = ['#16a34a', '#f59e0b', '#ef4444', '#facc15'];
  const FINANCE_COLORS = ['#3b82f6', '#8b5cf6'];


  if (loading || !user || !reseller) {
     return (
        <div className="flex min-h-screen w-full flex-col p-4 sm:p-6">
            <Skeleton className="h-10 w-3/4 mb-2" />
            <Skeleton className="h-4 w-1/2 mb-8" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
            </div>
             <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                 <Skeleton className="h-80 w-full" />
                 <Skeleton className="h-80 w-full" />
            </div>
            <Skeleton className="h-96 w-full mt-8" />
        </div>
    )
  }

  return (
    <div className="flex min-h-screen w-full flex-col">
        <main className="flex flex-1 flex-col gap-4 py-4">
             <div className="mb-4">
                 <h2 className="text-2xl font-bold tracking-tight">Welcome to your Dashboard, {user?.name}! 👋</h2>
                <p className="text-muted-foreground">Here's your business snapshot for this month.</p>
            </div>

            <div>
                <Carousel
                    opts={{ align: "start", loop: true }}
                    plugins={[Autoplay({ delay: 4000, stopOnInteraction: true })]}
                    className="w-full"
                >
                    <CarouselContent className="-ml-4">
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Your Profit (This Month)" value={dropshipSummary.monthlyResellerProfit} icon={DollarSign} isCurrency={true} className="bg-green-500/20 border border-green-500/30 text-white shadow-green-500/20" /></CarouselItem>
                         <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Balance" value={dropshipSummary.currentBalance} icon={HandCoins} isCurrency={true} className="bg-purple-500/20 border border-purple-500/30 text-white shadow-purple-500/20" /></CarouselItem>
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Total Order Value" value={dropshipSummary.totalValue} icon={TrendingUp} count={dropshipSummary.totalOrders} isCurrency={true} className="bg-blue-500/20 border border-blue-500/30 text-white shadow-blue-500/20" /></CarouselItem>
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Delivered" value={dropshipSummary.deliveredCount} icon={PackageCheck} isCurrency={false} className="bg-teal-500/20 border border-teal-500/30 text-white shadow-teal-500/20" /></CarouselItem>
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Pending" value={dropshipSummary.pendingCount} icon={Hourglass} isCurrency={false} className="bg-cyan-500/20 border border-cyan-500/30 text-white shadow-cyan-500/20" /></CarouselItem>
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Cancelled" value={dropshipSummary.cancelledCount} icon={PackageX} isCurrency={false} className="bg-rose-500/20 border border-rose-500/30 text-white shadow-rose-500/20" /></CarouselItem>
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Return Penalty" value={dropshipSummary.returnPenalty} icon={AlertTriangle} isCurrency={true} count={dropshipSummary.returnedCount} note="200tk per return" className="bg-amber-500/20 border border-amber-500/30 text-white shadow-amber-500/20" /></CarouselItem>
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

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
                {statusChartData.length > 0 && (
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
                                            data={statusChartData}
                                            cx="50%"
                                            cy="50%"
                                            labelLine={false}
                                            outerRadius={100}
                                            innerRadius={60}
                                            fill="#8884d8"
                                            dataKey="value"
                                            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                        >
                                            {statusChartData.map((entry, index) => (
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
                 {financialChartData.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <DollarSign className="h-5 w-5 text-primary" />
                                Financial Overview
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div style={{ width: '100%', height: 300 }}>
                                 <ResponsiveContainer>
                                    <PieChart>
                                        <Pie
                                            data={financialChartData}
                                            cx="50%"
                                            cy="50%"
                                            labelLine={false}
                                            outerRadius={100}
                                            innerRadius={60}
                                            fill="#8884d8"
                                            dataKey="value"
                                            label={({ name, value }) => `${name}`}
                                        >
                                            {financialChartData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={FINANCE_COLORS[index % FINANCE_COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <Tooltip formatter={(value) => `৳${Number(value).toLocaleString()}`} />
                                        <Legend />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </CardContent>
                    </Card>
                )}
            </div>


            <div className="mt-8">
              {loading ? (
                <div className="space-y-4">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-32 w-full" />
                </div>
              ) : (
                user && <DropshipperOrderTable orders={orders} user={user} />
              )}
            </div>
        </main>
    </div>
  );
}
