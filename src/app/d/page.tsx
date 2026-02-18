
'use client';
import { useState, useMemo, useEffect, Suspense } from 'react';
import type { Order, User, Reseller, DropshipperWithdrawal, FraudCheckResult } from '@/types';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query, where, doc, getDoc } from 'firebase/firestore';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { DollarSign, TrendingUp, AlertTriangle, PieChart as PieChartIcon, HandCoins, Megaphone, Package, ShoppingBag, Clock, ShieldAlert, Search, Loader2, RefreshCw, Activity } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend } from 'recharts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';

const StatCard = ({ title, value, icon: Icon, isCurrency = false, count, percentage, note, className, subValue }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean; count?: number, percentage?: number, note?: string, className?: string, subValue?: string }) => (
    <Card className={cn("p-6 rounded-[5px] h-full transition-all duration-500 hover:-translate-y-1 text-white border-none shadow-xl relative overflow-hidden group", className)}>
        <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-white/10 blur-2xl group-hover:scale-150 transition-transform duration-700"></div>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-0 z-10">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/80">{title}</CardTitle>
            <div className="p-2 rounded-lg bg-white/10 backdrop-blur-md">
                <Icon className="h-4 w-4 text-white" />
            </div>
        </CardHeader>
        <CardContent className="p-0 mt-4 z-10 flex justify-between items-end">
            <div className="space-y-1">
                <div className="text-3xl font-black tracking-tighter">
                    {isCurrency ? `৳${value.toLocaleString()}` : value}
                </div>
                {note && <p className="text-[9px] text-white/40 italic font-medium">{note}</p>}
                {subValue && <p className="text-[10px] font-bold uppercase tracking-tighter text-white/60">{subValue}</p>}
            </div>
            <div className="text-right border-l border-white/10 pl-4">
                <p className="text-[9px] font-black uppercase tracking-widest text-white/40 mb-1">Status</p>
                <div className="flex flex-col items-end gap-1">
                    <p className="text-[11px] font-bold text-white leading-none">{count ?? 0} Units</p>
                    {percentage !== undefined && (
                        <Badge className="h-3.5 text-[7px] font-black bg-white/20 text-white border-none py-0 px-1.5 rounded-[2px]">
                            {Math.round(percentage)}%
                        </Badge>
                    )}
                </div>
            </div>
        </CardContent>
    </Card>
);

