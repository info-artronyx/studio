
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
import { startOfMonth, endOfMonth } from 'date-fns';

const StatCard = ({ title, value, icon: Icon, isCurrency = false, count, percentage, note, className, subValue }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean; count?: number, percentage?: number, note?: string, className?: string, subValue?: string }) => (
    <Card className={cn("p-4 h-[85px] rounded-[5px] transition-all duration-500 text-white border-none shadow-xl relative overflow-hidden group", className)}>
        <div className="absolute -right-4 -bottom-4 h-24 w-24 rounded-full bg-white/10 blur-2xl group-hover:scale-150 transition-transform duration-700"></div>
        <div className="z-10 flex flex-col justify-center h-full">
            <p className="text-[10px] font-black uppercase tracking-[0.15em] opacity-80 mb-0.5">{title}</p>
            <div className="text-xl font-black tracking-tighter leading-tight">
                {isCurrency ? `৳${value.toLocaleString()}` : value}
            </div>
            {subValue && <p className="text-[9px] font-bold uppercase tracking-tighter text-white/60">{subValue}</p>}
        </div>
        <div className="z-10 text-right flex flex-col justify-center border-l border-white/20 pl-4 h-full min-w-[100px] ml-auto">
            <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Status</p>
            <div className="flex flex-col items-end gap-0.5">
                <p className="text-[11px] font-bold text-white leading-none uppercase">{count ?? 0} Units</p>
                {percentage !== undefined && (
                    <Badge className="h-3.5 text-[8px] font-black bg-white/20 text-white border-none py-0 px-1.5 rounded-[2px]">
                        {Math.round(percentage)}%
                    </Badge>
                )}
            </div>
        </div>
    </Card>
);

