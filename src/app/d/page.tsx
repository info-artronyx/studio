'use client';
import { useState, useMemo, useEffect, Suspense } from 'react';
import type { Order, User, Reseller, DropshipperWithdrawal, InventoryItem } from '@/types';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query, where, doc, getDoc } from 'firebase/firestore';
import { useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { DollarSign, Package, TrendingUp, AlertTriangle, PieChart as PieChartIcon, PackageCheck, Hourglass, PackageX, RotateCcw, Megaphone, HandCoins, Banknote, History } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import Autoplay from 'embla-carousel-autoplay';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import DropshipperOrderTable from '@/components/dashboard/dropshipper-order-table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import DropshipperInventoryTable from '@/components/dashboard/dropshipper-inventory-table';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';


const StatCard = ({ title, value, icon: Icon, isCurrency = false, count, note, className }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean; count?: number, note?: string, className?: string }) => (
    <Card className={cn("p-6 rounded-2xl h-full transition-all duration-300 hover:-translate-y-1 text-white", className)}>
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

function DropshipperDashboardPageContent() {
  const [user, setUser] = useState<User | null>(null);
  const [reseller, setReseller] = useState<Reseller | null>(null);
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [withdrawals, setWithdrawals] = useState<DropshipperWithdrawal[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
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
        
        try {
            const userDocSnap = await getDoc(userDocRef);
            const resellerDocSnap = await getDoc(resellerDocRef);
    
            if (userDocSnap.exists()) {
                setUser({ id: userDocSnap.id, ...userDocSnap.data() } as User);
            }
            if (resellerDocSnap.exists()) {
                 setReseller({ id: resellerDocSnap.id, ...resellerDocSnap.data() } as Reseller);
            }
        } catch (error) {
            console.error("Error fetching user/reseller data:", error);
        }
    });

     const unsubResellers = onSnapshot(collection(db, 'dropshippers'), (snapshot) => {
        setResellers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller)));
    });

     return () => {
        unsubscribeAuth();
        unsubResellers();
    };
  }, [impersonatedId]);


  useEffect(() => {
    if (!user?.id) return;
    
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
    
    const unsubWithdrawals = onSnapshot(query(collection(db, 'dropshipperWithdrawals'), where('resellerId', '==', user.id)), (snapshot) => {
        const fetchedWithdrawals = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DropshipperWithdrawal));
        setWithdrawals(fetchedWithdrawals);
    });

    const inventoryQuery = query(collection(db, 'inventory'), where('isDropship', '==', true));
    const unsubInventory = onSnapshot(inventoryQuery, (snapshot) => {
      const fetchedInventory = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem));
      setInventory(fetchedInventory);
    });

    return () => {
        unsubOrders();
        unsubWithdrawals();
        unsubInventory();
    };
  }, [user?.id]);

  const dropshipSummary = useMemo(() => {
    const monthStart = new Date(new Date().setDate(1));
    const currentMonthOrders = orders.filter(order => new Date(order.date) >= monthStart);
    
    const allDeliveredOrders = orders.filter(o => o.deliveryStatus === 'Delivered');
    const allReturnedOrders = orders.filter(o => o.deliveryStatus === 'Returned');

    const totalOrders = currentMonthOrders.length;
    const deliveredOrders = currentMonthOrders.filter(o => o.deliveryStatus === 'Delivered');
    const returnedOrdersThisMonth = currentMonthOrders.filter(o => o.deliveryStatus === 'Returned');
    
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
    
    const monthlyReturnPenalty = returnedOrdersThisMonth.reduce((totalPenalty, order) => {
        const penalty = order.returnCharge ?? 200;
        return totalPenalty + penalty;
    }, 0);
    const returnedCount = returnedOrdersThisMonth.length;
    
    const totalEarnings = allDeliveredOrders.reduce((sum, order) => {
        const sellTotal = (order.items || []).reduce((s, item) => s + ((item.price || 0) * (item.quantity || 0)), 0);
        const resellerPriceTotal = (order.items || []).reduce((s, item) => s + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
        return sum + (sellTotal - resellerPriceTotal);
    }, 0);
    
    const totalPenalties = allReturnedOrders.reduce((totalPenalty, order) => {
        const penalty = order.returnCharge ?? 200;
        return totalPenalty + penalty;
    }, 0);

    const totalWithdrawn = withdrawals.reduce((sum, w) => sum + w.amount, 0);
    const currentBalance = totalEarnings - totalPenalties - totalWithdrawn;
    
    const monthlyProfitWithPenalty = monthlyResellerProfit - monthlyReturnPenalty;

    return { totalOrders, totalValue, deliveredCount, pendingCount, cancelledCount, monthlyResellerProfit: monthlyProfitWithPenalty, returnPenalty: monthlyReturnPenalty, returnedCount, currentBalance, totalEarnings, totalWithdrawn };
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
                <p className="text-muted-foreground">Here's the business snapshot for <span className="font-bold bg-gradient-to-r from-primary to-amber-500 text-transparent bg-clip-text">{reseller?.storeName}</span>. Keep up the great work! ✨</p>
            </div>
             <Tabs defaultValue="dashboard" className="space-y-4">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
                <TabsTrigger value="orders">My Orders</TabsTrigger>
                <TabsTrigger value="products">Products</TabsTrigger>
                 <TabsTrigger value="payouts">Payouts</TabsTrigger>
              </TabsList>
              <TabsContent value="dashboard" className="space-y-4">
                <div>
                    <Carousel
                        opts={{ align: "start", loop: true }}
                        plugins={[Autoplay({ delay: 4000, stopOnInteraction: true })]}
                        className="w-full"
                    >
                        <CarouselContent className="-ml-4">
                            <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Your Profit (This Month)" value={dropshipSummary.monthlyResellerProfit} icon={DollarSign} isCurrency={true} className="bg-gradient-to-br from-green-500 to-green-700" /></CarouselItem>
                            <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Balance" value={dropshipSummary.currentBalance} icon={HandCoins} isCurrency={true} className="bg-gradient-to-br from-purple-500 to-purple-700" /></CarouselItem>
                            <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Total Order Value" value={dropshipSummary.totalValue} icon={TrendingUp} count={dropshipSummary.totalOrders} isCurrency={true} className="bg-gradient-to-br from-blue-500 to-blue-700" /></CarouselItem>
                            <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Delivered" value={dropshipSummary.deliveredCount} icon={PackageCheck} isCurrency={false} className="bg-gradient-to-br from-teal-500 to-teal-700" /></CarouselItem>
                            <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Pending" value={dropshipSummary.pendingCount} icon={Hourglass} isCurrency={false} className="bg-gradient-to-br from-cyan-500 to-cyan-700" /></CarouselItem>
                            <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Cancelled" value={dropshipSummary.cancelledCount} icon={PackageX} isCurrency={false} className="bg-gradient-to-br from-rose-500 to-rose-700" /></CarouselItem>
                            <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Return Penalty" value={dropshipSummary.returnPenalty} icon={AlertTriangle} isCurrency={true} count={dropshipSummary.returnedCount} note="200tk per return" className="bg-gradient-to-br from-amber-500 to-amber-700" /></CarouselItem>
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
                                            <defs>
                                            <linearGradient id="chart-gradient-1" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor={COLORS[0]} stopOpacity={1} />
                                                <stop offset="100%" stopColor={COLORS[0]} stopOpacity={0.7} />
                                            </linearGradient>
                                            <linearGradient id="chart-gradient-2" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor={COLORS[1]} stopOpacity={1} />
                                                <stop offset="100%" stopColor={COLORS[1]} stopOpacity={0.7} />
                                            </linearGradient>
                                            <linearGradient id="chart-gradient-3" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor={COLORS[2]} stopOpacity={1} />
                                                <stop offset="100%" stopColor={COLORS[2]} stopOpacity={0.7} />
                                            </linearGradient>
                                            <linearGradient id="chart-gradient-4" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor={COLORS[3]} stopOpacity={1} />
                                                <stop offset="100%" stopColor={COLORS[3]} stopOpacity={0.7} />
                                            </linearGradient>
                                            </defs>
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
                                                    <Cell key={`cell-${index}`} fill={`url(#chart-gradient-${(index % COLORS.length) + 1})`} />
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
                                            <defs>
                                                <linearGradient id="finance-gradient-1" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor={FINANCE_COLORS[0]} stopOpacity={1} />
                                                    <stop offset="100%" stopColor={FINANCE_COLORS[0]} stopOpacity={0.7} />
                                                </linearGradient>
                                                <linearGradient id="finance-gradient-2" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor={FINANCE_COLORS[1]} stopOpacity={1} />
                                                    <stop offset="100%" stopColor={FINANCE_COLORS[1]} stopOpacity={0.7} />
                                                </linearGradient>
                                            </defs>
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
                                                    <Cell key={`cell-${index}`} fill={`url(#finance-gradient-${(index % FINANCE_COLORS.length) + 1})`} />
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
              </TabsContent>
              <TabsContent value="orders">
                 {loading ? (
                    <div className="space-y-4">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-32 w-full" />
                    </div>
                ) : (
                    user && <DropshipperOrderTable orders={orders} user={user} inventory={inventory} resellers={resellers} />
                )}
              </TabsContent>
               <TabsContent value="products">
                {loading ? (
                    <Skeleton className="h-96 w-full" />
                ) : (
                    <DropshipperInventoryTable inventory={inventory} />
                )}
               </TabsContent>
                <TabsContent value="payouts">
                    <Card>
                        <CardHeader>
                            <CardTitle>Payout History</CardTitle>
                            <CardDescription>A record of all payments you have received.</CardDescription>
                        </CardHeader>
                        <CardContent>
                             <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                                <StatCard title="Total Earnings" value={dropshipSummary.totalEarnings} icon={TrendingUp} isCurrency={true} className="bg-gradient-to-br from-emerald-500 to-emerald-700" />
                                <StatCard title="Total Withdrawn" value={dropshipSummary.totalWithdrawn} icon={Banknote} isCurrency={true} className="bg-gradient-to-br from-rose-500 to-rose-700" />
                                <StatCard title="Current Balance" value={dropshipSummary.currentBalance} icon={HandCoins} isCurrency={true} className="bg-gradient-to-br from-violet-500 to-violet-700" />
                            </div>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Amount</TableHead>
                                        <TableHead>Transaction ID</TableHead>
                                        <TableHead>Notes</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {withdrawals.map(w => (
                                        <TableRow key={w.id}>
                                            <TableCell>{new Date(w.date).toLocaleDateString()}</TableCell>
                                            <TableCell className="font-semibold">BDT {w.amount.toLocaleString()}</TableCell>
                                            <TableCell className="font-mono text-xs">{w.transactionId || 'N/A'}</TableCell>
                                            <TableCell>{w.notes}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                             {withdrawals.length === 0 && <p className="text-center text-muted-foreground py-8">No payout history found.</p>}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </main>
    </div>
  );
}

export default function DropshipperDashboardPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><Package className="h-8 w-8 text-primary animate-pulse" /></div>}>
      <DropshipperDashboardPageContent />
    </Suspense>
  );
}
