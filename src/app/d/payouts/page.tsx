
'use client';
import { useState, useMemo, useEffect, Suspense } from 'react';
import type { Order, User, Reseller, DropshipperWithdrawal } from '@/types';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query, where, doc, getDoc } from 'firebase/firestore';
import { useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { DollarSign, HandCoins, TrendingUp, Wallet, History, Package } from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';

export const dynamic = 'force-dynamic';

function PayoutsPageContent() {
    const [user, setUser] = useState<User | null>(null);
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
            const userDocSnap = await getDoc(userDocRef);
            if (userDocSnap.exists()) {
                setUser({ id: userDocSnap.id, ...userDocSnap.data() } as User);
            }
        });

        return () => unsubscribeAuth();
    }, [impersonatedId]);

    useEffect(() => {
        if (!user?.id) return;
        setLoading(true);

        const ordersQuery = query(collection(db, 'orders'), where('resellerId', '==', user.id));
        const unsubOrders = onSnapshot(ordersQuery, (snapshot) => {
            setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
        });

        const unsubWithdrawals = onSnapshot(query(collection(db, 'dropshipperWithdrawals'), where('resellerId', '==', user.id)), (snapshot) => {
            setWithdrawals(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DropshipperWithdrawal)));
            setLoading(false);
        });

        return () => {
            unsubOrders();
            unsubWithdrawals();
        };
    }, [user?.id]);

    const financialSummary = useMemo(() => {
        const allDeliveredOrders = orders.filter(o => o.deliveryStatus === 'Delivered');
        const allReturnedOrders = orders.filter(o => o.deliveryStatus === 'Returned');
        
        const totalEarnings = allDeliveredOrders.reduce((sum, order) => {
            const sellTotal = (order.items || []).reduce((s, item) => s + ((Number(item.price) || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
            const resellerPriceTotal = (order.items || []).reduce((s, item) => s + ((Number(item.priceToReseller) || 0) * (item.quantity || 0)), 0);
            return sum + (sellTotal - resellerPriceTotal);
        }, 0);

        const totalPenalties = allReturnedOrders.reduce((totalPenalty, order) => {
            const penalty = order.returnCharge ?? 200;
            return totalPenalty + penalty;
        }, 0);

        const totalWithdrawn = withdrawals.reduce((sum, w) => sum + w.amount, 0);
        const currentBalance = totalEarnings - totalPenalties - totalWithdrawn;

        return { totalEarnings, totalPenalties, totalWithdrawn, currentBalance };
    }, [orders, withdrawals]);
    
    const financialChartData = [
        { name: 'Total Earned', value: financialSummary.totalEarnings },
        { name: 'Withdrawn', value: financialSummary.totalWithdrawn },
        { name: 'Penalties', value: financialSummary.totalPenalties },
    ].filter(item => item.value > 0);

    const FINANCE_COLORS = ['#10b981', '#3b82f6', '#f43f5e'];

    if (loading) {
        return (
            <div className="p-4 sm:p-8 space-y-6">
                <Skeleton className="h-12 w-1/4 mb-4 rounded-2xl" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <Skeleton className="h-96 w-full rounded-[2.5rem]" />
                    <Skeleton className="h-96 w-full rounded-[2.5rem]" />
                </div>
            </div>
        );
    }
    
    return (
        <div className="p-4 sm:p-8 space-y-10 font-sans max-w-7xl mx-auto">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-3xl font-black uppercase tracking-tighter">Finance Hub</h1>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em]">Earnings & Settlement History</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-8">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <Card className="border-none shadow-2xl bg-gradient-to-br from-teal-500 to-emerald-700 text-white rounded-[2rem] overflow-hidden relative group">
                            <div className="absolute -right-4 -top-4 h-32 w-32 rounded-full bg-white/10 blur-2xl group-hover:scale-150 transition-transform duration-700"></div>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/80">Available for Payout</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="text-4xl font-black tracking-tighter">৳{financialSummary.currentBalance.toLocaleString()}</div>
                                <p className="text-[9px] font-bold uppercase tracking-widest text-white/40 mt-2">Net Balance after deductions</p>
                            </CardContent>
                        </Card>
                        <Card className="border-none shadow-2xl bg-gradient-to-br from-blue-500 to-indigo-700 text-white rounded-[2rem] overflow-hidden relative group">
                            <div className="absolute -right-4 -top-4 h-32 w-32 rounded-full bg-white/10 blur-2xl group-hover:scale-150 transition-transform duration-700"></div>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/80">Life-time Earnings</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="text-4xl font-black tracking-tighter">৳{financialSummary.totalEarnings.toLocaleString()}</div>
                                <p className="text-[9px] font-bold uppercase tracking-widest text-white/40 mt-2">Total profit from delivered orders</p>
                            </CardContent>
                        </Card>
                    </div>

                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[2.5rem] overflow-hidden">
                        <CardHeader className="p-8 flex flex-row items-center justify-between">
                            <div>
                                <CardTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-3">
                                    <div className="p-2 rounded-xl bg-primary/10">
                                        <History className="h-5 w-5 text-primary" />
                                    </div>
                                    Settlement Logs
                                </CardTitle>
                                <CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-50">Detailed withdrawal history</CardDescription>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0 sm:p-8 pt-0">
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-muted/20 border-none hover:bg-muted/20">
                                            <TableHead className="text-[10px] font-black uppercase tracking-widest pl-8 py-5">Date</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase tracking-widest py-5">Record ID</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase tracking-widest py-5">Amount</TableHead>
                                            <TableHead className="text-[10px] font-black uppercase tracking-widest py-5">Notes</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {withdrawals.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(w => (
                                            <TableRow key={w.id} className="border-b border-border/30 hover:bg-muted/30 transition-colors">
                                                <TableCell className="pl-8 py-5 font-bold text-xs">{format(new Date(w.date), 'dd MMM yyyy')}</TableCell>
                                                <TableCell className="py-5 font-mono text-[10px] text-primary uppercase">{w.transactionId || `#WTH-${w.id.slice(-6).toUpperCase()}`}</TableCell>
                                                <TableCell className="py-5 font-black text-sm">৳{w.amount.toLocaleString()}</TableCell>
                                                <TableCell className="py-5 text-xs text-muted-foreground italic truncate max-w-[200px]">{w.notes || 'Routine settlement'}</TableCell>
                                            </TableRow>
                                        ))}
                                        {withdrawals.length === 0 && (
                                            <TableRow>
                                                <TableCell colSpan={4} className="text-center py-20 text-muted-foreground font-medium italic opacity-50">No payout history found.</TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-8">
                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[2.5rem] overflow-hidden">
                        <CardHeader className="p-8">
                            <CardTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-3">
                                <div className="p-2 rounded-xl bg-primary/10">
                                    <TrendingUp className="h-5 w-5 text-primary" />
                                </div>
                                Flow Distribution
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-8 pt-0">
                            {financialChartData.length > 0 ? (
                                <div className="h-[300px] w-full">
                                    <ResponsiveContainer>
                                        <PieChart>
                                            <Pie 
                                                data={financialChartData} 
                                                cx="50%" cy="50%" 
                                                innerRadius={70} outerRadius={100} 
                                                paddingAngle={8} dataKey="value"
                                            >
                                                {financialChartData.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={FINANCE_COLORS[index % FINANCE_COLORS.length]} stroke="none" />
                                                ))}
                                            </Pie>
                                            <Tooltip 
                                                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 30px rgba(0,0,0,0.1)' }}
                                                formatter={(value) => [`৳${Number(value).toLocaleString()}`, 'Value']} 
                                            />
                                            <Legend verticalAlign="bottom" iconType="circle" wrapperStyle={{ paddingTop: '20px' }} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : (
                                <div className="h-[300px] flex items-center justify-center text-center opacity-30">
                                    <p className="text-xs font-black uppercase tracking-widest">No financial data to visualize</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <div className="p-8 rounded-[2.5rem] bg-slate-900 text-white shadow-2xl relative overflow-hidden">
                        <div className="absolute -right-4 -top-4 h-32 w-32 rounded-full bg-primary/20 blur-3xl"></div>
                        <div className="relative z-10 space-y-6">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-xl bg-white/10 backdrop-blur-md">
                                    <Wallet className="h-5 w-5 text-emerald-400" />
                                </div>
                                <span className="text-xs font-black uppercase tracking-widest text-white/60">Quick Summary</span>
                            </div>
                            <div className="space-y-4">
                                <div className="flex justify-between items-center text-sm opacity-60">
                                    <span>Total Withdrawn:</span>
                                    <span className="font-bold">৳{financialSummary.totalWithdrawn.toLocaleString()}</span>
                                </div>
                                <div className="flex justify-between items-center text-sm text-rose-400">
                                    <span>Return Penalties:</span>
                                    <span className="font-bold">- ৳{financialSummary.totalPenalties.toLocaleString()}</span>
                                </div>
                                <Separator className="bg-white/10" />
                                <div className="pt-2">
                                    <p className="text-[10px] font-black text-primary uppercase tracking-widest mb-1">Current Balance</p>
                                    <p className="text-4xl font-black tracking-tighter">৳{financialSummary.currentBalance.toLocaleString()}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function PayoutsPage() {
    return (
        <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><Package className="h-10 w-10 text-primary animate-pulse" /></div>}>
            <PayoutsPageContent />
        </Suspense>
    );
}
