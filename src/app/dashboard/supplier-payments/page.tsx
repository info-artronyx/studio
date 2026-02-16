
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
import { PlusCircle, HandCoins, Truck, AlertCircle, TrendingUp, Loader2, MinusCircle, Search, FileText, CreditCard, Banknote, Smartphone, Edit, Trash2, MoreHorizontal, Link2, PackagePlus, UserPlus, Check, Calendar as CalendarIcon, Save, XCircle, Pencil, DropdownMenuPortal } from 'lucide-react';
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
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
    const [newSupplier, setNewSupplier] = useState<Omit<Supplier, 'id'>>({ name: '', contactNumber: '', address: '', whatsappLink: '', notes: '', sourceType: 'Wholesale' });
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
        if (searchParams.get('receive-stock') === 'true') {
            setIsReceiveStockOpen(true);
            const params = new URLSearchParams(searchParams.toString());
            params.delete('receive-stock');
            router.replace(`?${params.toString()}`);
        }
    }, [searchParams, router]);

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

        suppliers.forEach(s => {
            financials[s.id] = { totalDue: 0, totalPaid: 0, balance: 0, name: s.name, sourceType: s.sourceType };
        });

        const excludedStatuses = ['Cancelled', 'Returned', 'Failed', 'Cancelled (Pending Verification)'];
        orders.forEach(order => {
            if (!excludedStatuses.includes(order.deliveryStatus)) {
                (order.items || []).forEach(item => {
                    if (item.supplierName) {
                        const supplierNameLower = item.supplierName.trim().toLowerCase();
                        const supplier = suppliers.find(s => s.name.trim().toLowerCase() === supplierNameLower);
                        if (supplier && financials[supplier.id]) {
                            financials[supplier.id].totalDue += (item.purchasePrice || 0) * item.quantity;
                        }
                    }
                });
            }
        });

        purchaseReceipts.forEach(receipt => {
            if (receipt.supplierId && financials[receipt.supplierId] && receipt.status === 'confirmed') {
                const receiptTotal = (receipt.items || []).reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
                financials[receipt.supplierId].totalDue += receiptTotal;
                financials[receipt.supplierId].totalPaid += receiptTotal;
            }
        });

        payments.forEach(payment => {
            if (financials[payment.supplierId]) {
                financials[payment.supplierId].totalPaid += payment.amount;
            }
        });
        
        Object.keys(financials).forEach(id => {
            financials[id].balance = financials[id].totalPaid - financials[id].totalDue;
        });

        const allFinancials = Object.entries(financials)
            .map(([id, data]) => ({ id, ...data }))
            .sort((a, b) => b.totalDue - a.totalDue);
        
        if (!financialsSearch) return allFinancials;
        return allFinancials.filter(f => f.name.toLowerCase().includes(financialsSearch.toLowerCase()));
    }, [suppliers, orders, payments, purchaseReceipts, financialsSearch]);
    
    const financialSummaryTotals = useMemo(() => {
        let totalOwed = 0;
        let totalAdvance = 0;
        let totalPurchase = 0;
        let totalPaid = 0;
        supplierFinancials.forEach(s => {
            totalPurchase += s.totalDue;
            totalPaid += s.totalPaid;
            if (s.balance < 0) totalOwed += Math.abs(s.balance);
            else if (s.balance > 0) totalAdvance += s.balance;
        });
        return { totalOwed, totalAdvance, totalPurchase, totalPaid };
    }, [supplierFinancials]);

    const filteredPurchaseReceipts = useMemo(() => {
        let results = purchaseReceipts;
        if (stockHistorySearch) {
            const queryStr = stockHistorySearch.toLowerCase();
            results = results.filter(r => 
                (suppliers.find(s => s.id === r.supplierId)?.name.toLowerCase().includes(queryStr)) ||
                (r.receiptId?.toLowerCase().includes(queryStr)) ||
                (r.date.includes(queryStr))
            );
        }
        return results;
    }, [purchaseReceipts, suppliers, stockHistorySearch]);

    const handleConfirmReceive = async () => {
        let receiptData = editingReceipt || newReceipt;
        const isCustomSupplier = isAddingNewSupplier && customNewSupplier.name;
        
        if (!isCustomSupplier && !receiptData.supplierId) {
            toast({ variant: 'destructive', title: 'Protocol Error', description: 'Select a supplier.' });
            return;
        }
        
        setIsSubmittingStock(true);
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
                const q = query(collection(db, 'cashTransactions'), where("purchaseReceiptId", "==", editingReceipt.id));
                const cashDocs = await getDocs(q);
                cashDocs.forEach(d => batch.delete(d.ref));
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
                    sku: `CUSTOM-${Date.now()}`,
                    barcode: `BC-${Date.now()}`,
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
        
        const newCashTransactionData: Omit<CashTransaction, 'id'> = {
            date: receiptData.date!,
            amount: totalCost,
            type: 'supplier_payment',
            memo: `Stock purchase from ${finalSupplierName}. ID: ${finalReceiptId}`,
            supplierId: finalSupplierId,
            purchaseReceiptId: receiptRef.id,
        };
        batch.set(doc(collection(db, 'cashTransactions')), newCashTransactionData);
        batch.set(receiptRef, { 
            ...receiptData, 
            supplierId: finalSupplierId,
            receiptId: finalReceiptId, 
            status: 'confirmed', 
            paymentStatus: 'paid', 
            createdAt: receiptData.createdAt || new Date().toISOString(), 
            createdBy: 'Admin' 
        });
        
        await batch.commit();
        toast({ title: `Stock ${editingReceipt ? 'Updated' : 'Received'}`, description: `BDT ${totalCost.toLocaleString()} processed.` });
        setIsReceiveStockOpen(false);
        setIsSubmittingStock(false);
        setCustomProductFlags({});
        setIsAddingNewSupplier(false);
        setEditingReceipt(null);
        setNewReceipt({
            supplierId: '',
            invoiceNo: '',
            date: new Date().toISOString().split('T')[0],
            items: [{ productId: '', name: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }],
            notes: '',
            status: 'draft',
            paymentStatus: 'paid'
        });
    };

    const handleReceiptChange = (index: number, field: keyof PurchaseReceiptItem | 'sellPrice', value: any) => {
        const currentReceipt = editingReceipt || newReceipt;
        const items = [...(currentReceipt.items || [])];
        if (field === 'productId') {
            const product = inventory.find(p => p.id === value);
            if (product) {
                items[index] = { ...items[index], productId: product.id, name: product.name, purchasePrice: product.purchasePrice, sellPrice: product.sellPrice };
            }
        } else {
            items[index] = { ...items[index], [field]: value };
        }
        if (editingReceipt) setEditingReceipt({ ...editingReceipt, items });
        else setNewReceipt({ ...newReceipt, items });
    };

    const handleOpenEditReceipt = (receipt: PurchaseReceipt) => {
        setEditingReceipt(JSON.parse(JSON.stringify(receipt)));
        setIsReceiveStockOpen(true);
    };

    const handleDeleteReceipt = async (receiptId: string) => {
        const receipt = purchaseReceipts.find(r => r.id === receiptId);
        if (!receipt) return;
        const batch = writeBatch(db);
        batch.delete(doc(db, 'purchaseReceipts', receiptId));
        
        for (const item of receipt.items) {
            if (item.productId) {
                const invRef = doc(db, 'inventory', item.productId);
                const invDoc = await getDoc(invRef);
                if (invDoc.exists()) {
                    batch.update(invRef, { quantity: Math.max(0, invDoc.data().quantity - item.quantity) });
                }
            }
        }
        const q = query(collection(db, 'cashTransactions'), where("purchaseReceiptId", "==", receiptId));
        const cashDocs = await getDocs(q);
        cashDocs.forEach(d => batch.delete(d.ref));
        
        await batch.commit();
        toast({ variant: 'destructive', title: 'Deleted', description: 'Purchase record and stock reversed.' });
    };

    const handleUpdateSupplier = async () => {
        if (!isEditingSupplier) return;
        const { id, ...dataToSave } = isEditingSupplier;
        await setDoc(doc(db, 'suppliers', id), dataToSave);
        toast({ title: 'Success', description: 'Supplier updated successfully.' });
        setIsEditingSupplier(null);
    };

    const handleRemoveSupplier = async (supplierId: string) => {
        await deleteDoc(doc(db, 'suppliers', supplierId));
        toast({ variant: 'destructive', title: 'Supplier Removed', description: 'The supplier has been removed.' });
    };

    const StatCard = ({ title, value, icon: Icon, gradient, glower }: { title: string, value: number, icon: any, gradient: string, glower: string }) => (
        <Card className={cn("border-none shadow-xl relative overflow-hidden group h-full", gradient)}>
            <div className={cn("absolute -right-4 -top-4 h-24 w-24 rounded-full bg-white/10 blur-2xl", glower)}></div>
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 z-10">
                <CardTitle className="text-[10px] font-bold text-white/80 uppercase tracking-widest">{title}</CardTitle>
                <Icon className="h-5 w-5 text-white/60" />
            </CardHeader>
            <CardContent className="z-10">
                <div className="text-3xl font-bold text-white tracking-tighter">৳{value.toLocaleString()}</div>
            </CardContent>
        </Card>
    );

    const filteredSuppliers = useMemo(() => {
        if (!supplierSearch) return suppliers;
        const q = supplierSearch.toLowerCase();
        return suppliers.filter(s => s.name.toLowerCase().includes(q) || s.contactNumber?.includes(q));
    }, [suppliers, supplierSearch]);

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
                return <Textarea value={value as string || ''} onChange={(e) => setIsEditingSupplier({...isEditingSupplier!, [field]: e.target.value})} className="h-8 min-h-[40px] text-xs" />;
            }
            return <Input value={value as string || ''} onChange={(e) => setIsEditingSupplier({...isEditingSupplier!, [field as any]: e.target.value})} className="h-8 text-xs" />;
        }
        if (field === 'whatsappLink' && value) {
            return (
                <a href={value as string} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                    <Link2 className="h-4 w-4" />
                    <span className="sr-only sm:not-sr-only">Open</span>
                </a>
            );
        }
        if(field === 'sourceType') {
            return <span className="text-[10px] bg-muted text-muted-foreground px-2 py-0.5 rounded-full whitespace-nowrap">{value || 'N/A'}</span>
        }
        return <span className="text-xs">{value as string}</span>;
    }

    const chartConfig = {
        totalDue: { label: "Due", color: "#ef4444" },
        totalPaid: { label: "Paid", color: "#3b82f6" },
    };

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-8 bg-background/50">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-4xl font-extrabold tracking-tighter bg-gradient-to-r from-primary via-purple-500 to-blue-500 text-transparent bg-clip-text">Supplier Hub</h2>
                    <p className="text-muted-foreground mt-1 flex items-center gap-2">Logistics & Ledger Hub</p>
                </div>
                <Button variant="outline" className="shadow-lg hover:shadow-primary/20 transition-all border-primary/20" onClick={() => { setEditingReceipt(null); setIsReceiveStockOpen(true); }}>
                    <PlusCircle className="mr-2 h-4 w-4 text-primary" /> Receive Stock
                </Button>
            </div>
            
             <Tabs defaultValue="financials" className="space-y-8">
                <TabsList className="bg-muted/50 p-1 border border-border/50 w-full sm:w-auto overflow-x-auto flex flex-nowrap">
                    <TabsTrigger value="financials" className="flex-1 sm:flex-none">Financials</TabsTrigger>
                    <TabsTrigger value="receive-stock" className="flex-1 sm:flex-none">Stock History</TabsTrigger>
                    <TabsTrigger value="suppliers" className="flex-1 sm:flex-none">Directory</TabsTrigger>
                </TabsList>
                
                <TabsContent value="financials" className="space-y-8">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        <StatCard title="Outstanding Dues" value={financialSummaryTotals.totalOwed} icon={AlertCircle} gradient="bg-gradient-to-br from-rose-600 to-red-800" glower="bg-red-400" />
                        <StatCard title="Advance Credit" value={financialSummaryTotals.totalAdvance} icon={TrendingUp} gradient="bg-gradient-to-br from-emerald-600 to-green-800" glower="bg-green-400" />
                        <StatCard title="Total Purchase" value={financialSummaryTotals.totalPurchase} icon={Truck} gradient="bg-gradient-to-br from-blue-600 to-indigo-800" glower="bg-blue-400" />
                        <StatCard title="Total Settled" value={financialSummaryTotals.totalPaid} icon={HandCoins} gradient="bg-gradient-to-br from-purple-600 to-fuchsia-800" glower="bg-purple-400" />
                    </div>

                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl">
                        <CardHeader><CardTitle className="text-xl font-black uppercase tracking-tighter">Ledger Overview</CardTitle></CardHeader>
                        <CardContent className="h-[350px]">
                            <ChartContainer config={chartConfig}>
                                <RechartsBarChart data={supplierFinancials.slice(0, 15)}>
                                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                                    <YAxis tick={{ fontSize: 10 }} />
                                    <ChartTooltip 
                                        cursor={{ fill: 'hsl(var(--muted)/0.3)' }}
                                        content={({ active, payload }) => {
                                            if (active && payload && payload.length) {
                                                const data = payload[0].payload;
                                                const actualDue = data.balance < 0 ? Math.abs(data.balance) : 0;
                                                return (
                                                    <div className="bg-background/95 backdrop-blur-md border border-border p-3 rounded-xl shadow-2xl space-y-1.5 text-[11px] min-w-[160px]">
                                                        <p className="font-black uppercase tracking-widest text-primary mb-2 border-b pb-1 truncate">{data.name}</p>
                                                        <div className="space-y-1">
                                                            <p className="flex justify-between gap-4">
                                                                <span className="text-muted-foreground">Total Purchase:</span>
                                                                <span className="font-bold">৳{data.totalDue.toLocaleString()}</span>
                                                            </p>
                                                            <p className="flex justify-between gap-4">
                                                                <span className="text-muted-foreground">Total Paid:</span>
                                                                <span className="font-bold text-blue-500">৳{data.totalPaid.toLocaleString()}</span>
                                                            </p>
                                                            <p className="flex justify-between gap-4 pt-1 border-t border-dashed">
                                                                <span className="text-muted-foreground">Actual Due:</span>
                                                                <span className={cn("font-black", actualDue > 0 ? "text-destructive" : "text-emerald-600")}>৳{actualDue.toLocaleString()}</span>
                                                            </p>
                                                        </div>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        }}
                                    />
                                    <Bar dataKey="totalDue" name="Due" fill="#ef4444" radius={[4, 4, 0, 0]} />
                                    <Bar dataKey="totalPaid" name="Paid" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                </RechartsBarChart>
                            </ChartContainer>
                        </CardContent>
                    </Card>

                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl">
                        <CardHeader><CardTitle className="text-xl font-black uppercase tracking-tighter">Financial Directory</CardTitle></CardHeader>
                        <CardContent className="p-0 sm:p-6 overflow-x-auto">
                            <Table className="min-w-[600px]">
                                <TableHeader>
                                    <TableRow className="bg-muted/30">
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest">Supplier</TableHead>
                                        <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Total Purchase</TableHead>
                                        <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Settled</TableHead>
                                        <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Balance</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {supplierFinancials.map(s => (
                                        <TableRow key={s.id} className="hover:bg-muted/20">
                                            <TableCell className="font-bold py-4">
                                                <TooltipProvider>
                                                    <UITooltip>
                                                        <TooltipTrigger asChild>
                                                            <span className="cursor-help border-b border-dotted border-muted-foreground/50">{s.name}</span>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="bg-popover text-popover-foreground border shadow-xl p-3">
                                                            <div className="space-y-1.5 text-xs">
                                                                <p className="font-black uppercase tracking-widest opacity-50 text-[9px]">Protocol Details</p>
                                                                <p className="flex justify-between gap-8"><span>Invested:</span> <span className="font-bold">৳{s.totalDue.toLocaleString()}</span></p>
                                                                <p className="flex justify-between gap-8"><span>Settled:</span> <span className="font-bold">৳{s.totalPaid.toLocaleString()}</span></p>
                                                                <Separator className="my-1" />
                                                                <p className={cn("flex justify-between gap-8 font-black", s.balance < 0 ? "text-destructive" : "text-emerald-600")}>
                                                                    <span>{s.balance < 0 ? "Outstanding Due:" : "Advance Credit:"}</span> 
                                                                    <span>৳{Math.abs(s.balance).toLocaleString()}</span>
                                                                </p>
                                                            </div>
                                                        </TooltipContent>
                                                    </UITooltip>
                                                </TooltipProvider>
                                            </TableCell>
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
                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl">
                        <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div><CardTitle className="text-xl font-black uppercase tracking-tighter">Purchase Logs</CardTitle></div>
                            <div className="relative w-full sm:w-64"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search logs..." value={stockHistorySearch} onChange={e => setStockHistorySearch(e.target.value)} className="pl-8 h-9" /></div>
                        </CardHeader>
                        <CardContent className="p-0 sm:p-6 overflow-x-auto">
                            <Table className="min-w-[600px]">
                                <TableHeader>
                                    <TableRow className="bg-muted/30">
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest">Date</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest">Supplier</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest">Protocol ID</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest">Status</TableHead>
                                        <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Investment</TableHead>
                                        <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredPurchaseReceipts.map(r => (
                                        <TableRow key={r.id} className="hover:bg-muted/20">
                                            <TableCell className="text-[10px] sm:text-xs">{r.date}</TableCell>
                                            <TableCell className="font-bold text-xs sm:text-sm">{suppliers.find(s=>s.id === r.supplierId)?.name}</TableCell>
                                            <TableCell className="font-mono text-[9px] sm:text-[10px] text-primary">{r.receiptId}</TableCell>
                                            <TableCell><Badge className="bg-emerald-500/10 text-emerald-600 border-none text-[9px] px-1.5 py-0.5">CONFIRMED</Badge></TableCell>
                                            <TableCell className="text-right font-black text-xs sm:text-sm">৳{r.items.reduce((s,i)=>s+(i.purchasePrice*i.quantity),0).toLocaleString()}</TableCell>
                                            <TableCell className="text-right">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuPortal>
                                                        <DropdownMenuContent align="end" className="w-40">
                                                            <DropdownMenuItem onSelect={() => setReceiptToView(r)}><FileText className="mr-2 h-4 w-4" /> Voucher</DropdownMenuItem>
                                                            <DropdownMenuItem onSelect={() => handleOpenEditReceipt(r)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                                            <DropdownMenuSeparator />
                                                            <AlertDialog>
                                                                <AlertDialogTrigger asChild><DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={e => e.preventDefault()}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem></AlertDialogTrigger>
                                                                <AlertDialogContent>
                                                                    <AlertDialogHeader><AlertDialogTitle>Reverse Entry?</AlertDialogTitle><AlertDialogDescription>This will delete the record and deduct the stock from inventory. This action is irreversible.</AlertDialogDescription></AlertDialogHeader>
                                                                    <AlertDialogFooter><AlertDialogCancel>Abort</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteReceipt(r.id)} className="bg-destructive hover:bg-destructive/90">Confirm Delete</AlertDialogAction></AlertDialogFooter>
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
                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl">
                        <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div><CardTitle className="text-xl font-black uppercase tracking-tighter">Directory</CardTitle></div>
                            <div className="relative w-full sm:w-64"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search directory..." value={supplierSearch} onChange={e => setSupplierSearch(e.target.value)} className="pl-8 h-9" /></div>
                        </CardHeader>
                        <CardContent className="p-0 sm:p-6 overflow-x-auto">
                            <Table className="min-w-[800px]">
                                <TableHeader>
                                    <TableRow className="bg-muted/30">
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest">Name</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest">Contact</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest">Address</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest">Source</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest">Notes</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">WhatsApp</TableHead>
                                        <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredSuppliers.map(s => (
                                        <TableRow key={s.id}>
                                            <TableCell className="font-bold py-4">{renderSupplierCell(s, 'name')}</TableCell>
                                            <TableCell>{renderSupplierCell(s, 'contactNumber')}</TableCell>
                                            <TableCell className="max-w-[150px] truncate">{renderSupplierCell(s, 'address')}</TableCell>
                                            <TableCell>{renderSupplierCell(s, 'sourceType')}</TableCell>
                                            <TableCell className="max-w-[150px] truncate">{renderSupplierCell(s, 'notes')}</TableCell>
                                            <TableCell className="text-center">{renderSupplierCell(s, 'whatsappLink')}</TableCell>
                                            <TableCell className="text-right">
                                                {isEditingSupplier?.id === s.id ? (
                                                    <div className="flex items-center gap-1 justify-end">
                                                        <Button variant="ghost" size="icon" onClick={handleUpdateSupplier}><Save className="h-4 w-4 text-green-600" /></Button>
                                                        <Button variant="ghost" size="icon" onClick={() => setIsEditingSupplier(null)}><XCircle className="h-4 w-4 text-red-600" /></Button>
                                                    </div>
                                                ) : (
                                                    <AlertDialog>
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                            <DropdownMenuPortal>
                                                                <DropdownMenuContent align="end">
                                                                    <DropdownMenuItem onSelect={() => setIsEditingSupplier(s)}><Pencil className="mr-2 h-4 w-4" /> Edit Profile</DropdownMenuItem>
                                                                    <DropdownMenuSeparator />
                                                                    <AlertDialogTrigger asChild>
                                                                        <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={e => e.preventDefault()}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                                                                    </AlertDialogTrigger>
                                                                </DropdownMenuContent>
                                                            </DropdownMenuPortal>
                                                        </DropdownMenu>
                                                        <AlertDialogContent>
                                                            <AlertDialogHeader><AlertDialogTitle>Remove Supplier?</AlertDialogTitle><AlertDialogDescription>This will delete the supplier profile. This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
                                                            <AlertDialogFooter><AlertDialogCancel>Abort</AlertDialogCancel><AlertDialogAction onClick={() => handleRemoveSupplier(s.id)} className="bg-destructive hover:bg-destructive/90">Confirm Delete</AlertDialogAction></AlertDialogFooter>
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
                <DialogContent className="max-w-[95vw] sm:max-w-4xl p-0 overflow-hidden border-none shadow-2xl rounded-2xl sm:rounded-3xl">
                    <div className="bg-primary p-4 sm:p-6 text-white">
                        <DialogHeader>
                            <div className="flex items-center gap-3">
                                <div className="p-2 sm:p-3 bg-white/20 rounded-xl sm:rounded-2xl backdrop-blur-md">
                                    <PackagePlus className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                                </div>
                                <div>
                                    <DialogTitle className="text-lg sm:text-2xl font-black tracking-tighter uppercase">{editingReceipt ? 'Modify Intake' : 'Inventory Intake Protocol'}</DialogTitle>
                                    <DialogDescription className="text-white/70 text-xs sm:text-sm font-medium">Record and confirm stock entry from suppliers.</DialogDescription>
                                </div>
                            </div>
                        </DialogHeader>
                    </div>
                    
                    <ScrollArea className="max-h-[70vh] sm:max-h-[75vh]">
                        <div className="p-4 sm:p-8 space-y-8 sm:space-y-10">
                            <section className="space-y-4">
                                <div className="flex items-center gap-2 mb-2">
                                    <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 01</Badge>
                                    <h3 className="text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Vendor & Logistics</h3>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                                    <div className="space-y-2">
                                        <Label className="text-[10px] uppercase font-black opacity-60">Source Supplier</Label>
                                        {isAddingNewSupplier ? (
                                            <div className="space-y-3 p-3 sm:p-4 border-2 border-dashed border-primary/30 rounded-xl sm:rounded-2xl bg-primary/5">
                                                <div className="flex items-center justify-between mb-1 sm:mb-2">
                                                    <span className="text-[10px] font-black text-primary uppercase">New Supplier Entry</span>
                                                    <Button variant="ghost" size="sm" onClick={() => setIsAddingNewSupplier(false)} className="h-6 text-[10px] uppercase">Cancel</Button>
                                                </div>
                                                <Input placeholder="Supplier Name*" className="h-10 sm:h-11 bg-white" value={customNewSupplier.name} onChange={e => setCustomNewSupplier({...customNewSupplier, name: e.target.value})} />
                                                <Input placeholder="Contact Number" className="h-10 sm:h-11 bg-white" value={customNewSupplier.contactNumber} onChange={e => setCustomNewSupplier({...customNewSupplier, contactNumber: e.target.value})} />
                                            </div>
                                        ) : (
                                            <div className="flex gap-2">
                                                <Select 
                                                    onValueChange={(val) => editingReceipt ? setEditingReceipt({...editingReceipt, supplierId: val}) : setNewReceipt(prev => ({...prev, supplierId: val}))} 
                                                    value={editingReceipt?.supplierId || newReceipt.supplierId}
                                                >
                                                    <SelectTrigger className="h-10 sm:h-12 rounded-xl sm:rounded-2xl"><SelectValue placeholder="Choose Supplier" /></SelectTrigger>
                                                    <SelectContent>
                                                        {suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                                                    </SelectContent>
                                                </Select>
                                                <Button variant="outline" size="icon" className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl sm:rounded-2xl border-dashed" onClick={() => setIsAddingNewSupplier(true)}><UserPlus className="h-4 w-4 sm:h-5 sm:w-5 text-primary" /></Button>
                                            </div>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-3 sm:gap-4">
                                        <div className="space-y-2">
                                            <Label className="text-[10px] uppercase font-black opacity-60">Reference No</Label>
                                            <Input placeholder="#INV-000" className="h-10 sm:h-12 rounded-xl sm:rounded-2xl" value={editingReceipt?.invoiceNo || newReceipt.invoiceNo || ''} onChange={e => editingReceipt ? setEditingReceipt({...editingReceipt, invoiceNo: e.target.value}) : setNewReceipt(prev => ({...prev, invoiceNo: e.target.value}))} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-[10px] uppercase font-black opacity-60">Entry Date</Label>
                                            <div className="relative">
                                                <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 opacity-40" />
                                                <Input type="date" className="h-10 sm:h-12 pl-9 sm:pl-10 rounded-xl sm:rounded-2xl" value={editingReceipt?.date || newReceipt.date} onChange={e => editingReceipt ? setEditingReceipt({...editingReceipt, date: e.target.value}) : setNewReceipt(prev => ({...prev, date: e.target.value}))} />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            <Separator className="opacity-50" />

                            <section className="space-y-4">
                                <div className="flex items-center gap-2 mb-4">
                                    <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 02</Badge>
                                    <h3 className="text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Manifest Items</h3>
                                </div>

                                <div className="space-y-4 sm:space-y-6">
                                    {(editingReceipt?.items || newReceipt.items)?.map((item, index) => (
                                        <div key={index} className="group relative p-3 sm:p-5 rounded-2xl sm:rounded-3xl border-2 border-border/50 bg-muted/20 hover:border-primary/30 transition-all duration-300">
                                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                                                <div className="lg:col-span-5 space-y-2 sm:space-y-3">
                                                    <div className="flex items-center justify-between">
                                                        <Label className="text-[9px] uppercase font-black opacity-40">Identify Protocol</Label>
                                                        <div className="flex items-center space-x-2">
                                                            <Checkbox 
                                                                id={`custom-${index}`} 
                                                                checked={!!customProductFlags[index]} 
                                                                onCheckedChange={(c) => setCustomProductFlags(prev => ({ ...prev, [index]: !!c}))}
                                                                className="h-3.5 w-3.5 border-primary data-[state=checked]:bg-primary"
                                                            />
                                                            <label htmlFor={`custom-${index}`} className="text-[9px] sm:text-[10px] font-black uppercase tracking-tighter text-primary cursor-pointer">New Item</label>
                                                        </div>
                                                    </div>
                                                    {customProductFlags[index] ? (
                                                        <Input placeholder="Full Product Title*" className="h-10 sm:h-11 bg-white font-bold text-sm" value={item.name} onChange={e => handleReceiptChange(index, 'name', e.target.value)} />
                                                    ) : (
                                                        <ProductSearchCombobox inventory={inventory} value={item.name} onSelect={(p) => handleReceiptChange(index, 'productId', p.id)} />
                                                    )}
                                                </div>
                                                
                                                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                                                    <div className="space-y-1.5">
                                                        <Label className="text-[9px] uppercase font-black opacity-40">Quantity</Label>
                                                        <Input type="number" className="h-10 sm:h-11 bg-white font-bold text-center text-sm" value={item.quantity} onChange={e => handleReceiptChange(index, 'quantity', parseInt(e.target.value) || 0)} />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label className="text-[9px] uppercase font-black opacity-40">Purchase Price</Label>
                                                        <div className="relative">
                                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] sm:text-xs font-bold opacity-40">৳</span>
                                                            <Input type="number" className="h-10 sm:h-11 pl-7 bg-white font-bold text-sm" value={item.purchasePrice} onChange={e => handleReceiptChange(index, 'purchasePrice', parseFloat(e.target.value) || 0)} />
                                                        </div>
                                                    </div>
                                                    <div className="space-y-1.5 flex gap-2 items-end">
                                                        <div className="flex-1">
                                                            <Label className="text-[9px] uppercase font-black opacity-40">Target Sell</Label>
                                                            <div className="relative">
                                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] sm:text-xs font-bold opacity-40">৳</span>
                                                                <Input type="number" className="h-10 sm:h-11 pl-7 bg-white font-bold text-sm" value={item.sellPrice || ''} onChange={e => handleReceiptChange(index, 'sellPrice', parseFloat(e.target.value) || 0)} />
                                                            </div>
                                                        </div>
                                                        <Button size="icon" variant="ghost" className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl sm:rounded-2xl text-destructive hover:bg-destructive/10" onClick={() => handleRemoveReceiptItem(index)} disabled={((editingReceipt?.items || newReceipt.items)!.length || 0) <= 1}><MinusCircle className="h-4 w-4 sm:h-5 sm:w-5"/></Button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="pt-4">
                                    <Button variant="outline" size="sm" onClick={handleAddReceiptItem} className="w-full h-10 sm:h-12 rounded-xl sm:rounded-2xl text-[10px] sm:text-xs font-black uppercase tracking-widest border-primary/30 border-dashed hover:bg-primary/5 transition-colors"><PlusCircle className="mr-2 h-4 w-4 text-primary" /> Add More Product</Button>
                                </div>
                            </section>

                            <section className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 pt-4">
                                <div className="space-y-4">
                                    <div className="flex items-center gap-2">
                                        <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 03</Badge>
                                        <h3 className="text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Internal Notes</h3>
                                    </div>
                                    <Textarea 
                                        placeholder="Add context about this intake..." 
                                        className="min-h-[100px] sm:min-h-[120px] rounded-2xl sm:rounded-3xl bg-muted/30 border-none shadow-inner p-4 text-sm" 
                                        value={editingReceipt?.notes || newReceipt.notes || ''} 
                                        onChange={e => editingReceipt ? setEditingReceipt({...editingReceipt, notes: e.target.value}) : setNewReceipt(prev => ({...prev, notes: e.target.value}))} 
                                    />
                                </div>
                                <div className="p-5 sm:p-8 rounded-[2rem] sm:rounded-[2.5rem] bg-slate-900 text-white shadow-2xl relative overflow-hidden flex flex-col justify-between min-h-[180px]">
                                    <div className="absolute -right-4 -top-4 h-32 w-32 rounded-full bg-primary/20 blur-3xl"></div>
                                    <div className="z-10 w-full">
                                        <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.3em] text-white/40 mb-4 sm:mb-6">Financial Payload</p>
                                        <div className="space-y-3 sm:space-y-4">
                                            <div className="flex justify-between items-center text-xs opacity-60">
                                                <span>Unit Total:</span>
                                                <span className="font-bold">{(editingReceipt?.items || newReceipt.items)?.reduce((s,i)=>s+(Number(i.quantity) || 0), 0)} Items</span>
                                            </div>
                                            <div className="flex justify-between items-center text-xs opacity-60">
                                                <span>Status:</span>
                                                <Badge className="bg-white/10 text-white border-none text-[9px] px-2 py-0.5">PAID SETTLEMENT</Badge>
                                            </div>
                                            <Separator className="bg-white/10" />
                                            <div className="flex justify-between items-end pt-2 sm:pt-4">
                                                <div>
                                                    <p className="text-[9px] font-black text-primary uppercase">Grand Investment</p>
                                                    <p className="text-[8px] text-white/30 italic">Immediate Cash Outflow</p>
                                                </div>
                                                <p className="text-2xl sm:text-4xl font-black tracking-tighter">৳{(editingReceipt?.items || newReceipt.items)?.reduce((s,i)=>s+((Number(i.purchasePrice) || 0) * (Number(i.quantity) || 0)), 0).toLocaleString()}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </section>
                        </div>
                    </ScrollArea>
                    
                    <DialogFooter className="p-4 sm:p-6 bg-muted/30 border-t flex flex-row gap-3">
                        <Button variant="ghost" onClick={() => setIsReceiveStockOpen(false)} className="flex-1 rounded-xl sm:rounded-2xl uppercase text-[9px] sm:text-[10px] font-black tracking-widest h-10 sm:h-12">Cancel</Button>
                        <Button onClick={handleConfirmReceive} disabled={isSubmittingStock} className="flex-1 rounded-xl sm:rounded-2xl h-10 sm:h-12 shadow-xl shadow-primary/20 font-black uppercase tracking-widest">
                            {isSubmittingStock ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />}
                            {editingReceipt ? 'Update' : 'Confirm'}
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
