'use client';

import { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Upload, Download, FileSpreadsheet, Edit, ChevronDown, Search, Barcode, Truck, Printer, Calendar, Package, Hash, TrendingUp, TrendingDown, Activity, DollarSign, BadgePercent, User, Phone, Filter, List, PackageCheck, Hourglass, PackageX, RotateCcw, X, ShieldQuestion, UserCheck, Send, Link2, MessageSquare, AlertCircle, Sparkles, Loader2, Copy, View, CalendarIcon, ShieldAlert, Palette, ArrowLeftRight } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import type { Order, Expense, InventoryItem, OrderItem, Supplier, DeliveryStatus, CashTransaction, Customer, Courier, WhatsAppStatus, Reseller, User as AppUser, SMSStatus } from '@/types';
import { useToast } from "@/hooks/use-toast";
import InvoiceDialog from '@/components/dashboard/invoice-dialog';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { ProductSearchCombobox } from '@/components/dashboard/product-search-combobox';
import { db } from '@/lib/firebase';
import { doc, setDoc, deleteDoc, collection, writeBatch, onSnapshot, getDocs, query, where, orderBy, limit, updateDoc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format, subDays } from 'date-fns';
import { AppCalendar } from '@/components/ui/app-calendar';
import { getIntegration } from '@/lib/integrations';
import dynamic from 'next/dynamic';

const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p className="text-xs p-2">Loading scanner...</p>,
});

