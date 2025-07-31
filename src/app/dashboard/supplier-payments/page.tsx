
'use client';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, addDoc, writeBatch, query, where, getDocs } from 'firebase/firestore';
import type { Order, Supplier, SupplierPayment, CashTransaction } from '@/types';
import { PlusCircle, HandCoins, Truck, AlertCircle, Banknote, CreditCard, Smartphone } from 'lucide-react';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

export default function SupplierPaymentsPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [payments, setPayments] = useState<SupplierPayment[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();

    const [newPayment, setNewPayment] = useState({
        supplierId: '',
        amount: '',
        method: 'Bank' as 'Cash' | 'Bank' | 'Mobile' | 'Other',
        transactionId: '',
        notes: '',
    });

    useEffect(() => {
        const unsubOrders = onSnapshot(collection(db, 'orders'), (snapshot) => {
            setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
            setLoading(false);
        });
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        const unsubPayments = onSnapshot(collection(db, 'supplierPayments'), (snapshot) => {
            setPayments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SupplierPayment)));
        });

        return () => {
            unsubOrders();
            unsubSuppliers();
            unsubPayments();
        };
    }, []);

    const supplierFinancials = useMemo(() => {
        const financials: { [key: string]: { totalDue: number; totalPaid: number; balance: number; name: string } } = {};

        suppliers.forEach(s => {
            financials[s.id] = { totalDue: 0, totalPaid: 0, balance: 0, name: s.name };
        });

        orders.forEach(order => {
            if (order.deliveryStatus === 'Delivered') {
                const supplier = suppliers.find(s => s.name === order.supplierName);
                if (supplier && financials[supplier.id]) {
                    financials[supplier.id].totalDue += order.purchasePrice;
                }
            }
        });

        payments.forEach(payment => {
            if (financials[payment.supplierId]) {
                financials[payment.supplierId].totalPaid += payment.amount;
            }
        });

        Object.keys(financials).forEach(id => {
            financials[id].balance = financials[id].totalDue - financials[id].totalPaid;
        });

        return Object.entries(financials).map(([id, data]) => ({ id, ...data }));
    }, [orders, suppliers, payments]);
    
    const duesChartData = useMemo(() => {
        return supplierFinancials
            .filter(s => s.balance > 0)
            .sort((a, b) => b.balance - a.balance)
            .slice(0, 10);
    }, [supplierFinancials]);

    const handleAddPayment = async () => {
        const { supplierId, amount: amountStr, method, transactionId, notes } = newPayment;
        const amount = parseFloat(amountStr);

        if (!supplierId || !amount || isNaN(amount)) {
            toast({ variant: "destructive", title: "Error", description: "Please select a supplier and enter a valid amount." });
            return;
        }

        const supplier = suppliers.find(s => s.id === supplierId);
        if (!supplier) return;

        const paymentData: Omit<SupplierPayment, 'id'> = {
            supplierId,
            supplierName: supplier.name,
            date: new Date().toISOString().split('T')[0],
            amount,
            method,
            transactionId,
            notes,
        };
        
        const cashTransactionData: Omit<CashTransaction, 'id'> = {
            date: new Date().toISOString().split('T')[0],
            amount: amount,
            type: 'supplier_payment',
            memo: `Payment to ${supplier.name}`,
            supplierId: supplierId
        }

        try {
            const batch = writeBatch(db);
            const paymentRef = doc(collection(db, 'supplierPayments'));
            batch.set(paymentRef, paymentData);
            
            const cashRef = doc(collection(db, 'cashTransactions'));
            batch.set(cashRef, cashTransactionData);

            await batch.commit();

            toast({ title: "Success", description: "Payment recorded successfully." });
            setNewPayment({ supplierId: '', amount: '', method: 'Bank', transactionId: '', notes: '' });

        } catch (error) {
            console.error("Error adding payment: ", error);
            toast({ variant: "destructive", title: "Error", description: "Failed to record payment." });
        }
    };
    
    const getPaymentMethodIcon = (method: string) => {
        switch(method) {
            case 'Bank': return <CreditCard className="h-4 w-4" />;
            case 'Cash': return <Banknote className="h-4 w-4" />;
            case 'Mobile': return <Smartphone className="h-4 w-4" />;
            default: return <HandCoins className="h-4 w-4" />;
        }
    }

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <h2 className="text-3xl font-bold tracking-tight">Supplier Payments Hub</h2>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                 <Card className="lg:col-span-1">
                    <CardHeader>
                        <CardTitle>Record New Payment</CardTitle>
                        <CardDescription>Log a new payment made to a supplier.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <Select onValueChange={(val) => setNewPayment({...newPayment, supplierId: val})} value={newPayment.supplierId}>
                            <SelectTrigger><SelectValue placeholder="Select Supplier..." /></SelectTrigger>
                            <SelectContent>
                                {suppliers.map(s => (
                                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Input type="number" placeholder="Amount Paid (BDT)" value={newPayment.amount} onChange={e => setNewPayment({...newPayment, amount: e.target.value})} />
                         <Select onValueChange={(val: any) => setNewPayment({...newPayment, method: val})} value={newPayment.method}>
                            <SelectTrigger><SelectValue/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Bank">Bank Transfer</SelectItem>
                                <SelectItem value="Cash">Cash Payment</SelectItem>
                                <SelectItem value="Mobile">Mobile Banking</SelectItem>
                                <SelectItem value="Other">Other</SelectItem>
                            </SelectContent>
                        </Select>
                        <Input placeholder="Transaction ID / Reference" value={newPayment.transactionId} onChange={e => setNewPayment({...newPayment, transactionId: e.target.value})} />
                        <Textarea placeholder="Payment Notes (optional)" value={newPayment.notes} onChange={e => setNewPayment({...newPayment, notes: e.target.value})} />
                        <Button onClick={handleAddPayment} className="w-full">
                            <PlusCircle className="mr-2 h-4 w-4" /> Add Payment Record
                        </Button>
                    </CardContent>
                </Card>
                 <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                           <AlertCircle className="h-5 w-5 text-destructive"/>
                           Top Supplier Dues
                        </CardTitle>
                        <CardDescription>Total outstanding balance for top suppliers.</CardDescription>
                    </CardHeader>
                    <CardContent>
                       <ChartContainer config={{}} className="w-full h-[300px]">
                         <RechartsBarChart data={duesChartData} layout="vertical" margin={{ left: 20, right: 20 }}>
                            <CartesianGrid horizontal={false} />
                            <XAxis type="number" dataKey="balance" tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={(value) => `BDT ${Number(value)/1000}k`} />
                            <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={80} tick={{ fill: 'hsl(var(--foreground))', fontSize: 14 }} />
                            <Tooltip
                                cursor={{ fill: 'hsl(var(--muted))' }}
                                contentStyle={{
                                    backgroundColor: 'hsl(var(--background))',
                                    border: '1px solid hsl(var(--border))',
                                    borderRadius: 'var(--radius)',
                                }}
                                content={<ChartTooltipContent hideLabel formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />} 
                            />
                            <Bar dataKey="balance" fill="hsl(var(--destructive))" radius={[0, 4, 4, 0]} barSize={24} />
                        </RechartsBarChart>
                    </ChartContainer>
                    </CardContent>
                </Card>
            </div>
            
            <Card>
                <CardHeader>
                    <CardTitle>Supplier Financials Overview</CardTitle>
                    <CardDescription>Summary of total dues, payments, and outstanding balances for each supplier.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Supplier</TableHead>
                                <TableHead className="text-right">Total Purchase (Due)</TableHead>
                                <TableHead className="text-right">Total Paid</TableHead>
                                <TableHead className="text-right font-bold">Balance Owed</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {supplierFinancials.sort((a,b) => b.balance - a.balance).map(s => (
                                <TableRow key={s.id} className={s.balance > 0 ? "bg-red-50/50 hover:bg-red-50/80" : ""}>
                                    <TableCell className="font-medium">{s.name}</TableCell>
                                    <TableCell className="text-right">BDT {s.totalDue.toLocaleString()}</TableCell>
                                    <TableCell className="text-right text-green-600">BDT {s.totalPaid.toLocaleString()}</TableCell>
                                    <TableCell className="text-right font-bold text-destructive">BDT {s.balance.toLocaleString()}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Payment History</CardTitle>
                    <CardDescription>A log of all payments made to suppliers.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Supplier</TableHead>
                                <TableHead>Method</TableHead>
                                <TableHead>Transaction ID / Ref</TableHead>
                                <TableHead>Notes</TableHead>
                                <TableHead className="text-right">Amount Paid</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {payments.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(p => (
                                <TableRow key={p.id}>
                                    <TableCell>{new Date(p.date).toLocaleDateString('en-CA')}</TableCell>
                                    <TableCell className="font-medium">{p.supplierName}</TableCell>
                                    <TableCell><div className="flex items-center gap-2">{getPaymentMethodIcon(p.method)} {p.method}</div></TableCell>
                                    <TableCell className="font-mono text-xs">{p.transactionId}</TableCell>
                                    <TableCell>{p.notes}</TableCell>
                                    <TableCell className="text-right font-semibold text-green-600">BDT {p.amount.toLocaleString()}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
