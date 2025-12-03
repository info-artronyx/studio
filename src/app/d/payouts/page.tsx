
'use client';
import { useState, useMemo, useEffect, Suspense } from 'react';
import type { Order, User, Reseller, DropshipperWithdrawal } from '@/types';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query, where, doc, getDoc } from 'firebase/firestore';
import { useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { DollarSign, HandCoins } from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { format } from 'date-fns';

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

        return { totalEarnings, totalPenalties, totalWithdrawn, currentBalance };
    }, [orders, withdrawals]);
    
    const financialChartData = [
        { name: 'Total Earned', value: financialSummary.totalEarnings },
        { name: 'Total Withdrawn', value: financialSummary.totalWithdrawn },
        { name: 'Penalties', value: financialSummary.totalPenalties },
    ].filter(item => item.value > 0);

    const FINANCE_COLORS = ['#3b82f6', '#8b5cf6', '#ef4444'];

    if (loading) {
        return (
            <div className="p-4 sm:p-6 space-y-4">
                <Skeleton className="h-10 w-1/4 mb-4" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Skeleton className="h-80 w-full" />
                    <Skeleton className="h-80 w-full" />
                </div>
                 <Skeleton className="h-64 w-full" />
            </div>
        );
    }
    
    return (
        <div className="p-4 sm:p-6 space-y-6">
            <h1 className="text-2xl font-bold">Your Payouts</h1>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <DollarSign className="h-5 w-5 text-primary" />
                            Financial Overview
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-2 gap-4 mb-6">
                             <div className="p-4 bg-muted rounded-lg">
                                <p className="text-sm text-muted-foreground">Available Balance</p>
                                <p className="text-2xl font-bold text-primary">৳{financialSummary.currentBalance.toLocaleString()}</p>
                            </div>
                            <div className="p-4 bg-muted rounded-lg">
                                <p className="text-sm text-muted-foreground">Total Withdrawn</p>
                                <p className="text-2xl font-bold">৳{financialSummary.totalWithdrawn.toLocaleString()}</p>
                            </div>
                        </div>
                        {financialChartData.length > 0 && (
                            <div style={{ width: '100%', height: 300 }}>
                                <ResponsiveContainer>
                                    <PieChart>
                                        <defs>
                                            <linearGradient id="finance-gradient-1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={FINANCE_COLORS[0]} stopOpacity={1} /><stop offset="100%" stopColor={FINANCE_COLORS[0]} stopOpacity={0.7} /></linearGradient>
                                            <linearGradient id="finance-gradient-2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={FINANCE_COLORS[1]} stopOpacity={1} /><stop offset="100%" stopColor={FINANCE_COLORS[1]} stopOpacity={0.7} /></linearGradient>
                                            <linearGradient id="finance-gradient-3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={FINANCE_COLORS[2]} stopOpacity={1} /><stop offset="100%" stopColor={FINANCE_COLORS[2]} stopOpacity={0.7} /></linearGradient>
                                        </defs>
                                        <Pie data={financialChartData} cx="50%" cy="50%" labelLine={false} outerRadius={100} innerRadius={60} fill="#8884d8" dataKey="value" label={({ name, value }) => `${name}`}>
                                            {financialChartData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={`url(#finance-gradient-${(index % FINANCE_COLORS.length) + 1})`} />
                                            ))}
                                        </Pie>
                                        <Tooltip formatter={(value) => `৳${Number(value).toLocaleString()}`} />
                                        <Legend />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        )}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Payout History</CardTitle>
                    </CardHeader>
                    <CardContent className="max-h-[400px] overflow-y-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Amount</TableHead>
                                    <TableHead>Notes</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {withdrawals.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(w => (
                                    <TableRow key={w.id}>
                                        <TableCell>{format(new Date(w.date), 'PP')}</TableCell>
                                        <TableCell className="font-semibold">৳{w.amount.toLocaleString()}</TableCell>
                                        <TableCell>{w.notes}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                         {withdrawals.length === 0 && (
                            <p className="text-center text-muted-foreground py-8">No payout history found.</p>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

export default function PayoutsPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <PayoutsPageContent />
        </Suspense>
    );
}
