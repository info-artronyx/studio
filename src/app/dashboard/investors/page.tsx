'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Partner, Investor, UserRole, Order, Expense, InventoryItem, CashTransaction } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, addDoc, writeBatch, setDoc, deleteDoc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, ShieldBan, MoreHorizontal, Edit, Trash2, Save, XCircle, Search } from 'lucide-react';
import Link from 'next/link';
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
import { startOfMonth, endOfMonth } from 'date-fns';

const MOCK_USER_ROLE: UserRole = 'Admin';

export default function InvestorsPage() {
    const [partners, setPartners] = useState<Partner[]>([]);
    const [investors, setInvestors] = useState<Investor[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
    const [searchQuery, setSearchQuery] = useState('');

    const [loading, setLoading] = useState(true);
    const { toast } = useToast();

    const [isEditing, setIsEditing] = useState<Investor | null>(null);
    const [newInvestor, setNewInvestor] = useState({
        fullName: '', phone: '', nid: '', address: '', email: '', investment: ''
    });
    const [preMoneyValuation, setPreMoneyValuation] = useState(1000000); // Example default

    useEffect(() => {
        if (MOCK_USER_ROLE !== 'Admin') {
            setLoading(false);
            return;
        }
        const unsubscribes = [
            onSnapshot(collection(db, 'partners'), snap => setPartners(snap.docs.map(d => ({id:d.id, ...d.data()} as Partner)))),
            onSnapshot(collection(db, 'investors'), snap => {
                setInvestors(snap.docs.map(d => ({id:d.id, ...d.data()} as Investor)));
                setLoading(false);
            }),
            onSnapshot(collection(db, 'orders'), snap => setOrders(snap.docs.map(d => ({id:d.id, ...d.data()} as Order)))),
            onSnapshot(collection(db, 'expenses'), snap => setExpenses(snap.docs.map(d => ({id:d.id, ...d.data()} as Expense)))),
            onSnapshot(collection(db, 'inventory'), snap => setInventory(snap.docs.map(d => ({id:d.id, ...d.data()} as InventoryItem)))),
            onSnapshot(collection(db, 'cashTransactions'), snap => setCashTransactions(snap.docs.map(d => ({id:d.id, ...d.data()} as CashTransaction)))),
        ];
        return () => unsubscribes.forEach(unsub => unsub());
    }, []);

    const filteredInvestors = useMemo(() => {
        if (!searchQuery) return investors;
        const lowercasedQuery = searchQuery.toLowerCase();
        return investors.filter(investor =>
            investor.fullName.toLowerCase().includes(lowercasedQuery) ||
            investor.phone.toLowerCase().includes(lowercasedQuery)
        );
    }, [investors, searchQuery]);

    const totalPartnerEquity = useMemo(() => partners.reduce((sum, p) => sum + p.equity, 0), [partners]);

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

        return totalNetProfit + totalInventoryValue + cashBalance;
    }, [orders, expenses, inventory, cashTransactions]);


    const handleAddInvestor = async () => {
        const investment = parseFloat(newInvestor.investment) || 0;
        if (!newInvestor.fullName) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please fill in the full name.'});
            return;
        }

        const postMoneyValuation = preMoneyValuation + investment;
        const investorEquity = investment > 0 && postMoneyValuation > 0 ? (investment / postMoneyValuation) * 100 : 0;
        
        if ((totalPartnerEquity + investorEquity) > 100) {
            toast({
                variant: 'destructive',
                title: 'Equity Error',
                description: `Adding this investor would cause total equity to exceed 100%. Please adjust partner equity first.`
            });
            return;
        }

        const investorData: Omit<Investor, 'id'> = {
            ...newInvestor,
            investment,
            equityGranted: investorEquity,
            investmentDate: new Date().toISOString(),
        };

        const batch = writeBatch(db);
        
        const investorRef = doc(collection(db, 'investors'));
        batch.set(investorRef, investorData);

        if (investorEquity > 0) {
            const dilutionFactor = 1 - (investorEquity / 100);
            partners.forEach(partner => {
                const partnerRef = doc(db, 'partners', partner.id);
                batch.update(partnerRef, { equity: partner.equity * dilutionFactor });
            });
        }


        await batch.commit();

        toast({ title: 'Success', description: `Investor added with ${investorEquity.toFixed(2)}% equity. Partners' equity has been diluted if applicable.`});
        setNewInvestor({ fullName: '', phone: '', nid: '', address: '', email: '', investment: '' });
    };

    const handleUpdateInvestor = async () => {
        if (!isEditing) return;
        const { id, ...dataToSave } = isEditing;

        // Note: Editing an investor's equity post-investment would require complex recalculations
        // of everyone else's shares, which is out of scope for a simple edit.
        // We only allow editing of personal information here.
        await setDoc(doc(db, 'investors', id), dataToSave);
        toast({ title: 'Success', description: 'Investor details updated.' });
        setIsEditing(null);
    };

    const handleRemoveInvestor = async (id: string) => {
        // Note: Removing an investor should ideally involve a process to buy back
        // their shares and re-distribute equity. This is a simplified removal.
        await deleteDoc(doc(db, 'investors', id));
        toast({ variant: 'destructive', title: 'Removed', description: 'Investor has been removed.' });
    };

    const handleEditingChange = (field: keyof Investor, value: any) => {
        if (!isEditing) return;
        setIsEditing({ ...isEditing, [field]: value });
    };

    const renderCell = (investor: Investor, field: keyof Investor) => {
        const isCurrentEditing = isEditing?.id === investor.id;
        const value = isCurrentEditing && isEditing ? isEditing[field] : investor[field];

        if (isCurrentEditing) {
            return <Input value={value as string || ''} onChange={(e) => handleEditingChange(field, e.target.value)} className="h-8" />;
        }
        
        if (field === 'investment') return `BDT ${Number(value).toLocaleString()}`;
        if (field === 'equityGranted') return `${Number(value).toFixed(2)}%`;
        if (field === 'investmentDate') return new Date(value as string).toLocaleDateString();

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
            <h2 className="text-2xl font-bold tracking-tight">Investors Hub</h2>
            
            <Card>
                <CardHeader>
                    <CardTitle>Add New Investor</CardTitle>
                    <CardDescription>Record a new investment and automatically calculate equity based on valuation.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <Input placeholder="Full Name*" value={newInvestor.fullName} onChange={e => setNewInvestor({...newInvestor, fullName: e.target.value})} />
                        <Input placeholder="Phone Number" value={newInvestor.phone} onChange={e => setNewInvestor({...newInvestor, phone: e.target.value})} />
                        <Input placeholder="NID Number" value={newInvestor.nid} onChange={e => setNewInvestor({...newInvestor, nid: e.target.value})} />
                        <Input placeholder="Email Address" value={newInvestor.email} onChange={e => setNewInvestor({...newInvestor, email: e.target.value})} />
                        <Input placeholder="Address" className="md:col-span-2" value={newInvestor.address} onChange={e => setNewInvestor({...newInvestor, address: e.target.value})} />
                        
                        <div className='space-y-1.5'>
                            <label className="text-sm font-medium">Pre-Money Valuation (BDT)</label>
                            <Input type="number" value={preMoneyValuation} onChange={e => setPreMoneyValuation(parseFloat(e.target.value) || 0)} />
                        </div>
                        <div className='space-y-1.5'>
                            <label className="text-sm font-medium">Investment Amount (BDT)</label>
                            <Input type="number" placeholder="Investment Amount (BDT)" value={newInvestor.investment} onChange={e => setNewInvestor({...newInvestor, investment: e.target.value})} />
                        </div>
                    </div>
                    <Button onClick={handleAddInvestor} disabled={loading}><PlusCircle className="mr-2 h-4 w-4" /> Add Investor</Button>
                </CardContent>
            </Card>
            
            <Card>
                <CardHeader>
                    <CardTitle>Investor Summary</CardTitle>
                    <CardDescription>Overview of all investors and their holdings. Current business valuation (this month): BDT {businessValuation.toLocaleString()}</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="mb-4">
                        <div className="relative w-full sm:max-w-xs">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search investors..."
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
                                    <TableHead className="text-right">Investment</TableHead>
                                    <TableHead className="text-right">Equity Granted</TableHead>
                                    <TableHead className="text-right">Current Valuation of Share (This Month)</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredInvestors.map(investor => (
                                    <TableRow key={investor.id}>
                                        <TableCell className="font-medium">{isEditing?.id === investor.id ? <Input value={isEditing.fullName} onChange={(e) => handleEditingChange('fullName', e.target.value)} className="h-8"/> : investor.fullName}</TableCell>
                                        <TableCell>{isEditing?.id === investor.id ? <Input value={isEditing.phone} onChange={(e) => handleEditingChange('phone', e.target.value)} className="h-8"/> : investor.phone}</TableCell>
                                        <TableCell className="text-right">BDT {investor.investment.toLocaleString()}</TableCell>
                                        <TableCell className="text-right">{investor.equityGranted.toFixed(2)}%</TableCell>
                                        <TableCell className="text-right font-semibold text-primary">BDT {(businessValuation * (investor.equityGranted / 100)).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</TableCell>
                                        <TableCell className="text-right">
                                            {isEditing?.id === investor.id ? (
                                                <div className="flex items-center gap-1 justify-end">
                                                    <Button variant="ghost" size="icon" onClick={handleUpdateInvestor}><Save className="h-4 w-4 text-green-600" /></Button>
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
                                                        <DropdownMenuItem onClick={() => setIsEditing(investor)}>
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
                                                            This will permanently remove this investor. This action cannot be undone.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                        <AlertDialogAction onClick={() => handleRemoveInvestor(investor.id)} className="bg-destructive hover:bg-destructive/90">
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

        </div>
    );
}
