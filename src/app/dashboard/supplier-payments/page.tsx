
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
import { PlusCircle, HandCoins, Truck, AlertCircle, TrendingUp, Loader2, MinusCircle, Search, FileText, CreditCard, Banknote, Smartphone, Edit, Trash2, MoreHorizontal, Link2 } from 'lucide-react';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, ResponsiveContainer, CartesianGrid, Tooltip } from 'recharts';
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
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
    const [financialsSearch, setFinancialsSearch] = useState('');
    const [stockHistorySearch, setStockHistorySearch] = useState('');
    const [searchedProduct, setSearchedProduct] = useState<InventoryItem | null>(null);

    const [isReceiveStockOpen, setIsReceiveStockOpen] = useState(false);
    const [editingReceipt, setEditingReceipt] = useState<Partial<PurchaseReceipt> | null>(null);
    const [newReceipt, setNewReceipt] = useState<Partial<PurchaseReceipt>>({
        supplierId: '',
        invoiceNo: '',
        date: new Date().toISOString().split('T')[0],
        items: [{ productId: '', name: '', sku: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }],
        notes: '',
        status: 'draft',
        paymentStatus: 'paid'
    });
    const [isSubmittingStock, setIsSubmittingStock] = useState(false);
    const [receiptToView, setReceiptToView] = useState<PurchaseReceipt | null>(null);
    const [isAddingNewSupplier, setIsAddingNewSupplier] = useState(false);
    const [customNewSupplier, setCustomNewSupplier] = useState({ name: '', contactNumber: '' });
    const [customProductFlags, setCustomProductFlags] = useState<{ [itemId: number]: boolean }>({});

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
                        const supplier = suppliers.find(s => s.name === item.supplierName);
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

        const allFinancials = Object.entries(financials).map(([id, data]) => ({ id, ...data }));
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

    const handleConfirmReceive = async () => {
        let receiptData = editingReceipt || newReceipt;
        if (!isAddingNewSupplier && !receiptData.supplierId) {
            toast({ variant: 'destructive', title: 'Error', description: 'Select a supplier.' });
            return;
        }
        setIsSubmittingStock(true);
        const batch = writeBatch(db);
        let totalCost = 0;
        let finalSupplierId = receiptData.supplierId || '';
        let finalSupplierName = suppliers.find(s => s.id === finalSupplierId)?.name || '';

        if (isAddingNewSupplier) {
            const newSupplierRef = doc(collection(db, 'suppliers'));
            const newSupplierData = { name: customNewSupplier.name, contactNumber: customNewSupplier.contactNumber, sourceType: 'Wholesale' as const };
            batch.set(newSupplierRef, newSupplierData);
            finalSupplierId = newSupplierRef.id;
            finalSupplierName = newSupplierData.name;
        }

        const receiptRef = receiptData.id ? doc(db, 'purchaseReceipts', receiptData.id) : doc(collection(db, 'purchaseReceipts'));
        const finalReceiptId = receiptData.receiptId || `#RCPT-${receiptRef.id.slice(-6).toUpperCase()}`;
        
        for (const item of (receiptData.items || [])) {
            totalCost += (item.purchasePrice || 0) * (item.quantity || 0);
            const inventoryRef = doc(db, 'inventory', item.productId);
            const currentInvDoc = await getDoc(inventoryRef);
            if (currentInvDoc.exists()) {
                const inventoryItem = currentInvDoc.data() as InventoryItem;
                batch.update(inventoryRef, { quantity: inventoryItem.quantity + item.quantity });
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
        batch.set(receiptRef, { ...receiptData, receiptId: finalReceiptId, status: 'confirmed', paymentStatus: 'paid', createdAt: new Date().toISOString(), createdBy: 'Admin' });
        
        await batch.commit();
        toast({ title: `Stock Received`, description: `BDT ${totalCost.toLocaleString()} deducted.` });
        setIsReceiveStockOpen(false);
        setIsSubmittingStock(false);
    };

    const handleRecordPayment = async () => {
        if (!newPayment.supplierId || !newPayment.amount) return;
        const supplier = suppliers.find(s => s.id === newPayment.supplierId);
        if (!supplier) return;

        const batch = writeBatch(db);
        const paymentRef = doc(collection(db, 'supplierPayments'));
        const paymentData: Omit<SupplierPayment, 'id'> = {
            supplierId: supplier.id,
            supplierName: supplier.name,
            date: new Date().toISOString(),
            amount: newPayment.amount,
            method: newPayment.method || 'Cash',
            notes: newPayment.notes || '',
        };
        batch.set(paymentRef, paymentData);

        const cashTransactionData: Omit<CashTransaction, 'id'> = {
            date: paymentData.date.split('T')[0],
            amount: paymentData.amount,
            type: 'supplier_payment',
            memo: `Settlement to ${supplier.name}`,
            supplierId: supplier.id,
            expenseId: paymentRef.id,
        }
        batch.set(doc(collection(db, 'cashTransactions')), cashTransactionData);
        await batch.commit();
        toast({ title: 'Payment Recorded' });
        setNewPayment({ supplierId: '', amount: undefined, method: 'Cash' });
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

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-8 bg-background/50">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-4xl font-extrabold tracking-tighter bg-gradient-to-r from-primary via-purple-500 to-blue-500 text-transparent bg-clip-text">Supplier Hub</h2>
                    <p className="text-muted-foreground mt-1 flex items-center gap-2">Logistics & Ledger Hub</p>
                </div>
                <Button variant="outline" onClick={() => setIsReceiveStockOpen(true)}><PlusCircle className="mr-2 h-4 w-4" /> Receive Stock</Button>
            </div>
            
             <Tabs defaultValue="financials" className="space-y-8">
                <TabsList className="bg-muted/50 p-1 border border-border/50">
                    <TabsTrigger value="financials">Financials</TabsTrigger>
                    <TabsTrigger value="receive-stock">Stock History</TabsTrigger>
                    <TabsTrigger value="payments">Payments</TabsTrigger>
                    <TabsTrigger value="suppliers">Directory</TabsTrigger>
                </TabsList>
                
                <TabsContent value="financials" className="space-y-8">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        <StatCard title="Outstanding Dues" value={financialSummaryTotals.totalOwed} icon={AlertCircle} gradient="bg-gradient-to-br from-rose-600 to-red-800" glower="bg-red-400" />
                        <StatCard title="Advance Credit" value={financialSummaryTotals.totalAdvance} icon={TrendingUp} gradient="bg-gradient-to-br from-emerald-600 to-green-800" glower="bg-green-400" />
                        <StatCard title="Total Purchase" value={financialSummaryTotals.totalPurchase} icon={Truck} gradient="bg-gradient-to-br from-blue-600 to-indigo-800" glower="bg-blue-400" />
                        <StatCard title="Total Settled" value={financialSummaryTotals.totalPaid} icon={HandCoins} gradient="bg-gradient-to-br from-purple-600 to-fuchsia-800" glower="bg-purple-400" />
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        <Card className="lg:col-span-2">
                            <CardHeader><CardTitle>Ledger Overview</CardTitle></CardHeader>
                            <CardContent className="h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <RechartsBarChart data={supplierFinancials.slice(0, 10)}>
                                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                                        <YAxis tick={{ fontSize: 10 }} />
                                        <Tooltip />
                                        <Bar dataKey="totalDue" name="Due" fill="#ef4444" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="totalPaid" name="Paid" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                    </RechartsBarChart>
                                </ResponsiveContainer>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader><CardTitle>Record Payment</CardTitle></CardHeader>
                            <CardContent className="space-y-4">
                                <Select onValueChange={(val) => setNewPayment({...newPayment, supplierId: val })} value={newPayment.supplierId}>
                                    <SelectTrigger><SelectValue placeholder="Choose Supplier" /></SelectTrigger>
                                    <SelectContent>{suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                                </Select>
                                <Input type="number" placeholder="Amount (BDT)" value={newPayment.amount || ''} onChange={e => setNewPayment({...newPayment, amount: parseFloat(e.target.value) || undefined })} />
                                <Button className="w-full" onClick={handleRecordPayment}>Execute Settlement</Button>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="receive-stock">
                    <Card>
                        <CardHeader><CardTitle>Purchase History</CardTitle></CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Supplier</TableHead>
                                        <TableHead>Ref</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">Value</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {purchaseReceipts.map(r => (
                                        <TableRow key={r.id}>
                                            <TableCell>{r.date}</TableCell>
                                            <TableCell>{suppliers.find(s=>s.id === r.supplierId)?.name}</TableCell>
                                            <TableCell className="font-mono text-xs text-primary">{r.receiptId}</TableCell>
                                            <TableCell><Badge className="bg-emerald-500/10 text-emerald-600">PAID</Badge></TableCell>
                                            <TableCell className="text-right font-bold">৳{r.items.reduce((s,i)=>s+(i.purchasePrice*i.quantity),0).toLocaleString()}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            <Dialog open={isReceiveStockOpen} onOpenChange={setIsReceiveStockOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Inventory Intake</DialogTitle>
                        <DialogDescription>Receiving stock records immediate cash outflow.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <Select onValueChange={(val) => setNewReceipt(prev=>({...prev, supplierId: val}))} value={newReceipt.supplierId}>
                            <SelectTrigger><SelectValue placeholder="Select Supplier" /></SelectTrigger>
                            <SelectContent>{suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                        </Select>
                        <Separator />
                        {newReceipt.items?.map((item, idx) => (
                            <div key={idx} className="flex gap-2 items-center">
                                <ProductSearchCombobox inventory={inventory} value={item.name} onSelect={(p) => {
                                    const items = [...newReceipt.items!];
                                    items[idx] = { ...items[idx], productId: p.id, name: p.name, purchasePrice: p.purchasePrice };
                                    setNewReceipt({...newReceipt, items});
                                }} />
                                <Input type="number" placeholder="Qty" className="w-20" onChange={(e) => {
                                    const items = [...newReceipt.items!];
                                    items[idx].quantity = parseInt(e.target.value) || 0;
                                    setNewReceipt({...newReceipt, items});
                                }} />
                                <Input type="number" placeholder="Buy" className="w-24" onChange={(e) => {
                                    const items = [...newReceipt.items!];
                                    items[idx].purchasePrice = parseFloat(e.target.value) || 0;
                                    setNewReceipt({...newReceipt, items});
                                }} />
                            </div>
                        ))}
                        <Button variant="outline" size="sm" onClick={() => setNewReceipt({...newReceipt, items: [...newReceipt.items!, {productId:'', name:'', quantity:1, purchasePrice:0}]})}>Add Line</Button>
                    </div>
                    <DialogFooter>
                        <Button onClick={handleConfirmReceive} disabled={isSubmittingStock}>Confirm & Receive</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
