'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Edit, Search, Barcode, Truck, Printer, Calendar, Package, Hash, TrendingUp, TrendingDown, Activity, DollarSign, BadgePercent, User, Phone, Filter, List, PackageCheck, Hourglass, PackageX, RotateCcw, X, ShieldQuestion, UserCheck, Send, MessageSquare, AlertCircle, Loader2, View, CalendarIcon, ShieldAlert, Sparkles, MapPin, Copy } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import type { Order, Expense, InventoryItem, OrderItem, Supplier, DeliveryStatus, Reseller, User as AppUser, WhatsAppStatus, SMSStatus, CashTransaction } from '@/types';
import { useToast } from "@/hooks/use-toast";
import InvoiceDialog from '@/components/dashboard/invoice-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { ProductSearchCombobox } from '@/components/dashboard/product-search-combobox';
import { db } from '@/lib/firebase';
import { doc, collection, writeBatch, onSnapshot, getDocs, query, orderBy, limit, updateDoc, where, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format, subDays } from 'date-fns';
import { getIntegration } from '@/lib/integrations';
import { AppCalendar } from '@/components/ui/app-calendar';
import { Badge } from '@/components/ui/badge';
import dynamic from 'next/dynamic';

const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p className="text-[10px] p-2 font-black uppercase tracking-widest animate-pulse text-primary">Initializing Scanner...</p>,
});