function DropshipperDashboardPageContent() {
  const [user, setUser] = useState<User | null>(null);
  const [reseller, setReseller] = useState<Reseller | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [withdrawals, setWithdrawals] = useState<DropshipperWithdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  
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
                setUser({ id: userDocSnap.id, ...userDocSnap.data() } as User);
            }
            if (resellerDocSnap.exists()) {
                 setReseller({ id: resellerDocSnap.id, ...resellerDocSnap.data() } as Reseller);
            }
        } catch (error) {
            console.error("Error fetching user data:", error);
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
        setLoading(false);
    });
    
    const unsubWithdrawals = onSnapshot(query(collection(db, 'dropshipperWithdrawals'), where('resellerId', '==', user.id)), (snapshot) => {
        setWithdrawals(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DropshipperWithdrawal)));
    });

    return () => {
        unsubOrders();
        unsubWithdrawals();
    };
  }, [user?.id]);

  const dropshipSummary = useMemo(() => {
    if (!orders || !reseller) {
      return { totalOrders:0, totalValue:0, deliveredCount:0, pendingCount:0, monthlyResellerProfit:0, returnPenalty:0, returnedCount:0, currentBalance:0, totalEarnings:0, totalWithdrawn:0, totalMonthlyCount: 1, profitRatio: 0 };
    }
    
    const now = new Date();
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);

    const currentMonthOrders = orders.filter(order => {
        const d = new Date(order.date);
        return d >= monthStart && d <= monthEnd;
    });
    
    const allDeliveredOrders = orders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
    const allReturnedOrders = orders.filter(o => o.deliveryStatus === 'Returned');

    const deliveredOrdersThisMonth = currentMonthOrders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
    const returnedOrdersThisMonth = currentMonthOrders.filter(o => o.deliveryStatus === 'Returned');
    
    const totalValue = currentMonthOrders.reduce((sum, o) => sum + o.sellPrice, 0);
    const deliveredCount = deliveredOrdersThisMonth.length;
    const pendingCount = currentMonthOrders.filter(o => ['Processing', 'Booked', 'Sent to Courier', 'Assigned to Delivery Man'].includes(o.deliveryStatus)).length;
    const returnedCount = returnedOrdersThisMonth.length;
    
    const monthlyResellerProfit = deliveredOrdersThisMonth.reduce((sum, order) => {
      const items = order.items || [];
      const sellTotal = items.reduce((s, item) => s + ((Number(item.price) || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
      const resellerPriceTotal = items.reduce((s, item) => s + ((Number(item.priceToReseller) || 0) * (item.quantity || 0)), 0);
      return sum + (sellTotal - resellerPriceTotal);
    }, 0);
    
    const monthlyReturnPenalty = returnedOrdersThisMonth.reduce((totalPenalty, order) => {
        return totalPenalty + (order.returnCharge ?? 200);
    }, 0);
    
    const totalEarnings = allDeliveredOrders.reduce((sum, order) => {
        const items = order.items || [];
        const sellTotal = items.reduce((s, item) => s + ((Number(item.price) || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
        const resellerPriceTotal = items.reduce((s, item) => s + ((Number(item.priceToReseller) || 0) * (item.quantity || 0)), 0);
        return sum + (sellTotal - resellerPriceTotal);
    }, 0);
    
    const totalPenalties = allReturnedOrders.reduce((totalPenalty, order) => {
        return totalPenalty + (order.returnCharge ?? 200);
    }, 0);

    const totalWithdrawn = withdrawals.reduce((sum, w) => sum + w.amount, 0);
    const currentBalance = totalEarnings - totalPenalties - totalWithdrawn;

    const monthlySalesRevenue = deliveredOrdersThisMonth.reduce((sum, o) => sum + o.sellPrice, 0) || 1;
    const profitRatio = ((monthlyResellerProfit - monthlyReturnPenalty) / monthlySalesRevenue) * 100;

    return { 
        totalOrders: currentMonthOrders.length, 
        totalValue, 
        deliveredCount, 
        pendingCount, 
        monthlyResellerProfit: monthlyResellerProfit - monthlyReturnPenalty, 
        returnPenalty: monthlyReturnPenalty, 
        returnedCount, 
        currentBalance, 
        totalEarnings, 
        totalWithdrawn, 
        totalMonthlyCount: currentMonthOrders.length || 1,
        profitRatio
    };
  }, [orders, withdrawals, reseller]);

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
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to fetch report.');
        setFraudReport(data);
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
        setIsFraudLoading(false);
    }
  };

  if (loading || !user || !reseller) {
     return (
        <div className="flex min-h-screen w-full flex-col p-4 sm:p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Skeleton className="h-[85px] w-full rounded-[5px]" />
                <Skeleton className="h-[85px] w-full rounded-[5px]" />
                <Skeleton className="h-[85px] w-full rounded-[5px]" />
                <Skeleton className="h-[85px] w-full rounded-[5px]" />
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
       <main className="flex flex-1 flex-col gap-4 py-6 px-4 md:px-0">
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

             <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard title="Available Balance" value={dropshipSummary.currentBalance} icon={HandCoins} isCurrency={true} className="bg-gradient-to-br from-teal-500 to-emerald-700" count={dropshipSummary.deliveredCount} percentage={100} />
                <StatCard title="Monthly Gain" value={dropshipSummary.monthlyResellerProfit} icon={DollarSign} isCurrency={true} className="bg-gradient-to-br from-blue-500 to-indigo-700" count={dropshipSummary.deliveredCount} percentage={dropshipSummary.profitRatio} />
                <StatCard title="In Transit" value={dropshipSummary.pendingCount} icon={Clock} className="bg-gradient-to-br from-amber-500 to-orange-700" count={dropshipSummary.pendingCount} percentage={(dropshipSummary.pendingCount / dropshipSummary.totalMonthlyCount) * 100} />
                <StatCard title="Return Charges" value={dropshipSummary.returnPenalty} icon={AlertTriangle} isCurrency={true} className="bg-gradient-to-br from-rose-500 to-red-700" count={dropshipSummary.returnedCount} percentage={(dropshipSummary.returnedCount / dropshipSummary.totalMonthlyCount) * 100} />
            </div>

            {reseller?.notice && (
                <Alert variant="destructive" className="bg-primary/5 border-primary/20 rounded-[5px] p-6 shadow-sm">
                    <Megaphone className="h-5 w-5 text-primary" />
                    <AlertTitle className="text-sm font-black uppercase tracking-widest text-primary mb-2">Central Notification</AlertTitle>
                    <AlertDescription className="text-sm leading-relaxed opacity-80">{reseller.notice}</AlertDescription>
                </Alert>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-1">
                <Card className="rounded-[5px] border-none shadow-2xl bg-card/50 backdrop-blur-xl overflow-hidden">
                    <CardHeader>
                        <div className="flex items-center gap-4 mb-2">
                            <div className="p-3 rounded-xl bg-emerald-500/10"><ShieldAlert className="h-6 w-6 text-emerald-600" /></div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Fraud Shield</CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="relative group">
                            <Input placeholder="Enter Mobile Number" value={fraudPhone} onChange={(e) => setFraudPhone(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleFraudCheck()} className="h-14 pl-12 rounded-xl bg-background/50 border-none shadow-inner text-sm font-bold" />
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-40" />
                        </div>
                        <Button onClick={() => handleFraudCheck()} disabled={isFraudLoading} className="w-full h-14 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-widest shadow-xl shadow-emerald-500/20">
                            {isFraudLoading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Search className="mr-2 h-5 w-5" />} Run Intelligence Check
                        </Button>
                        {fraudReport && (
                            <div className="p-6 rounded-xl border border-emerald-500/10 bg-emerald-500/5 animate-in fade-in slide-in-from-bottom-4">
                                <div className="flex items-center justify-between mb-4">
                                    <Badge className="rounded-lg border-none text-[10px] font-black uppercase tracking-widest px-3 py-1 bg-emerald-500 text-white uppercase">{fraudReport.indicator}</Badge>
                                    <span className="text-2xl font-black tracking-tighter">{(fraudReport.successRate || 0).toFixed(0)}%</span>
                                </div>
                                <div className="grid grid-cols-3 gap-2 text-center">
                                    <div><p className="text-[8px] font-black uppercase opacity-40">Total</p><p className="text-lg font-bold">{fraudReport.totalParcelCount}</p></div>
                                    <div><p className="text-[8px] font-black uppercase text-emerald-600/60">Delivered</p><p className="text-lg font-bold text-emerald-600">{fraudReport.successfulParcelCount}</p></div>
                                    <div><p className="text-[8px] font-black uppercase text-rose-600/60">Failed</p><p className="text-lg font-bold text-rose-600">{(fraudReport.totalParcelCount ?? 0) - (fraudReport.successfulParcelCount ?? 0)}</p></div>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card className="rounded-[5px] border-none shadow-2xl bg-card/50 backdrop-blur-xl lg:col-span-1">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div className="space-y-1">
                            <CardTitle className="text-lg font-black uppercase tracking-tighter">Recent Records</CardTitle>
                            <CardDescription className="text-xs uppercase font-bold tracking-widest opacity-50">Latest movements</CardDescription>
                        </div>
                        <Button variant="ghost" asChild className="h-8 text-[10px] uppercase font-black tracking-widest rounded-full px-4 border border-border">
                            <Link href="/d/orders">View Ledger</Link>
                        </Button>
                    </CardHeader>
                    <CardContent className="pt-4">
                        <div className="space-y-4">
                            {orders.slice(0, 4).length > 0 ? orders.slice(0, 4).map((order) => (
                                <div key={order.id} className="flex items-center p-4 rounded-xl bg-muted/30 border border-border/50 group">
                                    <div className="h-10 w-10 rounded-xl flex items-center justify-center bg-primary/10 text-primary group-hover:scale-110 transition-transform">
                                        <Package className="h-5 w-5" />
                                    </div>
                                    <div className="ml-4 space-y-0.5 flex-1 min-w-0">
                                        <p className="text-sm font-semibold tracking-tight truncate">#{order.invoiceId} — {order.customerName}</p>
                                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">{order.deliveryStatus}</p>
                                    </div>
                                    <div className="text-right ml-4">
                                        <p className="text-sm font-bold tracking-tighter">৳{order.sellPrice.toLocaleString()}</p>
                                        <p className="text-[9px] text-muted-foreground font-medium">{order.date}</p>
                                    </div>
                                </div>
                            )) : <div className="text-center py-12 text-muted-foreground italic">No records available.</div>}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </main>
    </div>
  );
}

export default function DropshipperDashboardPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><Package className="h-10 w-10 text-primary animate-pulse" /></div>}>
      <DropshipperDashboardPageContent />
    </Suspense>
  );
}