const calculateDerivedFields = (order: Partial<Order>): { purchasePrice: number; sellPrice: number; resellerProfit: number; profit: number; profitRatio: number; codCharge: number; } => {
    const items = order.items || [];
    const purchaseTotal = items.reduce((sum, item) => sum + ((item.purchasePrice || 0) * (item.quantity || 0)), 0);
    const sellTotal = items.reduce((sum, item) => sum + ((item.price || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
    
    const advancePayment = Number(order.advancePayment) || 0;
    const isCodApplicable = order.deliveryStatus === 'Delivered' && order.applyCodCharge !== false;
    const codCharge = isCodApplicable ? (sellTotal - advancePayment) * 0.01 : 0;
    
    let orderProfit = 0;
    let resellerProfit = 0;
    const status = order.deliveryStatus;

    if (status !== 'Cancelled' && status !== 'Failed' && status !== 'Returned') {
        if (order.type === 'dropship') {
            const resellerPriceTotal = items.reduce((sum, item) => sum + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
            resellerProfit = sellTotal - resellerPriceTotal;
            orderProfit = resellerPriceTotal - purchaseTotal;
        } else {
            orderProfit = sellTotal - purchaseTotal;
        }
    }
    
    const adCost = Number(order.distributedAdCost) || 0;
    const otherExp = Number(order.otherExpenses) || 0;
    const netProfit = orderProfit - adCost - otherExp;
    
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
        case 'Sent to Courier': return { color: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-300', solidColor: 'bg-cyan-600', icon: Send, rowColor: 'bg-blue-500/5' };
        case 'Confirmed': return { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300', solidColor: 'bg-blue-600', icon: Hourglass, rowColor: 'bg-blue-500/5' };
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
    const [editingRowId, setEditingRowId] = useState<string | null>(null);
    const [currentRowData, setCurrentRowData] = useState<Partial<Order> | null>(null);
    const { toast } = useToast();
    const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<DeliveryStatus | 'all'>('all');
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [customers, setCustomers] = useState<Customer[]>([]);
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
    
    // Bulk SMS states
    const [isBulkSmsOpen, setIsBulkSmsOpen] = useState(false);
    const [bulkSmsMessage, setBulkSmsMessage] = useState('');
    const [isSendingSms, setIsSendingSms] = useState(false);
    
    useEffect(() => {
        if (searchParams.get('add-order') === 'true') {
            handleAddNew();
            const params = new URLSearchParams(searchParams.toString());
            params.delete('add-order');
            router.replace(`?${params.toString()}`);
        }
    }, [searchParams, router]);

    useEffect(() => {
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        const unsubCustomers = onSnapshot(collection(db, 'customers'), (snapshot) => {
            setCustomers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer)));
        });
        return () => { unsubSuppliers(); unsubCustomers(); };
    }, []);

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
    
    const handleEdit = useCallback((order: Order) => {
        setCustomProductFlags({});
        setEditingRowId(order.id);
        setCurrentRowData(JSON.parse(JSON.stringify(order)));
    }, []);

    const handleCancel = () => {
        setEditingRowId(null);
        setCurrentRowData(null);
        setCustomProductFlags({});
    };

    const handleViewOrder = (order: Order) => {
        setViewOrderData(order);
        setIsViewOrderOpen(true);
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

    const handleSave = async () => {
        if (!currentRowData) return;
        setIsSaving(true);
        try {
            const finalData = { ...currentRowData, ...calculateDerivedFields(currentRowData) } as Order;
            const batch = writeBatch(db);
            const orderId = finalData.id && finalData.id !== 'new_order' ? finalData.id : doc(collection(db, 'orders')).id;
            
            for (const item of finalData.items || []) {
                if (customProductFlags[item.id]) {
                    const newProductRef = doc(collection(db, 'inventory'));
                    batch.set(newProductRef, {
                        name: item.name,
                        sku: `CUSTOM-${Date.now()}`,
                        barcode: `CUSTOM-${Date.now()}`,
                        quantity: 0,
                        purchasePrice: item.purchasePrice,
                        sellPrice: item.price,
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

    const handleSendSmsAction = async (order: Order) => {
        setSelectedRows([order.id]);
        setIsBulkSmsOpen(true);
        setIsSendingSms(true);
        try {
            const smsConfig = await getIntegration('sms');
            const status = order.deliveryStatus;
            
            // Try to find a status-specific template first, fallback to master template
            let template = smsConfig?.statusTemplates?.[status] || smsConfig?.template || "প্রিয় {{name}}, আপনার {{order_id}} নম্বর অর্ডারটি প্যাকেট করা হচ্ছে। ধন্যবাদ, {{brand}}।";
            
            // Replace placeholders for preview
            const productList = order.items.map(i => i.name).join(', ');
            const brand = smsConfig?.brandName || 'ARTRONYX';
            const codAmount = order.sellPrice + (order.deductDeliveryCost ? 0 : order.deliveryCost) - (order.advancePayment || 0);

            const preview = template
                .replace(/{{name}}/g, order.customerName)
                .replace(/{{order_id}}/g, String(order.invoiceId))
                .replace(/{{product_list}}/g, productList)
                .replace(/{{status}}/g, order.deliveryStatus)
                .replace(/{{brand}}/g, brand)
                .replace(/{{cod_amount}}/g, String(codAmount))
                .replace(/{{tracking_code}}/g, order.trackingCode || 'N/A')
                .replace(/{{tracking_link}}/g, order.trackingUrl || 'N/A');
            
            setBulkSmsMessage(preview);
        } catch (e) {
            setBulkSmsMessage(`Hello ${order.customerName}, your order #${order.invoiceId} is ${order.deliveryStatus}.`);
        } finally {
            setIsSendingSms(false);
        }
    };

    const handleSendToCourier = async () => {
        setIsSendingToCourier(true);
        try {
            const response = await fetch('/api/send-to-courier', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderIds: selectedRows, courier: selectedCourier })
            });
            const result = await response.json();
            if (response.ok) {
                toast({ title: 'Success', description: `${result.results.filter((r:any)=>r.success).length} orders sent to courier.` });
                setIsCourierDialogOpen(false);
                setSelectedRows([]);
            } else {
                toast({ variant: 'destructive', title: 'Error', description: result.error });
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Communication Error', description: error.message });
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

            if (response.ok) {
                toast({ title: 'Bulk SMS Sent', description: `Messages sent to ${phones.length} customers.` });
                setIsBulkSmsOpen(false);
                setBulkSmsMessage('');
                setSelectedRows([]);
            } else {
                toast({ variant: 'destructive', title: 'SMS Failed', description: 'Could not complete bulk SMS job.' });
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        } finally {
            setIsSendingSms(false);
        }
    };

    const onBarcodeScanned = (barcode: string) => {
        setIsScannerOpen(false);
        const product = inventory.find(item => item.barcode === barcode || item.sku === barcode);
        if (product) {
            setSearchQuery(barcode);
            toast({ title: "Product Found", description: `${product.name} matching barcode found.` });
        } else {
            toast({ variant: 'destructive', title: "Not Found", description: `No product matches barcode ${barcode}.` });
        }
    };

    const isAdminView = user?.role !== 'dropshipper';

    const adminHeaders = [
        { key: 'date', label: 'Date', icon: Calendar, tooltip: 'Order creation date' },
        { key: 'invoiceId', label: 'Inv', icon: Hash, tooltip: 'Unique Invoice ID' },
        { key: 'customerName', label: 'Customer', icon: User, tooltip: 'Customer Name and basic profile' },
        { key: 'items', label: 'Items', icon: Package, tooltip: 'List of products in this order' },
        { key: 'resellerInfo', label: 'Store', icon: User, tooltip: 'Dropshipper store source' },
        { key: 'courierInfo', label: 'Track ID', icon: Truck, tooltip: 'Courier tracking information' },
        { key: 'purchasePrice', label: 'Buy', icon: TrendingDown, tooltip: 'Total purchase cost' },
        { key: 'sellPrice', label: 'Sell', icon: TrendingUp, tooltip: 'Total selling price' },
        { key: 'deliveryCost', label: 'DC', icon: Truck, tooltip: 'Delivery charge applied' },
        { key: 'profit', label: 'Gain', icon: DollarSign, tooltip: 'Net profit from this order' },
        { key: 'profitRatio', label: '%', icon: BadgePercent, tooltip: 'Profit percentage' },
        { key: 'fraudCheck', label: '', icon: ShieldAlert, tooltip: 'Customer fraud/delivery record' },
        { key: 'smsStatus', label: '', icon: MessageSquare, tooltip: 'SMS Notification Status' },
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
            const content = <span className="text-xs">{reseller?.storeName || 'Store'}</span>;
            if (!reseller) return content;
            return (
                <TooltipProvider delayDuration={0}>
                    <Tooltip>
                        <TooltipTrigger asChild><div className="cursor-pointer">{content}</div></TooltipTrigger>
                        <TooltipContent className="bg-slate-900 text-white border-slate-800">
                            <p className="font-bold">{reseller.storeName}</p>
                            <p className="text-[10px] opacity-70">UID: {reseller.userId}</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
        if (field === 'items') {
            const hasMore = order.items.length > 1;
            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className="text-xs truncate max-w-[150px] cursor-pointer hover:underline decoration-primary/30 underline-offset-2">
                            <span>{order.items[0]?.name}</span>
                            {hasMore && <span className="text-muted-foreground ml-1 font-medium text-[10px]">+{order.items.length - 1} more</span>}
                        </div>
                    </PopoverTrigger>
                    <PopoverContent className="bg-slate-950 text-white p-4 rounded-xl border-slate-800 shadow-2xl w-64" align="start">
                        <p className="text-[10px] font-black uppercase tracking-widest text-primary/60 border-b border-white/10 pb-2 mb-3">Order Manifest</p>
                        <ul className="space-y-2.5">
                            {order.items.map((item, idx) => (
                                <li key={idx} className="text-[11px] flex items-start gap-2.5">
                                    <div className="h-4 w-4 rounded bg-primary/20 flex items-center justify-center text-[10px] font-bold text-primary shrink-0">{item.quantity}</div>
                                    <div className="flex flex-col">
                                        <span className="font-bold leading-tight">{item.name}</span>
                                        {item.color && <span className="text-[9px] uppercase tracking-tighter opacity-60">Color: {item.color}</span>}
                                    </div>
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
            const content = (
                <span className={cn(
                    "font-bold uppercase tracking-tighter text-[10px]",
                    order.trackingUrl ? "text-primary hover:underline cursor-pointer" : "text-muted-foreground"
                )}>
                    {displayId}
                </span>
            );

            return (
                <TooltipProvider delayDuration={0}>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div 
                                className="flex flex-col cursor-pointer" 
                                onClick={(e) => {
                                    if (order.trackingUrl) {
                                        e.stopPropagation();
                                        window.open(order.trackingUrl, '_blank');
                                    }
                                }}
                            >
                                {content}
                            </div>
                        </TooltipTrigger>
                        <TooltipContent className="bg-slate-900 text-white border-slate-800">
                            <p className="font-bold">Courier: {order.courier}</p>
                            <p className="text-[10px] opacity-70">ID: {displayId}</p>
                            {order.trackingUrl && <p className="text-[9px] text-primary-foreground/70 mt-1 font-medium">Click to track parcel →</p>}
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
        if (field === 'fraudCheck') {
            const fc = order.fraudCheck;
            if (checkingFraudId === order.id) return <Loader2 className="h-4 w-4 animate-spin" />;
            if (!fc) return '-';
            const indicator = fc.indicator || 'neutral';
            const successRate = fc.successRate || 0;
            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold text-white text-center cursor-pointer shadow-sm hover:scale-105 transition-transform", indicator === 'green' ? 'bg-green-500' : indicator === 'yellow' ? 'bg-yellow-500' : 'bg-red-500')}>
                            {successRate.toFixed(0)}%
                        </div>
                    </PopoverTrigger>
                    <PopoverContent className="bg-slate-950 text-white border-slate-800 p-4 rounded-xl shadow-2xl w-56" align="center">
                        <div className="space-y-3">
                            <p className="font-black text-[10px] uppercase tracking-widest border-b border-white/10 pb-2 mb-1">Logistics Record</p>
                            <div className="flex justify-between items-center bg-emerald-500/10 p-2 rounded-lg border border-emerald-500/20">
                                <span className="text-[10px] font-bold text-emerald-400">SUCCESS</span>
                                <span className="text-sm font-black text-emerald-400">{fc.successfulParcelCount || 0}</span>
                            </div>
                            <div className="flex justify-between items-center bg-rose-500/10 p-2 rounded-lg border border-rose-500/20">
                                <span className="text-[10px] font-bold text-rose-400">CANCELLED</span>
                                <span className="text-sm font-black text-rose-400">{(fc.totalParcelCount || 0) - (fc.successfulParcelCount || 0)}</span>
                            </div>
                            <p className="text-center font-black text-xs pt-1 tracking-tighter">
                                {fc.totalParcelCount || 0} / {fc.successfulParcelCount || 0} Delivered
                            </p>
                        </div>
                    </PopoverContent>
                </Popover>
            );
        }
        if (field === 'smsStatus') {
            const color = order.smsStatus === 'Sent' ? 'bg-green-500' : order.smsStatus === 'Failed' ? 'bg-red-500' : 'bg-muted';
            return (
                <TooltipProvider delayDuration={0}>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div className={cn("h-2.5 w-2.5 rounded-full mx-auto cursor-pointer", color)} />
                        </TooltipTrigger>
                        <TooltipContent className="bg-slate-900 text-white border-slate-800">
                            <p className="text-xs font-bold uppercase tracking-tighter">SMS: {order.smsStatus || 'Pending'}</p>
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

    const renderViewOrderDialog = () => {
        if (!viewOrderData) return null;
        const subtotal = viewOrderData.items.reduce((s, i) => s + (i.price * i.quantity), 0);
        const total = subtotal + (viewOrderData.deliveryCost || 0) + (viewOrderData.codCharge || 0) - (viewOrderData.advancePayment || 0);
        
        return (
            <Dialog open={isViewOrderOpen} onOpenChange={setIsViewOrderOpen}>
                <DialogContent className="max-w-xl rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-bold flex items-center gap-2">
                            <FileText className="h-6 w-6 text-primary" />
                            Order Protocol: #{viewOrderData.invoiceId}
                        </DialogTitle>
                        <DialogDescription>Snapshot generated on {format(new Date(), 'PPp')}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-6 py-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-4 bg-muted/30 rounded-xl border border-border/50">
                                <p className="text-[10px] font-black uppercase tracking-widest text-primary/60 mb-2">Customer Profile</p>
                                <p className="font-bold text-sm">{viewOrderData.customerName}</p>
                                <p className="text-xs opacity-70">{viewOrderData.customerContact}</p>
                                <p className="text-[11px] mt-2 leading-relaxed">{viewOrderData.customerAddress}</p>
                            </div>
                            <div className="p-4 bg-muted/30 rounded-xl border border-border/50">
                                <p className="text-[10px] font-black uppercase tracking-widest text-primary/60 mb-2">Logistics State</p>
                                <div className="flex items-center gap-2 mb-2">
                                    <div className={cn("h-2.5 w-2.5 rounded-full", getStatusInfo(viewOrderData.deliveryStatus).solidColor)} />
                                    <span className="text-xs font-black uppercase tracking-tighter">{viewOrderData.deliveryStatus}</span>
                                </div>
                                <p className="text-[11px] font-bold">Courier: {viewOrderData.courier || 'PENDING'}</p>
                                <p className="text-[11px] opacity-70 font-mono">ID: {viewOrderData.trackingId || 'N/A'}</p>
                            </div>
                        </div>

                        <div className="rounded-xl border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead className="text-[10px] font-bold">MANIFEST ITEM</TableHead>
                                        <TableHead className="text-center text-[10px] font-bold">QTY</TableHead>
                                        <TableHead className="text-right text-[10px] font-bold">VAL</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {viewOrderData.items.map((item, idx) => (
                                        <TableRow key={idx}>
                                            <TableCell className="text-xs font-medium">
                                                {item.name}
                                                {item.color && <span className="ml-2 px-1.5 py-0.5 bg-muted rounded text-[9px] uppercase font-bold">{item.color}</span>}
                                            </TableCell>
                                            <TableCell className="text-center text-xs font-bold">{item.quantity}</TableCell>
                                            <TableCell className="text-right text-xs font-black">৳{(item.price * item.quantity).toLocaleString()}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>

                        <div className="p-4 bg-slate-950 text-white rounded-xl shadow-lg">
                            <div className="space-y-2 text-xs">
                                <div className="flex justify-between opacity-60"><span>Subtotal Flow</span><span>৳{subtotal.toLocaleString()}</span></div>
                                <div className="flex justify-between opacity-60"><span>Transit Fee</span><span>+ ৳{viewOrderData.deliveryCost.toLocaleString()}</span></div>
                                {viewOrderData.advancePayment > 0 && <div className="flex justify-between text-emerald-400"><span>Advance Credit</span><span>- ৳{viewOrderData.advancePayment.toLocaleString()}</span></div>}
                                <Separator className="bg-white/10 my-2" />
                                <div className="flex justify-between items-baseline pt-1">
                                    <span className="font-black uppercase tracking-widest text-[10px] text-primary">Payable Settlement</span>
                                    <span className="text-xl font-black tracking-tighter">৳{total.toLocaleString()}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setIsViewOrderOpen(false)}>Dismiss</Button>
                        <Button onClick={() => {
                            const details = `Order #${viewOrderData.invoiceId}\nCustomer: ${viewOrderData.customerName}\nItems: ${viewOrderData.items.map(i => i.name).join(', ')}\nTotal: ৳${total.toLocaleString()}`;
                            navigator.clipboard.writeText(details);
                            toast({ title: 'Protocol Copied', description: 'Order manifest saved to clipboard.' });
                        }}>
                           <Copy className="mr-2 h-4 w-4" /> Copy Manifest
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    return (
        <TooltipProvider delayDuration={0}>
            <Card className="border-none shadow-none bg-card/50 backdrop-blur-sm w-full">
                <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                            <CardTitle className="text-xl font-bold">Order Management</CardTitle>
                            <CardDescription className="text-xs">Seamless tracking of your business lifecycle.</CardDescription>
                        </div>
                        <div className="flex gap-2">
                            <Button onClick={handleAddNew} size="sm" className="gap-1.5"><PlusCircle className="h-4 w-4" /> Add Order</Button>
                            <Button onClick={() => setIsScannerOpen(true)} variant="outline" size="sm" className="bg-background/50 h-9">
                                <Barcode className="h-4 w-4 mr-2" /> Barcode
                            </Button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0 sm:p-6">
                    <div className="px-4 sm:px-0 space-y-4 mb-6">
                        {selectedRows.length > 0 && isAdminView && (
                            <div className="flex flex-wrap items-center gap-2 p-2.5 bg-primary/5 rounded-xl border border-primary/20 animate-in slide-in-from-top-2 duration-300">
                                <span className="text-xs font-bold px-3 py-1 bg-primary text-primary-foreground rounded-full mr-2">{selectedRows.length} Selected</span>
                                <Button variant="outline" size="sm" onClick={() => setIsCourierDialogOpen(true)} className="h-8 gap-1.5 bg-background"><Send className="h-3.5 w-3.5" /> Courier</Button>
                                <Button variant="outline" size="sm" onClick={async () => { 
                                    setIsBulkSmsOpen(true); 
                                    setIsSendingSms(true);
                                    try {
                                        const smsConfig = await getIntegration('sms');
                                        setBulkSmsMessage(smsConfig?.template || "প্রিয় কাস্টমার, আপনার অর্ডারটি প্রসেসিং করা হচ্ছে। ধন্যবাদ, ARTRONYX।");
                                    } catch(e) {
                                        setBulkSmsMessage("প্রিয় কাস্টমার, আপনার অর্ডারটি প্রসেসিং করা হচ্ছে। ধন্যবাদ, ARTRONYX।");
                                    } finally {
                                        setIsSendingSms(false);
                                    }
                                }} className="h-8 gap-1.5 bg-background"><MessageSquare className="h-3.5 w-3.5" /> SMS</Button>
                                <Button variant="outline" size="sm" onClick={() => { /* Bulk Print logic */ }} className="h-8 gap-1.5 bg-background"><Printer className="h-3.5 w-3.5" /> Print</Button>
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="destructive" size="sm" className="h-8 gap-1.5"><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>Execute Deletion?</AlertDialogTitle>
                                            <AlertDialogDescription>Remove {selectedRows.length} selected orders from the manifest?</AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>Abort</AlertDialogCancel>
                                            <AlertDialogAction onClick={() => { /* Bulk Delete logic */ }}>Execute</AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                                <Button variant="ghost" size="sm" onClick={() => setSelectedRows([])} className="h-8 ml-auto">Cancel selection</Button>
                            </div>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2">
                            <div className="relative flex-1">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input placeholder="Search manifest..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-8 bg-background/50 h-10 rounded-lg" />
                            </div>
                            <Popover>
                                <PopoverTrigger asChild>
                                  <Button variant={"outline"} className="w-full sm:w-auto justify-start text-left font-normal bg-background/50 h-10 rounded-lg">
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {dateRangeFilter?.from ? format(dateRangeFilter.from, "LLL dd") : "Filter Date"}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="end">
                                  <AppCalendar mode="range" selected={dateRangeFilter as any} onSelect={(r:any) => setDateRangeFilter(r)} />
                                </PopoverContent>
                            </Popover>
                        </div>
                        
                        <div className="flex items-center gap-2 rounded-xl bg-muted/30 p-1.5 overflow-x-auto no-scrollbar border">
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5 px-4 rounded-lg", getStatusFilterClass('all'))} size="sm" onClick={() => setStatusFilter('all')}><List className="h-4 w-4" />All</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5 px-4 rounded-lg", getStatusFilterClass('Unapproved'))} size="sm" onClick={() => setStatusFilter('Unapproved')}><ShieldQuestion className="h-4 w-4" />Unapproved</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5 px-4 rounded-lg", getStatusFilterClass('Processing'))} size="sm" onClick={() => setStatusFilter('Processing')}><Hourglass className="h-4 w-4" />Processing</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5 px-4 rounded-lg", getStatusFilterClass('Sent to Courier'))} size="sm" onClick={() => setStatusFilter('Sent to Courier')}><Send className="h-4 w-4" />Sent</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5 px-4 rounded-lg", getStatusFilterClass('Delivered'))} size="sm" onClick={() => setStatusFilter('Delivered')}><PackageCheck className="h-4 w-4" />Delivered</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5 px-4 rounded-lg", getStatusFilterClass('Cancelled'))} size="sm" onClick={() => setStatusFilter('Cancelled')}><PackageX className="h-4 w-4" />Cancelled</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5 px-4 rounded-lg", getStatusFilterClass('Returned'))} size="sm" onClick={() => setStatusFilter('Returned')}><RotateCcw className="h-4 w-4" />Returned</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5 px-4 rounded-lg", getStatusFilterClass('Walk-in Customer'))} size="sm" onClick={() => setStatusFilter('Walk-in Customer')}><UserCheck className="h-4 w-4" />Walk-in</Button>
                        </div>
                    </div>

                    <div className="overflow-x-auto border-t bg-background/30 w-full rounded-b-xl">
                        <Table className="w-full">
                            <TableHeader>
                                <TableRow className="bg-muted/50">
                                    <TableHead className="w-[40px] pl-4"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} /></TableHead>
                                    {adminHeaders.map(h => (
                                        <TableHead key={h.key} className="whitespace-nowrap text-[11px] font-bold uppercase tracking-widest py-4">
                                            <TooltipProvider delayDuration={0}>
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <div className="flex items-center gap-1.5 cursor-pointer">
                                                            {h.icon && <h.icon className="h-3.5 w-3.5 text-primary/60" />}
                                                            {h.label}
                                                        </div>
                                                    </TooltipTrigger>
                                                    <TooltipContent className="bg-slate-900 text-white border-slate-800">
                                                        <p>{h.tooltip}</p>
                                                    </TooltipContent>
                                                </Tooltip>
                                            </TooltipProvider>
                                        </TableHead>
                                    ))}
                                    <TableHead className="text-right pr-4">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOrders.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={adminHeaders.length + 2} className="h-32 text-center text-muted-foreground">
                                            No matching orders found.
                                        </TableCell>
                                    </TableRow>
                                ) : filteredOrders.map(order => {
                                    const statusInfo = getStatusInfo(order.deliveryStatus);
                                    return (
                                        <TableRow key={order.id} className={cn("transition-colors group", statusInfo.rowColor)}>
                                            <TableCell className="pl-4"><Checkbox checked={selectedRows.includes(order.id)} onCheckedChange={(c) => handleRowSelect(order.id, !!c)} /></TableCell>
                                            {adminHeaders.map(h => (
                                                <TableCell key={h.key} className="py-3.5 text-xs whitespace-nowrap truncate max-w-[120px]">
                                                    {renderCell(order, h.key)}
                                                </TableCell>
                                            ))}
                                            <TableCell className="text-right pr-4">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"><MoreHorizontal className="h-4 w-4" /></Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuPortal>
                                                        <DropdownMenuContent align="end" className="w-[180px] bg-background/95 backdrop-blur-md">
                                                            <DropdownMenuItem onClick={() => handleEdit(order)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => handleCheckFraud(order)} disabled={checkingFraudId === order.id}>
                                                                {checkingFraudId === order.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldAlert className="mr-2 h-4 w-4" />}
                                                                Check Fraud
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onSelect={(e) => { e.preventDefault(); handleViewOrder(order); }}><View className="mr-2 h-4 w-4" /> View Order</DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => { setSelectedRows([order.id]); setIsCourierDialogOpen(true); }}><Truck className="mr-2 h-4 w-4" /> Courier</DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => setInvoiceOrder(order)}><FileText className="mr-2 h-4 w-4" /> Invoice</DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => handleSendSmsAction(order)}><MessageSquare className="mr-2 h-4 w-4" /> Send SMS</DropdownMenuItem>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem onClick={() => handleDelete(order.id)} className="text-destructive focus:text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenuPortal>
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

            <Dialog open={!!editingRowId} onOpenChange={(open) => !open && !isSaving && handleCancel()}>
                <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-bold tracking-tight">{currentRowData?.id && currentRowData?.id !== 'new_order' ? 'Edit Order' : 'New Order'}</DialogTitle>
                        <DialogDescription>Invoice Protocol: #{currentRowData?.invoiceId}</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-6 py-4">
                        <div className="space-y-4">
                            <Label className="text-xs font-bold uppercase tracking-widest text-primary/60">Customer Information</Label>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1.5"><Label>Name</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} /></div>
                                <div className="space-y-1.5"><Label>Phone</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} /></div>
                                <div className="md:col-span-2 space-y-1.5"><Label>Full Address</Label><Input value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} /></div>
                                <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={currentRowData?.date || ''} onChange={(e) => handleChange('date', e.target.value)} /></div>
                                <div className="space-y-1.5">
                                    <Label>Status</Label>
                                    <Select value={currentRowData?.deliveryStatus} onValueChange={(val: any) => handleChange('deliveryStatus', val)}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Processing">Processing</SelectItem>
                                            <SelectItem value="Confirmed">Confirmed</SelectItem>
                                            <SelectItem value="Sent to Courier">Sent to Courier</SelectItem>
                                            <SelectItem value="Delivered">Delivered</SelectItem>
                                            <SelectItem value="Cancelled">Cancelled</SelectItem>
                                            <SelectItem value="Returned">Returned</SelectItem>
                                            <SelectItem value="Walk-in Customer">Walk-in Customer</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </div>

                        <Separator />

                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-bold uppercase tracking-widest text-primary/60">Order Items</Label>
                                <div className="flex gap-2">
                                    <Button variant="outline" size="sm" onClick={() => setIsScannerOpen(true)} className="rounded-full h-8 w-8 p-0"><Barcode className="h-4 w-4" /></Button>
                                    <Button variant="outline" size="sm" onClick={handleAddItem} className="rounded-full h-8 w-8 p-0"><PlusCircle className="h-4 w-4" /></Button>
                                </div>
                            </div>
                            {currentRowData?.items?.map((item) => (
                                <div key={item.id} className="grid grid-cols-12 gap-3 items-start p-4 rounded-xl bg-muted/20 border border-border/50">
                                    <div className="col-span-12 lg:col-span-4 space-y-2">
                                        <ProductSearchCombobox inventory={inventory} onSelect={(p) => handleProductSelect(item.id, p)} value={item.name} />
                                        <div className="flex items-center space-x-2 pt-1">
                                            <Checkbox id={`custom-${item.id}`} checked={!!customProductFlags[item.id]} onCheckedChange={(c) => setCustomProductFlags(prev => ({...prev, [item.id]: !!c}))} />
                                            <label htmlFor={`custom-${item.id}`} className="text-[10px] font-bold uppercase cursor-pointer">New Item</label>
                                        </div>
                                    </div>
                                    <div className="col-span-4 lg:col-span-1 space-y-1">
                                        <Label className="text-[10px] font-bold text-muted-foreground uppercase">Qty</Label>
                                        <Input type="number" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-8" />
                                    </div>
                                    <div className="col-span-4 lg:col-span-2 space-y-1">
                                        <Label className="text-[10px] font-bold text-muted-foreground uppercase">Price</Label>
                                        <Input type="number" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-8" />
                                    </div>
                                    <div className="col-span-4 lg:col-span-2 space-y-1">
                                        <Label className="text-[10px] font-bold text-muted-foreground uppercase">Buy</Label>
                                        <Input type="number" value={item.purchasePrice} onChange={e => handleItemChange(item.id, 'purchasePrice', e.target.value)} className="h-8" />
                                    </div>
                                    <div className="col-span-6 lg:col-span-2 space-y-1">
                                        <Label className="text-[10px] font-bold text-muted-foreground uppercase">Supplier</Label>
                                        <Select value={item.supplierName || ''} onValueChange={(v) => handleItemChange(item.id, 'supplierName', v)}>
                                            <SelectTrigger className="h-8"><SelectValue placeholder="Select" /></SelectTrigger>
                                            <SelectContent>
                                                {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="col-span-4 lg:col-span-1 space-y-1">
                                        <Label className="text-[10px] font-bold text-muted-foreground uppercase">Color</Label>
                                        <Input value={item.color || ''} onChange={e => handleItemChange(item.id, 'color', e.target.value)} className="h-8" placeholder="Color" />
                                    </div>
                                    <div className="col-span-2 lg:col-span-1 flex items-end justify-end h-full">
                                        <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} className="h-8 w-8 text-destructive" disabled={(currentRowData?.items?.length || 0) <= 1}><X className="h-4 w-4" /></Button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <Separator />

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            <div className="space-y-4">
                                <Label className="text-xs font-bold uppercase tracking-widest text-primary/60">Shipping</Label>
                                <div className="space-y-1.5"><Label>Transit Cost</Label><Input type="number" value={currentRowData?.deliveryCost || 0} onChange={(e) => handleChange('deliveryCost', e.target.value)} /></div>
                                <div className="flex items-center space-x-2">
                                    <Checkbox id="deduct-dc" checked={currentRowData?.deductDeliveryCost} onCheckedChange={(c) => handleChange('deductDeliveryCost', !!c)} />
                                    <Label htmlFor="deduct-dc" className="text-xs">Deduct from Profit</Label>
                                </div>
                                <div className="flex items-center space-x-2 pt-2">
                                    <Checkbox id="is-exchange" checked={currentRowData?.isExchange} onCheckedChange={(c) => handleChange('isExchange', !!c)} />
                                    <Label htmlFor="is-exchange" className="text-xs font-bold flex items-center gap-1.5"><ArrowLeftRight className="h-3 w-3" /> Is Exchange Order?</Label>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <Label className="text-xs font-bold uppercase tracking-widest text-primary/60">Advance Payment</Label>
                                <div className="space-y-1.5"><Label>Amount Paid</Label><Input type="number" value={currentRowData?.advancePayment || 0} onChange={(e) => handleChange('advancePayment', e.target.value)} /></div>
                                <div className="space-y-1.5"><Label>Transaction ID</Label><Input value={currentRowData?.transactionId || ''} onChange={(e) => handleChange('transactionId', e.target.value)} placeholder="Ref ID" /></div>
                                <div className="flex items-center space-x-2">
                                    <Checkbox id="apply-cod" checked={currentRowData?.applyCodCharge} onCheckedChange={(c) => handleChange('applyCodCharge', !!c)} />
                                    <Label htmlFor="apply-cod" className="text-xs">Apply 1% COD</Label>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <Label className="text-xs font-bold uppercase tracking-widest text-primary/60">Source Attribution</Label>
                                <div className="space-y-1.5">
                                    <Label>Order Channel</Label>
                                    <Select value={currentRowData?.orderSource || 'Direct'} onValueChange={(v) => handleChange('orderSource', v)}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="WooCommerce">WooCommerce</SelectItem>
                                            <SelectItem value="Direct">Direct</SelectItem>
                                            <SelectItem value="Facebook">Facebook</SelectItem>
                                            <SelectItem value="Instagram">Instagram</SelectItem>
                                            <SelectItem value="Website">Website</SelectItem>
                                            <SelectItem value="Store">Store</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                {isAdminView && currentRowData?.type === 'dropship' && (
                                    <div className="space-y-1.5">
                                        <Label>Dropshipper Store</Label>
                                        <Select value={currentRowData?.resellerId || ''} onValueChange={(v) => handleChange('resellerId', v)}>
                                            <SelectTrigger><SelectValue placeholder="Select Reseller" /></SelectTrigger>
                                            <SelectContent>
                                                {resellers.map(r => <SelectItem key={r.userId} value={r.userId}>{r.storeName}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-xs font-bold uppercase tracking-widest text-primary/60">Order Notes</Label>
                            <Textarea value={currentRowData?.notes || ''} onChange={e => handleChange('notes', e.target.value)} placeholder="Dispatch notes..." className="min-h-[80px] rounded-lg" />
                        </div>
                    </div>
                    <DialogFooter className="gap-2 p-6 border-t">
                        <Button variant="outline" onClick={handleCancel} disabled={isSaving}>Discard</Button>
                        <Button onClick={handleSave} disabled={isSaving}>
                            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Commit Changes
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {renderViewOrderDialog()}
            {invoiceOrder && <InvoiceDialog isOpen={!!invoiceOrder} onOpenChange={() => setInvoiceOrder(null)} order={invoiceOrder} resellers={resellers} />}
            {isScannerOpen && <BarcodeScannerDialog isOpen={isScannerOpen} onOpenChange={setIsScannerOpen} onScan={onBarcodeScanned} />}
            
            <Dialog open={isBulkSmsOpen} onOpenChange={(open) => { setIsBulkSmsOpen(open); if(!open) setBulkSmsMessage(''); }}>
                <DialogContent className="rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" /> SMS Messenger Preview</DialogTitle>
                        <DialogDescription>Draft your message for {selectedRows.length} recipient(s). Placeholders like {"{{name}}"} are supported.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <Textarea 
                            placeholder="Write your broadcast message here..." 
                            value={bulkSmsMessage} 
                            onChange={e => setBulkSmsMessage(e.target.value)} 
                            rows={6}
                            className="rounded-xl border-primary/20 bg-muted/20"
                        />
                        <div className="flex items-center gap-2 p-3 bg-primary/5 rounded-lg border border-primary/10">
                            <AlertCircle className="h-4 w-4 text-primary" />
                            <p className="text-[10px] font-bold uppercase tracking-widest text-primary/80">Tip: Dynamic placeholders are automatically processed.</p>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setIsBulkSmsOpen(false)}>Cancel</Button>
                        <Button onClick={handleSendBulkSms} disabled={isSendingSms || !bulkSmsMessage.trim()}>
                            {isSendingSms ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                            Dispatch SMS
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <AlertDialog open={isCourierDialogOpen} onOpenChange={setIsCourierDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Dispatch Manifest</AlertDialogTitle>
                        <AlertDialogDescription>Execute parcel dispatch for {selectedRows.length} units to {selectedCourier}?</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setSelectedRows([])} disabled={isSendingToCourier}>Abort</AlertDialogCancel>
                        <AlertDialogAction onClick={handleSendToCourier} disabled={isSendingToCourier}>
                            {isSendingToCourier ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            Confirm Dispatch
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </TooltipProvider>
    );
}
