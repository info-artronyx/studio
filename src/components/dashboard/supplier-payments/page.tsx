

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
import { PlusCircle, HandCoins, Truck, AlertCircle, Banknote, CreditCard, Smartphone, Link2, MoreHorizontal, Trash2, Edit, Save, XCircle, Globe, Pencil, Upload, Image as ImageIcon, FileUp, Sparkles, Loader2, MinusCircle, Search, FileText } from 'lucide-react';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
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
        items: [{ productId: '', name: '', sku: '', quantity: 1, purchasePrice: 0 }],
        notes: '',
        status: 'draft',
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

        // 1. Initialize all suppliers from the suppliers list
        suppliers.forEach(s => {
            financials[s.id] = { totalDue: 0, totalPaid: 0, balance: 0, name: s.name, sourceType: s.sourceType };
        });

        // 2. Accumulate dues from the 'orders' collection for delivered items
        orders.forEach(order => {
            if (order.supplierName && (order.deliveryStatus === 'Delivered' || order.deliveryStatus === 'Walk-in Customer')) {
                const supplier = suppliers.find(s => s.name === order.supplierName);
                if (supplier && financials[supplier.id]) {
                    financials[supplier.id].totalDue += order.purchasePrice || 0;
                }
            }
        });

        // 3. Accumulate dues from the 'purchaseReceipts' collection
        purchaseReceipts.forEach(receipt => {
            if (receipt.supplierId && financials[receipt.supplierId] && receipt.status === 'confirmed') {
                const receiptTotal = receipt.items.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
                financials[receipt.supplierId].totalDue += receiptTotal;
            }
        });

        // 4. Accumulate all manual payments from the 'payments' collection
        payments.forEach(payment => {
            if (financials[payment.supplierId]) {
                financials[payment.supplierId].totalPaid += payment.amount;
            }
        });
        
        // 5. Accumulate payments from B2B credit/debit purchase receipts
        purchaseReceipts.forEach(receipt => {
            const supplier = suppliers.find(s => s.id === receipt.supplierId);
            if (supplier && supplier.sourceType === 'B2B Credit/Debit' && financials[receipt.supplierId] && receipt.status === 'confirmed') {
                 const receiptTotal = receipt.items.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
                financials[receipt.supplierId].totalPaid += receiptTotal;
            }
        });


        // 6. Calculate final balance for all suppliers
        Object.keys(financials).forEach(id => {
            financials[id].balance = financials[id].totalPaid - financials[id].totalDue;
        });

        const allFinancials = Object.entries(financials).map(([id, data]) => ({ id, ...data }));
        
        if (!financialsSearch) return allFinancials;
        const query = financialsSearch.toLowerCase();
        return allFinancials.filter(f => f.name.toLowerCase().includes(query));

    }, [suppliers, orders, payments, purchaseReceipts, financialsSearch]);
    
    const duesChartData = useMemo(() => {
        return supplierFinancials
            .filter(s => s.balance < 0)
            .map(s => ({...s, balance: Math.abs(s.balance)}))
            .sort((a, b) => b.balance - a.balance)
            .slice(0, 10);
    }, [supplierFinancials]);
    
     const filteredSuppliers = useMemo(() => {
        if (!supplierSearch) return suppliers;
        const query = supplierSearch.toLowerCase();
        return suppliers.filter(s => 
            s.name.toLowerCase().includes(query) || 
            s.contactNumber?.includes(query)
        );
    }, [suppliers, supplierSearch]);

    const filteredPayments = useMemo(() => {
        let sortedPayments = [...payments];
        if (!paymentSearch) return sortedPayments;
        const query = paymentSearch.toLowerCase();
        return sortedPayments.filter(p => 
            p.supplierName.toLowerCase().includes(query) || 
            p.transactionId?.toLowerCase().includes(query) ||
            p.notes?.toLowerCase().includes(query)
        );
    }, [payments, paymentSearch]);

    const filteredPurchaseReceipts = useMemo(() => {
        let results = purchaseReceipts;
        if (stockHistorySearch) {
            const query = stockHistorySearch.toLowerCase();
            results = results.filter(r => 
                (suppliers.find(s => s.id === r.supplierId)?.name.toLowerCase().includes(query)) ||
                (r.receiptId?.toLowerCase().includes(query)) ||
                (r.date.includes(query))
            );
        }
        return results;
    }, [purchaseReceipts, suppliers, stockHistorySearch]);

    const productPurchaseHistory = useMemo(() => {
        if (!searchedProduct) return [];
        const history: (PurchaseReceiptItem & { receiptId: string, date: string, supplierName: string })[] = [];

        purchaseReceipts.forEach(receipt => {
            receipt.items.forEach(item => {
                if (item.productId === searchedProduct.id) {
                    history.push({
                        ...item,
                        receiptId: receipt.receiptId,
                        date: receipt.date,
                        supplierName: suppliers.find(s => s.id === receipt.supplierId)?.name || 'Unknown'
                    });
                }
            });
        });
        return history.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [searchedProduct, purchaseReceipts, suppliers]);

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
            expenseId: paymentRef.id, // Link to payment document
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
            if(originalReceipt) {
                for (const item of originalReceipt.items) {
                    const inventoryItem = inventory.find(i => i.id === item.productId);
                    if (inventoryItem) {
                        const invRef = doc(db, 'inventory', item.productId);
                        const originalInventoryQty = inventoryItem.quantity - item.quantity;
                         batch.update(invRef, { quantity: originalInventoryQty });
                    }
                }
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
                    const originalQtyInReceipt = editingReceipt ? (purchaseReceipts.find(r=>r.id===editingReceipt.id)?.items.find(i=>i.productId === item.productId)?.quantity || 0) : 0;
                    const baseQuantity = inventoryItem.quantity - originalQtyInReceipt;
                    const newQuantity = baseQuantity + item.quantity;
                    batch.update(inventoryRef, { quantity: newQuantity, purchasePrice: item.purchasePrice, sellPrice: item.sellPrice || inventoryItem.sellPrice });
                }
            }
        }
        
        const newCashTransactionData: Omit<CashTransaction, 'id'> = {
            date: receiptData.date!,
            amount: totalCost,
            type: 'supplier_payment',
            memo: `Stock purchase from ${finalSupplierName}. Receipt: ${finalReceiptId}`,
            supplierId: finalSupplierId,
            purchaseReceiptId: receiptRef.id,
        };

        batch.set(doc(collection(db, 'cashTransactions')), newCashTransactionData);

        batch.set(receiptRef, { ...receiptData, receiptId: finalReceiptId, status: 'confirmed', createdBy: 'Admin', createdAt: receiptData.createdAt || new Date().toISOString() });
        

        await batch.commit();

        toast({ title: `Stock ${editingReceipt ? 'Updated' : 'Received'}`, description: `Inventory updated. BDT ${totalCost.toLocaleString()} deducted from cash balance.` });
        
        // Reset state
        setNewReceipt({ supplierId: '', invoiceNo: '', date: new Date().toISOString().split('T')[0], items: [{ productId: '', name: '', sku: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }], notes: '', status: 'draft' });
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

        for (const item of receiptToDelete.items) {
            const inventoryItem = inventory.find(i => i.id === item.productId);
            if (inventoryItem) {
                const newQuantity = inventoryItem.quantity - item.quantity;
                const invRef = doc(db, 'inventory', item.productId);
                batch.update(invRef, { quantity: newQuantity >= 0 ? newQuantity : 0 });
            }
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
    
        // Update corresponding cash transaction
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

        // Delete the payment document
        const paymentRef = doc(db, 'supplierPayments', paymentId);
        batch.delete(paymentRef);

        // Delete the associated cash transaction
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
                setNewReceipt({ supplierId: '', invoiceNo: '', date: new Date().toISOString().split('T')[0], items: [{ productId: '', name: '', sku: '', quantity: 1, purchasePrice: 0, sellPrice: 0 }], notes: '', status: 'draft' });
                setIsAddingNewSupplier(false);
                setCustomNewSupplier({ name: '', contactNumber: '' });
                setCustomProductFlags({});
            }
        }}>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>{editingReceipt ? 'Edit' : 'Receive'} New Stock</DialogTitle>
                    <DialogDescription>
                        Record new inventory received from a supplier. The total purchase cost will be {editingReceipt ? 'adjusted in' : 'deducted from'} your cash balance upon confirmation.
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


    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <h2 className="text-3xl font-bold tracking-tight">Supplier Hub</h2>
            
             <Tabs defaultValue="financials" className="space-y-4">
                <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 h-auto">
                    <TabsTrigger value="financials">Financials</TabsTrigger>
                    <TabsTrigger value="receive-stock">Stock History</TabsTrigger>
                    <TabsTrigger value="payments">Payments</TabsTrigger>
                    <TabsTrigger value="suppliers">Manage Suppliers</TabsTrigger>
                </TabsList>
                
                <TabsContent value="financials" className="space-y-6 mt-0">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                            <AlertCircle className="h-5 w-5 text-destructive"/>
                            Top Supplier Dues
                            </CardTitle>
                            <CardDescription>Total outstanding balance for top suppliers.</CardDescription>
                        </CardHeader>
                        <CardContent className="relative h-96 overflow-auto">
                            <ChartContainer config={{
                                balance: { label: "Balance", color: "hsl(var(--destructive))", },
                                }} className="w-full h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <RechartsBarChart accessibilityLayer data={duesChartData} margin={{ top: 5, right: 20, left: -10, bottom: isMobile ? 60 : 5 }}>
                                        <CartesianGrid vertical={false} />
                                        <XAxis dataKey="name" tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} angle={isMobile ? -45 : 0} textAnchor={isMobile ? "end" : "middle"} height={isMobile ? 70 : 30}/>
                                        <YAxis tickFormatter={(value) => `BDT ${Number(value)/1000}k`} tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} />
                                        <ChartTooltip
                                            cursor={{ fill: 'hsl(var(--muted))' }}
                                            content={<ChartTooltipContent hideLabel formatter={(value, name, props) => [`BDT ${Number(value).toLocaleString()}`, props.payload.name]} />} 
                                        />
                                        <Bar dataKey="balance" name="Balance Owed" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} />
                                    </RechartsBarChart>
                                </ResponsiveContainer>
                                </ChartContainer>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Supplier Financials Overview</CardTitle>
                            <CardDescription>Summary of total dues, payments, and outstanding balances for each supplier.</CardDescription>
                        </CardHeader>
                        <CardContent className="relative max-h-96 overflow-auto">
                            <div className="mb-4">
                                <div className="relative w-full sm:max-w-xs">
                                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Search by supplier name..."
                                        value={financialsSearch}
                                        onChange={(e) => setFinancialsSearch(e.target.value)}
                                        className="pl-8"
                                    />
                                </div>
                            </div>
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Supplier</TableHead>
                                            <TableHead>Source Type</TableHead>
                                            <TableHead className="text-right">Total Purchase (Due)</TableHead>
                                            <TableHead className="text-right">Total Paid</TableHead>
                                            <TableHead className="text-right font-bold">Balance</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {supplierFinancials.sort((a,b) => a.balance - b.balance).map(s => (
                                            <TableRow key={s.id} className={s.balance < 0 ? "bg-red-50/50 hover:bg-red-50/80 dark:bg-red-900/20 dark:hover:bg-red-900/30" : s.balance > 0 ? "bg-green-50/50 hover:bg-green-50/80 dark:bg-green-900/20 dark:hover:bg-green-900/30" : ""}>
                                                <TableCell className="font-medium">
                                                    <TooltipProvider>
                                                        <Tooltip>
                                                            <TooltipTrigger asChild>
                                                                <span>{s.name}</span>
                                                            </TooltipTrigger>
                                                            <TooltipContent>
                                                                <p>{s.sourceType || 'N/A'}</p>
                                                            </TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>
                                                </TableCell>
                                                <TableCell><span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded-full">{s.sourceType || 'N/A'}</span></TableCell>
                                                <TableCell className="text-right">BDT {s.totalDue.toLocaleString()}</TableCell>
                                                <TableCell className="text-right">BDT {s.totalPaid.toLocaleString()}</TableCell>
                                                <TableCell className="text-right font-bold">{s.balance < 0 ? 'Owed: ' : 'Credit: '}BDT {Math.abs(s.balance).toLocaleString()}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
                
                <TabsContent value="receive-stock" className="space-y-6 mt-0">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Stock Purchase History</CardTitle>
                                <CardDescription>History of all received stock from suppliers.</CardDescription>
                            </div>
                            <Button onClick={() => { setEditingReceipt(null); setIsReceiveStockOpen(true); }}><PlusCircle className="mr-2 h-4 w-4"/>Receive New Stock</Button>
                        </CardHeader>
                         <CardContent className="relative max-h-[500px] overflow-auto">
                             <div className="mb-4 flex flex-col sm:flex-row gap-4">
                                <div className="relative w-full sm:max-w-xs">
                                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Search by supplier, receipt ID..."
                                        value={stockHistorySearch}
                                        onChange={(e) => setStockHistorySearch(e.target.value)}
                                        className="pl-8"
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
                                    <Button variant="ghost" onClick={() => setSearchedProduct(null)}>Clear Product Search</Button>
                                )}
                            </div>
                            <div className="overflow-x-auto">
                            {searchedProduct && productPurchaseHistory.length > 0 ? (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Supplier</TableHead>
                                            <TableHead>Receipt ID</TableHead>
                                            <TableHead className="text-right">Qty</TableHead>
                                            <TableHead className="text-right">Purchase Price</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {productPurchaseHistory.map((item, index) => (
                                            <TableRow key={`${item.receiptId}-${index}`}>
                                                <TableCell>{new Date(item.date).toLocaleDateString('en-CA')}</TableCell>
                                                <TableCell>{item.supplierName}</TableCell>
                                                <TableCell className="font-mono text-xs">{item.receiptId}</TableCell>
                                                <TableCell className="text-right">{item.quantity}</TableCell>
                                                <TableCell className="text-right font-semibold">BDT {item.purchasePrice.toLocaleString()}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            ) : searchedProduct ? (
                                <p className="text-center text-muted-foreground p-4">No purchase history found for {searchedProduct.name}.</p>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Supplier</TableHead>
                                            <TableHead>Receipt ID</TableHead>
                                            <TableHead>Notes</TableHead>
                                            <TableHead className="text-right">Total Amount</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredPurchaseReceipts.map(receipt => {
                                            const totalAmount = receipt.items.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
                                            const supplier = suppliers.find(s => s.id === receipt.supplierId);
                                            return (
                                            <TableRow key={receipt.id}>
                                                <TableCell>{new Date(receipt.date).toLocaleDateString('en-CA')}</TableCell>
                                                <TableCell>{supplier?.name || 'N/A'}</TableCell>
                                                <TableCell className="font-mono text-xs">{receipt.receiptId}</TableCell>
                                                <TableCell>{receipt.notes}</TableCell>
                                                <TableCell className="text-right font-semibold">BDT {totalAmount.toLocaleString()}</TableCell>
                                                <TableCell className="text-right">
                                                    <AlertDialog>
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" className="h-8 w-8 p-0">
                                                                <span className="sr-only">Open menu</span>
                                                                <MoreHorizontal className="h-4 w-4" />
                                                            </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end">
                                                                <DropdownMenuItem onSelect={() => setReceiptToView(receipt)}>
                                                                    <FileText className="mr-2 h-4 w-4" /> Voucher
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem onSelect={() => handleOpenEditReceipt(receipt)}>
                                                                    <Edit className="mr-2 h-4 w-4" /> Edit
                                                                </DropdownMenuItem>
                                                                <AlertDialogTrigger asChild>
                                                                    <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={(e) => e.preventDefault()}>
                                                                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                                                                    </DropdownMenuItem>
                                                                </AlertDialogTrigger>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                        <AlertDialogContent>
                                                            <AlertDialogHeader>
                                                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                                <AlertDialogDescription>
                                                                This action cannot be undone. It will delete this purchase record, deduct the stock from inventory, and add the purchase amount back to your cash balance.
                                                                </AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                <AlertDialogAction onClick={() => handleDeleteReceipt(receipt.id)} className="bg-destructive hover:bg-destructive/90">
                                                                    Yes, delete purchase
                                                                </AlertDialogAction>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                </TableCell>
                                            </TableRow>
                                            )
                                        })}
                                    </TableBody>
                                </Table>
                            )}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="payments" className="space-y-6 mt-0">
                    <Card>
                        <CardHeader>
                            <CardTitle>Record Supplier Payment</CardTitle>
                            <CardDescription>Record a payment made to a supplier to settle their dues.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <Select onValueChange={(val) => setNewPayment({...newPayment, supplierId: val })} value={newPayment.supplierId}>
                                    <SelectTrigger><SelectValue placeholder="Select Supplier..." /></SelectTrigger>
                                    <SelectContent>
                                        {suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <Input type="number" placeholder="Amount Paid (BDT)" value={newPayment.amount || ''} onChange={e => setNewPayment({...newPayment, amount: parseFloat(e.target.value) || undefined })} />
                                <Select value={newPayment.method} onValueChange={(val: any) => setNewPayment({...newPayment, method: val})}>
                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Cash">Cash</SelectItem>
                                        <SelectItem value="Bank">Bank Transfer</SelectItem>
                                        <SelectItem value="bKash">bKash</SelectItem>
                                        <SelectItem value="Nagad">Nagad</SelectItem>
                                        <SelectItem value="Rocket">Rocket</SelectItem>
                                        <SelectItem value="Upay">Upay</SelectItem>
                                        <SelectItem value="Other">Other</SelectItem>
                                    </SelectContent>
                                </Select>
                                <Input placeholder="Transaction ID (Optional)" value={newPayment.transactionId || ''} onChange={e => setNewPayment({...newPayment, transactionId: e.target.value})} className="lg:col-span-1"/>
                                <Textarea placeholder="Notes (Optional)" value={newPayment.notes || ''} onChange={e => setNewPayment({...newPayment, notes: e.target.value})} className="md:col-span-2 lg:col-span-2"/>
                                <div className="md:col-span-2 lg:col-span-3">
                                    <label htmlFor="proof-upload" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 flex items-center gap-2">
                                        <ImageIcon className="h-4 w-4" /> Attach Proof (Optional)
                                    </label>
                                    <Input id="proof-upload" type="file" ref={proofImageInputRef} onChange={(e) => setNewPayment({...newPayment, proofImage: e.target.files ? e.target.files[0] : null})} className="mt-2" accept="image/*"/>
                                </div>
                            </div>
                            <Button onClick={handleRecordPayment}>
                                <HandCoins className="mr-2 h-4 w-4" /> Record Payment
                            </Button>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Payment History</CardTitle>
                            <CardDescription>A log of all payments made to suppliers.</CardDescription>
                        </CardHeader>
                         <CardContent className="relative max-h-96 overflow-auto">
                            <div className="mb-4">
                                <div className="relative w-full sm:max-w-xs">
                                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Search payments..."
                                        value={paymentSearch}
                                        onChange={(e) => setPaymentSearch(e.target.value)}
                                        className="pl-8"
                                    />
                                </div>
                            </div>
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Supplier</TableHead>
                                            <TableHead>Method</TableHead>
                                            <TableHead>Transaction ID / Ref</TableHead>
                                            <TableHead>Notes</TableHead>
                                            <TableHead>Proof</TableHead>
                                            <TableHead className="text-right">Amount</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredPayments.map(p => {
                                            const isEditing = editingPaymentId === p.id;
                                            return (
                                            <TableRow key={p.id}>
                                                <TableCell>{isEditing ? <Input type="date" value={currentPaymentData?.date?.split('T')[0] || ''} onChange={e => setCurrentPaymentData({...currentPaymentData, date: e.target.value})} className="h-8"/> : new Date(p.date).toLocaleDateString('en-CA')}</TableCell>
                                                <TableCell className="font-medium">{p.supplierName}</TableCell>
                                                <TableCell>{isEditing ? (
                                                     <Select value={currentPaymentData?.method} onValueChange={(val: any) => setCurrentPaymentData({...currentPaymentData, method: val})}>
                                                        <SelectTrigger className="h-8"><SelectValue/></SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="Cash">Cash</SelectItem>
                                                            <SelectItem value="Bank">Bank</SelectItem>
                                                            <SelectItem value="bKash">bKash</SelectItem>
                                                            <SelectItem value="Nagad">Nagad</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                ) : <div className="flex items-center gap-2">{getPaymentMethodIcon(p.method)} {p.method}</div>}</TableCell>
                                                <TableCell className="font-mono text-xs">{isEditing ? <Input value={currentPaymentData?.transactionId || ''} onChange={e => setCurrentPaymentData({...currentPaymentData, transactionId: e.target.value})} className="h-8"/> : p.transactionId}</TableCell>
                                                <TableCell>{isEditing ? <Input value={currentPaymentData?.notes || ''} onChange={e => setCurrentPaymentData({...currentPaymentData, notes: e.target.value})} className="h-8"/> : p.notes}</TableCell>
                                                <TableCell>
                                                    {p.proofImageUrl && (
                                                        <a href={p.proofImageUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                                            <Link2 className="h-4 w-4" />
                                                        </a>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right font-semibold text-green-600">{isEditing ? <Input type="number" value={currentPaymentData?.amount || ''} onChange={e => setCurrentPaymentData({...currentPaymentData, amount: parseFloat(e.target.value) || 0})} className="h-8"/> : `BDT ${p.amount.toLocaleString()}`}</TableCell>
                                                <TableCell className="text-right">
                                                    {isEditing ? (
                                                        <div className="flex items-center gap-1 justify-end">
                                                            <Button variant="ghost" size="icon" onClick={handleUpdatePayment}><Save className="h-4 w-4 text-green-600" /></Button>
                                                            <Button variant="ghost" size="icon" onClick={handleCancelEditPayment}><XCircle className="h-4 w-4 text-red-600" /></Button>
                                                        </div>
                                                    ) : (
                                                        <AlertDialog>
                                                            <DropdownMenu>
                                                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4"/></Button></DropdownMenuTrigger>
                                                                <DropdownMenuContent>
                                                                    <DropdownMenuItem onSelect={() => handleEditPayment(p)}><Edit className="mr-2 h-4 w-4"/>Edit</DropdownMenuItem>
                                                                    <AlertDialogTrigger asChild>
                                                                        <DropdownMenuItem className="text-destructive focus:text-destructive"><Trash2 className="mr-2 h-4 w-4"/>Delete</DropdownMenuItem>
                                                                    </AlertDialogTrigger>
                                                                </DropdownMenuContent>
                                                            </DropdownMenu>
                                                            <AlertDialogContent>
                                                                <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will delete the payment record and update the cash balance. This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
                                                                <AlertDialogFooter>
                                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                    <AlertDialogAction onClick={() => handleDeletePayment(p.id)} className="bg-destructive hover:bg-destructive/90">Yes, delete</AlertDialogAction>
                                                                </AlertDialogFooter>
                                                            </AlertDialogContent>
                                                        </AlertDialog>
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

                <TabsContent value="suppliers" className="space-y-6 mt-0">
                    <Card>
                        <CardHeader>
                            <CardTitle>Total Purchase Summary</CardTitle>
                            <CardDescription>Overall purchase amount from each supplier.</CardDescription>
                        </CardHeader>
                        <CardContent className="relative max-h-80 overflow-y-auto">
                             <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Supplier</TableHead>
                                            <TableHead className="text-right">Total Purchase Amount</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {supplierFinancials.filter(s => s.totalDue > 0).sort((a,b) => b.totalDue - a.totalDue).map(s => (
                                            <TableRow key={s.id}>
                                                <TableCell className="font-medium">{s.name}</TableCell>
                                                <TableCell className="text-right font-semibold">BDT {s.totalDue.toLocaleString()}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Add New Supplier</CardTitle>
                            <CardDescription>Enter the details for a new supplier.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input placeholder="Supplier Name*" value={newSupplier.name} onChange={e => setNewSupplier({ ...newSupplier, name: e.target.value })} />
                                <Input placeholder="Contact Number" value={newSupplier.contactNumber} onChange={e => setNewSupplier({ ...newSupplier, contactNumber: e.target.value })} />
                                <Input placeholder="Store Address" value={newSupplier.address} onChange={e => setNewSupplier({ ...newSupplier, address: e.target.value })} />
                                <Input placeholder="WhatsApp Group Link" value={newSupplier.whatsappLink} onChange={e => setNewSupplier({ ...newSupplier, whatsappLink: e.target.value })} />
                                <Select value={newSupplier.sourceType} onValueChange={(val: any) => setNewSupplier({...newSupplier, sourceType: val})}>
                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Wholesale">Wholesale</SelectItem>
                                        <SelectItem value="B2B Credit/Debit">B2B Credit/Debit</SelectItem>
                                        <SelectItem value="Retail">Retail</SelectItem>
                                    </SelectContent>
                                </Select>
                                <Textarea placeholder="Notes (location, product type, usual prices)" className="sm:col-span-2" value={newSupplier.notes} onChange={e => setNewSupplier({ ...newSupplier, notes: e.target.value })} />
                            </div>
                            <Button onClick={handleAddSupplier} className="w-full sm:w-auto">
                                <PlusCircle className="mr-2 h-4 w-4" /> Add Supplier
                            </Button>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Manage Suppliers</CardTitle>
                            <CardDescription>View, edit, or remove existing suppliers.</CardDescription>
                        </CardHeader>
                         <CardContent className="relative max-h-96 overflow-auto">
                            <div className="mb-4">
                                <div className="relative w-full sm:max-w-xs">
                                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Search suppliers..."
                                        value={supplierSearch}
                                        onChange={(e) => setSupplierSearch(e.target.value)}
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
                                            <TableHead>Address</TableHead>
                                            <TableHead>Source Type</TableHead>
                                            <TableHead><div className="flex items-center gap-2"><Pencil className="h-4 w-4" />Notes</div></TableHead>
                                            <TableHead>WhatsApp</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredSuppliers.map((supplier) => (
                                            <TableRow key={supplier.id}>
                                                <TableCell className="font-medium">{renderSupplierCell(supplier, 'name')}</TableCell>
                                                <TableCell>{renderSupplierCell(supplier, 'contactNumber')}</TableCell>
                                                <TableCell>{renderSupplierCell(supplier, 'address')}</TableCell>
                                                <TableCell>{renderSupplierCell(supplier, 'sourceType')}</TableCell>
                                                <TableCell>{renderSupplierCell(supplier, 'notes')}</TableCell>
                                                <TableCell>{renderSupplierCell(supplier, 'whatsappLink')}</TableCell>
                                                <TableCell className="text-right">
                                                    {isEditingSupplier?.id === supplier.id ? (
                                                        <div className="flex items-center gap-1 justify-end">
                                                            <Button variant="ghost" size="icon" onClick={handleUpdateSupplier}><Save className="h-4 w-4 text-green-600" /></Button>
                                                            <Button variant="ghost" size="icon" onClick={() => setIsEditingSupplier(null)}><XCircle className="h-4 w-4 text-red-600" /></Button>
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
                                                                <DropdownMenuItem onClick={() => setIsEditingSupplier(supplier)}>
                                                                    <Edit className="mr-2 h-4 w-4" /> Edit
                                                                </DropdownMenuItem>
                                                                <AlertDialogTrigger asChild>
                                                                    <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={(e) => e.preventDefault()}>
                                                                        <Trash2 className="mr-2 h-4 w-4" /> Remove
                                                                    </DropdownMenuItem>
                                                                </AlertDialogTrigger>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                        <AlertDialogContent>
                                                            <AlertDialogHeader>
                                                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                                <AlertDialogDescription>
                                                                    This will permanently remove the supplier. This action cannot be undone.
                                                                </AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                <AlertDialogAction onClick={() => handleRemoveSupplier(supplier.id)} className="bg-destructive hover:bg-destructive/90">
                                                                    Yes, remove supplier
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