const calculateDerivedFields = (order: Partial<Order>): { purchasePrice: number; sellPrice: number; resellerProfit: number; profit: number; profitRatio: number; codCharge: number; } => {
    const items = order.items || [];
    const purchaseTotal = items.reduce((sum, item) => sum + ((Number(item.purchasePrice) || 0) * (item.quantity || 0)), 0);
    const sellTotal = items.reduce((sum, item) => sum + ((Number(item.price) || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
    
    const advancePayment = Number(order.advancePayment) || 0;
    const isCodApplicable = order.deliveryStatus === 'Delivered' && order.applyCodCharge !== false;
    const codCharge = isCodApplicable ? (sellTotal - advancePayment) * 0.01 : 0;
    
    let orderProfit = 0;
    let resellerProfit = 0;
    const status = order.deliveryStatus;

    if (status !== 'Cancelled' && status !== 'Failed' && status !== 'Returned') {
        if (order.type === 'dropship') {
            const resellerPriceTotal = items.reduce((sum, item) => sum + ((Number(item.priceToReseller) || 0) * (item.quantity || 0)), 0);
            resellerProfit = sellTotal - resellerPriceTotal;
            orderProfit = resellerPriceTotal - purchaseTotal;
        } else {
            orderProfit = sellTotal - purchaseTotal;
        }
    }
    
    const netProfit = orderProfit;
    const profitRatio = (status === 'Delivered' || status === 'Walk-in Customer') && sellTotal > 0 
        ? (netProfit / sellTotal) * 100 
        : 0;
    
    return { purchasePrice: purchaseTotal, sellPrice: sellTotal, profit: netProfit, resellerProfit, profitRatio, codCharge };
};

const getStatusInfo = (status: DeliveryStatus) => {
    switch (status) {
        case 'Delivered': return { color: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300', solidColor: 'bg-green-600', icon: PackageCheck, rowColor: 'bg-green-500/5' };
        case 'Walk-in Customer': return { color: 'bg-purple-100 text-purple-800 dark:bg-purple-900/20 dark:text-purple-300', solidColor: 'bg-purple-600', icon: UserCheck, rowColor: 'bg-green-500/5' };
        case 'Processing': return { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300', solidColor: 'bg-blue-600', icon: Hourglass, rowColor: 'bg-blue-500/5' };
        case 'Booked': return { color: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-300', solidColor: 'bg-cyan-600', icon: Send, rowColor: 'bg-blue-500/5' };
        case 'Confirmed': return { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300', solidColor: 'bg-blue-600', icon: Hourglass, rowColor: 'bg-blue-500/5' };
        case 'Sent to Courier': return { color: 'bg-teal-100 text-teal-800 dark:bg-teal-900/20 dark:text-teal-300', solidColor: 'bg-teal-600', icon: UserCheck, rowColor: 'bg-blue-500/5' };
        case 'Cancelled': return { color: 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300', solidColor: 'bg-red-600', icon: PackageX, rowColor: 'bg-red-500/5' };
        case 'Returned': return { color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300', solidColor: 'bg-yellow-500', icon: RotateCcw, rowColor: 'bg-red-500/5' };
        case 'Failed': return { color: 'bg-slate-100 text-slate-800 dark:bg-slate-900/20 dark:text-slate-300', solidColor: 'bg-slate-600', icon: AlertCircle, rowColor: 'bg-red-500/5' };
        case 'Unapproved': return { color: 'bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300', solidColor: 'bg-orange-500', icon: ShieldQuestion, rowColor: 'bg-orange-500/5' };
        default: return { color: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300', solidColor: 'bg-gray-600', icon: Package, rowColor: '' };
    }
};

type DataTableProps = {
    orders: Order[];
    selectedRows: string[];
    setSelectedRows: React.Dispatch<React.SetStateAction<string[]>>;
    expenses: Expense[];
    inventory: InventoryItem[];
    resellers?: Reseller[];
    orderTypeFilter?: 'retail' | 'dropship' | 'wholesale';
    user?: AppUser | null;
};

export function DataTable({ orders, selectedRows, setSelectedRows, expenses, inventory, resellers = [], orderTypeFilter, user }: DataTableProps) {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { toast } = useToast();
    
    const [editingRowId, setEditingRowId] = useState<string | null>(null);
    const [currentRowData, setCurrentRowData] = useState<Partial<Order> | null>(null);
    const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<DeliveryStatus | 'all'>('all');
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [isCourierDialogOpen, setIsCourierDialogOpen] = useState(false);
    const [selectedCourier, setSelectedCourier] = useState<Courier>("Steadfast");
    const [isViewOrderOpen, setIsViewOrderOpen] = useState(false);
    const [viewOrderData, setViewOrderData] = useState<Order | null>(null);
    const [dateRangeFilter, setDateRangeFilter] = useState<{from: Date | undefined, to: Date | undefined}>({
        from: subDays(new Date(), 7),
        to: new Date(),
    });
    const [customProductFlags, setCustomProductFlags] = useState<{ [itemId: string]: boolean }>({});
    const [checkingFraudId, setCheckingFraudId] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [isSendingToCourier, setIsSendingToCourier] = useState(false);
    const [isBulkSmsOpen, setIsBulkSmsOpen] = useState(false);
    const [bulkSmsMessage, setBulkSmsMessage] = useState('');
    const [isSendingSms, setIsSendingSms] = useState(false);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    
    const [bulkEditField, setBulkEditField] = useState<string | ''>('');
    const [bulkEditValue, setBulkEditValue] = useState<any>('');

    useEffect(() => {
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        return () => unsubSuppliers();
    }, []);
    
    useEffect(() => {
        if (searchParams.get('add-order') === 'true') {
            handleAddNew();
            const params = new URLSearchParams(searchParams.toString());
            params.set('add-order', 'false');
            router.replace(`?${params.toString()}`);
        }
    }, [searchParams, router]);

    const processedOrders = useMemo(() => {
        return orders.map(o => ({ ...o, ...calculateDerivedFields(o) }));
    }, [orders]);

    const filteredOrders = useMemo(() => {
        let filtered = processedOrders;
        if (user?.role === 'dropshipper') {
             filtered = filtered.filter(order => order.resellerId === user.id);
        } else if (orderTypeFilter) {
            if (orderTypeFilter === 'retail') {
                filtered = filtered.filter(order => !order.type || order.type === 'retail');
            } else {
                filtered = filtered.filter(order => order.type === orderTypeFilter);
            }
        }
        if (statusFilter !== 'all') filtered = filtered.filter(order => order.deliveryStatus === statusFilter);
        if (dateRangeFilter?.from) {
             const toDate = dateRangeFilter.to ? new Date(dateRangeFilter.to) : new Date(dateRangeFilter.from);
             toDate.setHours(23, 59, 59, 999);
             filtered = filtered.filter(order => {
                const orderDate = new Date(order.date);
                return orderDate >= dateRangeFilter.from! && orderDate <= toDate;
             });
        }
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            filtered = filtered.filter(order =>
                String(order.invoiceId).toLowerCase().includes(q) ||
                order.items.some(item => item.name.toLowerCase().includes(q)) ||
                (order.customerName && order.customerName.toLowerCase().includes(q)) ||
                (order.customerContact && order.customerContact.includes(q))
            );
        }
        return filtered.sort((a, b) => Number(b.invoiceId) - Number(a.invoiceId));
    }, [processedOrders, searchQuery, statusFilter, dateRangeFilter, orderTypeFilter, user]);

    const isAllSelected = filteredOrders.length > 0 && selectedRows.length === filteredOrders.length;

    const handleSelectAll = (checked: boolean) => {
        if (checked) setSelectedRows(filteredOrders.map(o => o.id));
        else setSelectedRows([]);
    };

    const handleRowSelect = (id: string, checked: boolean) => {
        if (checked) setSelectedRows(prev => [...prev, id]);
        else setSelectedRows(prev => prev.filter(rowId => rowId !== id));
    };
    
    const handleEdit = (order: Order) => {
        setCustomProductFlags({});
        setEditingRowId(order.id);
        setCurrentRowData(JSON.parse(JSON.stringify(order)));
    };

    const handleCancel = () => {
        setEditingRowId(null);
        setCurrentRowData(null);
        setCustomProductFlags({});
    };

    const handleAddNew = async () => {
        setCustomProductFlags({});
        const ordersRef = collection(db, 'orders');
        const q = query(ordersRef, orderBy("invoiceId", "desc"), limit(1));
        const querySnapshot = await getDocs(q);
        let maxId = 2021;
        if (!querySnapshot.empty) {
            const lastOrder = querySnapshot.docs[0].data();
            maxId = Number(lastOrder.invoiceId) || 2021;
        }
        const newOrderData: Partial<Order> = {
            date: new Date().toISOString().split('T')[0], 
            items: [{id: `item-${Date.now()}`, name: '', quantity: 1, price: 0, purchasePrice: 0, discount: 0, priceToReseller: 0, supplierName: '', color: ''}], 
            invoiceId: maxId + 1,
            deliveryStatus: 'Processing', 
            orderSource: 'Direct',
            applyCodCharge: true,
            type: orderTypeFilter || (user?.role === 'dropshipper' ? 'dropship' : 'retail'),
        };
        setCurrentRowData({ ...newOrderData, ...calculateDerivedFields(newOrderData) });
        setEditingRowId('new_order');
    };

    const updateInventoryForStatusChange = async (oldOrder: Order, newOrder: Order, batch: any) => {
        const oldStatus = oldOrder.deliveryStatus;
        const newStatus = newOrder.deliveryStatus;
        if (oldStatus === newStatus) return;
        
        if (newStatus === 'Returned' && oldStatus !== 'Returned') {
             newOrder.items.forEach(item => {
                const inventoryItem = inventory.find(inv => inv.name === item.name);
                if (inventoryItem) {
                    const newQuantity = inventoryItem.quantity + item.quantity;
                    batch.update(doc(db, "inventory", inventoryItem.id), { quantity: newQuantity });
                }
            });
        } else if (oldStatus === 'Returned' && newStatus !== 'Returned') {
             newOrder.items.forEach(item => {
                const inventoryItem = inventory.find(inv => inv.name === item.name);
                if (inventoryItem) {
                    const newQuantity = Math.max(0, inventoryItem.quantity - item.quantity);
                    batch.update(doc(db, "inventory", inventoryItem.id), { quantity: newQuantity });
                }
            });
        } else if ((newStatus === 'Delivered' || newStatus === 'Walk-in Customer') && (oldStatus !== 'Delivered' && oldStatus !== 'Walk-in Customer')) {
            newOrder.items.forEach(item => {
                const inventoryItem = inventory.find(inv => inv.name === item.name);
                if (inventoryItem) {
                    const newQuantity = Math.max(0, inventoryItem.quantity - item.quantity);
                    batch.update(doc(db, "inventory", inventoryItem.id), { quantity: newQuantity });
                }
            });
        }
    };

    const updateCashFlowForStatusChange = async (order: Order, batch: any) => {
        const isCashStatus = ['Delivered', 'Walk-in Customer'].includes(order.deliveryStatus);
        const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "==", order.id));
        const existingCashTransactions = await getDocs(cashQuery);
        existingCashTransactions.forEach(d => batch.delete(d.ref));
    
        if (isCashStatus) {
            let amountToAdd = order.type === 'dropship' ? order.resellerProfit + order.purchasePrice : order.sellPrice;
            const cashTransactionData: Omit<CashTransaction, 'id'> = {
                date: new Date().toISOString().split('T')[0],
                amount: amountToAdd,
                type: 'reserve',
                memo: `Payment from Order ID: ${order.invoiceId}`,
                orderId: order.id,
            };
            batch.set(doc(collection(db, 'cashTransactions')), cashTransactionData);
        }
    };

    const handleSave = async () => {
        if (!currentRowData) return;
        setIsSaving(true);
        try {
            const finalData = { ...currentRowData, ...calculateDerivedFields(currentRowData) } as Order;
            const batch = writeBatch(db);
            const orderId = finalData.id && finalData.id !== 'new_order' ? finalData.id : doc(collection(db, 'orders')).id;
            
            if (finalData.id && finalData.id !== 'new_order') {
                const original = orders.find(o => o.id === finalData.id);
                if (original) {
                    await updateInventoryForStatusChange(original, finalData, batch);
                    await updateCashFlowForStatusChange(finalData, batch);
                }
            } else {
                finalData.id = orderId;
                await updateInventoryForStatusChange({ deliveryStatus: 'Unapproved', items: [] } as any, finalData, batch);
                await updateCashFlowForStatusChange(finalData, batch);
            }

            for (const item of finalData.items || []) {
                if (customProductFlags[item.id]) {
                    const newProductRef = doc(collection(db, 'inventory'));
                    batch.set(newProductRef, {
                        name: item.name,
                        sku: item.sku || `CUSTOM-${Date.now()}`,
                        barcode: item.sku || `CUSTOM-${Date.now()}`,
                        quantity: 0,
                        purchasePrice: Number(item.purchasePrice) || 0,
                        sellPrice: Number(item.price) || 0,
                        imageUrl: 'https://placehold.co/400x400.png',
                    });
                }
            }
            const { id, ...dataToSave } = finalData;
            batch.set(doc(db, "orders", orderId), dataToSave);
            await batch.commit();
            setEditingRowId(null);
            setCurrentRowData(null);
            toast({ title: "Success", description: "Order saved successfully." });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    const handleChange = (field: keyof Order, value: any) => {
        if (!currentRowData) return;
        const updatedData = { ...currentRowData, [field]: value };
        setCurrentRowData({ ...updatedData, ...calculateDerivedFields(updatedData) });
    };

    const handleItemChange = (itemId: string, field: keyof OrderItem, value: any) => {
        if (!currentRowData || !currentRowData.items) return;
        const updatedItems = currentRowData.items.map(item => {
            if (item.id === itemId) return { ...item, [field]: field === 'name' || field === 'supplierName' || field === 'color' ? value : parseFloat(value) || 0 };
            return item;
        });
        const updatedData = { ...currentRowData, items: updatedItems };
        setCurrentRowData({ ...updatedData, ...calculateDerivedFields(updatedData) });
    };

    const handleProductSelect = (itemId: string, product: InventoryItem) => {
        if (!currentRowData || !currentRowData.items) return;
        const updatedItems = currentRowData.items.map(item => {
            if (item.id === itemId) {
                return {
                    ...item,
                    name: product.name,
                    price: product.sellPrice,
                    purchasePrice: product.purchasePrice,
                    priceToReseller: product.priceToReseller || product.purchasePrice,
                };
            }
            return item;
        });
        const updatedData = { ...currentRowData, items: updatedItems };
        setCurrentRowData({ ...updatedData, ...calculateDerivedFields(updatedData) });
    };

    const handleAddItem = () => {
        if (!currentRowData || !currentRowData.items) return;
        const newItem: OrderItem = { id: `item-${Date.now()}`, name: '', quantity: 1, price: 0, purchasePrice: 0, discount: 0, supplierName: '', color: '' };
        const updatedData = { ...currentRowData, items: [...currentRowData.items, newItem] };
        setCurrentRowData({ ...updatedData, ...calculateDerivedFields(updatedData) });
    };

    const handleRemoveItem = (itemId: string) => {
        if (!currentRowData || !currentRowData.items) return;
        const updatedItems = currentRowData.items.filter(item => item.id !== itemId);
        const updatedData = { ...currentRowData, items: updatedItems };
        setCurrentRowData({ ...updatedData, ...calculateDerivedFields(updatedData) });
    };

    const handleCheckFraud = async (order: Order) => {
        if (!order.customerContact) {
            toast({ variant: 'destructive', title: 'Error', description: 'Customer phone number is missing.' });
            return;
        }
        setCheckingFraudId(order.id);
        try {
            const response = await fetch('/api/check-fraud', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId: order.id, phone: order.customerContact }),
            });
            const data = await response.json();
            if (response.ok) {
                await updateDoc(doc(db, 'orders', order.id), { fraudCheck: data });
                toast({ title: 'Success', description: 'Fraud check complete.' });
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        } finally {
            setCheckingFraudId(null);
        }
    };

    const handleDelete = async (id: string) => {
        await deleteDoc(doc(db, "orders", id));
        toast({ variant: 'destructive', title: "Deleted", description: "Order has been removed." });
    };

    const onBarcodeScanned = async (barcode: string) => {
        setIsScannerOpen(false);
        const product = inventory.find(item => item.barcode === barcode);
        if (product) {
            const ordersCollection = collection(db, "orders");
            const q = query(ordersCollection, orderBy("invoiceId", "desc"), limit(1));
            const querySnapshot = await getDocs(q);
            let newInvoiceId = 2021;
            if (!querySnapshot.empty) {
                 const lastInvoiceId = querySnapshot.docs[0].data().invoiceId;
                if (typeof lastInvoiceId === 'number') newInvoiceId = lastInvoiceId + 1;
            }
            const newOrderData: Partial<Order> = {
                date: new Date().toISOString().split('T')[0],
                items: [{ id: `item-${Date.now()}`, name: product.name, quantity: 1, price: product.sellPrice, purchasePrice: product.purchasePrice, discount: 0, priceToReseller: product.priceToReseller || product.purchasePrice, supplierName: '', color: '' }],
                invoiceId: newInvoiceId,
                deliveryStatus: 'Processing',
                orderSource: 'Direct',
            };
            setCurrentRowData({ ...newOrderData, ...calculateDerivedFields(newOrderData) });
            setEditingRowId('new_order');
            toast({ title: "Product Added", description: `${product.name} added to a new order.` });
        } else {
            toast({ variant: 'destructive', title: "Not Found", description: `No product with barcode ${barcode} found.` });
        }
    };

    const handleSendSmsAction = async (order: Order) => {
        setSelectedRows([order.id]);
        setIsBulkSmsOpen(true);
        setIsSendingSms(true);
        try {
            const smsConfig = await getIntegration('sms');
            const status = order.deliveryStatus;
            const effectiveStatus = status === 'Walk-in Customer' ? 'Delivered' : status;
            let template = smsConfig?.statusTemplates?.[effectiveStatus];
            if (!template) template = smsConfig?.template || "Hello {{name}}, your order #{{order_id}} is {{status}}.";
            
            const productList = (order.items || []).map(item => {
                const nameWords = item.name.split(' ');
                return nameWords.length > 3 ? `${nameWords.slice(0, 3).join(' ')}...` : item.name;
            }).join(', ');
            const brand = smsConfig?.brandName || 'ARTRONYX';
            const codAmount = (Number(order.sellPrice) || 0) + (order.deductDeliveryCost ? 0 : (Number(order.deliveryCost) || 0)) - (Number(order.advancePayment) || 0);
            const preview = template
                .replace(/{{name}}/g, order.customerName)
                .replace(/{{order_id}}/g, String(order.invoiceId))
                .replace(/{{product_list}}/g, productList)
                .replace(/{{status}}/g, order.deliveryStatus)
                .replace(/{{brand}}/g, brand)
                .replace(/{{cod_amount}}/g, String(Math.round(codAmount)))
                .replace(/{{tracking_code}}/g, order.trackingId || 'N/A')
                .replace(/{{tracking_link}}/g, order.trackingUrl || 'N/A');
            setBulkSmsMessage(preview);
        } catch (e) {
            setBulkSmsMessage(`Hello ${order.customerName}, your order #${order.invoiceId} is ${order.deliveryStatus}.`);
        } finally {
            setIsSendingSms(false);
        }
    };

    const handleSendToCourier = async () => {
        if (selectedRows.length === 0) return;
        setIsSendingToCourier(true);
        try {
            const response = await fetch('/api/send-to-courier', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderIds: selectedRows, courier: selectedCourier })
            });
            const result = await response.json();
            
            if (!response.ok) {
                throw new Error(result.error || 'Failed to connect to logistics server');
            }

            const successCount = result.results.filter((r: any) => r.success).length;
            const failureCount = result.results.length - successCount;

            if (successCount > 0) {
                toast({ title: 'Protocol Success', description: `${successCount} parcel(s) entered into system.` });
            }
            
            if (failureCount > 0) {
                const errorMsg = result.results.filter((r: any) => !r.success).map((r: any) => `#${r.orderId}: ${r.error}`).join('\n');
                toast({ 
                    variant: 'destructive', 
                    title: 'Dispatch Failures', 
                    description: <pre className="mt-2 text-[10px] p-2 bg-black/10 rounded font-mono">{errorMsg}</pre> 
                });
            }

            setIsCourierDialogOpen(false);
            setSelectedRows([]);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Network Error', description: error.message });
        } finally {
            setIsSendingToCourier(false);
        }
    };

    const handleSendBulkSms = async () => {
        if (!bulkSmsMessage.trim()) return;
        setIsSendingSms(true);
        try {
            const selectedOrders = orders.filter(o => selectedRows.includes(o.id));
            const phones = selectedOrders.map(o => ({ name: o.customerName, phone: o.customerContact }));
            const response = await fetch('/api/bulk-sms', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phones, message: bulkSmsMessage }),
            });
            const result = await response.json();
            if (response.ok) {
                const batch = writeBatch(db);
                selectedRows.forEach(id => batch.update(doc(db, 'orders', id), { smsStatus: 'Sent' as SMSStatus }));
                await batch.commit();
                toast({ title: 'Bulk SMS Sent', description: `Messages sent successfully.` });
                setIsBulkSmsOpen(false);
                setBulkSmsMessage('');
                setSelectedRows([]);
            } else {
                const batch = writeBatch(db);
                selectedRows.forEach(id => batch.update(doc(db, 'orders', id), { smsStatus: 'Failed' as SMSStatus }));
                await batch.commit();
                toast({ variant: 'destructive', title: 'SMS Failed', description: 'Could not complete bulk SMS job.' });
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        } finally {
            setIsSendingSms(false);
        }
    };

    const handleApplyBulkEdit = async () => {
        if (!bulkEditField || selectedRows.length === 0) return;
        setIsSaving(true);
        try {
            const batch = writeBatch(db);
            const promises = selectedRows.map(async (id) => {
                const order = orders.find(o => o.id === id);
                if (order) {
                    const orderRef = doc(db, 'orders', id);
                    let updateData: any = { [bulkEditField]: bulkEditValue };
                    if (bulkEditField === 'deliveryStatus') {
                        const newOrder = { ...order, deliveryStatus: bulkEditValue as DeliveryStatus };
                        const derived = calculateDerivedFields(newOrder);
                        updateData = { ...derived, deliveryStatus: bulkEditValue };
                        await updateInventoryForStatusChange(order, newOrder as Order, batch);
                        await updateCashFlowForStatusChange(newOrder as Order, batch);
                    } else if (bulkEditField === 'supplierName') {
                        const updatedItems = order.items.map(item => ({ ...item, supplierName: bulkEditValue }));
                        const newOrder = { ...order, items: updatedItems };
                        const derived = calculateDerivedFields(newOrder);
                        updateData = { ...derived, items: updatedItems };
                    }
                    batch.update(orderRef, updateData);
                }
            });
            await Promise.all(promises);
            await batch.commit();
            toast({ title: "Bulk Update Successful", description: `Updated ${selectedRows.length} orders.` });
            setSelectedRows([]);
            setBulkEditField('');
            setBulkEditValue('');
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Bulk Update Failed', description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    const renderBulkEditModal = () => (
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Bulk Edit Protocol</AlertDialogTitle>
                <AlertDialogDescription>Apply changes to {selectedRows.length} selected orders.</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label className="text-right">Field</Label>
                    <Select onValueChange={setBulkEditField} value={bulkEditField}>
                        <SelectTrigger className="col-span-3"><SelectValue placeholder="Choose Field"/></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="deliveryStatus">Delivery Status</SelectItem>
                            <SelectItem value="supplierName">Main Supplier</SelectItem>
                            <SelectItem value="orderSource">Order Source</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label className="text-right">Value</Label>
                    {bulkEditField === 'deliveryStatus' ? (
                        <Select onValueChange={setBulkEditValue} value={bulkEditValue}>
                            <SelectTrigger className="col-span-3"><SelectValue placeholder="Select Status"/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Unapproved">Unapproved</SelectItem>
                                <SelectItem value="Processing">Processing</SelectItem>
                                <SelectItem value="Confirmed">Confirmed</SelectItem>
                                <SelectItem value="Booked">Booked</SelectItem>
                                <SelectItem value="Sent to Courier">Sent to Courier</SelectItem>
                                <SelectItem value="Delivered">Delivered</SelectItem>
                                <SelectItem value="Cancelled">Cancelled</SelectItem>
                                <SelectItem value="Returned">Returned</SelectItem>
                                <SelectItem value="Walk-in Customer">Walk-in Customer</SelectItem>
                            </SelectContent>
                        </Select>
                    ) : bulkEditField === 'supplierName' ? (
                        <Select onValueChange={setBulkEditValue} value={bulkEditValue}>
                            <SelectTrigger className="col-span-3"><SelectValue placeholder="Select Supplier"/></SelectTrigger>
                            <SelectContent>
                                {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    ) : (
                        <Input className="col-span-3" value={bulkEditValue} onChange={e => setBulkEditValue(e.target.value)} />
                    )}
                </div>
            </div>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => { setBulkEditField(''); setBulkEditValue(''); }}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleApplyBulkEdit} disabled={!bulkEditField || isSaving}>
                    {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Apply to All
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    );

    const renderEditDialog = () => {
        if (!editingRowId) return null;
        const isDropshipperView = user?.role === 'dropshipper';
        const currentReseller = resellers?.find(r => r.userId === currentRowData?.resellerId);

        return (
            <Dialog open={!!editingRowId} onOpenChange={(open) => !open && handleCancel()}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader><DialogTitle>{currentRowData?.id ? 'Edit Order' : 'Add New Order'}</DialogTitle>
                    <DialogDescription>Invoice ID: {currentRowData?.invoiceId} {currentReseller && `| Store: ${currentReseller.storeName}`}</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div><Label>Customer Name</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} /></div>
                            <div><Label>Customer Contact</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} /></div>
                            <div className="md:col-span-2 relative">
                                <Label>Customer Address</Label>
                                <Input value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} />
                            </div>
                            <div><Label>Order Date</Label><Input type="date" value={currentRowData?.date || ''} onChange={(e) => handleChange('date', e.target.value)} /></div>
                            {!isDropshipperView && (
                                <div><Label>Status</Label>
                                    <Select value={currentRowData?.deliveryStatus} onValueChange={(val: DeliveryStatus) => handleChange('deliveryStatus', val)}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Unapproved">Unapproved</SelectItem>
                                            <SelectItem value="Processing">Processing</SelectItem>
                                            <SelectItem value="Confirmed">Confirmed</SelectItem>
                                            <SelectItem value="Booked">Booked</SelectItem>
                                            <SelectItem value="Sent to Courier">Sent to Courier</SelectItem>
                                            <SelectItem value="Delivered">Delivered</SelectItem>
                                            <SelectItem value="Cancelled">Cancelled</SelectItem>
                                            <SelectItem value="Returned">Returned</SelectItem>
                                            <SelectItem value="Walk-in Customer">Walk-in Customer</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                        <Separator /><Label className="font-bold">Order Items</Label>
                        <div className="space-y-2">
                            {currentRowData?.items?.map((item) => (
                                <div key={item.id} className="grid grid-cols-12 gap-2 mb-2 items-center p-2 border rounded-xl bg-muted/20">
                                    <div className="col-span-12 sm:col-span-4">
                                        {customProductFlags[item.id] ? (
                                            <Input placeholder="Product Name" value={item.name} onChange={e => handleItemChange(item.id, 'name', e.target.value)} className="h-8 text-xs" />
                                        ) : (
                                            <ProductSearchCombobox inventory={inventory} value={item.name} onSelect={(p) => handleProductSelect(item.id, p)} />
                                        )}
                                        {!isDropshipperView && (
                                            <div className="flex items-center space-x-2 mt-1 px-1">
                                                <Checkbox id={`custom-product-${item.id}`} checked={!!customProductFlags[item.id]} onCheckedChange={(checked) => setCustomProductFlags(prev => ({ ...prev, [item.id]: !!checked}))}/>
                                                <label htmlFor={`custom-product-${item.id}`} className="text-[10px] font-medium">New</label>
                                            </div>
                                        )}
                                    </div>
                                    <div className="col-span-12 sm:col-span-8 grid grid-cols-2 md:grid-cols-4 gap-2">
                                        <div className="w-14"><Input type="number" placeholder="Qty" title="Quantity" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-8 px-1 text-center text-xs" /></div>
                                        <div className="flex-1"><Input type="number" placeholder="Sell" title="Sell Price" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-8 px-1 text-xs" /></div>
                                        {!isDropshipperView && <div className="flex-1"><Input type="number" placeholder="Buy" title="Purchase Price" value={item.purchasePrice} onChange={e => handleItemChange(item.id, 'purchasePrice', e.target.value)} className="h-8 px-1 text-xs" /></div>}
                                        <div className="flex-grow">
                                            <Select value={item.supplierName || ''} onValueChange={val => handleItemChange(item.id, 'supplierName', val)}>
                                                <SelectTrigger className="h-8 text-[10px] px-1"><SelectValue placeholder="Supplier"/></SelectTrigger>
                                                <SelectContent>{suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}</SelectContent>
                                            </Select>
                                        </div>
                                        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleRemoveItem(item.id)} disabled={(currentRowData?.items?.length || 0) <= 1}><Trash2 className="h-4 w-4" /></Button>
                                    </div>
                                </div>
                            ))}
                            <div className="flex flex-wrap gap-2 items-center pt-2">
                                <Button variant="outline" size="sm" onClick={handleAddItem} className="h-8"><PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Item</Button>
                                {!isDropshipperView && <Button variant="outline" size="sm" onClick={() => setIsScannerOpen(true)} className="h-8"><Barcode className="mr-1.5 h-3.5 w-3.5" /> Scan</Button>}
                            </div>
                        </div>
                        <Separator />
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {!isDropshipperView && (
                                <>
                                    {currentRowData?.type === 'dropship' && (
                                        <div className="space-y-1.5"><Label>Reseller</Label>
                                            <Select value={currentRowData?.resellerId || ''} onValueChange={val => handleChange('resellerId', val)}>
                                                <SelectTrigger><SelectValue placeholder="Select Store"/></SelectTrigger>
                                                <SelectContent>{resellers?.map(r => <SelectItem key={r.userId} value={r.userId}>{r.storeName}</SelectItem>)}</SelectContent>
                                            </Select>
                                        </div>
                                    )}
                                    <div className="space-y-1.5"><Label>Order Source</Label>
                                        <Select value={currentRowData?.orderSource || 'Direct'} onValueChange={val => handleChange('orderSource', val)}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="WooCommerce">WooCommerce</SelectItem>
                                                <SelectItem value="Direct">Direct</SelectItem>
                                                <SelectItem value="Facebook">Facebook</SelectItem>
                                                <SelectItem value="Instagram">Instagram</SelectItem>
                                                <SelectItem value="Website">Website</SelectItem>
                                                <SelectItem value="Store">Store</SelectItem>
                                                <SelectItem value="Other">Other</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </>
                            )}
                            <div className="space-y-1.5"><Label>Delivery Cost</Label><Input type="number" value={currentRowData?.deliveryCost || 0} onChange={e => handleChange('deliveryCost', e.target.value)} />
                                <div className="flex items-center space-x-2 mt-2"><Checkbox id="deduct-delivery" checked={currentRowData?.deductDeliveryCost} onCheckedChange={c => handleChange('deductDeliveryCost', !!c)} /><label htmlFor="deduct-delivery" className="text-xs font-medium">Deduct From Profit</label></div>
                            </div>
                            <div className="space-y-1.5"><Label>Advance Payment</Label><Input type="number" value={currentRowData?.advancePayment || 0} onChange={e => handleChange('advancePayment', e.target.value)} /></div>
                        </div>
                        <div className="pt-4 border-t space-y-4">
                            <div><Label>Notes</Label><Textarea placeholder="e.g. Courier instructions" value={currentRowData?.notes || ''} onChange={e => handleChange('notes', e.target.value)} /></div>
                            <div className="flex flex-wrap gap-4">
                                {!isDropshipperView && (
                                    <div className="flex items-center space-x-2"><Checkbox id="cod-charge" checked={currentRowData?.applyCodCharge} onCheckedChange={c => handleChange('applyCodCharge', !!c)} /><label htmlFor="cod-charge" className="text-sm font-medium">Apply 1% COD Charge</label></div>
                                )}
                                <div className="flex items-center space-x-2"><Checkbox id="exchange-parcel" checked={currentRowData?.isExchange} onCheckedChange={c => handleChange('isExchange', !!c)} /><label htmlFor="exchange-parcel" className="text-sm font-medium text-primary">Steadfast Exchange Parcel</label></div>
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="secondary" onClick={handleCancel}>Cancel</Button>
                        <Button onClick={handleSave} disabled={isSaving}>{isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save changes</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    const renderViewOrderDialog = () => {
        if (!viewOrderData) return null;
        const statusInfo = getStatusInfo(viewOrderData.deliveryStatus);
        
        // Correct Settlement Logic: Items Total (Net) + (If not deducted ? Delivery Cost : 0) - Advance
        const netItemsTotal = viewOrderData.items.reduce((sum, item) => sum + (item.quantity * item.price) - (item.discount || 0), 0);
        const totalToCollect = netItemsTotal + (viewOrderData.deductDeliveryCost ? 0 : (Number(viewOrderData.deliveryCost) || 0)) - (Number(viewOrderData.advancePayment) || 0);
        
        return (
            <Dialog open={isViewOrderOpen} onOpenChange={setIsViewOrderOpen}>
                <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
                    <div className={cn("h-24 w-full flex items-end p-6", statusInfo.solidColor)}>
                        <div className="flex justify-between items-center w-full">
                            <div className="space-y-1">
                                <p className="text-[10px] font-black uppercase tracking-widest text-white/70">Order Protocol</p>
                                <h2 className="text-2xl font-black text-white tracking-tighter">#{viewOrderData.invoiceId}</h2>
                            </div>
                            <div className="flex items-center gap-2">
                                {viewOrderData.isExchange && (
                                    <Badge className="bg-amber-400 text-amber-950 font-black border-none">EXCHANGE</Badge>
                                )}
                                <Badge className="bg-white/20 hover:bg-white/30 text-white border-none backdrop-blur-md">
                                    {viewOrderData.deliveryStatus}
                                </Badge>
                            </div>
                        </div>
                    </div>
                    <div className="p-6 space-y-6 bg-background">
                        <section className="space-y-3">
                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary/60">Logistics & Destination</p>
                            <div className="grid gap-3">
                                <div className="flex items-center gap-3 p-3 rounded-2xl bg-muted/30 border border-border/50">
                                    <User className="h-4 w-4 text-primary/60" />
                                    <span className="text-sm font-bold tracking-tight">{viewOrderData.customerName}</span>
                                </div>
                                <div className="flex items-center gap-3 p-3 rounded-2xl bg-muted/30 border border-border/50">
                                    <Phone className="h-4 w-4 text-primary/60" />
                                    <span className="text-sm font-medium">{viewOrderData.customerContact}</span>
                                </div>
                                <div className="flex items-start gap-3 p-3 rounded-2xl bg-muted/30 border border-border/50">
                                    <MapPin className="h-4 w-4 mt-0.5 text-primary/60" />
                                    <span className="text-xs leading-relaxed opacity-80">{viewOrderData.customerAddress}</span>
                                </div>
                            </div>
                        </section>

                        <section className="space-y-3">
                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary/60">Order Manifest</p>
                            <div className="space-y-2">
                                {viewOrderData.items.map((item, idx) => (
                                    <div key={idx} className="flex justify-between items-center text-sm p-2 border-b border-dashed last:border-0">
                                        <div className="flex flex-col">
                                            <span className="font-bold tracking-tight">{item.name}</span>
                                            <span className="text-[10px] text-muted-foreground uppercase font-black">{item.supplierName || 'Store Stock'}</span>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-medium text-xs text-muted-foreground">x{item.quantity}</p>
                                            <p className="font-bold">৳{(item.price * item.quantity - (item.discount || 0)).toLocaleString()}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>

                        <section className="p-4 rounded-2xl bg-primary/5 border-2 border-primary/10">
                            <div className="space-y-2">
                                <div className="flex justify-between text-xs text-muted-foreground">
                                    <span>Items Total (Net)</span>
                                    <span>৳{netItemsTotal.toLocaleString()}</span>
                                </div>
                                {!viewOrderData.deductDeliveryCost && (
                                    <div className="flex justify-between text-xs text-muted-foreground">
                                        <span>Delivery Charge</span>
                                        <span>+ ৳{(viewOrderData.deliveryCost || 0).toLocaleString()}</span>
                                    </div>
                                )}
                                {(viewOrderData.advancePayment || 0) > 0 && (
                                    <div className="flex justify-between text-xs text-muted-foreground">
                                        <span>Advance Paid</span>
                                        <span className="text-green-600">- ৳{viewOrderData.advancePayment?.toLocaleString()}</span>
                                    </div>
                                )}
                                <div className="pt-2 border-t flex justify-between items-center">
                                    <div className="space-y-0.5">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-primary">Settlement Amount</p>
                                        <p className="text-[9px] text-muted-foreground font-bold italic">Collect from Recipient</p>
                                    </div>
                                    <p className="text-3xl font-black tracking-tighter text-primary">৳{Math.round(totalToCollect).toLocaleString()}</p>
                                </div>
                            </div>
                        </section>
                    </div>
                    <DialogFooter className="p-4 bg-muted/30 border-t flex flex-row gap-2">
                        <Button variant="ghost" onClick={() => setIsViewOrderOpen(false)} className="flex-1 rounded-xl uppercase text-[10px] font-black tracking-widest">Dismiss</Button>
                        <Button onClick={() => {
                            const details = `Order #${viewOrderData.invoiceId}\nCustomer: ${viewOrderData.customerName}\nContact: ${viewOrderData.customerContact}\nItems: ${viewOrderData.items.map(i => `${i.name} (x${i.quantity})`).join(', ')}\nTotal: ৳${Math.round(totalToCollect)}`;
                            navigator.clipboard.writeText(details);
                            toast({ title: 'Copied!', description: 'Details copied to clipboard.' });
                        }} className="flex-1 rounded-xl shadow-xl shadow-primary/20">
                            <Copy className="mr-2 h-4 w-4" /> Copy Protocol
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    const adminHeaders = [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Customer', icon: User },
        { key: 'items', label: 'Items', icon: Package },
        { key: 'resellerInfo', label: 'Store', icon: User },
        { key: 'courierInfo', label: 'Track ID', icon: Truck },
        { key: 'purchasePrice', label: 'Buy', icon: TrendingDown },
        { key: 'sellPrice', label: 'Sell', icon: TrendingUp },
        { key: 'deliveryCost', label: 'DC', icon: Truck },
        { key: 'profit', label: 'Gain', icon: DollarSign },
        { key: 'profitRatio', label: '%', icon: BadgePercent },
        { key: 'fraudCheck', label: '', icon: ShieldAlert },
        { key: 'smsStatus', label: '', icon: MessageSquare },
    ];

    const getStatusFilterClass = (status: DeliveryStatus | 'all') => {
        if (statusFilter !== status) return 'bg-muted text-muted-foreground hover:bg-muted/80';
        if(status === 'all') return 'bg-primary text-primary-foreground';
        const { solidColor } = getStatusInfo(status as DeliveryStatus);
        return `${solidColor} text-white`;
    };

    const renderCell = (order: Order, field: string) => {
        if (field === 'resellerInfo') {
            const reseller = resellers?.find(r => r.userId === order.resellerId);
            return <span className="text-xs">{reseller?.storeName || 'Store'}</span>;
        }
        if (field === 'items') {
            const hasMore = order.items.length > 1;
            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className="text-xs truncate max-w-[150px] cursor-pointer hover:text-primary flex items-center font-medium">
                            <span>{order.items[0]?.name}</span>
                            {hasMore && <span className="text-muted-foreground ml-1">+{order.items.length - 1}</span>}
                        </div>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-3 rounded-xl shadow-2xl">
                        <p className="text-[10px] font-black uppercase tracking-widest text-primary/60 mb-2">Item List</p>
                        <ul className="space-y-2">
                            {order.items.map((item, idx) => (
                                <li key={idx} className="text-xs flex justify-between border-b border-muted pb-1 last:border-0">
                                    <div className="flex flex-col"><span className="font-medium pr-2">{item.name}</span></div><span className="text-muted-foreground">x{item.quantity}</span>
                                </li>
                            ))}
                        </ul>
                    </PopoverContent>
                </Popover>
            );
        }
        if (field === 'courierInfo') {
            if (!order.courier) return <span className="text-xs text-muted-foreground">N/A</span>;
            const displayId = order.trackingId || 'PENDING';
            return (
                <span className={cn("font-bold uppercase tracking-tighter text-[10px]", order.trackingUrl ? "text-primary hover:underline cursor-pointer" : "text-muted-foreground")} onClick={() => order.trackingUrl && window.open(order.trackingUrl, '_blank')}>
                    {displayId}
                </span>
            );
        }
        if (field === 'fraudCheck') {
            const fc = order.fraudCheck;
            if (checkingFraudId === order.id) return <Loader2 className="h-4 w-4 animate-spin" />;
            if (!fc) return '-';
            const indicator = fc.indicator || 'neutral';
            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold text-white text-center cursor-pointer", indicator === 'green' ? 'bg-green-500' : indicator === 'yellow' ? 'bg-yellow-500' : 'bg-red-500')}>
                            {fc.successRate.toFixed(0)}%
                        </div>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-4 rounded-xl shadow-2xl">
                        <div className="space-y-3">
                            <p className="text-[10px] font-black uppercase tracking-widest text-primary/60">Logistics History</p>
                            <div className="grid grid-cols-2 gap-2 text-center">
                                <div className="p-2 bg-green-500/10 rounded-lg"><p className="text-[10px] font-bold text-green-600">DELIVERED</p><p className="text-lg font-black text-green-700">{fc.successfulParcelCount}</p></div>
                                <div className="p-2 bg-red-500/10 rounded-lg"><p className="text-[10px] font-bold text-green-600">CANCELLED</p><p className="text-lg font-black text-red-700">{fc.totalParcelCount - fc.successfulParcelCount}</p></div>
                            </div>
                        </div>
                    </PopoverContent>
                </Popover>
            );
        }
        if (field === 'smsStatus') {
            const status = order.smsStatus || 'Pending';
            // Dot turns green on 'Sent', red on 'Failed', slate on 'Pending'
            const color = status === 'Sent' ? 'bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.8)]' : status === 'Failed' ? 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)]' : 'bg-slate-300';
            return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div className={cn("h-2.5 w-2.5 rounded-full mx-auto border border-white/20 transition-all duration-500", color, status === 'Pending' && "animate-pulse")} />
                        </TooltipTrigger>
                        <TooltipContent className="bg-slate-900 text-white border-slate-800">
                            <p className="text-[10px] font-black uppercase tracking-widest">SMS: {status}</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'profit'].includes(field)) {
            return `৳${Number((order as any)[field] || 0).toLocaleString()}`;
        }
        if (field === 'profitRatio') return `${Number(order.profitRatio).toFixed(1)}%`;
        if (field === 'date') return format(new Date(order.date), 'dd MMM');
        return String((order as any)[field] || '');
    };

    return (
        <TooltipProvider delayDuration={0}>
            <Card className="border-none shadow-none bg-card/50 backdrop-blur-sm w-full">
                <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div><CardTitle className="text-xl font-bold">Order Hub</CardTitle><CardDescription className="text-xs">Seamless tracking.</CardDescription></div>
                        <div className="flex gap-2"><Button onClick={handleAddNew} size="sm"><PlusCircle className="h-4 w-4 mr-1.5" /> Add Order</Button>
                        <Button onClick={() => setIsScannerOpen(true)} variant="outline" size="sm" className="bg-background/50 h-9"><Barcode className="h-4 w-4 mr-2" /> Barcode</Button></div>
                    </div>
                </CardHeader>
                <CardContent className="p-0 sm:p-6">
                    <div className="px-4 sm:px-0 space-y-4 mb-6">
                        {selectedRows.length > 0 && user?.role !== 'dropshipper' && (
                            <div className="flex flex-wrap items-center gap-2 p-2.5 bg-primary/5 rounded-xl border border-primary/20 animate-in slide-in-from-top-2">
                                <span className="text-xs font-bold px-3 py-1 bg-primary text-primary-foreground rounded-full mr-2">{selectedRows.length} Selected</span>
                                
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="outline" size="sm" className="h-8 gap-1.5 bg-background"><Edit className="h-3.5 w-3.5" /> Bulk Edit</Button>
                                    </AlertDialogTrigger>
                                    {renderBulkEditModal()}
                                </AlertDialog>

                                <Button variant="outline" size="sm" onClick={() => setIsCourierDialogOpen(true)} className="h-8 gap-1.5 bg-background" disabled={isSendingToCourier}><Send className="h-3.5 w-3.5" /> Courier</Button>
                                <Button variant="outline" size="sm" onClick={() => setIsBulkSmsOpen(true)} className="h-8 gap-1.5 bg-background"><MessageSquare className="h-3.5 w-3.5" /> SMS</Button>
                                <Button variant="outline" size="sm" onClick={() => { if(selectedRows.length > 0) setInvoiceOrder(orders.find(o => o.id === selectedRows[0]) || null); }} className="h-8 gap-1.5 bg-background"><Printer className="h-3.5 w-3.5" /> Print</Button>
                                <Button variant="ghost" size="sm" onClick={() => setSelectedRows([])} className="h-8 ml-auto">Cancel</Button>
                            </div>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2">
                            <div className="relative flex-1">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input placeholder="Search Hub..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-8 h-10 rounded-lg bg-background/50" />
                            </div>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className="h-10 px-3 bg-background/50 rounded-lg flex items-center gap-2 border-primary/20"><CalendarIcon className="h-4 w-4 text-primary/60" /><span className="text-xs font-medium">{dateRangeFilter?.from ? (dateRangeFilter.to ? <>{format(dateRangeFilter.from, "dd MMM")} - {format(dateRangeFilter.to, "dd MMM")}</> : format(dateRangeFilter.from, "dd MMM")) : "Date Range"}</span></Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="end"><AppCalendar initialFocus mode="range" defaultMonth={dateRangeFilter?.from} selected={dateRangeFilter as any} onSelect={(range: any) => setDateRangeFilter(range)} numberOfMonths={2} /></PopoverContent>
                            </Popover>
                        </div>
                        <div className="flex items-center gap-2 rounded-xl bg-muted/30 p-1.5 border overflow-x-auto">
                            <Button className={cn("h-8 flex-shrink-0 px-4 rounded-lg", getStatusFilterClass('all'))} size="sm" onClick={() => setStatusFilter('all')}><List className="h-4 w-4 mr-1.5" />All</Button>
                            {['Unapproved', 'Processing', 'Confirmed', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned', 'Walk-in Customer'].map(s => (
                                <Button key={s} className={cn("h-8 flex-shrink-0 px-4 rounded-lg", getStatusFilterClass(s as DeliveryStatus))} size="sm" onClick={() => setStatusFilter(s as DeliveryStatus)}>{s === 'Assigned to Delivery Man' ? 'Assigned' : s}</Button>
                            ))}
                        </div>
                    </div>
                    <div className="overflow-x-auto border-t bg-background/30 w-full rounded-b-xl">
                        <Table className="w-full">
                            <TableHeader>
                                <TableRow className="bg-muted/50">
                                    <TableHead className="w-[40px] pl-4"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} /></TableHead>
                                    {adminHeaders.map(h => (<TableHead key={h.key} className="whitespace-nowrap text-[11px] font-bold uppercase tracking-widest py-4"><div className="flex items-center gap-2">{h.icon && <h.icon className="h-3.5 w-3.5 text-primary/60" />}{h.label}</div></TableHead>))}
                                    <TableHead className="text-right pr-4">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOrders.map(order => {
                                    const statusInfo = getStatusInfo(order.deliveryStatus);
                                    return (
                                        <TableRow key={order.id} className={cn("transition-colors group", statusInfo.rowColor)}>
                                            <TableCell className="pl-4"><Checkbox checked={selectedRows.includes(order.id)} onCheckedChange={(c) => handleRowSelect(order.id, !!c)} /></TableCell>
                                            {adminHeaders.map(h => (<TableCell key={h.key} className="py-3.5 text-xs whitespace-nowrap">{renderCell(order, h.key)}</TableCell>))}
                                            <TableCell className="text-right pr-4">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-[180px] bg-background/95 backdrop-blur-md">
                                                        <DropdownMenuItem onClick={() => handleEdit(order)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                                        {user?.role !== 'dropshipper' && <DropdownMenuItem onClick={() => handleCheckFraud(order)} disabled={checkingFraudId === order.id}>{checkingFraudId === order.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldAlert className="mr-2 h-4 w-4" />}Check Fraud</DropdownMenuItem>}
                                                        <DropdownMenuItem onClick={() => { setViewOrderData(order); setIsViewOrderOpen(true); }}><View className="mr-2 h-4 w-4" /> View Order</DropdownMenuItem>
                                                        {user?.role !== 'dropshipper' && <DropdownMenuItem onClick={() => { setSelectedRows([order.id]); setIsCourierDialogOpen(true); }}><Truck className="mr-2 h-4 w-4" /> Courier</DropdownMenuItem>}
                                                        <DropdownMenuItem onClick={() => setInvoiceOrder(order)}><FileText className="mr-2 h-4 w-4" /> Invoice</DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => handleSendSmsAction(order)}><MessageSquare className="mr-2 h-4 w-4" /> Send SMS</DropdownMenuItem>
                                                        <DropdownMenuSeparator /><DropdownMenuItem onClick={() => handleDelete(order.id)} className="text-destructive focus:text-destructive focus:bg-destructive/10"><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
            {renderEditDialog()}
            {renderViewOrderDialog()}
            {invoiceOrder && <InvoiceDialog isOpen={!!invoiceOrder} onOpenChange={() => setInvoiceOrder(null)} order={invoiceOrder} resellers={resellers} />}
            {isScannerOpen && <BarcodeScannerDialog isOpen={isScannerOpen} onOpenChange={setIsScannerOpen} onScan={onBarcodeScanned} />}
            <Dialog open={isBulkSmsOpen} onOpenChange={(open) => { setIsBulkSmsOpen(open); if(!open) setBulkSmsMessage(''); }}>
                <DialogContent className="rounded-2xl">
                    <DialogHeader><DialogTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" /> SMS Preview</DialogTitle><DialogDescription>Recipients: {selectedRows.length}</DialogDescription></DialogHeader>
                    <div className="py-4"><Textarea placeholder="Broadcast message..." value={bulkSmsMessage} onChange={e => setBulkSmsMessage(e.target.value)} rows={6} /></div>
                    <DialogFooter><Button variant="outline" onClick={() => setIsBulkSmsOpen(false)}>Cancel</Button><Button onClick={handleSendBulkSms} disabled={isSendingSms || !bulkSmsMessage.trim()}>{isSendingSms ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Send SMS</Button></DialogFooter>
                </DialogContent>
            </Dialog>
            <AlertDialog open={isCourierDialogOpen} onOpenChange={setIsCourierDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Dispatch Protocol</AlertDialogTitle><AlertDialogDescription>Send {selectedRows.length} order(s) to {selectedCourier}?</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setSelectedRows([])} disabled={isSendingToCourier}>Abort</AlertDialogCancel>
                        <AlertDialogAction onClick={handleSendToCourier} disabled={isSendingToCourier}>{isSendingToCourier && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirm Dispatch</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </TooltipProvider>
    );
}