function DropshipperDashboardPageContent() {
  const [user, setUser] = useState<User | null>(null);
  const [reseller, setReseller] = useState<Reseller | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [withdrawals, setWithdrawals] = useState<DropshipperWithdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Fraud Shield State
  const [fraudPhone, setFraudPhone] = useState('');
  const [isFraudLoading, setIsFraudLoading] = useState(false);
  const [fraudReport, setFraudReport] = useState<FraudCheckResult | null>(null);
  
  const searchParams = useSearchParams();
  const impersonatedId = searchParams.get('impersonate');
  const router = useRouter();
  const { toast } = useToast();


  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
        if (!firebaseUser) {
            router.push('/');
            return;
        }

        const targetUserId = impersonatedId || firebaseUser.uid;

        try {
            const userDocRef = doc(db, 'users', targetUserId);
            const resellerDocRef = doc(db, 'dropshippers', targetUserId);
            
            const [userDocSnap, resellerDocSnap] = await Promise.all([
                getDoc(userDocRef),
                getDoc(resellerDocRef)
            ]);
    
            if (userDocSnap.exists()) {
                const userData = { id: userDocSnap.id, ...userDocSnap.data() } as User;
                setUser(userData);
            } else {
                 router.push('/');
            }
            if (resellerDocSnap.exists()) {
                 setReseller({ id: resellerDocSnap.id, ...resellerDocSnap.data() } as Reseller);
            } else {
                router.push('/');
            }
        } catch (error) {
            console.error("Error fetching user/reseller data:", error);
            router.push('/');
        }
    });

     return () => unsubscribeAuth();
  }, [impersonatedId, router]);


  useEffect(() => {
    if (!user?.id) return;
    
    setLoading(true);

    const ordersQuery = query(collection(db, 'orders'), where('resellerId', '==', user.id));
    const unsubOrders = onSnapshot(ordersQuery, (snapshot) => {
      const fetchedOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      setOrders(fetchedOrders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
      setLoading(false); 
    }, (error) => {
        console.error("Error fetching orders:", error);
        setLoading(false);
    });
    
    const unsubWithdrawals = onSnapshot(query(collection(db, 'dropshipperWithdrawals'), where('resellerId', '==', user.id)), (snapshot) => {
        const fetchedWithdrawals = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DropshipperWithdrawal));
        setWithdrawals(fetchedWithdrawals);
    });

    return () => {
        unsubOrders();
        unsubWithdrawals();
    };
  }, [user?.id]);

  const handleFraudCheck = async (forceRefresh = false) => {
    if (!fraudPhone) {
        toast({ variant: 'destructive', title: 'Error', description: 'Please enter a phone number.' });
        return;
    }
    setIsFraudLoading(true);
    setFraudReport(null); 

    try {
        const response = await fetch('/api/check-fraud', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: `dashboard_check_${Date.now()}`, phone: fraudPhone, forceRefresh }),
        });
        const data: FraudCheckResult = await response.json();

        if (!response.ok) {
            throw new Error((data as any).error || 'Failed to fetch report.');
        }
         setFraudReport(data);
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
        setIsFraudLoading(false);
    }
};

  const dropshipSummary = useMemo(() => {
    if (!orders || !reseller) {
      return { totalOrders:0, totalValue:0, deliveredCount:0, pendingCount:0, cancelledCount:0, monthlyResellerProfit:0, returnPenalty:0, returnedCount:0, currentBalance:0, totalEarnings:0, totalWithdrawn:0, totalMonthlyCount: 1 };
    }
    const monthStart = new Date(new Date().setDate(1));
    monthStart.setHours(0,0,0,0);

    const currentMonthOrders = orders.filter(order => new Date(order.date) >= monthStart);
    const totalMonthlyCount = currentMonthOrders.length || 1;
    
    const allDeliveredOrders = orders.filter(o => o.deliveryStatus === 'Delivered');
    const allReturnedOrders = orders.filter(o => o.deliveryStatus === 'Returned');

    const totalOrders = currentMonthOrders.length;
    const deliveredOrdersThisMonth = currentMonthOrders.filter(o => o.deliveryStatus === 'Delivered');
    const returnedOrdersThisMonth = currentMonthOrders.filter(o => o.deliveryStatus === 'Returned');
    
    const totalValue = currentMonthOrders.reduce((sum, o) => sum + o.sellPrice, 0);
    const deliveredCount = deliveredOrdersThisMonth.length;
    
    const pendingCount = currentMonthOrders.filter(o => ['Processing', 'Booked', 'Sent to Courier', 'Confirmed', 'Assigned to Delivery Man'].includes(o.deliveryStatus)).length;
    const cancelledCount = currentMonthOrders.filter(o => ['Cancelled', 'Failed'].includes(o.deliveryStatus)).length;
    
    const monthlyResellerProfit = deliveredOrdersThisMonth.reduce((sum, order) => {
      const items = order.items || [];
      const sellTotal = items.reduce((s, item) => s + ((Number(item.price) || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
      const resellerPriceTotal = items.reduce((s, item) => s + ((Number(item.priceToReseller) || 0) * (item.quantity || 0)), 0);
      return sum + (sellTotal - resellerPriceTotal);
    }, 0);
    
    const monthlyReturnPenalty = returnedOrdersThisMonth.reduce((totalPenalty, order) => {
        const penalty = order.returnCharge ?? 200;
        return totalPenalty + penalty;
    }, 0);
    const returnedCount = returnedOrdersThisMonth.length;
    
    const totalEarnings = allDeliveredOrders.reduce((sum, order) => {
        const items = order.items || [];
        const sellTotal = items.reduce((s, item) => s + ((Number(item.price) || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
        const resellerPriceTotal = items.reduce((s, item) => s + ((Number(item.priceToReseller) || 0) * (item.quantity || 0)), 0);
        return sum + (sellTotal - resellerPriceTotal);
    }, 0);
    
    const totalPenalties = allReturnedOrders.reduce((totalPenalty, order) => {
        const penalty = order.returnCharge ?? 200;
        return totalPenalty + penalty;
    }, 0);

    const totalWithdrawn = withdrawals.reduce((sum, w) => sum + w.amount, 0);
    const currentBalance = totalEarnings - totalPenalties - totalWithdrawn;
    
    const monthlyProfitWithPenalty = monthlyResellerProfit - monthlyReturnPenalty;

    return { totalOrders, totalValue, deliveredCount, pendingCount, cancelledCount, monthlyResellerProfit: monthlyProfitWithPenalty, returnPenalty: monthlyReturnPenalty, returnedCount, currentBalance, totalEarnings, totalWithdrawn, totalMonthlyCount };
  }, [orders, withdrawals, reseller]);
  
  const statusChartData = [
    { name: 'Delivered', value: dropshipSummary.deliveredCount },
    { name: 'Pending', value: dropshipSummary.pendingCount },
    { name: 'Cancelled', value: dropshipSummary.cancelledCount },
    { name: 'Returned', value: dropshipSummary.returnedCount },
  ].filter(item => item.value > 0);

  const COLORS = ['#10b981', '#3b82f6', '#f43f5e', '#f59e0b'];

  const getIndicatorInfo = (indicator?: 'green' | 'yellow' | 'red' | 'neutral') => {
    switch (indicator) {
        case 'green': return { color: 'text-green-500', text: 'Excellent Reliability', bg: 'bg-green-500/10' };
        case 'yellow': return { color: 'text-yellow-500', text: 'Moderate Risk', bg: 'bg-yellow-500/10' };
        case 'red': return { color: 'text-red-500', text: 'High Risk Alert', bg: 'bg-red-500/10' };
        default: return { color: 'text-muted-foreground', text: 'N/A', bg: 'bg-muted/30' };
    }
  };

  if (loading || !user || !reseller) {
     return (
        <div className="flex min-h-screen w-full flex-col p-4 sm:p-6 space-y-6">
            <div className="space-y-2">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-4 w-96" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <Skeleton className="h-32 w-full rounded-[5px]" />
                <Skeleton className="h-32 w-full rounded-[5px]" />
                <Skeleton className="h-32 w-full rounded-[5px]" />
                <Skeleton className="h-32 w-full rounded-[5px]" />
            </div>
             <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                 <Skeleton className="h-80 w-full rounded-[5px]" />
                 <Skeleton className="h-80 w-full rounded-[5px]" />
            </div>
        </div>
    )
  }

  return (
    <div className="flex min-h-screen w-full flex-col font-sans">
       <main className="flex flex-1 flex-col gap-6 py-6 px-4 md:px-0">
             <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h2 className="text-3xl font-black tracking-tighter uppercase">Order Dashboard</h2>
                    <p className="text-sm text-muted-foreground font-medium">Session Active for <span className="text-primary font-bold">{reseller?.storeName}</span></p>
                </div>
                <Button asChild className="rounded-[5px] shadow-xl shadow-primary/20 h-11 px-6 font-black uppercase tracking-widest text-[10px]">
                    <Link href="/d/orders?add-order=true">
                        <ShoppingBag className="mr-2 h-4 w-4" /> Create New Order
                    </Link>
                </Button>
            </div>

             <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard 
                    title="Available Balance" 
                    value={dropshipSummary.currentBalance} 
                    icon={HandCoins} 
                    isCurrency={true} 
                    className="bg-gradient-to-br from-teal-500 to-emerald-700" 
                    note="Net earnings after withdrawals"
                    count={dropshipSummary.totalOrders}
                    percentage={100}
                />
                <StatCard 
                    title="Monthly Gain" 
                    value={dropshipSummary.monthlyResellerProfit} 
                    icon={DollarSign} 
                    isCurrency={true} 
                    className="bg-gradient-to-br from-blue-500 to-indigo-700" 
                    subValue="Confirmed Earnings"
                    count={dropshipSummary.deliveredCount}
                    percentage={(dropshipSummary.deliveredCount / dropshipSummary.totalMonthlyCount) * 100}
                />
                <StatCard 
                    title="In Transit" 
                    value={dropshipSummary.pendingCount} 
                    icon={Clock} 
                    className="bg-gradient-to-br from-amber-500 to-orange-700" 
                    note="Parcels with courier"
                    count={dropshipSummary.pendingCount}
                    percentage={(dropshipSummary.pendingCount / dropshipSummary.totalMonthlyCount) * 100}
                />
                <StatCard 
                    title="Return Charges" 
                    value={dropshipSummary.returnPenalty} 
                    icon={AlertTriangle} 
                    isCurrency={true} 
                    className="bg-gradient-to-br from-rose-500 to-red-700" 
                    note="200tk per return"
                    count={dropshipSummary.returnedCount}
                    percentage={(dropshipSummary.returnedCount / dropshipSummary.totalMonthlyCount) * 100}
                />
            </div>


            {reseller?.notice && (
                <Alert variant="destructive" className="bg-primary/5 border-primary/20 rounded-[5px] p-6 shadow-sm overflow-hidden relative">
                    <div className="absolute right-0 top-0 h-full w-1 bg-primary opacity-20"></div>
                    <Megaphone className="h-5 w-5 text-primary" />
                    <AlertTitle className="text-sm font-black uppercase tracking-widest text-primary mb-2">Central Notification</AlertTitle>
                    <AlertDescription className="text-sm leading-relaxed opacity-80">
                        {reseller.notice}
                    </AlertDescription>
                </Alert>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-2">
                <Card className="rounded-[5px] border border-emerald-500/20 shadow-2xl bg-card/50 backdrop-blur-xl overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-8 opacity-5">
                        <ShieldAlert className="h-32 w-32 text-emerald-500" />
                    </div>
                    <CardHeader className="p-8">
                        <div className="flex items-center gap-4 mb-2">
                            <div className="p-3 rounded-xl bg-emerald-500/10">
                                <ShieldAlert className="h-6 w-6 text-emerald-600" />
                            </div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Fraud Shield</CardTitle>
                        </div>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Verify delivery success history</CardDescription>
                    </CardHeader>
                    <CardContent className="p-8 pt-0 space-y-6">
                        <div className="relative group">
                            <Input 
                                placeholder="Enter Mobile Number" 
                                value={fraudPhone}
                                onChange={(e) => setFraudPhone(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleFraudCheck()}
                                className="h-14 pl-12 rounded-xl bg-background/50 border-none shadow-inner text-sm font-bold"
                            />
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-40 group-focus-within:text-emerald-500 group-focus-within:opacity-100 transition-all" />
                        </div>
                        <Button 
                            onClick={() => handleFraudCheck()} 
                            disabled={isFraudLoading} 
                            className="w-full h-14 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-widest shadow-xl shadow-emerald-500/20 transition-all active:scale-95"
                        >
                            {isFraudLoading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Search className="mr-2 h-5 w-5" />}
                            Run Intelligence Check
                        </Button>

                        {fraudReport && (
                            <div className={cn("p-6 rounded-xl border border-emerald-500/10 animate-in fade-in slide-in-from-bottom-4 duration-500", getIndicatorInfo(fraudReport.indicator).bg)}>
                                <div className="flex items-center justify-between mb-4">
                                    <Badge className={cn("rounded-lg border-none text-[10px] font-black uppercase tracking-widest px-3 py-1 text-white", getIndicatorInfo(fraudReport.indicator).color.replace('text-', 'bg-').split(' ')[0])}>
                                        {getIndicatorInfo(fraudReport.indicator).text}
                                    </Badge>
                                    <span className="text-2xl font-black tracking-tighter">{(fraudReport.successRate || 0).toFixed(0)}%</span>
                                </div>
                                <div className="grid grid-cols-3 gap-2 text-center">
                                    <div className="space-y-1">
                                        <p className="text-[8px] font-black uppercase opacity-40">Total</p>
                                        <p className="text-lg font-bold">{fraudReport.totalParcelCount}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[8px] font-black uppercase text-emerald-600/60">Delivered</p>
                                        <p className="text-lg font-bold text-emerald-600">{fraudReport.successfulParcelCount}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[8px] font-black uppercase text-rose-600/60">Failed</p>
                                        <p className="text-lg font-bold text-rose-600">{fraudReport.totalParcelCount - fraudReport.successfulParcelCount}</p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {statusChartData.length > 0 ? (
                    <Card className="rounded-[5px] border-none shadow-2xl bg-card/50 backdrop-blur-xl">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-3 text-lg font-black uppercase tracking-tighter">
                                <div className="p-2 rounded-xl bg-primary/10">
                                    <PieChartIcon className="h-5 w-5 text-primary" />
                                </div>
                                Cycle Analysis
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="h-[300px] w-full mt-4">
                                <ResponsiveContainer>
                                    <PieChart>
                                        <Pie
                                            data={statusChartData}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={70}
                                            outerRadius={100}
                                            paddingAngle={8}
                                            dataKey="value"
                                        >
                                            {statusChartData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} className="outline-none" />
                                            ))}
                                        </Pie>
                                        <RechartsTooltip 
                                            contentStyle={{ borderRadius: '5px', border: 'none', boxShadow: '0 10px 30px rgba(0,0,0,0.1)' }}
                                            formatter={(value) => [`${value} Parcels`, 'Status']}
                                        />
                                        <Legend verticalAlign="bottom" iconType="circle" wrapperStyle={{ paddingTop: '20px' }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </CardContent>
                    </Card>
                ) : (
                    <Card className="rounded-[5px] border-none shadow-2xl bg-card/50 backdrop-blur-xl flex flex-col items-center justify-center p-12 text-center opacity-60">
                        <ShoppingBag className="h-16 w-16 mb-4 text-muted-foreground" />
                        <h3 className="text-xl font-black uppercase tracking-tighter">No Activity Yet</h3>
                        <p className="text-sm mt-2">Start your first order to see performance metrics.</p>
                    </Card>
                )}

                 <Card className="rounded-[5px] border-none shadow-2xl bg-card/50 backdrop-blur-xl lg:col-span-2">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 p-8">
                        <div className="space-y-1">
                            <CardTitle className="text-lg font-black uppercase tracking-tighter">Recent Records</CardTitle>
                            <CardDescription className="text-xs uppercase font-bold tracking-widest opacity-50">Latest order movements</CardDescription>
                        </div>
                        <Button variant="ghost" asChild className="h-8 text-[10px] uppercase font-black tracking-widest rounded-full px-4 border border-border">
                            <Link href="/d/orders">View Ledger</Link>
                        </Button>
                    </CardHeader>
                    <CardContent className="px-8 pb-8 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {orders.slice(0, 6).length > 0 ? orders.slice(0, 6).map((order) => {
                                const status = getStatusInfo(order.deliveryStatus);
                                return (
                                    <div key={order.id} className="flex items-center p-4 rounded-xl bg-muted/30 border border-border/50 hover:bg-muted/50 transition-colors cursor-pointer group">
                                        <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-110", status.color)}>
                                            <Package className="h-5 w-5" />
                                        </div>
                                        <div className="ml-4 space-y-0.5 flex-1 min-w-0">
                                            <p className="text-sm font-semibold tracking-tight truncate">#{order.invoiceId} — {order.customerName}</p>
                                            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">{order.deliveryStatus}</p>
                                        </div>
                                        <div className="text-right ml-4">
                                            <p className="text-sm font-bold tracking-tighter">৳{order.sellPrice.toLocaleString()}</p>
                                            <p className="text-[9px] text-muted-foreground font-medium">{new Date(order.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</p>
                                        </div>
                                    </div>
                                )
                            }) : (
                                <div className="col-span-full text-center py-12 text-muted-foreground italic">
                                    No records available in this cycle.
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </main>
    </div>
  );
}

const getStatusInfo = (status: string) => {
    switch (status) {
        case 'Delivered': return { color: 'bg-emerald-500/10 text-emerald-600' };
        case 'Processing': return { color: 'bg-blue-500/10 text-blue-600' };
        case 'Cancelled': return { color: 'bg-rose-500/10 text-rose-600' };
        case 'Returned': return { color: 'bg-amber-500/10 text-amber-600' };
        default: return { color: 'bg-slate-500/10 text-slate-600' };
    }
};

export default function DropshipperDashboardPage() {
  return (
    <Suspense fallback={
        <div className="flex items-center justify-center min-h-screen bg-background">
            <div className="flex flex-col items-center gap-4">
                 <div className="font-gebola text-6xl">
                    <span className="text-primary">a.</span>
                </div>
                <Package className="h-10 w-10 text-primary animate-pulse" />
            </div>
        </div>
    }>
      <DropshipperDashboardPageContent />
    </Suspense>
  );
}
