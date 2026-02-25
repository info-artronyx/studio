'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, addDoc, writeBatch, setDoc, deleteDoc, getDocs, query, where, orderBy, getDoc } from 'firebase/firestore';
import type { Order, Supplier, SupplierPayment, CashTransaction, PurchaseReceipt, InventoryItem, PurchaseReceiptItem } from '@/types';
import { PlusCircle, HandCoins, Truck, AlertCircle, TrendingUp, Loader2, MinusCircle, Search, FileText, CreditCard, Banknote, Smartphone, Edit, Trash2, MoreHorizontal, PackagePlus, UserPlus, Check, Calendar as CalendarIcon, Save, XCircle, Pencil, Image as LucideImage, Link2, X, BarChart3, Activity, Landmark, ShieldAlert, Sparkles } from 'lucide-react';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import { useIsMobile } from '@/hooks/use-mobile';
import { ProductSearchCombobox } from '@/components/dashboard/product-search-combobox';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import PurchaseReceiptDialog from '@/components/dashboard/purchase-receipt-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TooltipProvider, Tooltip as UITooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { format } from 'date-fns';

const COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#8b5cf6', '#ec4899'];

export default function SupplierPaymentsPage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const [orders, setOrders] = useState<Order[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [payments, setPayments] = useState<SupplierPayment[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [purchaseReceipts, setPurchaseReceipts] = useState<PurchaseReceipt[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();
    const isMobile = useIsMobile();
    
    const [isEditingSupplier, setIsEditingSupplier] = useState<Supplier | null>(null);
    const [newSupplier, setNewSupplier] = useState<Omit<Supplier, 'id'>>({ name: '', contactNumber: '', address: '', notes: '', sourceType: 'Wholesale' });
    const [supplierSearch, setSupplierSearch] = useState('');

    const [newPayment, setNewPayment] = useState<Partial<Omit<SupplierPayment, 'id' | 'date' | 'supplierName'>> & { proofImage?: File | null }>({
        supplierId: '',
        amount: undefined,
        method: 'Cash',
    });
    const proofImageInputRef = useRef<HTMLInputElement>(null);
    const [paymentSearch, setPaymentSearch] = useState('');
    const [financialsSearch, setFinancialsSearch] = useState('');
    const [stockHistorySearch, setStockHistorySearch] = useState('');

    const [isReceiveStockOpen, setIsReceiveStockOpen] = useState(false);
    const [editingReceipt, setEditingReceipt] = useState<Partial<PurchaseReceipt> | null>(null);
    const [newReceipt, setNewReceipt] = useState<Partial<PurchaseReceipt>>({
        supplierId: '',
        invoiceNo: '',
        date: new Date().toISOString().split('T')[0],
        items: [{ productId: '', name: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }],
        notes: '',
        status: 'draft'
    });
    const [isSubmittingStock, setIsSubmittingStock] = useState(false);
    const [receiptToView, setReceiptToView] = useState<PurchaseReceipt | null>(null);
    const [isAddingNewSupplier, setIsAddingNewSupplier] = useState(false);
    const [customNewSupplier, setCustomNewSupplier] = useState({ name: '', contactNumber: '' });
    const [customProductFlags, setCustomProductFlags] = useState<{ [itemId: number]: boolean }>({});

    useEffect(() => {
        const unsubs = [
            onSnapshot(collection(db, 'orders'), snap => setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() } as Order)))),
            onSnapshot(collection(db, 'suppliers'), snap => setSuppliers(snap.docs.map(d => ({ id: d.id, ...d.data() } as Supplier)))),
            onSnapshot(query(collection(db, 'supplierPayments'), orderBy('date', 'desc')), snap => setPayments(snap.docs.map(d => ({ id: d.id, ...d.data() } as SupplierPayment)))),
            onSnapshot(collection(db, 'inventory'), snap => setInventory(snap.docs.map(d => ({ id: d.id, ...d.data() } as InventoryItem)))),
            onSnapshot(query(collection(db, 'purchaseReceipts'), orderBy('createdAt', 'desc')), snap => setPurchaseReceipts(snap.docs.map(d => ({ id: d.id, ...d.data() } as PurchaseReceipt))))
        ];
        setLoading(false);
        return () => unsubs.forEach(u => u());
    }, []);

    const supplierFinancials = useMemo(() => {
        const financials: { [key: string]: { totalDue: number; totalPaid: number; balance: number; name: string; sourceType?: string } } = {};
        suppliers.forEach(s => { financials[s.id] = { totalDue: 0, totalPaid: 0, balance: 0, name: s.name, sourceType: s.sourceType }; });
        orders.forEach(order => {
            if (['Delivered', 'Walk-in Customer'].includes(order.deliveryStatus)) {
                order.items.forEach(item => {
                    const supplier = suppliers.find(s => s.name === item.supplierName);
                    if (supplier && financials[supplier.id]) financials[supplier.id].totalDue += (Number(item.purchasePrice) || 0) * item.quantity;
                });
            }
        });
        purchaseReceipts.forEach(r => { if (r.status === 'confirmed' && financials[r.supplierId]) { const total = r.items.reduce((s,i)=>s+((Number(i.purchasePrice)||0)*i.quantity),0); financials[r.supplierId].totalDue += total; financials[r.supplierId].totalPaid += total; } });
        payments.forEach(p => { if (financials[p.supplierId]) financials[p.supplierId].totalPaid += p.amount; });
        Object.keys(financials).forEach(id => { financials[id].balance = financials[id].totalPaid - financials[id].totalDue; });
        
        let results = Object.entries(financials).map(([id, data]) => ({ id, ...data }));
        if(financialsSearch) {
            const q = financialsSearch.toLowerCase();
            results = results.filter(r => r.name.toLowerCase().includes(q));
        }
        return results;
    }, [suppliers, orders, payments, purchaseReceipts, financialsSearch]);

    const financialTotals = useMemo(() => {
        return supplierFinancials.reduce((acc, s) => {
            if (s.balance < 0) acc.owed += Math.abs(s.balance);
            else acc.credit += s.balance;
            acc.purchase += s.totalDue;
            acc.paid += s.totalPaid;
            return acc;
        }, { owed: 0, credit: 0, purchase: 0, paid: 0 });
    }, [supplierFinancials]);

    const duesChartData = useMemo(() => {
        return supplierFinancials
            .filter(s => s.balance < 0)
            .map(s => ({ ...s, balance: Math.abs(s.balance) }))
            .sort((a, b) => b.balance - a.balance)
            .slice(0, 5);
    }, [supplierFinancials]);

    const filteredSuppliers = useMemo(() => {
        if (!supplierSearch) return suppliers;
        const q = supplierSearch.toLowerCase();
        return suppliers.filter(s => s.name.toLowerCase().includes(q) || s.contactNumber?.includes(q));
    }, [suppliers, supplierSearch]);

    const filteredPayments = useMemo(() => {
        if (!paymentSearch) return payments;
        const q = paymentSearch.toLowerCase();
        return payments.filter(p => p.supplierName.toLowerCase().includes(q) || p.transactionId?.toLowerCase().includes(q));
    }, [payments, paymentSearch]);

    const filteredPurchaseReceipts = useMemo(() => {
        if (!stockHistorySearch) return purchaseReceipts;
        const q = stockHistorySearch.toLowerCase();
        return purchaseReceipts.filter(r => r.receiptId?.toLowerCase().includes(q) || r.notes?.toLowerCase().includes(q));
    }, [purchaseReceipts, stockHistorySearch]);

    const handleAddReceiptItem = () => {
        const receiptUpdater = editingReceipt ? setEditingReceipt : setNewReceipt;
        receiptUpdater((prev: any) => ({
            ...prev!,
            items: [...(prev!.items || []), { productId: '', name: '', sku: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }]
        }));
    };

    const handleRemoveReceiptItem = (index: number) => {
        const receiptUpdater = editingReceipt ? setEditingReceipt : setNewReceipt;
        receiptUpdater((prev: any) => {
            const items = [...(prev!.items || [])];
            items.splice(index, 1);
            return { ...prev!, items };
        });
    };

    const handleRecordPayment = async () => {
        if (!newPayment.supplierId || !newPayment.amount || isNaN(newPayment.amount) || newPayment.amount <= 0) {
            toast({ variant: 'destructive', title: 'Error', description: 'Invalid amount or supplier.' });
            return;
        }
        const supplier = suppliers.find(s => s.id === newPayment.supplierId);
        if (!supplier) return;

        let proofImageUrl = '';
        if (newPayment.proofImage) {
            try {
                const storageRef = ref(getStorage(), `payment_proofs/${Date.now()}-${newPayment.proofImage.name}`);
                const snapshot = await uploadBytes(storageRef, newPayment.proofImage);
                proofImageUrl = await getDownloadURL(snapshot.ref);
            } catch (e) { toast({ variant: 'destructive', title: 'Upload Error' }); }
        }
        
        const batch = writeBatch(db);
        const paymentRef = doc(collection(db, 'supplierPayments'));
        const paymentData: Omit<SupplierPayment, 'id'> = {
            supplierId: supplier.id,
            supplierName: supplier.name,
            date: new Date().toISOString(),
            amount: newPayment.amount,
            method: newPayment.method || 'Cash',
            transactionId: newPayment.transactionId || '',
            notes: newPayment.notes || '',
            proofImageUrl,
        };
        batch.set(paymentRef, paymentData);

        const cashRef = doc(collection(db, 'cashTransactions'));
        batch.set(cashRef, {
            date: paymentData.date.split('T')[0],
            amount: paymentData.amount,
            type: 'supplier_payment',
            memo: `Manual Payment to ${supplier.name}`,
            supplierId: supplier.id,
            expenseId: paymentRef.id,
        });

        await batch.commit();
        toast({ title: 'Success', description: `Payment of ৳${newPayment.amount} recorded.` });
        setNewPayment({ supplierId: '', amount: undefined, method: 'Cash', notes: '', transactionId: '', proofImage: null });
    };

    const handleReceiptChange = (index: number, field: keyof PurchaseReceiptItem | 'sellPrice', value: any) => {
        const currentReceipt = editingReceipt || newReceipt;
        const items = [...(currentReceipt.items || [])];
        if(field === 'productId'){
            const product = inventory.find(p => p.id === value);
            if (product) items[index] = { ...items[index], productId: product.id, name: product.name, sku: product.sku, purchasePrice: product.purchasePrice, sellPrice: product.sellPrice };
        } else {
            items[index] = { ...items[index], [field]: value };
        }
        editingReceipt ? setEditingReceipt(prev => ({...prev!, items})) : setNewReceipt(prev => ({ ...prev, items }));
    };

    const handleRemoveSupplier = async (id: string) => {
        await deleteDoc(doc(db, 'suppliers', id));
        toast({ variant: 'destructive', title: 'Supplier Removed' });
    };

    const handleConfirmReceive = async () => {
        let receiptData = editingReceipt || newReceipt;
        setIsSubmittingStock(true);
        try {
            const batch = writeBatch(db);
            const receiptRef = receiptData.id ? doc(db, 'purchaseReceipts', receiptData.id) : doc(collection(db, 'purchaseReceipts'));
            const finalReceiptId = receiptData.receiptId || `#RCPT-${receiptRef.id.slice(-6).toUpperCase()}`;
            
            let totalCost = 0;
            for (const item of (receiptData.items || [])) {
                totalCost += (item.purchasePrice || 0) * (item.quantity || 0);
                if (item.productId) {
                    const invRef = doc(db, 'inventory', item.productId);
                    const invDoc = await getDoc(invRef);
                    if (invDoc.exists()) batch.update(invRef, { quantity: invDoc.data().quantity + item.quantity });
                }
            }
            
            const cashRef = doc(db, 'cashTransactions', `rp_${receiptRef.id}`);
            batch.set(cashRef, {
                date: receiptData.date!,
                amount: totalCost,
                type: 'supplier_payment',
                memo: `Stock purchase. ID: ${finalReceiptId}`,
                supplierId: receiptData.supplierId,
                purchaseReceiptId: receiptRef.id,
            });

            batch.set(receiptRef, { ...receiptData, receiptId: finalReceiptId, status: 'confirmed', createdAt: new Date().toISOString(), createdBy: 'Admin' }, { merge: true });
            await batch.commit();
            toast({ title: 'Stock Received' });
            setIsReceiveStockOpen(false);
        } finally { setIsSubmittingStock(false); }
    };

    const renderSupplierCell = (supplier: Supplier, field: keyof Supplier) => {
        const isCurrentEditing = isEditingSupplier?.id === supplier.id;
        const value = isCurrentEditing && isEditingSupplier ? isEditingSupplier[field] : supplier[field];

        if (isCurrentEditing) {
             if(field === 'sourceType') {
                return (
                    <Select value={value as string} onValueChange={(val: any) => setIsEditingSupplier({...isEditingSupplier!, sourceType: val})}>
                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Wholesale">Wholesale</SelectItem>
                            <SelectItem value="B2B Credit/Debit">B2B Credit/Debit</SelectItem>
                            <SelectItem value="Retail">Retail</SelectItem>
                        </SelectContent>
                    </Select>
                )
            }
            if (field === 'notes') {
                return <Textarea value={value as string || ''} onChange={(e) => setIsEditingSupplier({...isEditingSupplier!, [field]: e.target.value})} className="h-8" />;
            }
            return <Input value={value as string || ''} onChange={(e) => setIsEditingSupplier({...isEditingSupplier!, [field]: e.target.value})} className="h-8" />;
        }
        if(field === 'sourceType') {
            return <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded-full">{value || 'N/A'}</span>
        }
        return value;
    }

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-8 bg-background/50">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-4xl font-black tracking-tighter uppercase text-primary">Supplier Intelligence</h2>
                    <p className="text-muted-foreground mt-1 uppercase text-[10px] font-black tracking-widest">Global Supply & Ledger Hub</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" className="shadow-lg border-primary/20 rounded-[5px] h-11 px-6 font-black uppercase text-[10px] tracking-widest" onClick={() => setIsReceiveStockOpen(true)}>
                        <PlusCircle className="mr-2 h-4 w-4 text-primary" /> Receive Stock
                    </Button>
                </div>
            </div>

            {/* Futuristic Info-graphics Section at the top */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="bg-slate-900 border border-slate-800 p-5 rounded-[5px] relative overflow-hidden group shadow-2xl">
                        <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform"><Landmark className="h-12 w-12 text-white" /></div>
                        <p className="text-[10px] font-black uppercase text-rose-500 tracking-widest mb-1 flex items-center gap-1.5"><AlertCircle className="h-3 w-3" /> Total Liability</p>
                        <div className="text-2xl font-black text-white tracking-tighter">৳{financialTotals.owed.toLocaleString()}</div>
                        <div className="mt-2 h-1 w-full bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-rose-500 w-3/4 animate-pulse"></div></div>
                    </Card>
                    <Card className="bg-slate-900 border border-slate-800 p-5 rounded-[5px] relative overflow-hidden group shadow-2xl">
                        <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform"><Check className="h-12 w-12 text-white" /></div>
                        <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest mb-1 flex items-center gap-1.5"><HandCoins className="h-3 w-3" /> Total Settled</p>
                        <div className="text-2xl font-black text-white tracking-tighter">৳{financialTotals.paid.toLocaleString()}</div>
                        <div className="mt-2 h-1 w-full bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-emerald-500 w-full"></div></div>
                    </Card>
                    <Card className="bg-slate-900 border border-slate-800 p-5 rounded-[5px] relative overflow-hidden group shadow-2xl">
                        <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform"><TrendingUp className="h-12 w-12 text-white" /></div>
                        <p className="text-[10px] font-black uppercase text-blue-500 tracking-widest mb-1 flex items-center gap-1.5"><Truck className="h-3 w-3" /> Total Purchase</p>
                        <div className="text-2xl font-black text-white tracking-tighter">৳{financialTotals.purchase.toLocaleString()}</div>
                        <div className="mt-2 h-1 w-full bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-blue-500 w-4/5"></div></div>
                    </Card>
                    <Card className="bg-slate-900 border border-slate-800 p-5 rounded-[5px] relative overflow-hidden group shadow-2xl">
                        <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform"><Sparkles className="h-12 w-12 text-white" /></div>
                        <p className="text-[10px] font-black uppercase text-amber-500 tracking-widest mb-1 flex items-center gap-1.5"><TrendingUp className="h-3 w-3" /> Advance Pool</p>
                        <div className="text-2xl font-black text-white tracking-tighter">৳{financialTotals.credit.toLocaleString()}</div>
                        <div className="mt-2 h-1 w-full bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-amber-500 w-1/4"></div></div>
                    </Card>
                </div>

                <Card className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-[5px] p-5 shadow-2xl">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/60">Top 5 Liabilities</h3>
                        <Badge variant="outline" className="text-[8px] font-black border-rose-500/30 text-rose-500">REAL-TIME</Badge>
                    </div>
                    <div className="h-32 w-full">
                        <ResponsiveContainer>
                            <RechartsBarChart data={duesChartData} layout="vertical" margin={{ left: -30 }}>
                                <CartesianGrid horizontal={false} strokeDasharray="3 3" strokeOpacity={0.05} />
                                <XAxis type="number" hide />
                                <YAxis dataKey="name" type="category" width={80} tick={{ fontSize: 8, fontWeight: 900, fill: "#fff" }} axisLine={false} />
                                <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                                <Bar dataKey="balance" radius={[0, 2, 2, 0]} barSize={12}>
                                    {duesChartData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Bar>
                            </RechartsBarChart>
                        </ResponsiveContainer>
                    </div>
                </Card>
            </div>
            
             <Tabs defaultValue="financials" className="space-y-8">
                <TabsList className="bg-muted/50 p-1 border border-border/50 w-full sm:w-auto overflow-x-auto flex flex-nowrap rounded-[5px]">
                    <TabsTrigger value="financials" className="flex-1 sm:flex-none rounded-[3px] font-black uppercase text-[10px] tracking-widest px-6">Ledger</TabsTrigger>
                    <TabsTrigger value="payments" className="flex-1 sm:flex-none rounded-[3px] font-black uppercase text-[10px] tracking-widest px-6">Payments</TabsTrigger>
                    <TabsTrigger value="receive-stock" className="flex-1 sm:flex-none rounded-[3px] font-black uppercase text-[10px] tracking-widest px-6">Stock Log</TabsTrigger>
                    <TabsTrigger value="suppliers" className="flex-1 sm:flex-none rounded-[3px] font-black uppercase text-[10px] tracking-widest px-6">Directory</TabsTrigger>
                </TabsList>
                
                <TabsContent value="financials" className="space-y-8">
                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                        <CardHeader className="flex flex-row items-center justify-between border-b border-border/10 pb-6">
                            <div><CardTitle className="text-xl font-black uppercase tracking-tighter">Supply Ledger</CardTitle><CardDescription className="text-[10px] font-bold uppercase opacity-50">Audited financial standings</CardDescription></div>
                            <div className="relative w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" /><Input placeholder="Find Partner..." value={financialsSearch} onChange={e => setFinancialsSearch(e.target.value)} className="h-10 pl-10 rounded-[5px] bg-background/50 border-none shadow-inner text-xs font-bold" /></div>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="text-[9px] font-black uppercase text-white/60 pl-6 py-4">Supplier Identity</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60">Class</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60">Purchase Sum</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60">Settled Sum</TableHead><TableHead className="text-right pr-6 text-[9px] font-black uppercase text-white/60">Standing</TableHead></TableRow></TableHeader>
                                    <TableBody>
                                        {supplierFinancials.map(s => (
                                            <TableRow key={s.id} className="hover:bg-muted/20 border-b border-border/20 transition-colors group">
                                                <TableCell className="font-bold py-4 pl-6 uppercase text-xs">{s.name}</TableCell>
                                                <TableCell className="text-right"><Badge variant="outline" className="text-[8px] font-black uppercase rounded-[2px]">{s.sourceType}</Badge></TableCell>
                                                <TableCell className="text-right font-black text-xs">৳{s.totalDue.toLocaleString()}</TableCell>
                                                <TableCell className="text-right font-black text-xs">৳{s.totalPaid.toLocaleString()}</TableCell>
                                                <TableCell className={cn("text-right font-black text-xs pr-6", s.balance < 0 ? "text-rose-600" : "text-emerald-600")}>
                                                    <div className="flex flex-col items-end">
                                                        <span>৳{Math.abs(s.balance).toLocaleString()}</span>
                                                        <span className="text-[8px] uppercase tracking-tighter opacity-40">{s.balance < 0 ? 'Owed' : 'Credit'}</span>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="payments" className="space-y-8">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        <Card className="lg:col-span-1 rounded-[5px] border-none shadow-xl bg-card/50 backdrop-blur-xl">
                            <CardHeader><CardTitle className="text-lg font-black uppercase tracking-tight">Record Settlement</CardTitle><CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-50">Authorize manual fund transfer</CardDescription></CardHeader>
                            <CardContent className="space-y-6">
                                <div className="space-y-4">
                                    <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Supplier Portfolio</Label>
                                        <Select onValueChange={(val) => setNewPayment({...newPayment, supplierId: val })} value={newPayment.supplierId}>
                                            <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-bold text-[10px] uppercase shadow-inner">
                                                <SelectValue placeholder="Choose Recipient..." />
                                            </SelectTrigger>
                                            <SelectContent className="rounded-[5px]">{suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Sum (BDT)*</Label><Input type="number" placeholder="5000" value={newPayment.amount || ''} onChange={e => setNewPayment({...newPayment, amount: parseFloat(e.target.value) || undefined })} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black" /></div>
                                    <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Method</Label>
                                        <Select value={newPayment.method} onValueChange={(val: any) => setNewPayment({...newPayment, method: val})}>
                                            <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-bold text-[10px] uppercase shadow-inner"><SelectValue/></SelectTrigger>
                                            <SelectContent className="rounded-[5px]"><SelectItem value="Cash">Cash</SelectItem><SelectItem value="Bank">Bank Protocol</SelectItem><SelectItem value="bKash">Digital (bKash)</SelectItem></SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">TXID / Ref</Label><Input placeholder="Ref Number" value={newPayment.transactionId || ''} onChange={e => setNewPayment({...newPayment, transactionId: e.target.value})} className="h-12 rounded-[5px] bg-muted/30 border-none font-mono text-xs" /></div>
                                </div>
                                <Button onClick={handleRecordPayment} className="w-full h-12 rounded-[5px] font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20"><HandCoins className="mr-2 h-4 w-4" /> Commit Payment</Button>
                            </CardContent>
                        </Card>

                        <Card className="lg:col-span-2 border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                            <CardHeader className="flex flex-row items-center justify-between border-b border-border/10 pb-6">
                                <div><CardTitle className="text-xl font-black uppercase tracking-tighter">Settlement History</CardTitle><CardDescription className="text-[10px] font-bold uppercase opacity-50">Log of manual outflows</CardDescription></div>
                                <div className="relative w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" /><Input placeholder="Find Record..." value={paymentSearch} onChange={e => setPaymentSearch(e.target.value)} className="h-10 pl-10 rounded-[5px] bg-background/50 border-none shadow-inner text-xs font-bold" /></div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="text-[9px] font-black uppercase text-white/60 pl-6 py-4">Timestamp</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Recipient</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60 pr-6">Amount</TableHead></TableRow></TableHeader>
                                    <TableBody>
                                        {filteredPayments.map(p => (
                                            <TableRow key={p.id} className="border-b border-border/20 hover:bg-muted/20 transition-colors">
                                                <TableCell className="pl-6 py-4 text-[10px] font-black opacity-40 uppercase">{format(new Date(p.date), 'dd MMM yy, hh:mm a')}</TableCell>
                                                <TableCell><div className="flex flex-col"><span className="font-bold text-xs uppercase">{p.supplierName}</span><span className="text-[9px] font-mono opacity-40 tracking-tighter">{p.method} — {p.transactionId || '---'}</span></div></TableCell>
                                                <TableCell className="text-right pr-6 font-black text-xs text-emerald-600">৳{p.amount.toLocaleString()}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="receive-stock">
                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                        <CardHeader className="flex flex-row items-center justify-between border-b border-border/10 pb-6">
                            <div><CardTitle className="text-xl font-black uppercase tracking-tighter">Purchase Logs</CardTitle><CardDescription className="text-[10px] font-bold uppercase opacity-50">Historical stock intake audit</CardDescription></div>
                            <div className="relative w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" /><Input placeholder="Search logs..." value={stockHistorySearch} onChange={e => setStockHistorySearch(e.target.value)} className="h-10 pl-10 rounded-[5px] bg-background/50 border-none shadow-inner text-xs font-bold" /></div>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto">
                            <Table>
                                <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="text-[9px] font-black uppercase text-white/60 py-4 pl-6">Intake Date</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Supplier</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Record ID</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60 pr-6">Investment</TableHead></TableRow></TableHeader>
                                <TableBody>
                                    {filteredPurchaseReceipts.map(r => (
                                        <TableRow key={r.id} className="hover:bg-muted/20 border-b border-border/20 transition-colors">
                                            <TableCell className="py-4 pl-6 text-[10px] font-black opacity-40 uppercase">{format(new Date(r.date), 'dd MMM yy')}</TableCell>
                                            <TableCell className="font-bold text-xs uppercase">{suppliers.find(s=>s.id === r.supplierId)?.name}</TableCell>
                                            <TableCell className="font-mono text-[10px] text-primary">{r.receiptId}</TableCell>
                                            <TableCell className="text-right pr-6 font-black text-xs">৳{r.items.reduce((s,i)=>s+((Number(i.purchasePrice)||0)*i.quantity),0).toLocaleString()}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="suppliers">
                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                        <CardHeader className="flex flex-row items-center justify-between border-b border-border/10 pb-6">
                            <div><CardTitle className="text-xl font-black uppercase tracking-tighter">Supplier Directory</CardTitle><CardDescription className="text-[10px] font-bold uppercase opacity-50">Complete partner portfolio</CardDescription></div>
                            <div className="relative w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" /><Input placeholder="Search partners..." value={supplierSearch} onChange={e => setSupplierSearch(e.target.value)} className="h-10 pl-10 rounded-[5px] bg-background/50 border-none shadow-inner text-xs font-bold" /></div>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto">
                            <Table>
                                <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="text-[9px] font-black uppercase text-white/60 py-4 pl-6">Name</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Contact</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Classification</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60 pr-6">Control</TableHead></TableRow></TableHeader>
                                <TableBody>
                                    {filteredSuppliers.map(s => (
                                        <TableRow key={s.id} className="hover:bg-muted/20 border-b border-border/20 transition-colors group">
                                            <TableCell className="py-4 pl-6 font-bold text-xs uppercase">{s.name}</TableCell>
                                            <TableCell className="text-xs font-mono opacity-60">{s.contactNumber}</TableCell>
                                            <TableCell><Badge variant="outline" className="text-[8px] font-black uppercase rounded-[2px] border-primary/20 text-primary/60">{s.sourceType}</Badge></TableCell>
                                            <TableCell className="text-right pr-6"><Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10 rounded-full" onClick={() => handleRemoveSupplier(s.id)}><Trash2 className="h-4 w-4" /></Button></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* Receive Stock Dialog - Fixed References */}
            <Dialog open={isReceiveStockOpen} onOpenChange={(open) => {
                if(!open) {
                    setIsReceiveStockOpen(false);
                    setEditingReceipt(null);
                    setNewReceipt({ supplierId: '', invoiceNo: '', date: new Date().toISOString().split('T')[0], items: [{ productId: '', name: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }], notes: '', status: 'draft' });
                }
            }}>
                <DialogContent className="max-w-4xl p-0 overflow-hidden border-none shadow-2xl rounded-[5px]">
                    <div className="bg-primary p-6 text-white flex items-center justify-between">
                        <DialogTitle className="text-xl md:text-2xl font-black uppercase tracking-tighter">Inventory Intake</DialogTitle>
                        <Button variant="ghost" size="icon" onClick={() => setIsReceiveStockOpen(false)} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button>
                    </div>
                    <ScrollArea className="max-h-[70vh]">
                        <div className="p-8 space-y-8">
                            <section className="space-y-4">
                                <Label className="text-[10px] font-black uppercase opacity-40">Source Supplier</Label>
                                <Select onValueChange={(val) => editingReceipt ? setEditingReceipt({...editingReceipt, supplierId: val}) : setNewReceipt(prev => ({...prev, supplierId: val}))} value={editingReceipt?.supplierId || newReceipt.supplierId}>
                                    <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-bold text-[10px] uppercase shadow-inner"><SelectValue placeholder="Choose Supplier" /></SelectTrigger>
                                    <SelectContent className="rounded-[5px]">{suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                                </Select>
                            </section>
                            <section className="space-y-4">
                                <Label className="text-[10px] font-black uppercase opacity-40">Items Portfolio</Label>
                                {(editingReceipt?.items || newReceipt.items)?.map((item, index) => (
                                    <div key={index} className="p-4 rounded-xl border border-border bg-muted/20 space-y-4">
                                        <ProductSearchCombobox inventory={inventory} value={item.name} onSelect={(p) => handleReceiptChange(index, 'productId', p.id)} />
                                        <div className="grid grid-cols-3 gap-4">
                                            <Input type="number" placeholder="Qty" value={item.quantity} onChange={e => handleReceiptChange(index, 'quantity', parseInt(e.target.value) || 0)} className="h-10 rounded-[5px]" />
                                            <Input type="number" placeholder="Buy Price" value={item.purchasePrice} onChange={e => handleReceiptChange(index, 'purchasePrice', parseFloat(e.target.value) || 0)} className="h-10 rounded-[5px]" />
                                            <div className="flex justify-end items-center gap-2">
                                                <Button size="icon" variant="ghost" className="text-destructive h-10 w-10" onClick={() => handleRemoveReceiptItem(index)} disabled={(newReceipt.items?.length || editingReceipt?.items?.length || 0) <= 1}><MinusCircle className="h-4 w-4"/></Button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                <Button variant="outline" onClick={handleAddReceiptItem} className="w-full h-11 rounded-[5px] font-black uppercase text-[10px] tracking-widest">+ Add Product</Button>
                            </section>
                        </div>
                    </ScrollArea>
                    <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                        <Button variant="ghost" onClick={() => setIsReceiveStockOpen(false)} className="flex-1 rounded-[5px] font-black uppercase text-[10px]">Cancel</Button>
                        <Button onClick={handleConfirmReceive} disabled={isSubmittingStock} className="flex-1 h-12 rounded-[5px] shadow-xl font-black uppercase text-[10px] bg-primary text-white">
                            {isSubmittingStock ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />} Commit Intake
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            
             {receiptToView && (
                <PurchaseReceiptDialog
                    isOpen={!!receiptToView}
                    onOpenChange={(open) => !open && setReceiptToView(null)}
                    receipt={receiptToView}
                    supplier={suppliers.find(s => s.id === receiptToView.supplierId)}
                />
            )}
        </div>
    );
}