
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
import type { Order, Supplier, SupplierPayment, CashTransaction, Expense, PurchaseReceipt, InventoryItem, PurchaseReceiptItem } from '@/types';
import { PlusCircle, HandCoins, Truck, AlertCircle, Banknote, CreditCard, Smartphone, Link2, MoreHorizontal, Trash2, Edit, Save, XCircle, Globe, Pencil, Upload, Image as ImageIcon, FileUp, Sparkles, Loader2, MinusCircle, Search, FileText, TrendingUp, TrendingDown, Wallet, Zap, Layers } from 'lucide-react';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, ResponsiveContainer, CartesianGrid, Legend, Cell } from 'recharts';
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';


export default function SupplierPaymentsPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [payments, setPayments] = useState<SupplierPayment[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [purchaseReceipts, setPurchaseReceipts] = useState<PurchaseReceipt[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();
    const isMobile = useIsMobile();
    
    // State for supplier management
    const [isEditingSupplier, setIsEditingSupplier] = useState<Supplier | null>(null);
    const [newSupplier, setNewSupplier] = useState<Omit<Supplier, 'id'>>({ name: '', contactNumber: '', address: '', whatsappLink: '', notes: '', sourceType: 'Wholesale' });
    const [supplierSearch, setSupplierSearch] = useState('');

    // State for new payment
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

    // State for editing payments
    const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
    const [currentPaymentData, setCurrentPaymentData] = useState<Partial<SupplierPayment> | null>(null);


     // State for Receive Stock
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

        // 1. Initialize all suppliers
        suppliers.forEach(s => {
            financials[s.id] = { totalDue: 0, totalPaid: 0, balance: 0, name: s.name, sourceType: s.sourceType };
        });

        // 2. Accumulate all-time purchases from the 'orders' collection (Item-level attribution)
        const excludedStatuses = ['Cancelled', 'Returned', 'Failed', 'Cancelled (Pending Verification)'];
        
        orders.forEach(order => {
            if (!excludedStatuses.includes(order.deliveryStatus)) {
                (order.items || []).forEach(item => {
                    if (item.supplierName) {
                        const trimmedName = item.supplierName.trim().toLowerCase();
                        const supplier = suppliers.find(s => s.name.trim().toLowerCase() === trimmedName);
                        if (supplier && financials[supplier.id]) {
                            financials[supplier.id].totalDue += (item.purchasePrice || 0) * item.quantity;
                        }
                    }
                });
            }
        });

        // 3. Accumulate all-time purchases from 'purchaseReceipts'
        purchaseReceipts.forEach(receipt => {
            if (receipt.supplierId && financials[receipt.supplierId] && receipt.status === 'confirmed') {
                const receiptTotal = (receipt.items || []).reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
                financials[receipt.supplierId].totalDue += receiptTotal;
                
                // If the receipt was paid via cash/immediate payment, add to totalPaid
                if (receipt.paymentStatus === 'paid') {
                    financials[receipt.supplierId].totalPaid += receiptTotal;
                }
            }
        });

        // 4. Accumulate all manual payments from the 'payments' collection
        payments.forEach(payment => {
            if (financials[payment.supplierId]) {
                financials[payment.supplierId].totalPaid += payment.amount;
            }
        });
        
        // 5. Calculate final balance for all suppliers
        Object.keys(financials).forEach(id => {
            financials[id].balance = financials[id].totalPaid - financials[id].totalDue;
        });

        const allFinancials = Object.entries(financials).map(([id, data]) => ({ id, ...data }));
        
        if (!financialsSearch) return allFinancials;
        const queryStr = financialsSearch.toLowerCase();
        return allFinancials.filter(f => f.name.toLowerCase().includes(queryStr));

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

    const duesChartData = useMemo(() => {
        return supplierFinancials
            .sort((a, b) => b.totalDue - a.totalDue)
            .slice(0, 10);
    }, [supplierFinancials]);
    
     const filteredSuppliers = useMemo(() => {
        if (!supplierSearch) return suppliers;
        const queryStr = supplierSearch.toLowerCase();
        return suppliers.filter(s => 
            s.name.toLowerCase().includes(queryStr) || 
            s.contactNumber?.includes(queryStr)
        );
    }, [suppliers, supplierSearch]);

    const filteredPayments = useMemo(() => {
        let sortedPayments = [...payments];
        if (!paymentSearch) return sortedPayments;
        const queryStr = paymentSearch.toLowerCase();
        return sortedPayments.filter(p => 
            p.supplierName.toLowerCase().includes(queryStr) || 
            p.transactionId?.toLowerCase().includes(queryStr) ||
            p.notes?.toLowerCase().includes(queryStr)
        );
    }, [payments, paymentSearch]);

    const filteredPurchaseReceipts = useMemo(() => {
        let results = purchaseReceipts;

        if (searchedProduct) {
            results = results.filter(r => 
                r.items?.some(item => item.productId === searchedProduct.id)
            );
        }

        if (stockHistorySearch) {
            const queryStr = stockHistorySearch.toLowerCase();
            results = results.filter(r => 
                (suppliers.find(s => s.id === r.supplierId)?.name.toLowerCase().includes(queryStr)) ||
                (r.receiptId?.toLowerCase().includes(queryStr)) ||
                (r.date.includes(queryStr))
            );
        }
        return results;
    }, [purchaseReceipts, suppliers, stockHistorySearch, searchedProduct]);

    const handleAddSupplier = async () => {
        if (!newSupplier.name) {
            toast({ variant: 'destructive', title: 'Error', description: 'Supplier name is required.' });
            return;
        }
        await addDoc(collection(db, 'suppliers'), newSupplier);
        toast({ title: 'Success', description: 'Supplier added successfully.' });
        setNewSupplier({ name: '', contactNumber: '', address: '', whatsappLink: '', notes: '', sourceType: 'Wholesale' });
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

    const handleRecordPayment = async () => {
        if (!newPayment.supplierId || !newPayment.amount || isNaN(newPayment.amount) || newPayment.amount <= 0) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select a supplier and enter a valid amount.' });
            return;
        }

        const supplier = suppliers.find(s => s.id === newPayment.supplierId);
        if (!supplier) {
            toast({ variant: 'destructive', title: 'Error', description: 'Selected supplier not found.' });
            return;
        }

        let proofImageUrl = '';
        if (newPayment.proofImage) {
            try {
                const storage = getStorage();
                const storageRef = ref(storage, `payment_proofs/${Date.now()}-${newPayment.proofImage.name}`);
                const snapshot = await uploadBytes(storageRef, newPayment.proofImage);
                proofImageUrl = await getDownloadURL(snapshot.ref);
            } catch (error) {
                 console.error("Error uploading image: ", error);
                 toast({ variant: "destructive", title: "Image Upload Failed", description: "Could not upload payment proof. Please try again." });
                 return;
            }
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

        const cashTransactionData: Omit<CashTransaction, 'id'> = {
            date: paymentData.date.split('T')[0],
            amount: paymentData.amount,
            type: 'supplier_payment',
            memo: `Payment to ${supplier.name}`,
            supplierId: supplier.id,
            expenseId: paymentRef.id, 
        }
        const cashRef = doc(collection(db, 'cashTransactions'));
        batch.set(cashRef, cashTransactionData);

        await batch.commit();

        toast({ title: 'Success', description: `Payment of BDT ${newPayment.amount} to ${supplier.name} recorded.` });
        setNewPayment({ supplierId: '', amount: undefined, method: 'Cash', notes: '', transactionId: '', proofImage: null });
         if(proofImageInputRef.current) {
            proofImageInputRef.current.value = '';
        }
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
            items[index] = { ...items[index], [field]: value };
        }
        if(editingReceipt) {
            setEditingReceipt(prev => ({...prev!, items}));
        } else {
            setNewReceipt(prev => ({ ...prev, items }));
        }
    };
     const handleAddReceiptItem = () => {
         const receiptUpdater = editingReceipt ? setEditingReceipt : setNewReceipt;
         receiptUpdater(prev => ({ ...prev!, items: [...(prev!.items || []), { productId: '', name: '', sku: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }] }));
    };
    const handleRemoveReceiptItem = (index: number) => {
        const receiptUpdater = editingReceipt ? setEditingReceipt : setNewReceipt;
        receiptUpdater(prev => {
            const items = [...(prev!.items || [])];
            items.splice(index, 1);
            return { ...prev!, items };
        });
    };

    const handleConfirmReceive = async () => {
        let receiptData = editingReceipt || newReceipt;

        const isCustomSupplier = isAddingNewSupplier && customNewSupplier.name;
        if (!isCustomSupplier && !receiptData.supplierId) {
            toast({ variant: 'destructive', title: 'Validation Error', description: 'Please select a supplier or add a new one.' });
            return;
        }

        if (!receiptData.items?.every(item => item.name && item.quantity > 0)) {
            toast({ variant: 'destructive', title: 'Validation Error', description: 'Please ensure all items have a name and quantity.' });
            return;
        }

        setIsSubmittingStock(true);

        const batch = writeBatch(db);
        let totalCost = 0;
        let finalSupplierId = receiptData.supplierId || '';
        let finalSupplierName = suppliers.find(s => s.id === finalSupplierId)?.name || '';

        // Handle new supplier creation
        if (isCustomSupplier) {
            const newSupplierRef = doc(collection(db, 'suppliers'));
            const newSupplierData = {
                name: customNewSupplier.name,
                contactNumber: customNewSupplier.contactNumber,
                sourceType: 'B2B Credit/Debit' as const
            };
            batch.set(newSupplierRef, newSupplierData);
            finalSupplierId = newSupplierRef.id;
            finalSupplierName = newSupplierData.name;
        }

        receiptData.supplierId = finalSupplierId;
        
        const receiptRef = receiptData.id ? doc(db, 'purchaseReceipts', receiptData.id) : doc(collection(db, 'purchaseReceipts'));
        
        let finalReceiptId = receiptData.receiptId;
        if (!finalReceiptId) { 
             finalReceiptId = `#RCPT-${receiptRef.id.slice(-6).toUpperCase()}`;
        }
        
        if (editingReceipt && editingReceipt.id) {
            const originalReceipt = purchaseReceipts.find(r => r.id === editingReceipt.id);
            if(originalReceipt && originalReceipt.items) {
                originalReceipt.items.forEach(item => {
                    const inventoryItem = inventory.find(i => i.id === item.productId);
                    if (inventoryItem) {
                        const invRef = doc(db, 'inventory', item.productId);
                        const originalInventoryQty = inventoryItem.quantity - item.quantity;
                         batch.update(invRef, { quantity: originalInventoryQty });
                    }
                });
                const q = query(collection(db, "cashTransactions"), where("purchaseReceiptId", "==", editingReceipt.id));
                const existingCash = await getDocs(q);
                existingCash.forEach(d => batch.delete(d.ref));
            }
        }
        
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
            } else {
                const inventoryRef = doc(db, 'inventory', item.productId);
                const currentInvDoc = await getDoc(inventoryRef);
                
                if (currentInvDoc.exists()) {
                    const inventoryItem = currentInvDoc.data() as InventoryItem;
                    const originalQtyInReceipt = editingReceipt ? (purchaseReceipts.find(r=>r.id===editingReceipt.id)?.items?.find(i=>i.productId === item.productId)?.quantity || 0) : 0;
                    const baseQuantity = inventoryItem.quantity - originalQtyInReceipt;
                    const newQuantity = baseQuantity + item.quantity;
                    batch.update(inventoryRef, { quantity: newQuantity, purchasePrice: item.purchasePrice, sellPrice: item.sellPrice || inventoryItem.sellPrice });
                }
            }
        }
        
        // Only create cash transaction if it's marked as PAID
        if (receiptData.paymentStatus === 'paid') {
            const newCashTransactionData: Omit<CashTransaction, 'id'> = {
                date: receiptData.date!,
                amount: totalCost,
                type: 'supplier_payment',
                memo: `Stock purchase from ${finalSupplierName}. Receipt: ${finalReceiptId}`,
                supplierId: finalSupplierId,
                purchaseReceiptId: receiptRef.id,
            };
            batch.set(doc(collection(db, 'cashTransactions')), newCashTransactionData);
        }

        batch.set(receiptRef, { 
            ...receiptData, 
            receiptId: finalReceiptId, 
            status: 'confirmed', 
            createdBy: 'Admin', 
            createdAt: receiptData.createdAt || new Date().toISOString() 
        });
        

        await batch.commit();

        toast({ title: `Stock ${editingReceipt ? 'Updated' : 'Received'}`, description: `Inventory updated. ${receiptData.paymentStatus === 'paid' ? `BDT ${totalCost.toLocaleString()} deducted from cash balance.` : `BDT ${totalCost.toLocaleString()} added to supplier's due.`}` });
        
        setNewReceipt({ supplierId: '', invoiceNo: '', date: new Date().toISOString().split('T')[0], items: [{ productId: '', name: '', sku: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }], notes: '', status: 'draft', paymentStatus: 'paid' });
        setIsReceiveStockOpen(false);
        setEditingReceipt(null);
        setIsSubmittingStock(false);
        setCustomNewSupplier({ name: '', contactNumber: '' });
        setIsAddingNewSupplier(false);
        setCustomProductFlags({});
    };
    
    const handleOpenEditReceipt = (receipt: PurchaseReceipt) => {
        setEditingReceipt(JSON.parse(JSON.stringify(receipt)));
        setIsReceiveStockOpen(true);
    };

    const handleDeleteReceipt = async (receiptId: string) => {
        const receiptToDelete = purchaseReceipts.find(r => r.id === receiptId);
        if (!receiptToDelete) return;

        const batch = writeBatch(db);
        
        const receiptRef = doc(db, 'purchaseReceipts', receiptId);
        batch.delete(receiptRef);

        if (receiptToDelete.items) {
            receiptToDelete.items.forEach(item => {
                const inventoryItem = inventory.find(i => i.id === item.productId);
                if (inventoryItem) {
                    const newQuantity = inventoryItem.quantity - item.quantity;
                    const invRef = doc(db, 'inventory', item.productId);
                    batch.update(invRef, { quantity: newQuantity >= 0 ? newQuantity : 0 });
                }
            });
        }
        
        const cashQuery = query(collection(db, 'cashTransactions'), where("purchaseReceiptId", "==", receiptId));
        const cashDocs = await getDocs(cashQuery);
        cashDocs.forEach(doc => batch.delete(doc.ref));

        await batch.commit();
        toast({ variant: 'destructive', title: 'Purchase Deleted', description: 'The purchase record and associated transactions have been reversed.' });
    };

    const handleEditPayment = (payment: SupplierPayment) => {
        setEditingPaymentId(payment.id);
        setCurrentPaymentData({ ...payment });
    };

    const handleCancelEditPayment = () => {
        setEditingPaymentId(null);
        setCurrentPaymentData(null);
    };

    const handleUpdatePayment = async () => {
        if (!editingPaymentId || !currentPaymentData) return;
    
        const batch = writeBatch(db);
        const paymentRef = doc(db, 'supplierPayments', editingPaymentId);
        const { id, ...dataToUpdate } = currentPaymentData as SupplierPayment;
    
        batch.update(paymentRef, dataToUpdate);
    
        const cashQuery = query(collection(db, 'cashTransactions'), where("expenseId", "==", editingPaymentId));
        const cashDocs = await getDocs(cashQuery);
        if (!cashDocs.empty) {
            const cashDocRef = cashDocs.docs[0].ref;
            batch.update(cashDocRef, {
                amount: dataToUpdate.amount,
                memo: `Payment to ${dataToUpdate.supplierName}`,
                date: new Date(dataToUpdate.date).toISOString().split('T')[0],
            });
        }
    
        await batch.commit();
        toast({ title: 'Success', description: 'Payment updated successfully.' });
        handleCancelEditPayment();
    };

    const handleDeletePayment = async (paymentId: string) => {
        const batch = writeBatch(db);
        const paymentRef = doc(db, 'supplierPayments', paymentId);
        batch.delete(paymentRef);

        const cashQuery = query(collection(db, "cashTransactions"), where("expenseId", "==", paymentId));
        const cashDocs = await getDocs(cashQuery);
        cashDocs.forEach(doc => batch.delete(doc.ref));

        await batch.commit();
        toast({ variant: 'destructive', title: 'Payment Deleted', description: 'The payment record has been removed.' });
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
        if (field === 'whatsappLink' && value) {
            return (
                <a href={value as string} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                    <Link2 className="h-4 w-4" />
                    Open
                </a>
            );
        }
        if(field === 'sourceType') {
            return <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded-full">{value || 'N/A'}</span>
        }
        return value;
    }
    
    const getPaymentMethodIcon = (method: string) => {
        switch(method) {
            case 'Bank': return <CreditCard className="h-4 w-4" />;
            case 'Cash': return <Banknote className="h-4 w-4" />;
            case 'bKash':
            case 'Nagad':
            case 'Rocket':
            case 'Upay':
                 return <Smartphone className="h-4 w-4" />;
            default: return <HandCoins className="h-4 w-4" />;
        }
    }
    
    const renderReceiveStockForm = () => (
        <Dialog open={isReceiveStockOpen} onOpenChange={(open) => {
            if(!open) {
                setIsReceiveStockOpen(false);
                setEditingReceipt(null);
                setNewReceipt({ supplierId: '', invoiceNo: '', date: new Date().toISOString().split('T')[0], items: [{ productId: '', name: '', sku: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }], notes: '', status: 'draft', paymentStatus: 'paid' });
                setIsAddingNewSupplier(false);
                setCustomNewSupplier({ name: '', contactNumber: '' });
                setCustomProductFlags({});
            }
        }}>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>{editingReceipt ? 'Edit' : 'Receive'} New Stock</DialogTitle>
                    <DialogDescription>
                        Record new inventory received from a supplier.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4 max-h-[70vh] overflow-y-auto pr-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                         <div className="space-y-1.5 md:col-span-3">
                            <Label>Supplier</Label>
                            {isAddingNewSupplier ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2 border rounded-lg bg-muted/50">
                                    <Input placeholder="New Supplier Name*" value={customNewSupplier.name} onChange={e => setCustomNewSupplier({...customNewSupplier, name: e.target.value})} />
                                    <Input placeholder="Contact Number (Optional)" value={customNewSupplier.contactNumber} onChange={e => setCustomNewSupplier({...customNewSupplier, contactNumber: e.target.value})} />
                                    <Button size="sm" variant="outline" onClick={() => setIsAddingNewSupplier(false)}>Cancel</Button>
                                </div>
                            ) : (
                                <div className="flex gap-2">
                                <Select 
                                    onValueChange={(val) => editingReceipt ? setEditingReceipt({...editingReceipt, supplierId: val}) : setNewReceipt(prev => ({...prev, supplierId: val}))} 
                                    value={editingReceipt?.supplierId || newReceipt.supplierId}
                                >
                                    <SelectTrigger><SelectValue placeholder="Select Supplier..." /></SelectTrigger>
                                    <SelectContent>
                                        {suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <Button variant="outline" onClick={() => setIsAddingNewSupplier(true)}>Add New</Button>
                                </div>
                            )}
                        </div>
                         <div className="space-y-1.5">
                            <Label>Invoice No / Ref</Label>
                            <Input 
                                placeholder="e.g., #INV-12345" 
                                value={editingReceipt?.invoiceNo || newReceipt.invoiceNo || ''} 
                                onChange={e => editingReceipt ? setEditingReceipt({...editingReceipt, invoiceNo: e.target.value}) : setNewReceipt(prev => ({...prev, invoiceNo: e.target.value}))}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Date</Label>
                            <Input 
                                type="date" 
                                value={editingReceipt?.date || newReceipt.date} 
                                onChange={e => editingReceipt ? setEditingReceipt({...editingReceipt, date: e.target.value}) : setNewReceipt(prev => ({...prev, date: e.target.value}))}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Payment Status</Label>
                            <div className="flex items-center gap-2 pt-2">
                                <span className={cn("text-xs font-bold", (editingReceipt?.paymentStatus || newReceipt.paymentStatus) === 'paid' ? "text-primary" : "text-muted-foreground")}>Paid</span>
                                <Switch 
                                    checked={(editingReceipt?.paymentStatus || newReceipt.paymentStatus) === 'unpaid'}
                                    onCheckedChange={(checked) => {
                                        const status = checked ? 'unpaid' : 'paid';
                                        if(editingReceipt) setEditingReceipt({...editingReceipt, paymentStatus: status});
                                        else setNewReceipt(prev => ({...prev, paymentStatus: status}));
                                    }}
                                />
                                <span className={cn("text-xs font-bold", (editingReceipt?.paymentStatus || newReceipt.paymentStatus) === 'unpaid' ? "text-destructive" : "text-muted-foreground")}>Unpaid (Add to Due)</span>
                            </div>
                        </div>
                    </div>

                    <Separator className="my-4"/>

                    <div className="space-y-2">
                         <h4 className="font-medium">Line Items</h4>
                        <div className="w-full space-y-2">
                            {(editingReceipt?.items || newReceipt.items)?.map((item, index) => (
                                <div key={index} className="grid grid-cols-12 items-start gap-2 p-2 border rounded-md">
                                    <div className="col-span-12 sm:col-span-4">
                                        {customProductFlags[index] ? (
                                            <Input placeholder="Custom Product Name" value={item.name} onChange={e => handleReceiptChange(index, 'name', e.target.value)} className="h-9" />
                                        ) : (
                                            <ProductSearchCombobox inventory={inventory} value={item.name} onSelect={(product) => handleReceiptChange(index, 'productId', product.id)} />
                                        )}
                                        <div className="flex items-center space-x-2 mt-2">
                                            <Checkbox id={`custom-product-${index}`} checked={!!customProductFlags[index]} onCheckedChange={(checked) => setCustomProductFlags(prev => ({ ...prev, [index]: !!checked}))}/>
                                            <label htmlFor={`custom-product-${index}`} className="text-xs font-medium leading-none">New Product</label>
                                        </div>
                                    </div>
                                    <div className="col-span-12 sm:col-span-8 grid grid-cols-2 md:grid-cols-4 gap-2">
                                        {customProductFlags[index] && <Input placeholder="SKU" value={item.sku || ''} onChange={e => handleReceiptChange(index, 'sku', e.target.value)} className="h-9" />}
                                        <Input type="number" placeholder="Qty" value={item.quantity} onChange={e => handleReceiptChange(index, 'quantity', parseInt(e.target.value) || 0)} className="h-9" />
                                        <Input type="number" placeholder="Unit Price" value={item.purchasePrice} onChange={e => handleReceiptChange(index, 'purchasePrice', parseFloat(e.target.value) || 0)} className="h-9" />
                                        {customProductFlags[index] && <Input type="number" placeholder="Sell Price" value={item.sellPrice || ''} onChange={e => handleReceiptChange(index, 'sellPrice', parseFloat(e.target.value) || 0)} className="h-9" />}
                                        <div className="flex justify-end gap-1 col-start-2 md:col-start-auto">
                                            {index === ((editingReceipt?.items || newReceipt.items)!.length || 0) - 1 && <Button size="icon" variant="ghost" className="h-8 w-8" onClick={handleAddReceiptItem}><PlusCircle className="h-4 w-4"/></Button>}
                                            {((editingReceipt?.items || newReceipt.items)!.length || 0) > 1 && <Button size="icon" variant="destructive" className="h-8 w-8" onClick={() => handleRemoveReceiptItem(index)}><MinusCircle className="h-4 w-4"/></Button>}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    
                     <Separator className="my-4"/>

                    <div className="space-y-1.5">
                        <Label>Notes (Optional)</Label>
                        <Textarea 
                            placeholder="Any additional notes about this supply..." 
                            value={editingReceipt?.notes || newReceipt.notes || ''} 
                            onChange={e => editingReceipt ? setEditingReceipt({...editingReceipt, notes: e.target.value}) : setNewReceipt(prev => ({...prev, notes: e.target.value}))} 
                        />
                    </div>
                </div>
                 <DialogFooter>
                    <DialogClose asChild>
                        <Button type="button" variant="secondary">Cancel</Button>
                    </DialogClose>
                     <Button type="button" onClick={handleConfirmReceive} disabled={isSubmittingStock} className="w-full sm:w-auto">
                         {isSubmittingStock && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {editingReceipt ? 'Update' : 'Confirm & Receive'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

    const StatCard = ({ title, value, icon: Icon, gradient, glower }: { title: string, value: number, icon: any, gradient: string, glower: string }) => (
        <Card className={cn("border-none shadow-2xl relative overflow-hidden group transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_20px_40px_rgba(0,0,0,0.3)] h-full", gradient)}>
            <div className={cn("absolute -right-4 -top-4 h-24 w-24 rounded-full bg-white/10 blur-2xl group-hover:scale-150 transition-transform duration-700", glower)}></div>
            <div className="absolute inset-0 bg-grid-white/[0.05] [mask-image:linear-gradient(0deg,white,transparent)]"></div>
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 z-10">
                <CardTitle className="text-sm font-medium text-white/80 uppercase tracking-widest">{title}</CardTitle>
                <Icon className="h-5 w-5 text-white/60" />
            </CardHeader>
            <CardContent className="z-10">
                <div className="text-3xl font-bold text-white tracking-tighter">৳{value.toLocaleString()}</div>
                <div className="mt-2 flex items-center gap-1">
                    <Zap className="h-3 w-3 text-white/40" />
                    <span className="text-[10px] text-white/40 uppercase font-semibold">Live Data Sync</span>
                </div>
            </CardContent>
        </Card>
    );


    return (
        <div className="p-4 sm:p-8 pt-6 space-y-8 bg-background/50">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-4xl font-extrabold tracking-tighter bg-gradient-to-r from-primary via-purple-500 to-blue-500 text-transparent bg-clip-text">Supplier Hub</h2>
                    <p className="text-muted-foreground mt-1 flex items-center gap-2">
                        <Layers className="h-4 w-4" />
                        Integrated Inventory & Debt Management System
                    </p>
                </div>
                <div className="flex gap-2">
                     <Button variant="outline" className="bg-background/50 backdrop-blur-md border-primary/20 hover:border-primary/50" onClick={() => { setEditingReceipt(null); setIsReceiveStockOpen(true); }}>
                        <PlusCircle className="mr-2 h-4 w-4 text-primary" /> Receive Stock
                    </Button>
                </div>
            </div>
            
             <Tabs defaultValue="financials" className="space-y-8">
                <div className="w-full overflow-x-auto pb-2">
                    <TabsList className="inline-flex h-12 items-center justify-start rounded-xl bg-muted/50 p-1 backdrop-blur-md border border-border/50 min-w-max">
                        <TabsTrigger value="financials" className="rounded-lg px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg">Financials</TabsTrigger>
                        <TabsTrigger value="receive-stock" className="rounded-lg px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg">History</TabsTrigger>
                        <TabsTrigger value="payments" className="rounded-lg px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg">Payments</TabsTrigger>
                        <TabsTrigger value="suppliers" className="rounded-lg px-6 data-[state=active]:bg-background data-[state=active]:shadow-lg">Directory</TabsTrigger>
                    </TabsList>
                </div>
                
                <TabsContent value="financials" className="space-y-8 mt-0 animate-in fade-in-0 slide-in-from-bottom-4 duration-500">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        <StatCard title="Outstanding Dues" value={financialSummaryTotals.totalOwed} icon={AlertCircle} gradient="bg-gradient-to-br from-rose-600 to-red-800" glower="bg-red-400" />
                        <StatCard title="Advance Credit" value={financialSummaryTotals.totalAdvance} icon={TrendingUp} gradient="bg-gradient-to-br from-emerald-600 to-green-800" glower="bg-green-400" />
                        <StatCard title="Total Purchase" value={financialSummaryTotals.totalPurchase} icon={Truck} gradient="bg-gradient-to-br from-blue-600 to-indigo-800" glower="bg-blue-400" />
                        <StatCard title="Total Settled" value={financialSummaryTotals.totalPaid} icon={HandCoins} gradient="bg-gradient-to-br from-purple-600 to-fuchsia-800" glower="bg-purple-400" />
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        <Card className="lg:col-span-2 border-none bg-card/40 backdrop-blur-xl shadow-2xl">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                <Layers className="h-5 w-5 text-primary"/>
                                Purchase vs Payment Analytics
                                </CardTitle>
                                <CardDescription>Comparison of total purchase debt and settled payments for major suppliers.</CardDescription>
                            </CardHeader>
                            <CardContent className="h-[400px]">
                                <ChartContainer config={{
                                    totalDue: { label: "Purchase", color: "hsl(var(--destructive))", },
                                    totalPaid: { label: "Paid", color: "hsl(var(--primary))", },
                                    }} className="w-full h-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <RechartsBarChart data={duesChartData} margin={{ top: 20, right: 20, left: 0, bottom: isMobile ? 60 : 5 }}>
                                            <defs>
                                                <linearGradient id="barGradientPurchase" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="#ef4444" stopOpacity={1}/>
                                                    <stop offset="100%" stopColor="#991b1b" stopOpacity={0.8}/>
                                                </linearGradient>
                                                <linearGradient id="barGradientPaid" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={1}/>
                                                    <stop offset="100%" stopColor="#1e40af" stopOpacity={0.8}/>
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                                            <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} height={isMobile ? 70 : 30} interval={0} angle={isMobile ? -45 : 0} textAnchor={isMobile ? "end" : "middle"} />
                                            <YAxis tickFormatter={(value) => `৳${Number(value)/1000}k`} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} />
                                            <ChartTooltip
                                                cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                                                content={<ChartTooltipContent formatter={(value) => `৳${Number(value).toLocaleString()}`} />} 
                                            />
                                            <Legend wrapperStyle={{ paddingTop: '20px' }} />
                                            <Bar dataKey="totalDue" name="Total Credit (Purchase)" fill="url(#barGradientPurchase)" radius={[4, 4, 0, 0]} />
                                            <Bar dataKey="totalPaid" name="Total Debit (Settled)" fill="url(#barGradientPaid)" radius={[4, 4, 0, 0]} />
                                        </RechartsBarChart>
                                    </ResponsiveContainer>
                                    </ChartContainer>
                            </CardContent>
                        </Card>

                        <Card className="border-none bg-card/40 backdrop-blur-xl shadow-2xl">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5 text-primary"/> Record Settlement</CardTitle>
                                <CardDescription>Register a new payment to a supplier.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <Label>Supplier</Label>
                                        <Select onValueChange={(val) => setNewPayment({...newPayment, supplierId: val })} value={newPayment.supplierId}>
                                            <SelectTrigger className="bg-background/50 border-primary/10"><SelectValue placeholder="Choose Supplier" /></SelectTrigger>
                                            <SelectContent>
                                                {suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                        {newPayment.supplierId && (
                                            <div className="p-2 rounded-lg bg-primary/5 border border-primary/10 flex items-center justify-between">
                                                <span className="text-xs text-muted-foreground uppercase tracking-tighter font-bold">Status</span>
                                                <span className={cn("text-xs font-bold", (supplierFinancials.find(s=>s.id === newPayment.supplierId)?.balance || 0) < 0 ? "text-red-500" : "text-emerald-500")}>
                                                    ৳{Math.abs(supplierFinancials.find(s=>s.id === newPayment.supplierId)?.balance || 0).toLocaleString()}
                                                    {(supplierFinancials.find(s=>s.id === newPayment.supplierId)?.balance || 0) < 0 ? ' (Due)' : ' (Credit)'}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Amount (BDT)</Label>
                                        <Input type="number" placeholder="0.00" className="bg-background/50 border-primary/10" value={newPayment.amount || ''} onChange={e => setNewPayment({...newPayment, amount: parseFloat(e.target.value) || undefined })} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Method</Label>
                                        <Select value={newPayment.method} onValueChange={(val: any) => setNewPayment({...newPayment, method: val})}>
                                            <SelectTrigger className="bg-background/50 border-primary/10"><SelectValue/></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Cash">Cash</SelectItem>
                                                <SelectItem value="Bank">Bank</SelectItem>
                                                <SelectItem value="bKash">bKash</SelectItem>
                                                <SelectItem value="Nagad">Nagad</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <Button className="w-full shadow-lg shadow-primary/25" onClick={handleRecordPayment}>
                                        <HandCoins className="mr-2 h-4 w-4" /> Record Settlement
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <Card className="border-none bg-card/40 backdrop-blur-xl shadow-2xl">
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Market Liquidity Overview</CardTitle>
                                <CardDescription>Net balance summary across all supplier entities based on all-time activity.</CardDescription>
                            </div>
                            <div className="relative w-full max-w-xs">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Quick Search..."
                                    value={financialsSearch}
                                    onChange={(e) => setFinancialsSearch(e.target.value)}
                                    className="pl-9 bg-background/50 border-primary/10 rounded-full h-9"
                                />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="border-b-border/50 bg-muted/20">
                                            <TableHead className="uppercase text-[10px] font-bold tracking-widest">Supplier Entity</TableHead>
                                            <TableHead className="uppercase text-[10px] font-bold tracking-widest text-right">Total Credit (Purchase)</TableHead>
                                            <TableHead className="uppercase text-[10px] font-bold tracking-widest text-right">Total Debit (Settled)</TableHead>
                                            <TableHead className="uppercase text-[10px] font-bold tracking-widest text-right">Current Ledger Balance</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {supplierFinancials.sort((a,b) => a.balance - b.balance).map(s => (
                                            <TableRow key={s.id} className="group hover:bg-primary/5 transition-colors border-b-border/30">
                                                <TableCell className="py-4">
                                                    <div className="flex flex-col">
                                                        <span className="font-bold text-sm">{s.name}</span>
                                                        <span className="text-[10px] uppercase text-muted-foreground font-semibold">{s.sourceType || 'Direct Source'}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right font-medium">৳{s.totalDue.toLocaleString()}</TableCell>
                                                <TableCell className="text-right font-medium">৳{s.totalPaid.toLocaleString()}</TableCell>
                                                <TableCell className="text-right">
                                                    <span className={cn(
                                                        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold",
                                                        s.balance < 0 ? "bg-red-50/10 text-red-500 border border-red-500/20" : 
                                                        s.balance > 0 ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20" : 
                                                        "bg-muted text-muted-foreground"
                                                    )}>
                                                        {s.balance < 0 ? <TrendingDown className="h-3 w-3" /> : s.balance > 0 ? <TrendingUp className="h-3 w-3" /> : null}
                                                        {s.balance < 0 ? 'DUE ' : 'CREDIT '}৳{Math.abs(s.balance).toLocaleString()}
                                                    </span>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
                
                <TabsContent value="receive-stock" className="space-y-6 mt-0 animate-in fade-in-0 duration-500">
                    <Card className="border-none bg-card/40 backdrop-blur-xl shadow-2xl">
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Inventory Intake Journal</CardTitle>
                                <CardDescription>Comprehensive log of stock arrival and valuation.</CardDescription>
                            </div>
                        </CardHeader>
                         <CardContent>
                             <div className="mb-6 flex flex-col sm:flex-row gap-4">
                                <div className="relative w-full sm:max-w-xs">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Filter records..."
                                        value={stockHistorySearch}
                                        onChange={(e) => setStockHistorySearch(e.target.value)}
                                        className="pl-9 bg-background/50 border-primary/10 rounded-full h-10"
                                    />
                                </div>
                                <div className="w-full sm:max-w-xs">
                                     <ProductSearchCombobox 
                                        inventory={inventory}
                                        value={searchedProduct?.name || ''}
                                        onSelect={(product) => setSearchedProduct(product)}
                                     />
                                </div>
                                 {searchedProduct && (
                                    <Button variant="ghost" className="rounded-full" onClick={() => setSearchedProduct(null)}>
                                        <XCircle className="h-4 w-4 mr-2" /> Clear
                                    </Button>
                                )}
                            </div>
                            <div className="overflow-x-auto rounded-xl border border-border/50">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-muted/30">
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Event Date</TableHead>
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Source Entity</TableHead>
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Reference</TableHead>
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Status</TableHead>
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter text-right">Value</TableHead>
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredPurchaseReceipts.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground font-medium">
                                                    No stock records found matching your selection.
                                                </TableCell>
                                            </TableRow>
                                        ) : filteredPurchaseReceipts.map(receipt => {
                                            const matchingItem = searchedProduct ? receipt.items?.find(i => i.productId === searchedProduct.id) : null;
                                            const totalAmount = matchingItem 
                                                ? matchingItem.purchasePrice * matchingItem.quantity 
                                                : (receipt.items || []).reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
                                            
                                            const supplier = suppliers.find(s => s.id === receipt.supplierId);
                                            
                                            return (
                                            <TableRow key={receipt.id} className="hover:bg-muted/20">
                                                <TableCell className="py-4">{new Date(receipt.date).toLocaleDateString('en-CA')}</TableCell>
                                                <TableCell className="font-bold">{supplier?.name || 'N/A'}</TableCell>
                                                <TableCell className="font-mono text-[10px] text-primary">{receipt.receiptId}</TableCell>
                                                <TableCell>
                                                    <span className={cn(
                                                        "text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border",
                                                        receipt.paymentStatus === 'paid' ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" : "bg-rose-500/10 text-rose-500 border-rose-500/20"
                                                    )}>
                                                        {receipt.paymentStatus || 'paid'}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex flex-col items-end">
                                                        <span className="font-bold">৳{totalAmount.toLocaleString()}</span>
                                                        {matchingItem && (
                                                            <span className="text-[10px] text-primary font-bold uppercase">Qty: {matchingItem.quantity} @ ৳{matchingItem.purchasePrice}</span>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full">
                                                                <MoreHorizontal className="h-4 w-4" />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end" className="bg-card/80 backdrop-blur-md">
                                                            <DropdownMenuItem onClick={() => setReceiptToView(receipt)}>
                                                                <FileText className="mr-2 h-4 w-4" /> View Voucher
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => handleOpenEditReceipt(receipt)}>
                                                                <Edit className="mr-2 h-4 w-4" /> Modify Record
                                                            </DropdownMenuItem>
                                                            <Separator className="my-1" />
                                                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => handleDeleteReceipt(receipt.id)}>
                                                                <Trash2 className="mr-2 h-4 w-4" /> Purge Entry
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </TableCell>
                                            </TableRow>
                                            )
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="payments" className="space-y-6 mt-0 animate-in fade-in-0 duration-500">
                    <Card className="border-none bg-card/40 backdrop-blur-xl shadow-2xl">
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Settlement Audit Trail</CardTitle>
                                <CardDescription>Traceable history of all capital outflows to suppliers.</CardDescription>
                            </div>
                            <div className="relative w-full max-w-xs">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Track payment..."
                                    value={paymentSearch}
                                    onChange={(e) => setPaymentSearch(e.target.value)}
                                    className="pl-9 bg-background/50 border-primary/10 rounded-full h-9"
                                />
                            </div>
                        </CardHeader>
                         <CardContent>
                            <div className="overflow-x-auto rounded-xl border border-border/50">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-muted/30">
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Execution Date</TableHead>
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Payee</TableHead>
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Channel</TableHead>
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Audit ID</TableHead>
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter text-right">Settled Amount</TableHead>
                                            <TableHead className="font-bold text-[10px] uppercase tracking-tighter text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredPayments.map(p => {
                                            const isEditing = editingPaymentId === p.id;
                                            return (
                                            <TableRow key={p.id} className="hover:bg-muted/20">
                                                <TableCell>{isEditing ? <Input type="date" value={currentPaymentData?.date?.split('T')[0] || ''} onChange={e => setCurrentPaymentData({...currentPaymentData, date: e.target.value})} className="h-8"/> : new Date(p.date).toLocaleDateString('en-CA')}</TableCell>
                                                <TableCell className="font-bold">{p.supplierName}</TableCell>
                                                <TableCell>{isEditing ? (
                                                     <Select value={currentPaymentData?.method} onValueChange={(val: any) => setCurrentPaymentData({...currentPaymentData, method: val})}>
                                                        <SelectTrigger className="h-8"><SelectValue/></SelectTrigger>
                                                        <SelectContent><SelectItem value="Cash">Cash</SelectItem><SelectItem value="Bank">Bank</SelectItem></SelectContent>
                                                    </Select>
                                                ) : <div className="flex items-center gap-2 text-[10px] uppercase font-bold text-muted-foreground">{getPaymentMethodIcon(p.method)} {p.method}</div>}</TableCell>
                                                <TableCell className="font-mono text-[10px]">{isEditing ? <Input value={currentPaymentData?.transactionId || ''} onChange={e => setCurrentPaymentData({...currentPaymentData, transactionId: e.target.value})} className="h-8"/> : p.transactionId}</TableCell>
                                                <TableCell className="text-right font-black text-emerald-500">৳{p.amount.toLocaleString()}</TableCell>
                                                <TableCell className="text-right">
                                                    {isEditing ? (
                                                        <div className="flex items-center gap-1 justify-end">
                                                            <Button variant="ghost" size="icon" onClick={handleUpdatePayment}><Save className="h-4 w-4 text-green-600" /></Button>
                                                            <Button variant="ghost" size="icon" onClick={handleCancelEditPayment}><XCircle className="h-4 w-4 text-red-600" /></Button>
                                                        </div>
                                                    ) : (
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full"><MoreHorizontal className="h-4 w-4"/></Button></DropdownMenuTrigger>
                                                            <DropdownMenuContent className="bg-card/80 backdrop-blur-md">
                                                                <DropdownMenuItem onClick={() => handleEditPayment(p)}><Edit className="mr-2 h-4 w-4"/>Edit Detail</DropdownMenuItem>
                                                                <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => handleDeletePayment(p.id)}><Trash2 className="mr-2 h-4 w-4"/>Remove Record</DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        )})}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="suppliers" className="space-y-8 mt-0 animate-in fade-in-0 duration-500">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        <Card className="lg:col-span-2 border-none bg-card/40 backdrop-blur-xl shadow-2xl">
                            <CardHeader className="flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle>Partner Entities</CardTitle>
                                    <CardDescription>Verified supplier directory and contact database.</CardDescription>
                                </div>
                                <div className="relative w-full max-w-xs">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Search directory..."
                                        value={supplierSearch}
                                        onChange={(e) => setSupplierSearch(e.target.value)}
                                        className="pl-9 bg-background/50 border-primary/10 rounded-full h-9"
                                    />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="overflow-x-auto rounded-xl border border-border/50">
                                    <Table>
                                        <TableHeader>
                                            <TableRow className="bg-muted/30">
                                                <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Legal Name</TableHead>
                                                <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Communication</TableHead>
                                                <TableHead className="font-bold text-[10px] uppercase tracking-tighter">Classification</TableHead>
                                                <TableHead className="font-bold text-[10px] uppercase tracking-tighter text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredSuppliers.map((supplier) => (
                                                <TableRow key={supplier.id} className="hover:bg-muted/20">
                                                    <TableCell className="py-4 font-bold">{renderSupplierCell(supplier, 'name')}</TableCell>
                                                    <TableCell>{renderSupplierCell(supplier, 'contactNumber')}</TableCell>
                                                    <TableCell>{renderSupplierCell(supplier, 'sourceType')}</TableCell>
                                                    <TableCell className="text-right">
                                                        {isEditingSupplier?.id === supplier.id ? (
                                                            <div className="flex items-center gap-1 justify-end">
                                                                <Button variant="ghost" size="icon" onClick={handleUpdateSupplier}><Save className="h-4 w-4 text-green-600" /></Button>
                                                                <Button variant="ghost" size="icon" onClick={() => setIsEditingSupplier(null)}><XCircle className="h-4 w-4 text-red-600" /></Button>
                                                            </div>
                                                        ) : (
                                                            <DropdownMenu>
                                                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                                <DropdownMenuContent className="bg-card/80 backdrop-blur-md">
                                                                    <DropdownMenuItem onClick={() => setIsEditingSupplier(supplier)}><Edit className="mr-2 h-4 w-4" />Modify</DropdownMenuItem>
                                                                    <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => handleRemoveSupplier(supplier.id)}><Trash2 className="mr-2 h-4 w-4" />Purge</DropdownMenuItem>
                                                                </DropdownMenuContent>
                                                            </DropdownMenu>
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-none bg-card/40 backdrop-blur-xl shadow-2xl">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2"><PlusCircle className="h-5 w-5 text-primary"/> New Onboarding</CardTitle>
                                <CardDescription>Register a new supply partner.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-2">
                                    <Label>Legal Name</Label>
                                    <Input placeholder="Supplier Name" className="bg-background/50 border-primary/10" value={newSupplier.name} onChange={e => setNewSupplier({ ...newSupplier, name: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Contact Protocol</Label>
                                    <Input placeholder="Phone / Mobile" className="bg-background/50 border-primary/10" value={newSupplier.contactNumber} onChange={e => setNewSupplier({ ...newSupplier, contactNumber: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Source Model</Label>
                                    <Select value={newSupplier.sourceType} onValueChange={(val: any) => setNewSupplier({...newSupplier, sourceType: val})}>
                                        <SelectTrigger className="bg-background/50 border-primary/10"><SelectValue/></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Wholesale">Wholesale</SelectItem>
                                            <SelectItem value="B2B Credit/Debit">B2B Credit/Debit</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <Button className="w-full shadow-lg shadow-primary/25" onClick={handleAddSupplier}>
                                    <PlusCircle className="mr-2 h-4 w-4" /> Onboard Supplier
                                </Button>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>
            </Tabs>
            {renderReceiveStockForm()}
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
