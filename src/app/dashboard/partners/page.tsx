'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, Partner, InventoryItem, CashTransaction, PartnerWithdrawal, UserRole } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, addDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, MoreHorizontal, Trash2, Edit, Save, XCircle, HandCoins, ShieldBan, Search } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, ResponsiveContainer } from 'recharts';
import { useIsMobile } from '@/hooks/use-mobile';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import Link from 'next/link';
import { startOfMonth, endOfMonth } from 'date-fns';

const MOCK_USER_ROLE: UserRole = 'Admin';

export default function PartnershipPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [partners, setPartners] = useState<Partner[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
    const [withdrawals, setWithdrawals] = useState<PartnerWithdrawal[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();
    const isMobile = useIsMobile();

    const [isEditing, setIsEditing] = useState<Partner | null>(null);
    const [newPartner, setNewPartner] = useState({
        fullName: '', phone: '', nid: '', address: '', email: '', equity: ''
    });
    const [newWithdrawal, setNewWithdrawal] = useState({ partnerId: '', amount: '', notes: ''});
    const [searchQuery, setSearchQuery] = useState('');

    useEffect(() => {
        if (MOCK_USER_ROLE !== 'Admin') {
            setLoading(false);
            return;
        }
        const unsubscribes = [
            onSnapshot(collection(db, 'orders'), snap => setOrders(snap.docs.map(d => ({id:d.id, ...d.data()} as Order)))),
            onSnapshot(collection(db, 'expenses'), snap => setExpenses(snap.docs.map(d => ({id:d.id, ...d.data()} as Expense)))),
            onSnapshot(collection(db, 'partners'), snap => {
                setPartners(snap.docs.map(d => ({id:d.id, ...d.data()} as Partner)));
                setLoading(false);
            }),
            onSnapshot(collection(db, 'inventory'), snap => setInventory(snap.docs.map(d => ({id:d.id, ...d.data()} as InventoryItem)))),
            onSnapshot(collection(db, 'cashTransactions'), snap => setCashTransactions(snap.docs.map(d => ({id:d.id, ...d.data()} as CashTransaction)))),
            onSnapshot(collection(db, 'partnerWithdrawals'), snap => setWithdrawals(snap.docs.map(d => ({id:d.id, ...d.data()} as PartnerWithdrawal)))),
        ];
        return () => unsubscribes.forEach(unsub => unsub());
    }, []);

    const businessValuation = useMemo(() => {
        const now = new Date();
        const monthStart = startOfMonth(now);
        const monthEnd = endOfMonth(now);
        
        const monthlyOrders = orders.filter(order => {
            const orderDate = new Date(order.date);
            return orderDate >= monthStart && orderDate <= monthEnd;
        });

        const monthlyExpenses = expenses.filter(expense => {
            const expenseDate = new Date(expense.date);
            return expenseDate >= monthStart && expenseDate <= monthEnd;
        });
        
        const totalNetProfit = monthlyOrders.reduce((sum, order) => sum + (order.deliveryStatus === 'Delivered' ? order.profit : 0), 0) - monthlyExpenses.reduce((sum, expense) => sum + expense.amount, 0);
        const totalInventoryValue = inventory.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
        const cashBalance = cashTransactions.reduce((balance, t) => {
            if (t.type === 'reserve') return balance + t.amount;
            if (t.type === 'withdraw' || t.type === 'supplier_payment') return balance - t.amount;
            return balance;
        }, 0);

        return { totalNetProfit, totalInventoryValue, cashBalance };
    }, [orders, expenses, inventory, cashTransactions]);
    
    const filteredPartners = useMemo(() => {
        if (!searchQuery) return partners;
        const lowercasedQuery = searchQuery.toLowerCase();
        return partners.filter(partner =>
            partner.fullName.toLowerCase().includes(lowercasedQuery) ||
            partner.phone.toLowerCase().includes(lowercasedQuery)
        );
    }, [partners, searchQuery]);

    const partnerFinancials = useMemo(() => {
        return filteredPartners.map(p => {
            const equityFraction = p.equity / 100;
            const totalWithdrawn = withdrawals.filter(w => w.partnerId === p.id).reduce((sum, w) => sum + w.amount, 0);
            return {
                ...p,
                shareOfInventory: businessValuation.totalInventoryValue * equityFraction,
                shareOfCash: businessValuation.cashBalance * equityFraction,
                shareOfProfit: (businessValuation.totalNetProfit * equityFraction) - totalWithdrawn,
            };
        });
    }, [filteredPartners, businessValuation, withdrawals]);

    const totalEquity = useMemo(() => partners.reduce((sum, p) => sum + Number(p.equity), 0), [partners]);

    const handleAddPartner = async () => {
        const equity = parseFloat(newPartner.equity) || 0;
        if (!newPartner.fullName) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please fill in the full name.'});
            return;
        }
        if (newPartner.equity && (totalEquity + equity) > 100) {
            toast({ variant: 'destructive', title: 'Equity Error', description: `Adding this partner would exceed 100% total equity. Current total: ${totalEquity}%`});
            return;
        }

        const partnerData: Omit<Partner, 'id'> = {
            ...newPartner,
            equity: equity,
            joinDate: new Date().toISOString(),
        };

        await addDoc(collection(db, 'partners'), partnerData);
        toast({ title: 'Success', description: 'Partner added.'});
        setNewPartner({ fullName: '', phone: '', nid: '', address: '', email: '', equity: '' });
    };
    
    const handleUpdatePartner = async () => {
        if (!isEditing) return;
        const { id, ...data } = isEditing;
        
        const otherPartnersEquity = partners.filter(p => p.id !== id).reduce((sum, p) => sum + Number(p.equity), 0);
        if ((otherPartnersEquity + Number(data.equity)) > 100) {
            toast({ variant: 'destructive', title: 'Equity Error', description: `Updating this partner would exceed 100% total equity.`});
            return;
        }

        await setDoc(doc(db, 'partners', id), data);
        toast({ title: 'Success', description: 'Partner updated.'});
        setIsEditing(null);
    };

    const handleRemovePartner = async (id: string) => {
        await deleteDoc(doc(db, 'partners', id));
        toast({ variant: 'destructive', title: 'Removed', description: 'Partner has been removed.'});
    };

    const handleAddWithdrawal = async () => {
        const amount = parseFloat(newWithdrawal.amount);
        if (!newWithdrawal.partnerId || isNaN(amount) || amount <= 0) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select a partner and enter a valid amount.'});
            return;
        }
        const withdrawalData: Omit<PartnerWithdrawal, 'id'> = {
            ...newWithdrawal,
            amount,
            date: new Date().toISOString(),
        };
        await addDoc(collection(db, 'partnerWithdrawals'), withdrawalData);
        toast({ title: 'Success', description: 'Withdrawal recorded.'});
        setNewWithdrawal({ partnerId: '', amount: '', notes: ''});
    };

    const handleEditingChange = (field: keyof Partner, value: any) => {
        if (!isEditing) return;
        setIsEditing({ ...isEditing, [field]: value });
    };

    const ownershipChartData = partners.map(p => ({ name: p.fullName, equity: p.equity }));

    const renderCell = (partner: Partner, field: keyof Partner) => {
        const isCurrentEditing = isEditing?.id === partner.id;
        const value = isCurrentEditing && isEditing ? isEditing[field] : partner[field];

        if (isCurrentEditing) {
            if(field === 'equity') {
                 return <Input type="number" value={value as number || 0} onChange={(e) => handleEditingChange(field, parseFloat(e.target.value) || 0)} className="h-8 text-right" />;
            }
            return <Input value={value as string || ''} onChange={(e) => handleEditingChange(field, e.target.value)} className="h-8" />;
        }
        
        if (field === 'equity') return `${value}%`;
        if (field === 'joinDate') return new Date(value as string).toLocaleDateString();

        return value as string;
    }

    if (MOCK_USER_ROLE !== 'Admin') {
        return (
            <div className="p-4 sm:p-8 pt-6 space-y-6 flex flex-col items-center justify-center h-[calc(100vh-200px)]">
                <Card className="max-w-md w-full text-center p-8">
                     <CardHeader>
                        <CardTitle className="flex items-center justify-center gap-2"><ShieldBan className="h-8 w-8 text-destructive" />Access Denied</CardTitle>
                        <CardDescription>You do not have permission to view this page. Please contact the administrator if you believe this is an error.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button asChild>
                           <Link href="/dashboard">Return to Dashboard</Link>
                        </Button>
                    </CardContent>
                </Card>
            </div>
        );
    }


    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <h2 className="text-2xl font-bold tracking-tight">Partnership Hub</h2>
            
            <Card>
                <CardHeader>
                    <CardTitle>Add New Partner</CardTitle>
                    <CardDescription>Enter details for a new equity-holding partner. Total equity cannot exceed 100%.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <Input placeholder="Full Name*" value={newPartner.fullName} onChange={e => setNewPartner({...newPartner, fullName: e.target.value})} />
                        <Input placeholder="Phone Number" value={newPartner.phone} onChange={e => setNewPartner({...newPartner, phone: e.target.value})} />
                        <Input placeholder="NID Number" value={newPartner.nid} onChange={e => setNewPartner({...newPartner, nid: e.target.value})} />
                        <Input placeholder="Email Address" value={newPartner.email} onChange={e => setNewPartner({...newPartner, email: e.target.value})} />
                        <Input placeholder="Address" className="md:col-span-2" value={newPartner.address} onChange={e => setNewPartner({...newPartner, address: e.target.value})} />
                        <Input type="number" placeholder="Equity Share (%)" value={newPartner.equity} onChange={e => setNewPartner({...newPartner, equity: e.target.value})} />
                    </div>
                    <Button onClick={handleAddPartner} disabled={loading}><PlusCircle className="mr-2 h-4 w-4" /> Add Partner</Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Partner Overview &amp; Valuation</CardTitle>
                    <CardDescription>Ownership distribution and individual share of company assets. Total Equity currently at <span className={totalEquity > 100 ? "text-destructive font-bold" : "text-primary font-bold"}>{totalEquity.toFixed(2)}%</span></CardDescription>
                </CardHeader>
                <CardContent>
                     <div className="mb-4">
                        <div className="relative w-full sm:max-w-xs">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search partners..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-8"
                            />
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Name</TableHead>
                                    <TableHead>Contact</TableHead>
                                    <TableHead className="text-right">Equity</TableHead>
                                    <TableHead className="text-right">Inventory Share</TableHead>
                                    <TableHead className="text-right">Cash Reserve Share</TableHead>
                                    <TableHead className="text-right">Net Profit Share (Current Month)</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {partnerFinancials.map(p => (
                                    <TableRow key={p.id}>
                                        <TableCell className="font-medium">{renderCell(p, 'fullName')}</TableCell>
                                        <TableCell>{renderCell(p, 'phone')}</TableCell>
                                        <TableCell className="text-right font-bold">{renderCell(p, 'equity')}</TableCell>
                                        <TableCell className="text-right text-blue-600">BDT {p.shareOfInventory.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</TableCell>
                                        <TableCell className="text-right text-purple-600">BDT {p.shareOfCash.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</TableCell>
                                        <TableCell className={`text-right font-semibold ${p.shareOfProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>BDT {p.shareOfProfit.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</TableCell>
                                        <TableCell className="text-right">
                                             {isEditing?.id === p.id ? (
                                                <div className="flex items-center gap-1 justify-end">
                                                    <Button variant="ghost" size="icon" onClick={handleUpdatePartner}><Save className="h-4 w-4 text-green-600" /></Button>
                                                    <Button variant="ghost" size="icon" onClick={() => setIsEditing(null)}><XCircle className="h-4 w-4 text-red-600" /></Button>
                                                </div>
                                            ) : (
                                             <AlertDialog>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" className="h-8 w-8 p-0">
                                                            <span className="sr-only">Open menu</span>
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onClick={() => setIsEditing(p)}>
                                                            <Edit className="mr-2 h-4 w-4" /> Edit
                                                        </DropdownMenuItem>
                                                        <AlertDialogTrigger asChild>
                                                            <DropdownMenuItem className="text-destructive focus:text-destructive">
                                                                <Trash2 className="mr-2 h-4 w-4" /> Remove
                                                            </DropdownMenuItem>
                                                        </AlertDialogTrigger>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                        <AlertDialogDescription>
                                                            This will permanently remove this partner. This action cannot be undone.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                        <AlertDialogAction onClick={() => handleRemovePartner(p.id)} className="bg-destructive hover:bg-destructive/90">
                                                            Yes, remove
                                                        </AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                    <CardHeader>
                        <CardTitle>Record Partner Withdrawal</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <Select onValueChange={val => setNewWithdrawal({...newWithdrawal, partnerId: val})} value={newWithdrawal.partnerId}>
                            <SelectTrigger><SelectValue placeholder="Select Partner..." /></SelectTrigger>
                            <SelectContent>
                                {partners.map(p => <SelectItem key={p.id} value={p.id}>{p.fullName}</SelectItem>)}
                            </SelectContent>
                        </Select>
                        <Input type="number" placeholder="Amount Withdrawn (BDT)" value={newWithdrawal.amount} onChange={e => setNewWithdrawal({...newWithdrawal, amount: e.target.value})} />
                        <Textarea placeholder="Notes..." value={newWithdrawal.notes} onChange={e => setNewWithdrawal({...newWithdrawal, notes: e.target.value})} />
                        <Button onClick={handleAddWithdrawal}><HandCoins className="mr-2 h-4 w-4" /> Record Withdrawal</Button>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Withdrawal History</CardTitle>
                    </CardHeader>
                    <CardContent className="max-h-80 overflow-y-auto">
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Partner</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead className="text-right">Amount</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {withdrawals.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(w => (
                                        <TableRow key={w.id}>
                                            <TableCell>{partners.find(p => p.id === w.partnerId)?.fullName}</TableCell>
                                            <TableCell>{new Date(w.date).toLocaleDateString()}</TableCell>
                                            <TableCell className="text-right">BDT {w.amount.toLocaleString()}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {!isMobile && partners.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle>Ownership Distribution</CardTitle>
                        <CardDescription>Visual breakdown of equity shares among partners.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         <ChartContainer config={{}} className="w-full h-[250px]">
                            <RechartsBarChart data={ownershipChartData} layout="vertical" margin={{ left: 20 }}>
                                <XAxis type="number" hide domain={[0, 100]} />
                                <YAxis dataKey="name" type="category" width={120} tick={{ fill: 'hsl(var(--foreground))' }} />
                                <ChartTooltip
                                    cursor={{ fill: 'hsl(var(--muted))' }}
                                    content={<ChartTooltipContent formatter={(value) => `${value}%`} />} 
                                />
                                <Bar dataKey="equity" name="Equity" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} barSize={30}>
                                    {ownershipChartData.map((entry, index) => (
                                        <text key={`label-${index}`} x={10} y={index * 35 + 20} fill="white" textAnchor="start" dominantBaseline="middle" className="text-xs font-bold">
                                            {`${entry.equity.toFixed(2)}%`}
                                        </text>
                                    ))}
                                </Bar>
                            </RechartsBarChart>
                        </ChartContainer>
                    </CardContent>
                </Card>
            )}

        </div>
    );
}
