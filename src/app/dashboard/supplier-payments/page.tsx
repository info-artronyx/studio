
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
import { PlusCircle, HandCoins, Truck, AlertCircle, TrendingUp, Loader2, MinusCircle, Search, FileText, CreditCard, Banknote, Smartphone, Edit, Trash2, MoreHorizontal, PackagePlus, UserPlus, Check, Calendar as CalendarIcon, Save, XCircle, Pencil, Image as LucideImage } from 'lucide-react';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, ResponsiveContainer, CartesianGrid } from 'recharts';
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

    const [isReceiveStockOpen, setIsReceiveStockOpen] = useState(false);
    const [editingReceipt, setEditingReceipt] = useState<Partial<PurchaseReceipt> | null>(null);
    const [newReceipt, setNewReceipt] = useState<Partial<PurchaseReceipt>>({
        supplierId: '',
        invoiceNo: '',
        date: new Date().toISOString().split('T')[0],
        items: [{ productId: '', name: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }],
        notes: '',
        status: 'draft',
        paymentStatus: 'paid'
    });
    const [isSubmittingStock, setIsSubmittingStock] = useState(false);
    const [receiptToView, setReceiptToView] = useState<PurchaseReceipt | null>(null);
    const [isAddingNewSupplier, setIsAddingNewSupplier] = useState(false);
    const [customNewSupplier, setCustomNewSupplier] = useState({ name: '', contactNumber: '' });
    const [customProductFlags, setCustomProductFlags] = useState<{ [itemId: number]: boolean }>({});
    const [stockHistorySearch, setStockHistorySearch] = useState('');
    const [financialsSearch, setFinancialsSearch] = useState('');

    useEffect(() => {
        const unsubOrders = onSnapshot(collection(db, 'orders'), (snapshot) => {
            setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
            setLoading(false);
        });
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        const unsubPayments = onSnapshot(query(collection(db, 'supplierPayments'), orderBy('date', 'desc')), (snapshot) => {
            setPayments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SupplierPayment)));
        });
         const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
            setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
        });
        const unsubReceipts = onSnapshot(query(collection(db, 'purchaseReceipts'), orderBy('createdAt', 'desc')), (snapshot) => {
            setPurchaseReceipts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PurchaseReceipt)));
        });

        return () => {
            unsubOrders();
            unsubSuppliers();
            unsubPayments();
            unsubInventory();
            unsubReceipts();
        };
    }, []);

    const handleReceiptChange = (index: number, field: keyof PurchaseReceiptItem | 'sellPrice', value: any) => {
        const currentReceipt = editingReceipt || newReceipt;
        const items = [...(currentReceipt.items || [])];
        if(field === 'productId'){
            const product = inventory.find(p => p.id === value);
            if (product) {
                items[index] = { ...items[index], productId: product.id, name: product.name, sku: product.sku, purchasePrice: product.purchasePrice, sellPrice: product.sellPrice };
            }
        } else {
            items[index] = { ...items[index], [field]: value };
        }
        if(editingReceipt) {
            setEditingReceipt(prev => ({...prev!, items}));
        } else {
            setNewReceipt(prev => ({ ...prev, items }));
        }
    };

    const handleConfirmReceive = async () => {
        let receiptData = editingReceipt || newReceipt;
        const isCustomSupplier = isAddingNewSupplier && customNewSupplier.name;
        
        if (!isCustomSupplier && !receiptData.supplierId) {
            toast({ variant: 'destructive', title: 'Record Error', description: 'Select a supplier.' });
            return;
        }
        
        setIsSubmittingStock(true);
        try {
            const batch = writeBatch(db);
            let totalCost = 0;
            let finalSupplierId = receiptData.supplierId || '';
            let finalSupplierName = suppliers.find(s => s.id === finalSupplierId)?.name || '';

            if (editingReceipt && editingReceipt.id) {
                const oldReceipt = purchaseReceipts.find(r => r.id === editingReceipt.id);
                if (oldReceipt) {
                    for (const item of oldReceipt.items) {
                        if (item.productId) {
                            const invRef = doc(db, 'inventory', item.productId);
                            const invDoc = await getDoc(invRef);
                            if (invDoc.exists()) {
                                batch.update(invRef, { quantity: Math.max(0, invDoc.data().quantity - item.quantity) });
                            }
                        }
                    }
                    batch.delete(doc(db, 'cashTransactions', `rp_${editingReceipt.id}`));
                }
            }

            if (isCustomSupplier) {
                const newSupplierRef = doc(collection(db, 'suppliers'));
                const newSupplierData = { name: customNewSupplier.name, contactNumber: customNewSupplier.contactNumber, sourceType: 'Wholesale' as const };
                batch.set(newSupplierRef, newSupplierData);
                finalSupplierId = newSupplierRef.id;
                finalSupplierName = newSupplierData.name;
            }

            const receiptRef = receiptData.id ? doc(db, 'purchaseReceipts', receiptData.id) : doc(collection(db, 'purchaseReceipts'));
            const finalReceiptId = receiptData.receiptId || `#RCPT-${receiptRef.id.slice(-6).toUpperCase()}`;
            
            for (const [index, item] of (receiptData.items || []).entries()) {
                totalCost += (item.purchasePrice || 0) * (item.quantity || 0);
                
                if (customProductFlags[index]) {
                    const newProductRef = doc(collection(db, 'inventory'));
                    const newProductData: Omit<InventoryItem, 'id'> = {
                        name: item.name,
                        sku: item.sku || `CUSTOM-${Date.now()}`,
                        barcode: item.sku || `CUSTOM-${Date.now()}`,
                        quantity: item.quantity,
                        purchasePrice: item.purchasePrice,
                        sellPrice: item.sellPrice || 0,
                        imageUrl: 'https://placehold.co/400x400.png',
                    };
                    batch.set(newProductRef, newProductData);
                    item.productId = newProductRef.id;
                } else if (item.productId) {
                    const inventoryRef = doc(db, 'inventory', item.productId);
                    const currentInvDoc = await getDoc(inventoryRef);
                    if (currentInvDoc.exists()) {
                        const inventoryItem = currentInvDoc.data() as InventoryItem;
                        batch.update(inventoryRef, { 
                            quantity: inventoryItem.quantity + item.quantity,
                            purchasePrice: item.purchasePrice,
                            sellPrice: item.sellPrice || inventoryItem.sellPrice
                        });
                    }
                }
            }
            
            const cashRef = doc(db, 'cashTransactions', `rp_${receiptRef.id}`);
            batch.set(cashRef, {
                date: receiptData.date!,
                amount: totalCost,
                type: 'supplier_payment',
                memo: `Stock purchase from ${finalSupplierName}. ID: ${finalReceiptId}`,
                supplierId: finalSupplierId,
                purchaseReceiptId: receiptRef.id,
            });

            batch.set(receiptRef, { 
                ...receiptData, 
                supplierId: finalSupplierId,
                receiptId: finalReceiptId, 
                status: 'confirmed', 
                paymentStatus: 'paid', 
                createdAt: receiptData.createdAt || new Date().toISOString(), 
                createdBy: 'Admin' 
            }, { merge: true });
            
            await batch.commit();
            toast({ title: `Stock ${editingReceipt ? 'Updated' : 'Received'}`, description: `BDT ${totalCost.toLocaleString()} processed.` });
            setIsReceiveStockOpen(false);
            setEditingReceipt(null);
            setCustomProductFlags({});
            setIsAddingNewSupplier(false);
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        } finally {
            setIsSubmittingStock(false);
        }
    };

    const handleOpenEditReceipt = (receipt: PurchaseReceipt) => {
        setEditingReceipt(JSON.parse(JSON.stringify(receipt)));
        setIsReceiveStockOpen(true);
    };

    const handleDeleteReceipt = async (receiptId: string) => {
        const receipt = purchaseReceipts.find(r => r.id === receiptId);
        if (!receipt) return;
        try {
            const batch = writeBatch(db);
            batch.delete(doc(db, 'purchaseReceipts', receiptId));
            batch.delete(doc(db, 'cashTransactions', `rp_${receiptId}`));
            
            for (const item of receipt.items) {
                if (item.productId) {
                    const invRef = doc(db, 'inventory', item.productId);
                    const invDoc = await getDoc(invRef);
                    if (invDoc.exists()) {
                        batch.update(invRef, { quantity: Math.max(0, invDoc.data().quantity - item.quantity) });
                    }
                }
            }
            await batch.commit();
            toast({ variant: 'destructive', title: 'Deleted', description: 'Purchase record and stock reversed.' });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        }
    };

    const handleRemoveSupplier = async (id: string) => {
        await deleteDoc(doc(db, 'suppliers', id));
        toast({ variant: 'destructive', title: 'Removed' });
    };

    const handleUpdateSupplier = async () => {
        if (!isEditingSupplier) return;
        const { id, ...dataToSave } = isEditingSupplier;
        await setDoc(doc(db, 'suppliers', id), dataToSave);
        toast({ title: 'Success', description: 'Supplier updated.' });
        setIsEditingSupplier(null);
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

    const supplierFinancials = useMemo(() => {
        const financials: { [key: string]: { totalDue: number; totalPaid: number; balance: number; name: string; sourceType?: string } } = {};
        suppliers.forEach(s => { financials[s.id] = { totalDue: 0, totalPaid: 0, balance: 0, name: s.name, sourceType: s.sourceType }; });
        const excludedStatuses = ['Cancelled', 'Returned', 'Failed', 'Cancelled (Pending Verification)'];
        orders.forEach(order => {
            if (!excludedStatuses.includes(order.deliveryStatus)) {
                (order.items || []).forEach(item => {
                    if (item.supplierName) {
                        const supplier = suppliers.find(s => s.name.trim().toLowerCase() === item.supplierName?.trim().toLowerCase());
                        if (supplier && financials[supplier.id]) financials[supplier.id].totalDue += (item.purchasePrice || 0) * item.quantity;
                    }
                });
            }
        });
        purchaseReceipts.forEach(receipt => {
            if (receipt.supplierId && financials[receipt.supplierId] && receipt.status === 'confirmed') {
                const total = (receipt.items || []).reduce((s, i) => s + (i.purchasePrice * i.quantity), 0);
                financials[receipt.supplierId].totalDue += total;
                financials[receipt.supplierId].totalPaid += total;
            }
        });
        payments.forEach(payment => { if (financials[payment.supplierId]) financials[payment.supplierId].totalPaid += payment.amount; });
        Object.keys(financials).forEach(id => { financials[id].balance = financials[id].totalPaid - financials[id].totalDue; });
        const all = Object.entries(financials).map(([id, data]) => ({ id, ...data })).sort((a, b) => b.totalDue - a.totalDue);
        return financialsSearch ? all.filter(f => f.name.toLowerCase().includes(financialsSearch.toLowerCase())) : all;
    }, [suppliers, orders, payments, purchaseReceipts, financialsSearch]);

    const financialSummaryTotals = useMemo(() => {
        let totalOwed = 0, totalAdvance = 0, totalPurchase = 0, totalPaid = 0;
        supplierFinancials.forEach(s => { totalPurchase += s.totalDue; totalPaid += s.totalPaid; if (s.balance < 0) totalOwed += Math.abs(s.balance); else if (s.balance > 0) totalAdvance += s.balance; });
        return { totalOwed, totalAdvance, totalPurchase, totalPaid };
    }, [supplierFinancials]);

    const filteredSuppliers = useMemo(() => {
        if (!supplierSearch) return suppliers;
        const q = supplierSearch.toLowerCase();
        return suppliers.filter(s => s.name.toLowerCase().includes(q) || s.contactNumber?.includes(q));
    }, [suppliers, supplierSearch]);

    const filteredPurchaseReceipts = useMemo(() => {
        if (!stockHistorySearch) return purchaseReceipts;
        const q = stockHistorySearch.toLowerCase();
        return purchaseReceipts.filter(r => (suppliers.find(s => s.id === r.supplierId)?.name.toLowerCase().includes(q)) || (r.receiptId?.toLowerCase().includes(q)) || (r.date.includes(q)));
    }, [purchaseReceipts, suppliers, stockHistorySearch]);

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-8 bg-background/50">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-4xl font-extrabold tracking-tighter bg-gradient-to-r from-primary via-purple-500 to-blue-500 text-transparent bg-clip-text">Supplier Hub</h2>
                    <p className="text-muted-foreground mt-1 flex items-center gap-2">Logistics & Ledger Hub</p>
                </div>
                <Button variant="outline" className="shadow-lg border-primary/20 rounded-[5px]" onClick={() => { setEditingReceipt(null); setIsReceiveStockOpen(true); }}>
                    <PlusCircle className="mr-2 h-4 w-4 text-primary" /> Receive Stock
                </Button>
            </div>
            
             <Tabs defaultValue="financials" className="space-y-8">
                <TabsList className="bg-muted/50 p-1 border border-border/50 w-full sm:w-auto overflow-x-auto flex flex-nowrap rounded-[5px]">
                    <TabsTrigger value="financials" className="flex-1 sm:flex-none rounded-[3px]">Financials</TabsTrigger>
                    <TabsTrigger value="receive-stock" className="flex-1 sm:flex-none rounded-[3px]">Stock History</TabsTrigger>
                    <TabsTrigger value="suppliers" className="flex-1 sm:flex-none rounded-[3px]">Directory</TabsTrigger>
                </TabsList>
                
                <TabsContent value="financials" className="space-y-8">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        <Card className="bg-gradient-to-br from-rose-600 to-red-800 text-white p-6 rounded-[5px]">
                            <p className="text-[10px] font-bold uppercase">Outstanding Dues</p>
                            <div className="text-3xl font-bold">৳{financialSummaryTotals.totalOwed.toLocaleString()}</div>
                        </Card>
                        <Card className="bg-gradient-to-br from-emerald-600 to-green-800 text-white p-6 rounded-[5px]">
                            <p className="text-[10px] font-bold uppercase">Advance Credit</p>
                            <div className="text-3xl font-bold">৳{financialSummaryTotals.totalAdvance.toLocaleString()}</div>
                        </Card>
                        <Card className="bg-gradient-to-br from-blue-600 to-indigo-800 text-white p-6 rounded-[5px]">
                            <p className="text-[10px] font-bold uppercase">Total Purchase</p>
                            <div className="text-3xl font-bold">৳{financialSummaryTotals.totalPurchase.toLocaleString()}</div>
                        </Card>
                        <Card className="bg-gradient-to-br from-purple-600 to-fuchsia-800 text-white p-6 rounded-[5px]">
                            <p className="text-[10px] font-bold uppercase">Total Settled</p>
                            <div className="text-3xl font-bold">৳{financialSummaryTotals.totalPaid.toLocaleString()}</div>
                        </Card>
                    </div>

                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px]">
                        <CardHeader><CardTitle className="text-xl font-black uppercase tracking-tighter">Financial Directory</CardTitle></CardHeader>
                        <CardContent className="p-0 sm:p-6 overflow-x-auto">
                            <Table className="min-w-[600px]">
                                <TableHeader><TableRow className="bg-muted/30"><TableHead>Supplier</TableHead><TableHead className="text-right">Total Purchase</TableHead><TableHead className="text-right">Settled</TableHead><TableHead className="text-right">Balance</TableHead></TableRow></TableHeader>
                                <TableBody>
                                    {supplierFinancials.map(s => (
                                        <TableRow key={s.id} className="hover:bg-muted/20">
                                            <TableCell className="font-bold py-4">{s.name}</TableCell>
                                            <TableCell className="text-right text-xs">৳{s.totalDue.toLocaleString()}</TableCell>
                                            <TableCell className="text-right text-xs">৳{s.totalPaid.toLocaleString()}</TableCell>
                                            <TableCell className={cn("text-right font-black text-xs", s.balance < 0 ? "text-destructive" : "text-emerald-600")}>৳{Math.abs(s.balance).toLocaleString()}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="receive-stock">
                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px]">
                        <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <CardTitle className="text-xl font-black uppercase tracking-tighter">Purchase Logs</CardTitle>
                            <div className="relative w-full sm:w-64"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search logs..." value={stockHistorySearch} onChange={e => setStockHistorySearch(e.target.value)} className="pl-8 h-9 rounded-[5px]" /></div>
                        </CardHeader>
                        <CardContent className="p-0 sm:p-6 overflow-x-auto">
                            <Table className="min-w-[600px]">
                                <TableHeader><TableRow className="bg-muted/30"><TableHead>Date</TableHead><TableHead>Supplier</TableHead><TableHead>Record ID</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Investment</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                                <TableBody>
                                    {filteredPurchaseReceipts.map(r => (
                                        <TableRow key={r.id} className="hover:bg-muted/20">
                                            <TableCell className="text-[10px] sm:text-xs">{r.date}</TableCell>
                                            <TableCell className="font-bold text-xs sm:text-sm">{suppliers.find(s=>s.id === r.supplierId)?.name}</TableCell>
                                            <TableCell className="font-mono text-[10px] text-primary">{r.receiptId}</TableCell>
                                            <TableCell><Badge className="bg-emerald-500/10 text-emerald-600 border-none text-[9px] px-1.5 py-0.5 rounded-[3px]">CONFIRMED</Badge></TableCell>
                                            <TableCell className="text-right font-black text-xs">৳{r.items.reduce((s,i)=>s+(i.purchasePrice*i.quantity),0).toLocaleString()}</TableCell>
                                            <TableCell className="text-right">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuPortal>
                                                        <DropdownMenuContent align="end" className="w-40 rounded-[5px]">
                                                            <DropdownMenuItem onSelect={() => setReceiptToView(r)} className="rounded-[3px]"><FileText className="mr-2 h-4 w-4" /> Voucher</DropdownMenuItem>
                                                            <DropdownMenuItem onSelect={() => handleOpenEditReceipt(r)} className="rounded-[3px]"><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                                            <DropdownMenuSeparator />
                                                            <AlertDialog>
                                                                <AlertDialogTrigger asChild><DropdownMenuItem className="text-destructive focus:text-destructive rounded-[3px]" onSelect={e => e.preventDefault()}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem></AlertDialogTrigger>
                                                                <AlertDialogContent className="rounded-[5px]">
                                                                    <AlertDialogHeader><AlertDialogTitle>Reverse Entry?</AlertDialogTitle><AlertDialogDescription>This will delete the record and deduct the stock from inventory. This action is irreversible.</AlertDialogDescription></AlertDialogHeader>
                                                                    <AlertDialogFooter><AlertDialogCancel className="rounded-[5px]">Abort</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteReceipt(r.id)} className="bg-destructive hover:bg-destructive/90 rounded-[5px]">Confirm Delete</AlertDialogAction></AlertDialogFooter>
                                                                </AlertDialogContent>
                                                            </AlertDialog>
                                                        </DropdownMenuContent>
                                                    </DropdownMenuPortal>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="suppliers">
                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px]">
                        <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <CardTitle className="text-xl font-black uppercase tracking-tighter">Directory</CardTitle>
                            <div className="relative w-full sm:w-64"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search directory..." value={supplierSearch} onChange={e => setSupplierSearch(e.target.value)} className="pl-8 h-9 rounded-[5px]" /></div>
                        </CardHeader>
                        <CardContent className="p-0 sm:p-6 overflow-x-auto">
                            <Table className="min-w-[800px]">
                                <TableHeader><TableRow className="bg-muted/30"><TableHead>Name</TableHead><TableHead>Contact</TableHead><TableHead>Address</TableHead><TableHead>Source</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                                <TableBody>
                                    {filteredSuppliers.map(s => (
                                        <TableRow key={s.id}>
                                            <TableCell className="font-bold py-4">{s.name}</TableCell>
                                            <TableCell>{s.contactNumber}</TableCell>
                                            <TableCell className="max-w-[150px] truncate">{s.address}</TableCell>
                                            <TableCell><span className="text-[10px] bg-muted text-muted-foreground px-2 py-0.5 rounded-full">{s.sourceType || 'N/A'}</span></TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="icon" onClick={() => handleRemoveSupplier(s.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            <Dialog open={isReceiveStockOpen} onOpenChange={(open) => {
                if(!open) {
                    setIsReceiveStockOpen(false);
                    setEditingReceipt(null);
                    setNewReceipt({ supplierId: '', invoiceNo: '', date: new Date().toISOString().split('T')[0], items: [{ productId: '', name: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }], notes: '', status: 'draft', paymentStatus: 'paid' });
                    setIsAddingNewSupplier(false);
                    setCustomNewSupplier({ name: '', contactNumber: '' });
                    setCustomProductFlags({});
                }
            }}>
                <DialogContent className="max-w-4xl p-0 overflow-hidden border-none shadow-2xl rounded-[5px]">
                    <div className="bg-primary p-6 text-white">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter">{editingReceipt ? 'Modify Intake' : 'Inventory Intake'}</DialogTitle>
                    </div>
                    <ScrollArea className="max-h-[70vh]">
                        <div className="p-8 space-y-8">
                            <section className="space-y-4">
                                <Label>Source Supplier</Label>
                                {isAddingNewSupplier ? (
                                    <div className="space-y-3 p-4 border-2 border-dashed rounded-xl bg-primary/5">
                                        <Input placeholder="Supplier Name*" className="rounded-[5px]" value={customNewSupplier.name} onChange={e => setCustomNewSupplier({...customNewSupplier, name: e.target.value})} />
                                        <Input placeholder="Contact Number" className="rounded-[5px]" value={customNewSupplier.contactNumber} onChange={e => setCustomNewSupplier({...customNewSupplier, contactNumber: e.target.value})} />
                                        <Button variant="ghost" size="sm" onClick={() => setIsAddingNewSupplier(false)}>Cancel</Button>
                                    </div>
                                ) : (
                                    <div className="flex gap-2">
                                        <Select onValueChange={(val) => editingReceipt ? setEditingReceipt({...editingReceipt, supplierId: val}) : setNewReceipt(prev => ({...prev, supplierId: val}))} value={editingReceipt?.supplierId || newReceipt.supplierId}>
                                            <SelectTrigger className="rounded-[5px]"><SelectValue placeholder="Choose Supplier" /></SelectTrigger>
                                            <SelectContent className="rounded-[5px]">{suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                                        </Select>
                                        <Button variant="outline" size="icon" className="rounded-[5px]" onClick={() => setIsAddingNewSupplier(true)}><UserPlus className="h-4 w-4 text-primary" /></Button>
                                    </div>
                                )}
                            </section>
                            <section className="space-y-4">
                                <Label>Items Portfolio</Label>
                                {(editingReceipt?.items || newReceipt.items)?.map((item, index) => (
                                    <div key={index} className="p-4 rounded-xl border border-border bg-muted/20 space-y-4">
                                        <ProductSearchCombobox inventory={inventory} value={item.name} onSelect={(p) => handleReceiptChange(index, 'productId', p.id)} />
                                        <div className="grid grid-cols-3 gap-4">
                                            <Input type="number" placeholder="Qty" value={item.quantity} onChange={e => handleReceiptChange(index, 'quantity', parseInt(e.target.value) || 0)} className="rounded-[5px]" />
                                            <Input type="number" placeholder="Buy Price" value={item.purchasePrice} onChange={e => handleReceiptChange(index, 'purchasePrice', parseFloat(e.target.value) || 0)} className="rounded-[5px]" />
                                            <Button size="icon" variant="ghost" className="text-destructive" onClick={() => handleRemoveReceiptItem(index)} disabled={((editingReceipt?.items || newReceipt.items)!.length || 0) <= 1}><MinusCircle className="h-4 w-4"/></Button>
                                        </div>
                                    </div>
                                ))}
                                <Button variant="outline" onClick={handleAddReceiptItem} className="w-full rounded-[5px]">+ Add Product</Button>
                            </section>
                        </div>
                    </ScrollArea>
                    <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                        <Button variant="ghost" onClick={() => setIsReceiveStockOpen(false)} className="flex-1 rounded-[5px] font-black uppercase text-[10px]">Cancel</Button>
                        <Button onClick={handleConfirmReceive} disabled={isSubmittingStock} className="flex-1 rounded-[5px] shadow-xl font-black uppercase text-[10px]">
                            {isSubmittingStock ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />} Confirm
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
             {receiptToView && <PurchaseReceiptDialog isOpen={!!receiptToView} onOpenChange={() => setReceiptToView(null)} receipt={receiptToView} supplier={suppliers.find(s => s.id === receiptToView.supplierId)} />}
        </div>
    );
}
