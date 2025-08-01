
'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import type { Order, Expense, PartnerInvestor, PartnerWithdrawal } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, addDoc, writeBatch, setDoc, deleteDoc, getDocs } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, HandCoins, AlertCircle, MoreHorizontal, Trash2, Edit, Save, XCircle, User, Calendar as CalendarIcon, FileDown } from 'lucide-react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, ResponsiveContainer, CartesianGrid, Legend, Tooltip } from 'recharts';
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

type MonthlySummary = {
  month: string;
  totalSales: number;
  totalExpenses: number;
  netProfit: number;
};

export default function PartnersHubPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [partners, setPartners] = useState<PartnerInvestor[]>([]);
    const [withdrawals, setWithdrawals] = useState<PartnerWithdrawal[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();

    const [isEditing, setIsEditing] = useState<PartnerInvestor | null>(null);
    const [newPartner, setNewPartner] = useState({
        fullName: '', phone: '', nid: '', address: '', email: '', 
        role: 'Partner' as 'Partner' | 'Investor', equity: '', initialInvestment: '', notes: ''
    });
    
    const [newWithdrawal, setNewWithdrawal] = useState({ partnerId: '', amount: '', notes: ''});

    // For summary chart
    const [dateRange, setDateRange] = useState<{from: Date | undefined, to: Date | undefined}>({
        from: startOfMonth(subDays(new Date(), 90)),
        to: new Date(),
    });


    useEffect(() => {
        const unsubscribes = [
            onSnapshot(collection(db, 'orders'), snap => setOrders(snap.docs.map(d => ({id:d.id, ...d.data()} as Order)))),
            onSnapshot(collection(db, 'expenses'), snap => setExpenses(snap.docs.map(d => ({id:d.id, ...d.data()} as Expense)))),
            onSnapshot(collection(db, 'partners_investors'), snap => {
                setPartners(snap.docs.map(d => ({id:d.id, ...d.data()} as PartnerInvestor)));
                setLoading(false);
            }),
            onSnapshot(collection(db, 'partnerWithdrawals'), snap => setWithdrawals(snap.docs.map(d => ({id:d.id, ...d.data()} as PartnerWithdrawal)))),
        ];
        return () => unsubscribes.forEach(unsub => unsub());
    }, []);

    const { totalNetProfit, totalSales, totalExpenses } = useMemo(() => {
        const totalSales = orders.reduce((sum, order) => sum + (order.deliveryStatus === 'Delivered' ? order.sellPrice : 0), 0);
        const totalExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0);
        const totalPurchaseCost = orders.reduce((sum, order) => sum + (order.deliveryStatus === 'Delivered' ? order.purchasePrice : 0), 0);
        const totalDeliveryCost = orders.reduce((sum, order) => sum + (order.deliveryStatus === 'Delivered' ? order.deliveryCost : 0), 0);
        const totalAdsCost = orders.reduce((sum, order) => sum + (order.deliveryStatus === 'Delivered' ? order.adsCost : 0), 0);
        const totalCodCharges = orders.reduce((sum, order) => sum + (order.deliveryStatus === 'Delivered' ? order.codCharge : 0), 0);
        
        const netProfit = totalSales - (totalPurchaseCost + totalDeliveryCost + totalAdsCost + totalCodCharges + totalExpenses);

        return { totalNetProfit: netProfit, totalSales, totalExpenses };
    }, [orders, expenses]);

    const partnerFinancials = useMemo(() => {
        return partners.map(p => {
            const shareOfProfit = totalNetProfit * (p.equity / 100);
            const totalWithdrawn = withdrawals.filter(w => w.partnerId === p.id).reduce((sum, w) => sum + w.amount, 0);
            const netPosition = shareOfProfit - totalWithdrawn;
            return {
                ...p,
                shareOfProfit,
                totalWithdrawn,
                netPosition
            };
        });
    }, [partners, totalNetProfit, withdrawals]);

    const totalEquity = useMemo(() => partners.reduce((sum, p) => sum + Number(p.equity), 0), [partners]);

    const handleAddPartner = async () => {
        const equity = parseFloat(newPartner.equity);
        const initialInvestment = parseFloat(newPartner.initialInvestment);
        if (!newPartner.fullName || !newPartner.phone || !newPartner.nid || !newPartner.email || isNaN(equity) || isNaN(initialInvestment)) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please fill in all required fields.'});
            return;
        }
        if ((totalEquity + equity) > 100) {
            toast({ variant: 'destructive', title: 'Equity Error', description: `Adding this partner would exceed 100% total equity. Current total: ${totalEquity}%`});
            return;
        }

        const partnerData: Omit<PartnerInvestor, 'id'> = {
            ...newPartner,
            equity,
            initialInvestment,
            joinDate: new Date().toISOString(),
            lastUpdated: new Date().toISOString(),
        };

        await addDoc(collection(db, 'partners_investors'), partnerData);
        toast({ title: 'Success', description: 'Partner/Investor added.'});
        setNewPartner({ fullName: '', phone: '', nid: '', address: '', email: '', role: 'Partner', equity: '', initialInvestment: '', notes: '' });
    };
    
    const handleUpdatePartner = async () => {
        if (!isEditing) return;
        const { id, ...data } = isEditing;
        
        const otherPartnersEquity = partners.filter(p => p.id !== id).reduce((sum, p) => sum + Number(p.equity), 0);
        if ((otherPartnersEquity + Number(data.equity)) > 100) {
            toast({ variant: 'destructive', title: 'Equity Error', description: `Updating this partner would exceed 100% total equity.`});
            return;
        }

        await setDoc(doc(db, 'partners_investors', id), { ...data, lastUpdated: new Date().toISOString() });
        toast({ title: 'Success', description: 'Partner/Investor updated.'});
        setIsEditing(null);
    };

    const handleRemovePartner = async (id: string) => {
        await deleteDoc(doc(db, 'partners_investors', id));
        toast({ variant: 'destructive', title: 'Removed', description: 'Partner/Investor has been removed.'});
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

    const summaryChartData = useMemo(() => {
        if (!dateRange.from || !dateRange.to) return [];
        const monthlyData: { [key: string]: MonthlySummary } = {};
        
        let currentDate = startOfMonth(dateRange.from);
        while(currentDate <= endOfMonth(dateRange.to)) {
          const month = format(currentDate, 'MMM yyyy');
          if (!monthlyData[month]) {
              monthlyData[month] = { month, totalSales: 0, totalExpenses: 0, netProfit: 0 };
          }
          currentDate.setMonth(currentDate.getMonth() + 1);
        }

        orders.filter(o => new Date(o.date) >= (dateRange.from as Date) && new Date(o.date) <= (dateRange.to as Date)).forEach(o => {
          const month = format(new Date(o.date), 'MMM yyyy');
          if (monthlyData[month] && o.deliveryStatus === 'Delivered') {
            monthlyData[month].totalSales += o.sellPrice;
            monthlyData[month].netProfit += o.profit;
          }
        });
        expenses.filter(e => new Date(e.date) >= (dateRange.from as Date) && new Date(e.date) <= (dateRange.to as Date)).forEach(e => {
          const month = format(new Date(e.date), 'MMM yyyy');
          if (monthlyData[month]) {
            monthlyData[month].totalExpenses += e.amount;
            monthlyData[month].netProfit -= e.amount;
          }
        });

        return Object.values(monthlyData);
    }, [orders, expenses, dateRange]);

    const handleEditingChange = (field: keyof PartnerInvestor, value: any) => {
        if (!isEditing) return;
        setIsEditing({ ...isEditing, [field]: value });
    };

    const renderCell = (partner: PartnerInvestor, field: keyof PartnerInvestor) => {
        const isCurrentEditing = isEditing?.id === partner.id;
        const value = isCurrentEditing && isEditing ? isEditing[field] : partner[field];

        if (isCurrentEditing) {
            if (field === 'role') {
                 return (
                    <Select value={value as any} onValueChange={(val: 'Partner'|'Investor') => handleEditingChange(field, val)}>
                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Partner">Partner</SelectItem>
                            <SelectItem value="Investor">Investor</SelectItem>
                        </SelectContent>
                    </Select>
                );
            }
            if(field === 'equity' || field === 'initialInvestment') {
                 return <Input type="number" value={value as number || 0} onChange={(e) => handleEditingChange(field, parseFloat(e.target.value) || 0)} className="h-8 text-right" />;
            }
            return <Input value={value as string || ''} onChange={(e) => handleEditingChange(field, e.target.value)} className="h-8" />;
        }
        
        if (field === 'equity') return `${value}%`;
        if (field === 'initialInvestment') return `BDT ${Number(value).toLocaleString()}`;

        return value as string;
    }


    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <h2 className="text-2xl font-bold tracking-tight">Partners & Investors Hub</h2>
            
            <Card>
                <CardHeader>
                    <CardTitle>Add New Partner / Investor</CardTitle>
                    <CardDescription>Enter details for a new partner or investor. Total equity cannot exceed 100%.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <Input placeholder="Full Name*" value={newPartner.fullName} onChange={e => setNewPartner({...newPartner, fullName: e.target.value})} />
                        <Input placeholder="Phone Number*" value={newPartner.phone} onChange={e => setNewPartner({...newPartner, phone: e.target.value})} />
                        <Input placeholder="NID Number*" value={newPartner.nid} onChange={e => setNewPartner({...newPartner, nid: e.target.value})} />
                        <Input placeholder="Email Address*" value={newPartner.email} onChange={e => setNewPartner({...newPartner, email: e.target.value})} />
                        <Input placeholder="Address" className="md:col-span-2" value={newPartner.address} onChange={e => setNewPartner({...newPartner, address: e.target.value})} />
                        <Select value={newPartner.role} onValueChange={(val: 'Partner'|'Investor') => setNewPartner({...newPartner, role: val})}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Partner">Partner</SelectItem>
                                <SelectItem value="Investor">Investor</SelectItem>
                            </SelectContent>
                        </Select>
                        <Input type="number" placeholder="Equity Share (%)*" value={newPartner.equity} onChange={e => setNewPartner({...newPartner, equity: e.target.value})} />
                        <Input type="number" placeholder="Initial Investment (BDT)*" value={newPartner.initialInvestment} onChange={e => setNewPartner({...newPartner, initialInvestment: e.target.value})} />
                        <Textarea placeholder="Notes..." className="md:col-span-3" value={newPartner.notes} onChange={e => setNewPartner({...newPartner, notes: e.target.value})} />
                    </div>
                    <Button onClick={handleAddPartner} disabled={loading}><PlusCircle className="mr-2 h-4 w-4" /> Add Partner/Investor</Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Partner & Investor Overview</CardTitle>
                    <CardDescription>Profit distribution based on equity. Total Equity currently at <span className={totalEquity > 100 ? "text-destructive font-bold" : "text-primary font-bold"}>{totalEquity}%</span></CardDescription>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Role</TableHead>
                                <TableHead className="text-right">Equity</TableHead>
                                <TableHead className="text-right">Investment</TableHead>
                                <TableHead className="text-right">Share of Profit</TableHead>
                                <TableHead className="text-right">Withdrawn</TableHead>
                                <TableHead className="text-right">Net Position</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {partnerFinancials.map(p => (
                                <TableRow key={p.id}>
                                    <TableCell className="font-medium">{renderCell(p, 'fullName')}</TableCell>
                                    <TableCell>{renderCell(p, 'role')}</TableCell>
                                    <TableCell className="text-right">{renderCell(p, 'equity')}</TableCell>
                                    <TableCell className="text-right">{renderCell(p, 'initialInvestment')}</TableCell>
                                    <TableCell className="text-right text-green-600">BDT {p.shareOfProfit.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</TableCell>
                                    <TableCell className="text-right text-red-600">BDT {p.totalWithdrawn.toLocaleString()}</TableCell>
                                    <TableCell className={`text-right font-bold ${p.netPosition >= 0 ? 'text-green-700' : 'text-red-700'}`}>BDT {p.netPosition.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</TableCell>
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
                                                        This will permanently remove this partner/investor. This action cannot be undone.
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
                    </CardContent>
                </Card>
            </div>
            
            <Card>
                <CardHeader>
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                        <div>
                            <CardTitle>Overall Financial Summary</CardTitle>
                            <CardDescription>Monthly breakdown of sales, expenses, and net profit.</CardDescription>
                        </div>
                        <Popover>
                            <PopoverTrigger asChild>
                              <Button id="date" variant={"outline"} className="w-full sm:w-[300px] justify-start text-left font-normal">
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {dateRange?.from ? (
                                  dateRange.to ? (
                                    <>{format(dateRange.from, "LLL dd, y")} - {format(dateRange.to, "LLL dd, y")}</>
                                  ) : (format(dateRange.from, "LLL dd, y"))
                                ) : (<span>Pick a date</span>)}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="end">
                              <Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={setDateRange} numberOfMonths={2} />
                            </PopoverContent>
                        </Popover>
                    </div>
                </CardHeader>
                <CardContent>
                     <ChartContainer config={{}} className="w-full h-[350px]">
                        <RechartsBarChart data={summaryChartData}>
                            <CartesianGrid vertical={false} />
                            <XAxis dataKey="month" tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} />
                            <YAxis tickFormatter={(val) => `${Number(val/1000)}k`} />
                            <Tooltip
                                cursor={{ fill: 'hsl(var(--muted))' }}
                                content={<ChartTooltipContent formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />} 
                            />
                            <Legend />
                            <Bar dataKey="totalSales" name="Total Sales" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="totalExpenses" name="Total Expenses" fill="hsl(var(--chart-3))" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="netProfit" name="Net Profit" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} />
                        </RechartsBarChart>
                    </ChartContainer>
                </CardContent>
            </Card>

        </div>
    );

    