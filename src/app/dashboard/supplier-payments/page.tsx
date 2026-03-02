'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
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
import { 
    PlusCircle, HandCoins, Truck, AlertCircle, TrendingUp, Loader2, MinusCircle, 
    Search, FileText, CreditCard, Banknote, Smartphone, Edit, Trash2, 
    MoreHorizontal, Check, Save, XCircle, Link2, X, Sparkles, Landmark, 
    Filter, RefreshCw, Palette, AlertTriangle
} from 'lucide-react';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, ResponsiveContainer, CartesianGrid } from 'recharts';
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { ProductSearchCombobox } from '@/components/dashboard/product-search-combobox';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { format } from 'date-fns';
import PurchaseReceiptDialog from '@/components/dashboard/purchase-receipt-dialog';
import { Checkbox } from '@/components/ui/checkbox';

export default function SupplierPaymentsPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [payments, setPayments] = useState<SupplierPayment[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [purchaseReceipts, setPurchaseReceipts] = useState<PurchaseReceipt[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();
    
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
    const [searchedProduct, setSearchedProduct] = useState<InventoryItem | null>(null);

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
    
    // Double Confirmation States
    const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
    const [purgeTarget, setPurgeTarget] = useState<{ id: string, type: 'payment' | 'receipt' } | null>(null);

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
        const financials: { [key: string]: { totalPurchase: number; totalSettled: number; balance: number; name: string; sourceType?: string } } = {};
        suppliers.forEach(s => { financials[s.id] = { totalPurchase: 0, totalSettled: 0, balance: 0, name: s.name, sourceType: s.sourceType }; });

        orders.forEach(order => {
            if (['Delivered', 'Walk-in Customer'].includes(order.deliveryStatus)) {
                order.items.forEach(item => {
                    const supplier = suppliers.find(s => s.name === item.supplierName);
                    if (supplier && financials[supplier.id]) financials[supplier.id].totalPurchase += (Number(item.purchasePrice) || 0) * item.quantity;
                });
            }
        });

        purchaseReceipts.forEach(r => { 
            if (r.status === 'confirmed' && financials[r.supplierId]) { 
                const total = r.items.reduce((sum, item) => sum + ((Number(item.purchasePrice) || 0) * item.quantity), 0);
                financials[r.supplierId].totalPurchase += total; 
                financials[r.supplierId].totalSettled += total; 
            } 
        });

        payments.forEach(p => { if (financials[p.supplierId]) financials[p.supplierId].totalSettled += p.amount; });

        Object.keys(financials).forEach(id => { financials[id].balance = financials[id].totalSettled - financials[id].totalPurchase; });
        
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
            else if (s.balance > 0) acc.credit += s.balance;
            acc.purchase += s.totalPurchase;
            acc.paid += s.totalSettled;
            return acc;
        }, { owed: 0, credit: 0, purchase: 0, paid: 0 });
    }, [supplierFinancials]);

    const filteredSuppliers = useMemo(() => {
        if (!supplierSearch) return suppliers;
        const query = supplierSearch.toLowerCase();
        return suppliers.filter(s => s.name.toLowerCase().includes(query) || s.contactNumber?.includes(query));
    }, [suppliers, supplierSearch]);

    const filteredPayments = useMemo(() => {
        if (!paymentSearch) return payments;
        const query = paymentSearch.toLowerCase();
        return payments.filter(p => p.supplierName.toLowerCase().includes(query) || p.transactionId?.toLowerCase().includes(query));
    }, [payments, paymentSearch]);

    const filteredPurchaseReceipts = useMemo(() => {
        if (!stockHistorySearch) return purchaseReceipts;
        const query = stockHistorySearch.toLowerCase();
        return purchaseReceipts.filter(r => (suppliers.find(s => s.id === r.supplierId)?.name.toLowerCase().includes(query)) || (r.receiptId?.toLowerCase().includes(query)));
    }, [purchaseReceipts, suppliers, stockHistorySearch]);

    const productPurchaseHistory = useMemo(() => {
        if (!searchedProduct) return [];
        const history: any[] = [];
        purchaseReceipts.forEach(receipt => {
            receipt.items.forEach(item => {
                if (item.productId === searchedProduct.id) {
                    history.push({ ...item, receiptId: receipt.receiptId, date: receipt.date, supplierName: suppliers.find(s => s.id === receipt.supplierId)?.name || 'Unknown', fullReceipt: receipt });
                }
            });
        });
        return history.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [searchedProduct, purchaseReceipts, suppliers]);

    const handleRecordPayment = async () => {
        if (!newPayment.supplierId || !newPayment.amount || isNaN(newPayment.amount) || newPayment.amount <= 0) {
            toast({ variant: 'destructive', title: 'Error', description: 'Invalid payment data.' });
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
            } catch (e) { console.error(e); }
        }
        
        const batch = writeBatch(db);
        const paymentRef = doc(collection(db, 'supplierPayments'));
        const paymentData: Omit<SupplierPayment, 'id'> = {
            supplierId: supplier.id,
            supplierName: supplier.name,
            date: new Date().toISOString(),
            amount: Number(newPayment.amount),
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
            memo: `Settlement to ${supplier.name}`,
            supplierId: supplier.id,
            expenseId: paymentRef.id,
        });

        await batch.commit();
        toast({ title: 'Success', description: `Payment recorded.` });
        setNewPayment({ supplierId: '', amount: undefined, method: 'Cash', notes: '', transactionId: '', proofImage: null });
    };

    const handleReceiptChange = (index: number, field: keyof PurchaseReceiptItem | 'sellPrice', value: any) => {
        const currentReceipt = editingReceipt || newReceipt;
        const items = [...(currentReceipt.items || [])];
        if(field === 'productId'){
            const product = inventory.find(p => p.id === value);
            if (product) {
                items[index] = { ...items[index], productId: product.id, name: product.name, sku: product.sku, purchasePrice: product.purchasePrice, sellPrice: product.sellPrice };
            }
        } else {
            (items[index] as any)[field] = value;
        }
        if(editingReceipt) setEditingReceipt(prev => ({...prev!, items}));
        else setNewReceipt(prev => ({ ...prev, items }));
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
                memo: `Stock intake: ${finalReceiptId} (Paid)`,
                supplierId: receiptData.supplierId,
                purchaseReceiptId: receiptRef.id,
            }, { merge: true });

            batch.set(receiptRef, { ...receiptData, receiptId: finalReceiptId, status: 'confirmed', createdAt: new Date().toISOString(), createdBy: 'Admin' }, { merge: true });
            await batch.commit();
            toast({ title: 'Stock Received' });
            setIsReceiveStockOpen(false);
        } finally { setIsSubmittingStock(false); }
    };

    const handleOpenEditReceipt = (receipt: PurchaseReceipt) => {
        setEditingReceipt(JSON.parse(JSON.stringify(receipt)));
        setIsReceiveStockOpen(true);
    };

    const handleDeleteReceipt = async (receiptId: string) => {
        const receiptToDelete = purchaseReceipts.find(r => r.id === receiptId);
        if (!receiptToDelete) return;
        const batch = writeBatch(db);
        batch.delete(doc(db, 'purchaseReceipts', receiptId));
        for (const item of receiptToDelete.items) {
            const inventoryItem = inventory.find(i => i.id === item.productId);
            if (inventoryItem) {
                const newQuantity = inventoryItem.quantity - item.quantity;
                batch.update(doc(db, 'inventory', item.productId), { quantity: newQuantity >= 0 ? newQuantity : 0 });
            }
        }
        const q = query(collection(db, 'cashTransactions'), where("purchaseReceiptId", "==", receiptId));
        const cashDocs = await getDocs(q);
        cashDocs.forEach(doc => batch.delete(doc.ref));
        await batch.commit();
        toast({ variant: 'destructive', title: "Deleted" });
    };

    const handleDeletePayment = async (paymentId: string) => {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'supplierPayments', paymentId));
        const cashQuery = query(collection(db, "cashTransactions"), where("expenseId", "==", paymentId));
        const cashDocs = await getDocs(cashQuery);
        cashDocs.forEach(doc => batch.delete(doc.ref));
        await batch.commit();
        toast({ variant: 'destructive', title: "Payment Deleted" });
    };

    const handleUpdateSupplier = async () => {
        if (!isEditingSupplier) return;
        await setDoc(doc(db, 'suppliers', isEditingSupplier.id), isEditingSupplier);
        toast({ title: 'Updated' });
        setIsEditingSupplier(null);
    };

    const handleRemoveSupplier = async (id: string) => {
        await deleteDoc(doc(db, "suppliers", id));
        toast({ variant: 'destructive', title: "Deleted" });
    };

    const handleAddReceiptItem = () => {
        const receiptUpdater = editingReceipt ? setEditingReceipt : setNewReceipt;
        receiptUpdater((prev: any) => ({
            ...prev!,
            items: [...(prev!.items || []), { productId: '', name: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }]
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

    const renderSupplierCell = (s: Supplier, field: keyof Supplier) => {
        const isEditing = isEditingSupplier?.id === s.id;
        const val = isEditing ? isEditingSupplier![field] : s[field];
        if (isEditing) {
            if (field === 'sourceType') return <Select value={val as string} onValueChange={v => setIsEditingSupplier({ ...isEditingSupplier!, sourceType: v as any })}><SelectTrigger className="h-8 text-[10px]"><SelectValue /></SelectTrigger><SelectContent className="rounded-[5px]"><SelectItem value="Wholesale">Wholesale</SelectItem><SelectItem value="B2B Credit/Debit">B2B Credit/Debit</SelectItem></SelectContent></Select>;
            return <Input value={val as string || ''} onChange={e => setIsEditingSupplier({ ...isEditingSupplier!, [field]: e.target.value })} className="h-8 text-[10px] rounded-[5px]" />;
        }
        if (field === 'sourceType') return <Badge variant="outline" className="text-[8px] font-black uppercase rounded-[2px] border-primary/20 text-primary/60">{val}</Badge>;
        return <span className="text-[11px] font-medium uppercase">{val as string}</span>;
    };

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-8 bg-background/50">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-4xl font-black tracking-tighter uppercase text-primary">Supplier Hub</h2>
                    <p className="text-muted-foreground mt-1 uppercase text-[10px] font-black tracking-widest">Inventory & Cash Intelligence</p>
                </div>
                <Button variant="outline" className="shadow-lg border-primary/20 rounded-[5px] h-11 px-6 font-black uppercase text-[10px] tracking-widest" onClick={() => { setEditingReceipt(null); setIsReceiveStockOpen(true); }}>
                    <PlusCircle className="mr-2 h-4 w-4 text-primary" /> Receive Stock
                </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="bg-slate-900 border border-slate-800 p-5 rounded-[5px] relative overflow-hidden group shadow-2xl">
                        <p className="text-[10px] font-black uppercase text-rose-500 tracking-widest mb-1 flex items-center gap-1.5"><AlertCircle className="h-3 w-3" /> Net Liability</p>
                        <div className="text-2xl font-black text-white tracking-tighter">৳{financialTotals.owed.toLocaleString()}</div>
                    </Card>
                    <Card className="bg-slate-900 border border-slate-800 p-5 rounded-[5px] relative overflow-hidden group shadow-2xl">
                        <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest mb-1 flex items-center gap-1.5"><HandCoins className="h-3 w-3" /> Total Settled</p>
                        <div className="text-2xl font-black text-white tracking-tighter">৳{financialTotals.paid.toLocaleString()}</div>
                    </Card>
                    <Card className="bg-slate-900 border border-slate-800 p-5 rounded-[5px] relative overflow-hidden group shadow-2xl">
                        <p className="text-[10px] font-black uppercase text-blue-500 tracking-widest mb-1 flex items-center gap-1.5"><Truck className="h-3 w-3" /> Total Purchase</p>
                        <div className="text-2xl font-black text-white tracking-tighter">৳{financialTotals.purchase.toLocaleString()}</div>
                    </Card>
                    <Card className="bg-slate-900 border border-slate-800 p-5 rounded-[5px] relative overflow-hidden group shadow-2xl">
                        <p className="text-[10px] font-black uppercase text-amber-500 tracking-widest mb-1 flex items-center gap-1.5"><Sparkles className="h-3 w-3" /> Advance Pool</p>
                        <div className="text-2xl font-black text-white tracking-tighter">৳{financialTotals.credit.toLocaleString()}</div>
                    </Card>
                </div>
                <Card className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-[5px] p-5 shadow-2xl">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/60 mb-4">Top Liabilities</h3>
                    <div className="space-y-3">
                        {supplierFinancials.filter(s => s.balance < 0).sort((a,b) => a.balance - b.balance).slice(0, 3).map(s => (
                            <div key={s.id} className="flex justify-between items-center">
                                <span className="text-[10px] font-bold text-white uppercase truncate max-w-[120px]">{s.name}</span>
                                <span className="text-xs font-black text-rose-500">৳{Math.abs(s.balance).toLocaleString()}</span>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>
            
            {/* Double Confirmation Dialog */}
            <AlertDialog open={deleteStep > 0} onOpenChange={(open) => !open && setDeleteStep(0)}>
                <AlertDialogContent className="rounded-[5px] border-none shadow-2xl bg-card/95 backdrop-blur-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="font-black uppercase tracking-tight flex items-center gap-2">
                            <AlertTriangle className={cn("h-5 w-5", deleteStep === 2 ? "text-destructive" : "text-amber-500")} />
                            {deleteStep === 1 ? "Confirm Deletion" : "Final Warning: Absolute Purge"}
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs font-medium leading-relaxed">
                            {deleteStep === 1 
                                ? `Are you sure you want to delete this ${purgeTarget?.type}? This will reverse the accounting logs.` 
                                : "CRITICAL: This is the second confirmation. Data will be permanently wiped and cash balance will be adjusted. Proceed?"}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex flex-row gap-3">
                        <AlertDialogCancel onClick={() => setDeleteStep(0)} className="flex-1 rounded-[3px] text-[10px] font-black uppercase h-12">Abort</AlertDialogCancel>
                        <AlertDialogAction 
                            onClick={() => {
                                if (deleteStep === 1) setDeleteStep(2);
                                else {
                                    if (purgeTarget?.type === 'payment') handleDeletePayment(purgeTarget.id);
                                    else if (purgeTarget?.type === 'receipt') handleDeleteReceipt(purgeTarget.id);
                                    setDeleteStep(0);
                                    setPurgeTarget(null);
                                }
                            }} 
                            className={cn("flex-1 rounded-[3px] text-[10px] font-black uppercase h-12", deleteStep === 2 ? "bg-destructive text-white" : "bg-primary text-white")}
                        >
                            {deleteStep === 1 ? "Yes, Proceed" : "Execute Purge"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <Tabs defaultValue="financials" className="space-y-8">
                <TabsList className="bg-muted/50 p-1 border border-border/50 w-full sm:w-auto overflow-x-auto flex flex-nowrap rounded-[5px]">
                    <TabsTrigger value="financials" className="flex-1 sm:flex-none rounded-[3px] font-black uppercase text-[10px] tracking-widest px-6">Ledger</TabsTrigger>
                    <TabsTrigger value="payments" className="flex-1 sm:flex-none rounded-[3px] font-black uppercase text-[10px] tracking-widest px-6">Settlements</TabsTrigger>
                    <TabsTrigger value="receive-stock" className="flex-1 sm:flex-none rounded-[3px] font-black uppercase text-[10px] tracking-widest px-6">Purchase Log</TabsTrigger>
                    <TabsTrigger value="suppliers" className="flex-1 sm:flex-none rounded-[3px] font-black uppercase text-[10px] tracking-widest px-6">Directory</TabsTrigger>
                </TabsList>
                
                <TabsContent value="financials" className="mt-0">
                    <div className="overflow-x-auto border rounded-[5px] bg-card/50 backdrop-blur-md">
                        <Card className="border-none shadow-none bg-transparent">
                            <CardHeader className="flex flex-row items-center justify-between p-6"><div className="space-y-1"><CardTitle className="text-xl font-black uppercase tracking-tight">Financial Standings</CardTitle><CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Supplier balance audit</CardDescription></div><div className="relative w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 opacity-40" /><Input placeholder="Find Partner..." value={financialsSearch} onChange={e => setFinancialsSearch(e.target.value)} className="h-10 pl-10 rounded-[5px] bg-background/50 border-none shadow-inner font-bold text-xs" /></div></CardHeader>
                            <CardContent className="p-0">
                                <Table className="min-w-[800px]">
                                    <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="text-[9px] font-black uppercase text-white/60 pl-8">Identity</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60">Purchased</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60">Settled</TableHead><TableHead className="text-right pr-8 text-[9px] font-black uppercase text-white/60">Standing</TableHead></TableRow></TableHeader>
                                    <TableBody>
                                        {supplierFinancials.sort((a,b) => a.balance - b.balance).map(s => (
                                            <TableRow key={s.id} className="hover:bg-muted/20 border-b border-border/20 transition-colors group">
                                                <TableCell className="font-bold py-4 pl-8 uppercase text-xs">{s.name}</TableCell>
                                                <TableCell className="text-right font-black text-xs">৳{s.totalPurchase.toLocaleString()}</TableCell>
                                                <TableCell className="text-right font-black text-xs">৳{s.totalSettled.toLocaleString()}</TableCell>
                                                <TableCell className={cn("text-right font-black text-xs pr-8", s.balance < 0 ? "text-rose-600" : "text-emerald-600")}>৳{Math.abs(s.balance).toLocaleString()}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="payments" className="mt-0">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                        <Card className="lg:col-span-4 rounded-[5px] shadow-xl border-none bg-card/50 h-fit">
                            <CardHeader><CardTitle className="text-lg font-black uppercase">Record Settlement</CardTitle><CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-50">Authorize manual payout</CardDescription></CardHeader>
                            <CardContent className="space-y-4">
                                <Select onValueChange={(val) => setNewPayment({...newPayment, supplierId: val })} value={newPayment.supplierId}>
                                    <SelectTrigger className="h-12 rounded-[5px] font-bold text-[10px] uppercase shadow-inner border-none bg-muted/30"><SelectValue placeholder="Recipient..." /></SelectTrigger>
                                    <SelectContent className="rounded-[5px]">{suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                                </Select>
                                <Input type="number" placeholder="Sum (BDT)*" value={newPayment.amount || ''} onChange={e => setNewPayment({...newPayment, amount: parseFloat(e.target.value) || undefined })} />
                                <Select value={newPayment.method} onValueChange={(val: any) => setNewPayment({...newPayment, method: val})}>
                                    <SelectTrigger className="h-12 rounded-[5px] font-black text-[10px] uppercase border-none bg-muted/30"><SelectValue/></SelectTrigger>
                                    <SelectContent className="rounded-[5px]"><SelectItem value="Cash">Cash</SelectItem><SelectItem value="Bank">Bank Protocol</SelectItem><SelectItem value="bKash">Digital (bKash)</SelectItem></SelectContent>
                                </Select>
                                <Input placeholder="TXID / Ref" value={newPayment.transactionId || ''} onChange={e => setNewPayment({...newPayment, transactionId: e.target.value})} className="h-12 rounded-[5px] font-mono text-xs bg-muted/30 border-none" />
                                <Button onClick={handleRecordPayment} className="w-full h-12 rounded-[5px] font-black uppercase text-[10px] shadow-xl shadow-primary/20"><HandCoins className="mr-2 h-4 w-4" /> Commit Payment</Button>
                            </CardContent>
                        </Card>
                        <div className="lg:col-span-8 overflow-x-auto border rounded-[5px] bg-card/50 shadow-2xl">
                            <Card className="border-none shadow-none bg-transparent">
                                <CardHeader className="flex flex-row items-center justify-between p-6"><div className="space-y-1"><CardTitle className="text-xl font-black uppercase">Manual Settlements</CardTitle><CardDescription className="text-xs font-bold uppercase opacity-50">Detailed payout audit log</CardDescription></div><div className="relative w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 opacity-40" /><Input placeholder="Find Record..." value={paymentSearch} onChange={e => setPaymentSearch(e.target.value)} className="h-10 pl-10 rounded-[5px] bg-background/50 border-none shadow-inner font-bold text-xs" /></div></CardHeader>
                                <CardContent className="p-0">
                                    <Table className="min-w-[800px]">
                                        <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="text-[9px] font-black uppercase text-white/60 pl-8">Timestamp</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Recipient</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60">Amount</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60 pr-8">Control</TableHead></TableRow></TableHeader>
                                        <TableBody>
                                            {filteredPayments.map(p => (
                                                <TableRow key={p.id} className="border-b border-border/20 hover:bg-muted/20 transition-colors group">
                                                    <TableCell className="pl-8 py-4 text-[10px] font-black opacity-40 uppercase">{format(new Date(p.date), 'dd MMM yy')}</TableCell>
                                                    <TableCell><div className="flex flex-col"><span className="font-bold text-xs uppercase">{p.supplierName}</span><span className="text-[9px] font-mono opacity-40 uppercase">{p.method} — {p.transactionId || '---'}</span></div></TableCell>
                                                    <TableCell className="text-right font-black text-xs text-emerald-600">৳{p.amount.toLocaleString()}</TableCell>
                                                    <TableCell className="text-right pr-8">
                                                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:bg-rose-50" onClick={() => { setPurgeTarget({ id: p.id, type: 'payment' }); setDeleteStep(1); }}><Trash2 className="h-4 w-4" /></Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="receive-stock" className="mt-0">
                    <div className="overflow-x-auto border rounded-[5px] bg-card/50 shadow-2xl">
                        <Card className="border-none shadow-none bg-transparent">
                            <CardHeader className="flex flex-col sm:flex-row items-center justify-between p-6 gap-4">
                                <div className="space-y-1"><CardTitle className="text-xl font-black uppercase">Purchase Logs</CardTitle><CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Stock intake audit and product history</CardDescription></div>
                                <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                                    <div className="w-full sm:w-64"><ProductSearchCombobox inventory={inventory} value={searchedProduct?.name || ''} onSelect={(p) => setSearchedProduct(p)} /></div>
                                    {searchedProduct && <Button variant="ghost" size="sm" onClick={() => setSearchedProduct(null)} className="text-[10px] font-black uppercase"><X className="h-3 w-3 mr-1" /> Clear</Button>}
                                    <div className="relative w-full sm:w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 opacity-40" /><Input placeholder="Find Receipt..." value={stockHistorySearch} onChange={e => setStockHistorySearch(e.target.value)} className="h-10 pl-10 rounded-[5px] bg-background/50 border-none shadow-inner text-xs font-bold" /></div>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                {searchedProduct ? (
                                    <Table className="min-w-[800px]">
                                        <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="text-[9px] font-black uppercase text-white/60 pl-8">Date</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Supplier</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Batch ID</TableHead><TableHead className="text-center text-[9px] font-black uppercase text-white/60">Qty</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60">Buy Rate</TableHead><TableHead className="text-right pr-8 text-[9px] font-black uppercase text-white/60">Control</TableHead></TableRow></TableHeader>
                                        <TableBody>
                                            {productPurchaseHistory.map((item, idx) => (
                                                <TableRow key={`${item.receiptId}-${idx}`} className="hover:bg-muted/20 border-b border-border/20 transition-colors">
                                                    <TableCell className="py-4 pl-8 text-[10px] font-black opacity-40 uppercase">{format(new Date(item.date), 'dd MMM yy')}</TableCell>
                                                    <TableCell className="font-bold text-xs uppercase">{item.supplierName}</TableCell>
                                                    <TableCell className="font-mono text-[10px] text-primary">{item.receiptId}</TableCell>
                                                    <TableCell className="text-center font-black text-xs">{item.quantity}</TableCell>
                                                    <TableCell className="text-right font-black text-xs">৳{item.purchasePrice.toLocaleString()}</TableCell>
                                                    <TableCell className="text-right pr-8">
                                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={() => setReceiptToView(item.fullReceipt)}><FileText className="h-4 w-4" /></Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                ) : (
                                    <Table className="min-w-[800px]">
                                        <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="text-[9px] font-black uppercase text-white/60 pl-8">Intake Date</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Supplier</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Batch ID</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Notes</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60">Cost Volume</TableHead><TableHead className="text-right pr-8 text-[9px] font-black uppercase text-white/60">Control</TableHead></TableRow></TableHeader>
                                        <TableBody>
                                            {filteredPurchaseReceipts.map(r => (
                                                <TableRow key={r.id} className="hover:bg-muted/20 border-b border-border/20 transition-colors group">
                                                    <TableCell className="py-4 pl-8 text-[10px] font-black opacity-40 uppercase">{format(new Date(r.date), 'dd MMM yy')}</TableCell>
                                                    <TableCell className="font-bold text-xs uppercase">{suppliers.find(s=>s.id === r.supplierId)?.name}</TableCell>
                                                    <TableCell className="font-mono text-[10px] text-primary">{r.receiptId}</TableCell>
                                                    <TableCell className="text-[11px] truncate max-w-[150px] opacity-60 italic">"{r.notes || 'Routine intake'}"</TableCell>
                                                    <TableCell className="text-right font-black text-xs">৳{r.items.reduce((s,i)=>s+((Number(i.purchasePrice)||0)*i.quantity),0).toLocaleString()}</TableCell>
                                                    <TableCell className="text-right pr-8">
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                            <DropdownMenuPortal>
                                                                <DropdownMenuContent align="end" className="w-[180px] rounded-xl bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2 z-[100]">
                                                                    <DropdownMenuItem onClick={() => setReceiptToView(r)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><FileText className="mr-3 h-4 w-4 opacity-50" /> Voucher</DropdownMenuItem>
                                                                    <DropdownMenuItem onClick={() => handleOpenEditReceipt(r)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-blue-600"><Edit className="mr-3 h-4 w-4 opacity-50" /> Edit</DropdownMenuItem>
                                                                    <DropdownMenuSeparator className="bg-border/30" />
                                                                    <DropdownMenuItem onSelect={() => { setPurgeTarget({ id: r.id, type: 'receipt' }); setDeleteStep(1); }} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-rose-600"><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Purge</DropdownMenuItem>
                                                                </DropdownMenuContent>
                                                            </DropdownMenuPortal>
                                                        </DropdownMenu>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="suppliers" className="mt-0">
                    <div className="overflow-x-auto border rounded-[5px] bg-card/50 shadow-2xl">
                        <Card className="border-none shadow-none bg-transparent">
                            <CardHeader className="flex flex-row items-center justify-between p-6"><div className="space-y-1"><CardTitle className="text-xl font-black uppercase">Partner Directory</CardTitle><CardDescription className="text-xs font-bold uppercase opacity-50">Contact and notes management</CardDescription></div><div className="relative w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 opacity-40" /><Input placeholder="Find Supplier..." value={supplierSearch} onChange={e => setSupplierSearch(e.target.value)} className="h-10 pl-10 rounded-[5px] bg-background/50 border-none shadow-inner font-bold text-xs" /></div></CardHeader>
                            <CardContent className="p-0">
                                <Table className="min-w-[800px]">
                                    <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="text-[9px] font-black uppercase text-white/60 pl-8 py-4">Name</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Contact</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Category</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60">Notes</TableHead><TableHead className="text-right pr-8 text-[9px] font-black uppercase text-white/60">Control</TableHead></TableRow></TableHeader>
                                    <TableBody>
                                        {filteredSuppliers.map(s => (
                                            <TableRow key={s.id} className="hover:bg-muted/20 border-b border-border/20 transition-colors group">
                                                <TableCell className="py-4 pl-8 font-bold text-xs uppercase">{renderSupplierCell(s, 'name')}</TableCell>
                                                <TableCell className="text-xs font-mono opacity-60">{renderSupplierCell(s, 'contactNumber')}</TableCell>
                                                <TableCell>{renderSupplierCell(s, 'sourceType')}</TableCell>
                                                <TableCell className="text-[11px] truncate max-w-[200px] opacity-60 italic">{renderSupplierCell(s, 'notes')}</TableCell>
                                                <TableCell className="text-right pr-8">
                                                    {isEditingSupplier?.id === s.id ? (
                                                        <div className="flex gap-1 justify-end"><Button variant="ghost" size="icon" onClick={handleUpdateSupplier}><Save className="h-4 w-4 text-emerald-600" /></Button><Button variant="ghost" size="icon" onClick={() => setIsEditingSupplier(null)}><XCircle className="h-4 w-4 text-rose-600" /></Button></div>
                                                    ) : (
                                                        <div className="flex gap-1 justify-end">
                                                            <Button variant="ghost" size="icon" onClick={() => setIsEditingSupplier(s)} className="hover:bg-primary/10 text-primary transition-colors"><Edit className="h-4 w-4" /></Button>
                                                            <AlertDialog>
                                                                <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-rose-100 transition-colors"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                                                                <AlertDialogContent className="rounded-[5px]"><AlertDialogHeader><AlertDialogTitle className="font-black uppercase">Remove Partner?</AlertDialogTitle><AlertDialogDescription className="text-xs">This will permanently delete {s.name}. Historial ledger will remain but unlinked.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="text-[10px] font-black uppercase">Abort</AlertDialogCancel><AlertDialogAction onClick={() => handleRemoveSupplier(s.id)} className="bg-destructive text-[10px] font-black uppercase">Purge</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
                                                            </AlertDialog>
                                                        </div>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>
            </Tabs>

            <Dialog open={isReceiveStockOpen} onOpenChange={setIsReceiveStockOpen}>
                <DialogContent className="max-w-4xl p-0 overflow-hidden border-none shadow-2xl rounded-[5px] bg-card/95 backdrop-blur-xl">
                    <div className="bg-primary p-6 text-white flex items-center justify-between"><DialogTitle className="text-2xl font-black uppercase tracking-tighter">{editingReceipt ? 'Modify Intake' : 'Inventory Intake (Always Paid)'}</DialogTitle><Button variant="ghost" size="icon" onClick={() => setIsReceiveStockOpen(false)} className="text-white/60 hover:text-white"><X className="h-5 w-5"/></Button></div>
                    <ScrollArea className="max-h-[70vh]">
                        <div className="p-8 space-y-8">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-4">
                                    <Label className="text-[10px] font-black uppercase opacity-40">Source Identity</Label>
                                    <Select onValueChange={(val) => editingReceipt ? setEditingReceipt({...editingReceipt, supplierId: val}) : setNewReceipt(prev => ({...prev, supplierId: val}))} value={editingReceipt?.supplierId || newReceipt.supplierId}>
                                        <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-bold text-[10px] uppercase shadow-inner"><SelectValue placeholder="Choose Supplier" /></SelectTrigger>
                                        <SelectContent className="rounded-[5px]">{suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-4">
                                    <Label className="text-[10px] font-black uppercase opacity-40">Intake Protocol</Label>
                                    <div className="grid grid-cols-2 gap-3">
                                        <Input placeholder="Invoice #" value={editingReceipt?.invoiceNo || newReceipt.invoiceNo || ''} onChange={e => editingReceipt ? setEditingReceipt({...editingReceipt, invoiceNo: e.target.value}) : setNewReceipt(p => ({...p, invoiceNo: e.target.value}))} className="h-12 rounded-[5px] bg-muted/30 border-none font-bold text-xs" />
                                        <Input type="date" value={editingReceipt?.date || newReceipt.date} onChange={e => editingReceipt ? setEditingReceipt({...editingReceipt, date: e.target.value}) : setNewReceipt(p => ({...p, date: e.target.value}))} className="h-12 rounded-[5px] bg-muted/30 border-none font-bold text-xs" />
                                    </div>
                                </div>
                            </div>
                            <section className="space-y-4">
                                <div className="flex items-center justify-between"><Label className="text-[10px] font-black uppercase opacity-40">Payload Portfolio</Label><Button variant="outline" size="sm" onClick={handleAddReceiptItem} className="h-8 rounded-[5px] text-[9px] font-black uppercase tracking-widest">+ Add Line</Button></div>
                                <div className="space-y-3">
                                    {(editingReceipt?.items || newReceipt.items)?.map((item, index) => (
                                        <div key={index} className="p-4 rounded-xl border border-border bg-muted/10 space-y-4">
                                            <ProductSearchCombobox inventory={inventory} value={item.name} onSelect={(p) => handleReceiptChange(index, 'productId', p.id)} />
                                            <div className="grid grid-cols-12 gap-4 items-end">
                                                <div className="col-span-3 space-y-1"><Label className="text-[9px] font-black uppercase opacity-40">Qty</Label><Input type="number" placeholder="0" value={item.quantity} onChange={e => handleReceiptChange(index, 'quantity', parseInt(e.target.value) || 0)} className="h-10 rounded-[5px] font-black text-center" /></div>
                                                <div className="col-span-4 space-y-1"><Label className="text-[9px] font-black uppercase opacity-40">Purchase Price</Label><Input type="number" placeholder="0.00" value={item.purchasePrice} onChange={e => handleReceiptChange(index, 'purchasePrice', parseFloat(e.target.value) || 0)} className="h-10 rounded-[5px] font-black text-center" /></div>
                                                <div className="col-span-4 space-y-1"><Label className="text-[9px] font-black uppercase opacity-40">Retail Price</Label><Input type="number" placeholder="0.00" value={item.sellPrice} onChange={e => handleReceiptChange(index, 'sellPrice', parseFloat(e.target.value) || 0)} className="h-10 rounded-[5px] font-black text-center" /></div>
                                                <div className="col-span-1 flex justify-end pb-1"><Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleRemoveReceiptItem(index)} disabled={(newReceipt.items?.length || editingReceipt?.items?.length || 0) <= 1}><MinusCircle className="h-4 w-4"/></Button></div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>
                            <section className="space-y-4"><Label className="text-[10px] font-black uppercase opacity-40">Internal Memo</Label><Textarea placeholder="Contextual data for this intake..." value={editingReceipt?.notes || newReceipt.notes || ''} onChange={e => editingReceipt ? setEditingReceipt({...editingReceipt, notes: e.target.value}) : setNewReceipt(p => ({...p, notes: e.target.value}))} className="rounded-[5px] bg-muted/30 border-none shadow-inner min-h-[80px] text-xs font-medium" /></section>
                        </div>
                    </ScrollArea>
                    <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3"><Button variant="ghost" onClick={() => setIsReceiveStockOpen(false)} className="flex-1 rounded-[5px] font-black uppercase text-[10px]">Cancel</Button><Button onClick={handleConfirmReceive} disabled={isSubmittingStock} className="flex-1 h-12 rounded-[5px] shadow-xl font-black uppercase text-[10px] bg-primary text-white">{isSubmittingStock ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />} Confirm & Paid</Button></DialogFooter>
                </DialogContent>
            </Dialog>

            {receiptToView && <PurchaseReceiptDialog isOpen={!!receiptToView} onOpenChange={() => setReceiptToView(null)} receipt={receiptToView} supplier={suppliers.find(s => s.id === receiptToView.supplierId)} />}
        </div>
    );
}
