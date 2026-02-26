'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
    MoreHorizontal, PlusCircle, Trash2, Save, FileText, Edit, Search, 
    Barcode as BarcodeIcon, Truck, Calendar, Package, Hash, TrendingUp, 
    TrendingDown, Activity, DollarSign, BadgePercent, User, List, PackageCheck, 
    Hourglass, PackageX, RotateCcw, X, ShieldQuestion, UserCheck, Send, 
    MessageSquare, AlertCircle, Loader2, View, CalendarIcon, ShieldAlert, 
    Globe, Facebook, Instagram, MessageCircle, Store, UserPlus, FileSpreadsheet, 
    ShoppingCart, Palette, Link2, ChevronDown, Printer, Check, Clock, Copy, Smartphone, MapPin
} from 'lucide-react';
import { 
    DropdownMenu, 
    DropdownMenuContent, 
    DropdownMenuItem, 
    DropdownMenuLabel, 
    DropdownMenuTrigger, 
    DropdownMenuSeparator, 
    DropdownMenuPortal
} from '@/components/ui/dropdown-menu';
import { 
    AlertDialog, 
    AlertDialogAction, 
    AlertDialogCancel, 
    AlertDialogContent, 
    AlertDialogDescription, 
    AlertDialogFooter, 
    AlertDialogHeader, 
    AlertDialogTitle, 
    AlertDialogTrigger 
} from '@/components/ui/alert-dialog';
import { Tooltip as UITooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { format, subDays } from 'date-fns';
import { AppCalendar } from '@/components/ui/app-calendar';
import type { Order, InventoryItem, OrderItem, Supplier, DeliveryStatus, Reseller, User as AppUser, CashTransaction } from '@/types';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, collection, writeBatch, getDocs, query, orderBy, limit, setDoc, getDoc, onSnapshot, where, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { ProductSearchCombobox } from '@/components/dashboard/product-search-combobox';
import InvoiceDialog from '@/components/dashboard/invoice-dialog';
import { cn } from "@/lib/utils";
import { getIntegration } from '@/lib/integrations';
import dynamic from 'next/dynamic';
import * as XLSX from 'xlsx';

const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p className="text-[10px] p-2 font-black uppercase tracking-widest animate-pulse text-primary text-center">Initializing Hardware...</p>,
});

type DataTableProps = {
    orders: Order[];
    selectedRows: string[];
    setSelectedRows: React.Dispatch<React.SetStateAction<string[]>>;
    inventory: InventoryItem[];
    resellers?: Reseller[];
    orderTypeFilter?: 'retail' | 'dropship' | 'wholesale';
    user?: AppUser | null;
};

export function DataTable({ orders, selectedRows, setSelectedRows, inventory, resellers = [], orderTypeFilter, user }: DataTableProps) {
    const { toast } = useToast();
    const [editingRowId, setEditingRowId] = useState<string | null>(null);
    const [currentRowData, setCurrentRowData] = useState<Partial<Order> | null>(null);
    const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<DeliveryStatus | 'all'>('all');
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [isViewOrderOpen, setIsViewOrderOpen] = useState(false);
    const [viewOrderData, setViewOrderData] = useState<Order | null>(null);
    const [dateRangeFilter, setDateRangeFilter] = useState<{from: Date | undefined, to: Date | undefined}>({
        from: subDays(new Date(), 7),
        to: new Date(),
    });
    const [customProductFlags, setCustomProductFlags] = useState<{ [itemId: string]: boolean }>({});
    const [checkingFraudId, setCheckingFraudId] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [isProcessingBulk, setIsProcessingBulk] = useState(false);
    const [smsConfig, setSmsConfig] = useState<any>(null);

    const [isSmsPreviewOpen, setIsSmsPreviewOpen] = useState(false);
    const [smsMessage, setSmsMessage] = useState('');
    const [smsTargetOrders, setSmsTargetOrders] = useState<Order[]>([]);

    const isAdmin = user?.role === 'Admin' || user?.role === 'Staff';
    const isDropshipper = user?.role === 'dropshipper';

    useEffect(() => {
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        const loadSmsConfig = async () => {
            const config = await getIntegration('sms');
            setSmsConfig(config);
        };
        loadSmsConfig();
        return () => unsubSuppliers();
    }, []);

    const calculateDerivedFields = (order: Partial<Order>): { purchasePrice: number; sellPrice: number; resellerProfit: number; profit: number; profitRatio: number; codCharge: number; } => {
        const items = order.items || [];
        const purchaseTotal = items.reduce((sum, item) => sum + ((Number(item.purchasePrice) || 0) * (item.quantity || 0)), 0);
        const sellTotal = items.reduce((sum, item) => sum + ((Number(item.price) || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
        const advancePayment = Number(order.advancePayment) || 0;
        const isCompleted = order.deliveryStatus === 'Delivered' || order.deliveryStatus === 'Walk-in Customer';
        const isCodApplicable = isCompleted && order.applyCodCharge !== false;
        const codCharge = isCodApplicable ? Math.round((sellTotal - advancePayment) * 0.01) : 0;
        let orderProfit = 0;
        let resellerProfit = 0;
        const status = order.deliveryStatus;
        if (status !== 'Cancelled' && status !== 'Failed' && status !== 'Returned' && status !== 'Unapproved') {
            if (order.type === 'dropship') {
                const resellerPriceTotal = items.reduce((sum, item) => sum + ((Number(item.priceToReseller) || 0) * item.quantity), 0);
                resellerProfit = sellTotal - resellerPriceTotal;
                orderProfit = resellerPriceTotal - purchaseTotal - codCharge;
            } else {
                orderProfit = sellTotal - purchaseTotal - codCharge;
            }
            if (order.deductDeliveryCost) orderProfit -= (Number(order.deliveryCost) || 0);
        }
        const profitRatio = isCompleted && sellTotal > 0 ? (orderProfit / sellTotal) * 100 : 0;
        return { purchasePrice: purchaseTotal, sellPrice: sellTotal, profit: orderProfit, resellerProfit, profitRatio, codCharge };
    };

    const handleAddItem = () => {
        if (!currentRowData || !currentRowData.items) return;
        const newItem: OrderItem = { id: `item-${Date.now()}`, name: '', quantity: 1, price: 0, purchasePrice: 0, discount: 0, supplierName: 'Store Stock', color: '' };
        const updatedData = { ...currentRowData, items: [...currentRowData.items, newItem] };
        setCurrentRowData({ ...updatedData, ...calculateDerivedFields(updatedData) });
    };

    const handleRemoveItem = (itemId: string) => {
        if (!currentRowData || !currentRowData.items) return;
        const updatedItems = currentRowData.items.filter(item => item.id !== itemId);
        const updatedData = { ...currentRowData, items: updatedItems };
        setCurrentRowData({ ...updatedData, ...calculateDerivedFields(updatedData) });
    };

    const handleItemChange = (itemId: string, field: keyof OrderItem, value: any) => {
        if (!currentRowData || !currentRowData.items) return;
        const updatedItems = currentRowData.items.map(item => {
            if (item.id === itemId) return { ...item, [field]: (field === 'name' || field === 'supplierName' || field === 'color') ? value : (parseFloat(value) || 0) };
            return item;
        });
        const updatedData = { ...currentRowData, items: updatedItems };
        setCurrentRowData({ ...updatedData, ...calculateDerivedFields(updatedData) });
    };

    const handleProductSelect = (itemId: string, product: InventoryItem) => {
        if (!currentRowData || !currentRowData.items) return;
        const updatedItems = currentRowData.items.map(item => {
            if (item.id === itemId) return { 
                ...item, 
                name: product.name, 
                price: product.sellPrice, 
                purchasePrice: product.purchasePrice, 
                priceToReseller: product.priceToReseller || product.purchasePrice 
            };
            return item;
        });
        const updatedData = { ...currentRowData, items: updatedItems };
        setCurrentRowData({ ...updatedData, ...calculateDerivedFields(updatedData) });
    };

    const handleChange = (field: keyof Order, value: any) => {
        if (!currentRowData) return;
        const updatedData = { ...currentRowData, [field]: value };
        setCurrentRowData({ ...updatedData, ...calculateDerivedFields(updatedData) });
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
            items: [{id: `item-${Date.now()}`, name: '', quantity: 1, price: 0, purchasePrice: 0, discount: 0, priceToReseller: 0, supplierName: 'Store Stock', color: ''}], 
            invoiceId: maxId + 1,
            deliveryStatus: isDropshipper ? 'Unapproved' : 'Processing', 
            orderSource: 'Direct',
            applyCodCharge: true,
            type: orderTypeFilter || (isDropshipper ? 'dropship' : 'retail'),
        };
        if (newOrderData.type === 'dropship') {
            newOrderData.deliveryCost = 130;
            newOrderData.advancePayment = 200;
            if (isDropshipper) newOrderData.resellerId = user?.id;
        }
        setCurrentRowData({ ...newOrderData, ...calculateDerivedFields(newOrderData) });
        setEditingRowId('new_order');
    };

    const handleCancel = () => { setEditingRowId(null); setCurrentRowData(null); setCustomProductFlags({}); };

    const handleSave = async () => {
        if (!currentRowData) return;
        setIsSaving(true);
        try {
            const isNewOrder = !currentRowData.id || currentRowData.id === 'new_order';
            const finalData = { ...currentRowData, ...calculateDerivedFields(currentRowData) } as Order;
            const batch = writeBatch(db);
            const orderId = isNewOrder ? doc(collection(db, 'orders')).id : finalData.id;
            if (isNewOrder) finalData.id = orderId;
            for (const item of finalData.items || []) { if (customProductFlags[item.id]) { const newProductRef = doc(collection(db, 'inventory')); batch.set(newProductRef, { name: item.name, sku: item.sku || `CUSTOM-${Date.now()}`, barcode: item.sku || `CUSTOM-${Date.now()}`, quantity: 0, purchasePrice: Number(item.purchasePrice) || 0, sellPrice: Number(item.price) || 0, imageUrl: 'https://placehold.co/400x400.png' }); } }
            const { id, ...dataToSave } = finalData;
            batch.set(doc(db, "orders", orderId), dataToSave);
            
            // Sync with Cash Flow
            const isCompleted = finalData.deliveryStatus === 'Delivered' || finalData.deliveryStatus === 'Walk-in Customer';
            const cashRef = doc(db, 'cashTransactions', `reserve_${orderId}`);
            if (isCompleted) {
                const fields = calculateDerivedFields(finalData);
                let finalAmountToAdd = fields.sellPrice - fields.codCharge;
                if (finalData.deductDeliveryCost) finalAmountToAdd -= (Number(finalData.deliveryCost) || 0);
                if (finalAmountToAdd > 0) {
                    batch.set(cashRef, { date: new Date().toISOString().split('T')[0], amount: finalAmountToAdd, type: 'reserve', memo: `Revenue from Order: #${finalData.invoiceId}`, orderId: orderId });
                }
            } else { batch.delete(cashRef); }

            // Notification for Dropshipper Order
            if (isNewOrder && isDropshipper) {
                const notifRef = doc(collection(db, 'notifications'));
                const reseller = resellers.find(r => r.userId === user?.id);
                batch.set(notifRef, {
                    notificationId: notifRef.id,
                    source: 'order',
                    orderId: orderId,
                    invoice: String(finalData.invoiceId),
                    customerName: finalData.customerName,
                    customerPhone: finalData.customerContact,
                    deliveryStatus: 'New Order',
                    steadfastNote: `New order submitted by ${reseller?.storeName || user?.name}`,
                    read: false,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                });
            }

            await batch.commit();
            if (isNewOrder && finalData.customerContact) handleCheckFraud(finalData);
            setEditingRowId(null); setCurrentRowData(null); toast({ title: "Success" });
        } catch (error: any) { toast({ variant: 'destructive', title: 'Save Failed', description: error.message }); } finally { setIsSaving(false); }
    };

    const handleFinalDelete = async (id: string) => {
        try {
            const batch = writeBatch(db);
            batch.delete(doc(db, "orders", id));
            batch.delete(doc(db, 'cashTransactions', `reserve_${id}`));
            await batch.commit();
            toast({ variant: 'destructive', title: "Purged" });
        } catch (e: any) { toast({ variant: 'destructive', title: 'Error', description: e.message }); }
    };

    const handleCheckFraud = async (order: Order) => {
        if (!order.customerContact) return;
        setCheckingFraudId(order.id);
        try {
            const response = await fetch('/api/check-fraud', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: order.id, phone: order.customerContact }) });
            if (response.ok) { const data = await response.json(); await updateDoc(doc(db, 'orders', order.id), { fraudCheck: data }); }
        } catch (e) { console.error(e); } finally { setCheckingFraudId(null); }
    };

    const handleExportToExcel = () => {
        const dataToExport = filteredOrdersMemo.map(order => ({ 'Invoice ID': order.invoiceId, 'Date': order.date, 'Customer': order.customerName, 'Contact': order.customerContact, 'Address': order.customerAddress, 'Items': (order.items || []).map(i => `${i.name} (x${i.quantity})`).join(', '), 'Total': order.sellPrice, 'Status': order.deliveryStatus, 'Source': order.orderSource }));
        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Orders');
        XLSX.writeFile(workbook, `Orders_Export_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`);
        toast({ title: 'Export Successful' });
    };

    const handleBulkUpdateStatus = async (status: DeliveryStatus) => {
        const batch = writeBatch(db);
        selectedRows.forEach(id => {
            const ref = doc(db, 'orders', id);
            batch.update(ref, { deliveryStatus: status, updatedAt: new Date().toISOString() });
        });
        await batch.commit();
        toast({ title: 'Bulk Update Successful' });
        setSelectedRows([]);
    };

    const handleBulkDispatch = async () => {
        setIsProcessingBulk(true);
        try {
            const response = await fetch('/api/send-to-courier', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderIds: selectedRows })
            });
            const data = await response.json();
            if (response.ok) {
                toast({ title: "Bulk Dispatch Complete", description: `Successfully booked ${selectedRows.length} parcels.` });
                setSelectedRows([]);
            } else {
                throw new Error(data.error || "Dispatch failed");
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Dispatch Error", description: e.message });
        } finally {
            setIsProcessingBulk(false);
        }
    };

    const openSmsPreview = (targetOrders: Order[]) => {
        setSmsTargetOrders(targetOrders);
        let template = "Hi {{name}}, thanks for your order #{{order_id}}! - ARTRONYX";
        if (smsConfig) {
            const firstStatus = targetOrders[0]?.deliveryStatus;
            template = (smsConfig.statusTemplates && smsConfig.statusTemplates[firstStatus]) 
                ? smsConfig.statusTemplates[firstStatus] 
                : (smsConfig.template || template);
        }
        setSmsMessage(template);
        setIsSmsPreviewOpen(true);
    };

    const handleSendSmsFinal = async () => {
        setIsProcessingBulk(true);
        try {
            const phones = smsTargetOrders.map(o => ({ name: o.customerName, phone: o.customerContact }));
            const response = await fetch('/api/bulk-sms', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phones, message: smsMessage })
            });
            const data = await response.json();
            
            if (response.ok) {
                const batch = writeBatch(db);
                smsTargetOrders.forEach(order => {
                    const cleanPhone = order.customerContact.replace(/\D/g, '');
                    const result = data.results?.find((r: any) => {
                        const rPhone = r.phone.replace(/\D/g, '');
                        return rPhone.includes(cleanPhone) || cleanPhone.includes(rPhone);
                    });
                    const status: 'Sent' | 'Failed' = (result && result.success) ? 'Sent' : 'Failed';
                    batch.update(doc(db, 'orders', order.id), { smsStatus: status });
                });
                await batch.commit();

                toast({ title: "SMS Job Complete", description: `Sent: ${data.successCount}, Failed: ${data.failureCount}` });
                setIsSmsPreviewOpen(false);
                setSelectedRows([]);
            } else {
                throw new Error(data.error || "SMS failed");
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: "SMS Error", description: e.message });
        } finally {
            setIsProcessingBulk(false);
        }
    };

    const handleBulkPrint = () => {
        const selectedOrders = orders.filter(o => selectedRows.includes(o.id));
        if (selectedOrders.length === 0) return;
        const printWindow = window.open('', '_blank');
        if (!printWindow) { toast({ variant: 'destructive', title: 'Print Blocked' }); return; }
        const html = `<html><head><title>Bulk Invoices</title><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@200;300;400;600&display=swap" rel="stylesheet"><style>@page { size: A4; margin: 0; } body { margin: 0; padding: 0; font-family: 'Poppins', sans-serif; background: white; } .invoice-page { page-break-after: always; width: 210mm; min-height: 297mm; padding: 15mm; box-sizing: border-box; background: white; } @media print { .invoice-page { page-break-after: always; } }</style><script src="https://cdn.tailwindcss.com"></script></head><body>${selectedOrders.map(order => {
            const subtotal = (order.items || []).reduce((sum, item) => sum + (item.quantity * item.price), 0);
            const totalDiscount = (order.items || []).reduce((sum, item) => sum + (item.discount || 0), 0);
            const netTotal = subtotal - totalDiscount + (order.deductDeliveryCost ? 0 : (order.deliveryCost || 0)) + (order.codCharge || 0) - (order.advancePayment || 0);
            const reseller = resellers.find(r => r.userId === order.resellerId);
            const storeName = order.type === 'dropship' && reseller ? reseller.storeName : 'artronyx';
            return `<div class="invoice-page"><div class="flex justify-between items-start mb-8"><div class="flex-1"><h1 class="text-4xl font-bold uppercase text-slate-900">${storeName}</h1><p class="text-xs text-slate-500 mt-2">${order.type === 'dropship' ? reseller?.address : '346/A, Level 2, Khulshi Town Center, CTG'}</p></div><div class="text-right"><h2 class="text-5xl font-extralight text-slate-300 uppercase">Invoice</h2><p class="text-sm font-bold mt-2">ID: #${order.invoiceId}</p><p class="text-sm text-slate-500">${order.date}</p></div></div><div class="border-t-2 border-black my-8"></div><div class="mb-12"><h3 class="text-[8pt] font-bold text-slate-400 uppercase tracking-widest mb-2">Ship To</h3><p class="text-xl font-bold uppercase">${order.customerName}</p><p class="text-lg font-medium">${order.customerContact}</p><p class="text-sm text-slate-600">${order.customerAddress}</p></div><table class="w-full text-left mb-12"><thead class="bg-slate-100"><tr><th class="p-4 text-xs font-bold uppercase">Item</th><th class="p-4 text-xs font-bold uppercase text-right">Rate</th><th class="p-4 text-xs font-bold uppercase text-center">Qty</th><th class="p-4 text-xs font-bold uppercase text-right">Total</th></tr></thead><tbody>${(order.items || []).map(item => `<tr class="border-b border-slate-100"><td class="p-4 text-sm font-medium uppercase">${item.name}</td><td class="p-4 text-sm text-right">৳${item.price.toLocaleString()}</td><td class="p-4 text-sm text-center">${item.quantity}</td><td class="p-4 text-sm text-right font-bold">৳${(item.price * item.quantity).toLocaleString()}</td></tr>`).join('')}</tbody></table><div class="flex justify-end"><div class="w-64 space-y-2"><div class="flex justify-between text-sm text-slate-500"><span>Subtotal</span><span>৳${subtotal.toLocaleString()}</span></div>${totalDiscount > 0 ? `<div class="flex justify-between text-sm text-red-500"><span>Discount</span><span>- ৳${totalDiscount.toLocaleString()}</span></div>` : ''}${!order.deductDeliveryCost ? `<div class="flex justify-between text-sm text-slate-500"><span>Delivery</span><span>+ ৳${(order.deliveryCost || 0).toLocaleString()}</span></div>` : ''}<div class="border-t border-slate-200 pt-2 flex justify-between font-bold text-lg"><span>Payable</span><span class="text-red-600">৳${Math.round(netTotal).toLocaleString()}</span></div></div></div></div>`;
        }).join('')}<script>window.onload = () => { setTimeout(() => { window.print(); window.close(); }, 1000); };</script></body></html>`;
        printWindow.document.write(html);
        printWindow.document.close();
        setSelectedRows([]);
    };

    const handleBulkDelete = async () => {
        const batch = writeBatch(db);
        selectedRows.forEach(id => { batch.delete(doc(db, 'orders', id)); batch.delete(doc(db, 'cashTransactions', `reserve_${id}`)); });
        await batch.commit();
        toast({ variant: 'destructive', title: 'Bulk Delete Successful' });
        setSelectedRows([]);
    };

    const handleSelectAll = (checked: boolean) => { if (checked) setSelectedRows(filteredOrdersMemo.map(o => o.id)); else setSelectedRows([]); };
    const handleRowSelect = (id: string, checked: boolean) => { if (checked) setSelectedRows(prev => [...prev, id]); else setSelectedRows(prev => prev.filter(rowId => rowId !== id)); };

    const processedOrdersMemo = useMemo(() => orders.map(o => ({ ...o, ...calculateDerivedFields(o) })), [orders]);
    const filteredOrdersMemo = useMemo(() => {
        let filtered = processedOrdersMemo;
        if (isDropshipper) filtered = filtered.filter(order => order.resellerId === user?.id);
        else if (orderTypeFilter) { if (orderTypeFilter === 'retail') filtered = filtered.filter(order => !order.type || order.type === 'retail'); else filtered = filtered.filter(order => order.type === orderTypeFilter); }
        if (statusFilter !== 'all') filtered = filtered.filter(order => order.deliveryStatus === statusFilter);
        if (dateRangeFilter?.from) {
             const toDate = dateRangeFilter.to ? new Date(dateRangeFilter.to) : new Date(dateRangeFilter.from);
             toDate.setHours(23, 59, 59, 999);
             filtered = filtered.filter(order => { const orderDate = new Date(order.date); return orderDate >= dateRangeFilter.from! && orderDate <= toDate; });
        }
        if (searchQuery) { const q = searchQuery.toLowerCase(); filtered = filtered.filter(order => String(order.invoiceId).toLowerCase().includes(q) || (order.customerName && order.customerName.toLowerCase().includes(q)) || (order.customerContact && order.customerContact.includes(q))); }
        return filtered.sort((a, b) => Number(b.invoiceId) - Number(a.invoiceId));
    }, [processedOrdersMemo, searchQuery, statusFilter, dateRangeFilter, orderTypeFilter, user, isDropshipper]);

    const isAllSelected = filteredOrdersMemo.length > 0 && selectedRows.length === filteredOrdersMemo.length;

    const getStatusInfo = (status: DeliveryStatus | 'all') => {
        switch (status) {
            case 'Delivered': return { color: 'text-emerald-600 bg-emerald-50', icon: PackageCheck, filterColor: 'bg-emerald-50 text-emerald-700 border-emerald-200', badge: 'bg-emerald-500 text-white', rowColor: 'bg-emerald-500/5' };
            case 'Walk-in Customer': return { color: 'text-purple-600 bg-purple-50', icon: UserCheck, filterColor: 'bg-purple-50 text-purple-700 border-purple-200', badge: 'bg-purple-600 text-white', rowColor: 'bg-emerald-500/5' };
            case 'Processing': return { color: 'text-blue-600 bg-blue-50', icon: Hourglass, filterColor: 'bg-blue-50 text-blue-700 border-blue-200', badge: 'bg-blue-600 text-white', rowColor: 'bg-blue-500/5' };
            case 'Booked': return { color: 'text-blue-600 bg-blue-50', icon: Send, filterColor: 'bg-blue-50 text-blue-700 border-blue-200', badge: 'bg-blue-600 text-white', rowColor: 'bg-blue-500/5' };
            case 'Sent to Courier': return { color: 'text-blue-600 bg-blue-50', icon: UserCheck, filterColor: 'bg-blue-50 text-blue-700 border-blue-200', badge: 'bg-blue-600 text-white', rowColor: 'bg-blue-500/5' };
            case 'Assigned to Delivery Man': return { color: 'text-blue-600 bg-blue-50', icon: Truck, filterColor: 'bg-blue-50 text-blue-700 border-blue-200', badge: 'bg-blue-600 text-white', rowColor: 'bg-blue-500/5' };
            case 'Cancelled': return { color: 'text-rose-600 bg-rose-50', icon: PackageX, filterColor: 'bg-rose-700 text-rose-100 border-rose-600', badge: 'bg-rose-600 text-white', rowColor: 'bg-rose-500/5' };
            case 'Returned': return { color: 'text-slate-600 bg-slate-50', icon: RotateCcw, filterColor: 'bg-slate-700 text-slate-100 border-slate-600', badge: 'bg-slate-500 text-white', rowColor: 'bg-rose-500/5' };
            case 'Failed': return { color: 'text-slate-600 bg-slate-50', icon: AlertCircle, filterColor: 'bg-slate-700 text-slate-100 border-slate-600', badge: 'bg-slate-500 text-white', rowColor: 'bg-rose-500/5' };
            case 'Unapproved': return { color: 'text-yellow-600 bg-yellow-50', icon: ShieldQuestion, filterColor: 'bg-yellow-700 text-white border-yellow-600', badge: 'bg-yellow-500 text-white', rowColor: 'bg-yellow-500/5' };
            case 'Hold': return { color: 'text-amber-600 bg-amber-50', icon: Clock, filterColor: 'bg-amber-700 text-white border-amber-600', badge: 'bg-amber-500 text-white', rowColor: 'bg-amber-500/5' };
            case 'In Review': return { color: 'text-slate-600 bg-slate-50', icon: ShieldAlert, filterColor: 'bg-slate-700 text-white border-slate-600', badge: 'bg-slate-500 text-white', rowColor: 'bg-slate-500/5' };
            default: return { color: 'text-slate-600 bg-slate-50', icon: List, filterColor: 'bg-slate-900 text-white border-slate-800', badge: 'bg-slate-900 text-white', rowColor: '' };
        }
    };

    const getSourceIcon = (source: string) => {
        switch(source) {
            case 'WooCommerce': return <ShoppingCart className="h-4 w-4 text-purple-500" />;
            case 'WhatsApp': return <MessageCircle className="h-4 w-4 text-emerald-500" />;
            case 'Facebook': return <Facebook className="h-4 w-4 text-blue-600" />;
            case 'Instagram': return <Instagram className="h-4 w-4 text-pink-500" />;
            case 'Website': return <Globe className="h-4 w-4 text-cyan-500" />;
            case 'Direct': return <UserCheck className="h-4 w-4 text-slate-400" />;
            case 'Store': return <Store className="h-4 w-4 text-orange-500" />;
            default: return <Activity className="h-4 w-4 text-slate-400" />;
        }
    };

    const currentHeaders = isDropshipper 
        ? [{ key: 'date', label: 'Date', icon: Calendar }, { key: 'invoiceId', label: 'ID', icon: Hash }, { key: 'customerName', label: 'Recipient', icon: User }, { key: 'items', label: 'Payload', icon: Package }, { key: 'priceToReseller', label: 'Drop Cost', icon: DollarSign }, { key: 'sellPrice', label: 'Retail Sum', icon: TrendingUp }, { key: 'deliveryCost', label: 'Logistics', icon: Truck }, { key: 'deliveryStatus', label: 'Status', icon: Activity }, { key: 'courierInfo', label: 'Network', icon: Truck }]
        : [{ key: 'date', label: 'Date', icon: Calendar }, { key: 'invoiceId', label: 'ID', icon: Hash }, { key: 'customerName', label: 'Recipient', icon: User }, { key: 'items', label: 'Payload', icon: Package }, ...(orderTypeFilter === 'retail' ? [] : [{ key: 'resellerName', label: 'Reseller', icon: UserPlus }]), { key: 'orderSource', label: '', icon: Globe }, { key: 'courierInfo', label: 'Trace ID', icon: Truck }, { key: 'purchasePrice', label: 'Buy Sum', icon: TrendingDown }, { key: 'sellPrice', label: 'Retail Sum', icon: TrendingUp }, { key: 'deliveryCost', label: 'Logistics', icon: Truck }, { key: 'profit', label: 'Net Gain', icon: DollarSign }, { key: 'profitRatio', label: '%', icon: BadgePercent }, { key: 'fraudCheck', label: 'Intel', icon: ShieldAlert }, { key: 'smsStatus', label: '', icon: MessageSquare }];

    const renderCell = (order: Order, field: string) => {
        if (field === 'priceToReseller') { const totalResellerPrice = (order.items || []).reduce((sum, item) => sum + ((Number(item.priceToReseller) || 0) * item.quantity), 0); return <span className="font-semibold text-[13px] tracking-tighter">৳{totalResellerPrice.toLocaleString()}</span> }
        if (field === 'resellerName') { const reseller = resellers.find(r => r.userId === order.resellerId); return <div className="text-[10px] font-black uppercase tracking-widest text-primary/60 truncate max-w-[80px]">{reseller?.storeName || 'Direct'}</div>; }
        if (field === 'items') {
            const hasMore = (order.items || []).length > 1;
            return (
                <Popover>
                    <PopoverTrigger asChild><div className="text-[11px] truncate max-w-[120px] cursor-pointer hover:text-primary flex items-center font-medium tracking-tight"><span className="truncate">{order.items?.[0]?.name || 'N/A'}</span>{hasMore && <Badge variant="secondary" className="ml-1 h-3.5 px-1 text-[7px] font-black bg-primary/10 text-primary border-none">+{order.items.length - 1}</Badge>}</div></PopoverTrigger>
                    <PopoverContent className="w-auto min-w-[250px] p-5 rounded-[5px] shadow-2xl border-none bg-card/95 backdrop-blur-2xl z-[150]"><p className="text-[9px] font-black uppercase tracking-[0.2em] text-primary/60 mb-4">Payload Intel</p><ul className="space-y-4">{(order.items || []).map((item, idx) => (<li key={idx} className="text-xs flex flex-col border-b border-border/30 pb-3 last:border-0 last:pb-0"><div className="flex justify-between items-start gap-4"><div className="flex flex-col"><span className="font-semibold tracking-tight uppercase break-words leading-tight">{item.name}</span>{item.color && <span className="text-[8px] uppercase text-primary font-black tracking-widest mt-1">Var: {item.color}</span>}</div><span className="text-primary font-black bg-primary/5 h-6 w-6 flex items-center justify-center rounded-lg flex-shrink-0">x{item.quantity}</span></div></li>))}</ul></PopoverContent>
                </Popover>
            );
        }
        if (field === 'customerName') return <div className="text-[11px] font-medium uppercase tracking-tight truncate max-w-[80px]">{order.customerName}</div>;
        if (field === 'deliveryStatus') { const info = getStatusInfo(order.deliveryStatus); return (<Badge className={cn("rounded-lg border-none text-[8px] font-black uppercase tracking-widest px-2 py-0.5", info.color)}>{order.deliveryStatus}</Badge>); }
        if (field === 'invoiceId') { const info = getStatusInfo(order.deliveryStatus); return (<Badge className={cn("rounded-md border-none text-[10px] font-black px-2 py-0.5 shadow-sm", info.badge)}>{order.invoiceId}</Badge>); }
        if (field === 'orderSource') { return (<div className="flex justify-center"><TooltipProvider><UITooltip><TooltipTrigger asChild><div className="p-1 rounded-md bg-muted/20 border border-border/10 cursor-help">{getSourceIcon(order.orderSource)}</div></TooltipTrigger><TooltipContent side="top"><p className="text-[10px] font-black uppercase tracking-widest">{order.orderSource || 'Direct'}</p></TooltipContent></UITooltip></TooltipProvider></div>); }
        if (field === 'courierInfo') { if (!order.courier) return <span className="text-[8px] font-black opacity-20 tracking-[0.2em] uppercase">Unbooked</span>; return <span className="font-black uppercase tracking-tighter text-[9px] text-primary hover:underline cursor-pointer flex items-center gap-1" onClick={() => order.trackingUrl && window.open(order.trackingUrl, '_blank')}><Link2 className="h-3 w-3" />{order.trackingId || 'PENDING'}</span>; }
        if (field === 'fraudCheck') {
            if (checkingFraudId === order.id) return <Loader2 className="h-3 w-3 animate-spin opacity-40" />;
            if (!order.fraudCheck) return <span className="opacity-10">-</span>;
            const indicator = order.fraudCheck.indicator || 'neutral';
            const config = { green: { bg: 'bg-emerald-500', glow: 'shadow-emerald-500/40' }, yellow: { bg: 'bg-amber-500', glow: 'shadow-amber-500/40' }, red: { bg: 'bg-rose-500', glow: 'shadow-rose-500/40' }, neutral: { bg: 'bg-slate-500', glow: 'shadow-slate-500/40' } }[indicator] || { bg: 'bg-slate-500', glow: '' };
            return (<Popover><PopoverTrigger asChild><div className={cn("px-1.5 py-0.5 rounded-full text-[9px] font-black text-white text-center shadow-md cursor-pointer transition-all duration-500 hover:scale-110 border border-white/20", config.bg, config.glow)}>{(order.fraudCheck?.successRate ?? 0).toFixed(0)}%</div></PopoverTrigger><PopoverContent side="top" className="bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-6 z-[150] rounded-[5px] w-72 animate-in fade-in zoom-in-95"><div className="space-y-5"><div className="flex items-center justify-between border-b border-border/30 pb-3"><div className="flex items-center gap-2"><ShieldAlert className="h-4 w-4" /><p className="font-black uppercase tracking-widest opacity-40 text-[10px]">Intel</p></div><Badge className="text-[9px] font-black uppercase rounded-[3px] border-none">{indicator}</Badge></div><div className="space-y-3"><div className="flex justify-between items-center p-3 rounded-[5px] bg-muted/20"><span className="text-[10px] font-bold uppercase opacity-40">Lifetime</span> <span className="font-black text-sm">{order.fraudCheck.totalParcelCount}</span></div><div className="flex justify-between items-center p-3 rounded-[5px] bg-emerald-500/10"><span className="text-[10px] font-bold text-emerald-600">Delivered</span> <span className="font-black text-sm text-emerald-600">{order.fraudCheck.successfulParcelCount}</span></div><div className="flex justify-between items-center p-3 rounded-[5px] bg-rose-500/10"><span className="text-[10px] font-bold text-rose-600">Return</span> <span className="font-black text-sm text-rose-600">{(order.fraudCheck.totalParcelCount || 0) - (order.fraudCheck.successfulParcelCount || 0)}</span></div></div></div></PopoverContent></Popover>);
        }
        if (field === 'smsStatus') {
            const status = order.smsStatus || 'Pending';
            return (
                <div className="flex justify-center">
                    <div className={cn(
                        "h-2.5 w-2.5 rounded-full border border-background shadow-lg", 
                        status === 'Sent' ? 'bg-emerald-500 shadow-emerald-500/60' : 
                        status === 'Failed' ? 'bg-rose-500 shadow-rose-500/60' : 
                        'bg-slate-300'
                    )} />
                </div>
            );
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'profit'].includes(field)) return <span className="font-semibold tracking-tighter text-[13px]">৳{Number((order as any)[field] || 0).toLocaleString()}</span>;
        if (field === 'profitRatio') return <span className="font-black text-muted-foreground text-[9px] tracking-widest">{Number(order.profitRatio || 0).toFixed(1)}%</span>;
        if (field === 'date') return <span className="text-muted-foreground font-black text-[9px] uppercase tracking-widest">{format(new Date(order.date), 'dd MMM')}</span>;
        return <span className="text-[11px] font-medium uppercase tracking-tight">{String((order as any)[field] || '')}</span>;
    };

    return (
        <TooltipProvider delayDuration={0}>
            <div className="space-y-4">
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 bg-card/30 p-4 rounded-[5px] border border-border/50">
                    <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                        <Button onClick={handleAddNew} size="sm" className="h-9 px-8 rounded-[5px] font-black uppercase text-[10px] shadow-xl shadow-primary/20 w-full sm:w-auto"><PlusCircle className="mr-2 h-4 w-4" /> Create Order</Button>
                        {isAdmin && <Button onClick={() => setIsScannerOpen(true)} variant="outline" size="sm" className="h-9 px-8 rounded-[5px] font-black uppercase text-[10px] bg-background/50 border-border/50 w-full sm:w-auto"><BarcodeIcon className="mr-2 h-4 w-4" /> Scan Sensor</Button>}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                        <div className="relative flex-1 lg:w-[320px]"><Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" /><Input placeholder="Trace records..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-11 h-9 rounded-[5px] bg-background/50 border-none shadow-inner text-xs font-medium" /></div>
                        <div className="flex gap-2 w-full sm:w-auto">
                            <Popover><PopoverTrigger asChild><Button variant="outline" className="h-9 px-5 bg-background/50 rounded-[5px] border-none shadow-inner flex items-center gap-3 w-full sm:w-auto"><CalendarIcon className="h-4 w-4 text-primary/60" /><span className="text-[10px] font-black uppercase">{dateRangeFilter?.from ? format(dateRangeFilter.from, "dd MMM") + (dateRangeFilter.to ? ` - ${format(dateRangeFilter.to, "dd MMM")}` : '') : "Timeline"}</span></Button></PopoverTrigger><PopoverContent className="w-auto p-0 rounded-2xl overflow-hidden shadow-2xl" align="end"><AppCalendar initialFocus mode="range" defaultMonth={dateRangeFilter?.from} selected={dateRangeFilter as any} onSelect={(range: any) => setDateRangeFilter(range)} numberOfMonths={2} /></PopoverContent></Popover>
                            <Button variant="outline" onClick={handleExportToExcel} className="h-9 rounded-[5px] bg-emerald-500/10 text-emerald-600 border-none font-black text-[10px] uppercase shadow-sm"><FileSpreadsheet className="mr-2 h-4 w-4" /> Export</Button>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 rounded-[5px] bg-slate-900/5 p-1 border border-border shadow-sm overflow-x-auto scrollbar-hide h-10">
                    {(isDropshipper ? ['all', 'Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned'] : ['all', 'Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Assigned to Delivery Man', 'Delivered', 'Walk-in Customer', 'Cancelled', 'Returned', 'Hold', 'In Review']).map(s => {
                        const status = s as DeliveryStatus | 'all';
                        const info = getStatusInfo(status);
                        const isActive = statusFilter === status;
                        return (<Button key={s} className={cn("h-7 flex-shrink-0 px-4 rounded-[5px] text-[9px] font-black uppercase transition-all border shadow-none", isActive ? info.filterColor : "bg-white text-muted-foreground hover:bg-muted border-transparent")} size="sm" onClick={() => setStatusFilter(status)}><info.icon className="mr-1.5 h-3 w-3" /> {s === 'all' ? 'Master Ledger' : s}</Button>);
                    })}
                </div>

                {selectedRows.length > 0 && (
                    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-1.5 p-1.5 bg-slate-900/90 backdrop-blur-xl border border-white/10 shadow-2xl rounded-[5px] animate-in slide-in-from-bottom-10">
                        <div className="px-3 border-r border-white/10 flex flex-col justify-center items-center mr-1"><span className="text-[14px] font-black text-primary tracking-tighter leading-none">{selectedRows.length}</span><span className="text-[7px] font-black text-white/40 uppercase tracking-widest">HOOKED</span></div>
                        <div className="flex items-center gap-1">
                            {!isDropshipper && (
                                <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-9 w-9 text-white hover:bg-white/10 rounded-[3px]"><Activity className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent className="z-[150] rounded-[5px] bg-card border-none shadow-2xl"><DropdownMenuLabel className="text-[9px] font-black opacity-30">SET STATUS</DropdownMenuLabel>{['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned'].map(s => (<DropdownMenuItem key={s} onClick={() => handleBulkUpdateStatus(s as DeliveryStatus)} className="h-9 font-bold text-[10px] uppercase cursor-pointer rounded-[3px]">{s}</DropdownMenuItem>))}</DropdownMenuContent></DropdownMenu>
                            )}
                            {!isDropshipper && (
                                <Button size="icon" variant="ghost" onClick={handleBulkDispatch} disabled={isProcessingBulk} className="h-9 w-9 text-white hover:bg-white/10 rounded-[3px]">{isProcessingBulk ? <Loader2 className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4" />}</Button>
                            )}
                            <Button size="icon" variant="ghost" onClick={() => openSmsPreview(orders.filter(o => selectedRows.includes(o.id)))} disabled={isProcessingBulk} className="h-9 w-9 text-white hover:bg-white/10 rounded-[3px]"><MessageSquare className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" onClick={handleBulkPrint} className="h-9 w-9 text-white hover:bg-white/10 rounded-[3px]"><Printer className="h-4 w-4" /></Button>
                            <Separator orientation="vertical" className="h-6 bg-white/10 mx-1" />
                            <AlertDialog><AlertDialogTrigger asChild><Button size="icon" variant="ghost" className="h-9 w-9 text-rose-500 hover:bg-rose-500/10 rounded-[3px]"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger><AlertDialogContent className="rounded-[5px]"><AlertDialogHeader><AlertDialogTitle className="font-black uppercase">Purge {selectedRows.length} Records?</AlertDialogTitle><AlertDialogDescription className="text-xs">Irreversible protocol. This will delete all selected orders permanently.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="rounded-[3px] text-[10px] font-black uppercase">Abort</AlertDialogCancel><AlertDialogAction onClick={handleBulkDelete} className="rounded-[3px] bg-destructive text-[10px] font-black uppercase">Confirm Purge</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
                            <Button variant="ghost" size="icon" onClick={() => setSelectedRows([])} className="h-9 w-9 text-white/40 hover:text-white rounded-[3px]"><X className="h-4 w-4" /></Button>
                        </div>
                    </div>
                )}

                <div className="relative mt-2">
                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                        <CardContent className="p-0">
                            <div className="overflow-x-auto w-full">
                                <Table className="w-full min-w-[1000px]">
                                    <TableHeader>
                                        <TableRow className="bg-slate-900 hover:bg-slate-900 border-none">
                                            <TableHead className="w-[50px] pl-8 py-2"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} className="border-white/30 data-[state=checked]:bg-primary" /></TableHead>
                                            {currentHeaders.map(h => (
                                                <TableHead key={h.key} className="whitespace-nowrap text-[9px] font-black uppercase py-2 text-white/60">
                                                    <div className="flex items-center justify-center gap-2">
                                                        {h.icon && <h.icon className="h-3 w-3 text-primary" />}
                                                        {h.label}
                                                    </div>
                                                </TableHead>
                                            ))}
                                            <TableHead className="text-right pr-8 py-2 text-[9px] font-black uppercase text-white/60">Control</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredOrdersMemo.map(order => {
                                            const statusInfo = getStatusInfo(order.deliveryStatus);
                                            return (
                                                <TableRow key={order.id} className={cn("group border-b border-border/20 transition-all duration-300 hover:bg-muted/40", statusInfo.rowColor)}>
                                                    <TableCell className="pl-8 py-1"><Checkbox checked={selectedRows.includes(order.id)} onCheckedChange={(c) => handleRowSelect(order.id, !!c)} className="border-primary/20 data-[state=checked]:bg-primary" /></TableCell>
                                                    {currentHeaders.map(h => (<TableCell key={h.key} className="py-1 text-sm whitespace-nowrap font-medium text-center">{renderCell(order, h.key)}</TableCell>))}<TableCell className="text-right pr-8 py-1">
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button variant="ghost" size="icon" className="h-7 w-7 rounded-md group-hover:bg-background shadow-sm border border-transparent group-hover:border-border/50">
                                                                    <MoreHorizontal className="h-4 w-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuPortal>
                                                                <DropdownMenuContent align="end" className="w-[240px] rounded-xl bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2.5 z-[100] animate-in fade-in zoom-in-95">
                                                                    <DropdownMenuLabel className="text-[9px] font-black opacity-30 px-3 py-2">Cycle Control</DropdownMenuLabel>
                                                                    <DropdownMenuItem onSelect={() => { setViewOrderData(order); setIsViewOrderOpen(true); }} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-blue-600"><View className="mr-3 h-4 w-4 opacity-50" /> See Order</DropdownMenuItem>
                                                                    <DropdownMenuItem onSelect={() => { setEditingRowId(order.id); setCurrentRowData(JSON.parse(JSON.stringify(order))); }} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Edit className="mr-3 h-4 w-4 opacity-50" /> Edit</DropdownMenuItem>
                                                                    <DropdownMenuItem onSelect={() => openSmsPreview([order])} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-emerald-600"><MessageSquare className="mr-3 h-4 w-4 opacity-50" /> Send SMS</DropdownMenuItem>
                                                                    <DropdownMenuItem onSelect={() => setInvoiceOrder(order)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-purple-600"><FileText className="mr-3 h-4 w-4 opacity-50" /> Invoice</DropdownMenuItem>
                                                                    {isAdmin && (
                                                                        <>
                                                                            <DropdownMenuSeparator className="bg-border/30 my-2" />
                                                                            <AlertDialog>
                                                                                <AlertDialogTrigger asChild>
                                                                                    <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="rounded-lg h-10 font-black text-[10px] uppercase text-destructive cursor-pointer">
                                                                                        <Trash2 className="mr-3 h-4 w-4 opacity-50" /> Purge Cycle
                                                                                    </DropdownMenuItem>
                                                                                </AlertDialogTrigger>
                                                                                <AlertDialogContent className="rounded-[5px]">
                                                                                    <AlertDialogHeader>
                                                                                        <AlertDialogTitle className="font-black uppercase">Delete Record?</AlertDialogTitle>
                                                                                        <AlertDialogDescription className="text-xs">This will permanently remove this order. This action cannot be undone.</AlertDialogDescription>
                                                                                    </AlertDialogHeader>
                                                                                    <AlertDialogFooter>
                                                                                        <AlertDialogCancel className="rounded-[3px] text-[10px] font-black uppercase">Cancel</AlertDialogCancel>
                                                                                        <AlertDialogAction onClick={() => handleFinalDelete(order.id)} className="rounded-[3px] bg-destructive text-[10px] font-black uppercase">Purge</AlertDialogAction>
                                                                                    </AlertDialogFooter>
                                                                                </AlertDialogContent>
                                                                            </AlertDialog>
                                                                        </>
                                                                    )}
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
                </div>
            </div>

            <Dialog open={isSmsPreviewOpen} onOpenChange={setIsSmsPreviewOpen}>
                <DialogContent className="max-w-md rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-xl">
                    <div className="bg-primary p-6 text-white flex items-center justify-between">
                        <div><DialogTitle className="text-xl font-black tracking-tight uppercase">SMS Preview</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Review message for {smsTargetOrders.length} recipient(s)</DialogDescription></div>
                        <Button variant="ghost" size="icon" onClick={() => setIsSmsPreviewOpen(false)} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button>
                    </div>
                    <div className="p-6 space-y-4">
                        <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40">Editable Message</Label><Textarea value={smsMessage} onChange={(e) => setSmsMessage(e.target.value)} className="min-h-[150px] rounded-[5px] bg-muted/30 border-none shadow-inner p-4 font-medium text-sm" placeholder="Type your message..." /></div>
                        <Alert className="bg-primary/5 border-primary/20 rounded-[5px] py-3"><div className="flex items-start gap-2"><AlertCircle className="h-4 w-4 text-primary mt-0.5" /><div className="text-[10px] font-black uppercase text-primary/60 tracking-widest ml-2">Tip: Use {"{{name}}"}, {"{{order_id}}"}, {"{{brand}}"} as placeholders.</div></div></Alert>
                    </div>
                    <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3"><Button variant="ghost" onClick={() => setIsSmsPreviewOpen(false)} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-12">Cancel</Button><Button onClick={handleSendSmsFinal} disabled={isProcessingBulk} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20 bg-primary text-white">{isProcessingBulk ? <Loader2 className="animate-spin h-4 w-4" /> : <><Send className="mr-2 h-4 w-4" /> Send Now</>}</Button></DialogFooter>
                </DialogContent>
            </Dialog>

            {editingRowId && currentRowData && (
                <Dialog open={!!editingRowId} onOpenChange={(open) => !open && handleCancel()}>
                    <DialogContent className="max-w-4xl max-h-[95vh] w-[95vw] overflow-y-auto rounded-[5px] p-0 border-none shadow-2xl">
                        <div className="bg-primary p-6 text-white sticky top-0 z-20"><DialogHeader><div className="flex items-center gap-3"><div className="p-3 bg-white/20 rounded-xl backdrop-blur-md border border-white/30"><Activity className="h-6 w-6 text-white" /></div><div><DialogTitle className="text-xl md:text-2xl font-black tracking-tighter uppercase">{currentRowData?.id && currentRowData.id !== 'new_order' ? 'Refine Record' : 'Initialize Cycle'}</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest">ID: {currentRowData?.invoiceId}</DialogDescription></div></div></DialogHeader></div>
                        <div className="p-4 md:p-8 space-y-8 md:space-y-10">
                            <section className="space-y-4"><div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 01</Badge><h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Recipient Identity</h3></div><div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6"><div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Recipient Name*</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold" /></div><div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Contact Dial*</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono font-bold" /></div><div className="md:col-span-2 space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Delivery Terminal*</Label><Textarea value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} className="rounded-[5px] min-h-[80px] bg-muted/30 border-none shadow-inner p-4 font-bold text-xs" /></div></div></section>
                            <Separator className="opacity-50" />
                            <section className="space-y-6">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 02</Badge><h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Payload Selection</h3></div>
                                    {!isDropshipper && <Button variant="ghost" size="sm" onClick={handleAddItem} className="h-8 text-[9px] font-black uppercase tracking-widest bg-primary/10 text-primary rounded-[3px]"><PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Add Line</Button>}
                                </div>
                                <div className="space-y-6">
                                    {currentRowData?.items?.map((item, idx) => {
                                        const inventoryProduct = inventory.find(p => p.name === item.name);
                                        return (
                                            <div key={item.id} className="p-4 md:p-5 rounded-xl border-2 border-border/50 bg-muted/10 space-y-4 hover:border-primary/30 transition-all">
                                                <div className="space-y-1.5">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <Label className="text-[9px] uppercase font-black opacity-40">Line {idx+1}: Identification</Label>
                                                        {!isDropshipper && (
                                                            <div className="flex items-center space-x-2">
                                                                <Checkbox id={`custom-${item.id}`} checked={!!customProductFlags[item.id]} onCheckedChange={(c) => setCustomProductFlags(prev => ({ ...prev, [item.id]: !!c}))}/><label htmlFor={`custom-${item.id}`} className="text-[9px] font-black uppercase tracking-widest text-primary cursor-pointer">New Item</label>
                                                            </div>
                                                        )}
                                                    </div>
                                                    {customProductFlags[item.id] ? (
                                                        <Input value={item.name} onChange={e => handleItemChange(item.id, 'name', e.target.value)} className="h-10 rounded-[5px] bg-white font-bold text-xs uppercase" placeholder="Type custom name..." />
                                                    ) : (
                                                        <ProductSearchCombobox inventory={inventory} onSelect={(p) => handleProductSelect(item.id, p)} value={item.name || ''} isDropshipOnly={isDropshipper} />
                                                    )}
                                                </div>
                                                <div className="flex flex-wrap items-end gap-4">
                                                    <div className="space-y-1.5 w-14"><Label className="text-[9px] uppercase font-black opacity-40">Qty</Label><Input type="number" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-10 rounded-[5px] bg-white font-black text-center px-1" /></div>
                                                    
                                                    {!isDropshipper && (
                                                        <div className="space-y-1.5 flex-1 min-w-[80px]"><Label className="text-[9px] uppercase font-black opacity-40">Buy</Label><Input type="number" value={item.purchasePrice} onChange={e => handleItemChange(item.id, 'purchasePrice', e.target.value)} className="h-10 rounded-[5px] bg-white font-black text-center" /></div>
                                                    )}

                                                    <div className="space-y-1.5 flex-1 min-w-[80px]">
                                                        <Label className="text-[9px] uppercase font-black opacity-40 text-primary">Drop Price</Label>
                                                        <Input type="number" value={item.priceToReseller} className="h-10 rounded-[5px] bg-muted/20 border-primary/20 font-black text-primary text-center cursor-not-allowed" readOnly disabled={isDropshipper} />
                                                    </div>
                                                    <div className="space-y-1.5 flex-1 min-w-[80px]">
                                                        <Label className="text-[9px] uppercase font-black opacity-40 text-emerald-600">Sell Price</Label>
                                                        <Input type="number" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-10 rounded-[5px] bg-white border-emerald-200 font-black text-emerald-600 text-center" />
                                                        {inventoryProduct && (
                                                            <p className="text-[8px] font-black uppercase text-muted-foreground mt-1 tracking-widest text-center">Suggest: ৳{inventoryProduct.sellPrice}</p>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-1 md:grid-cols-4 items-end gap-3 pt-2">
                                                    <div className="md:col-span-2 space-y-1.5"><Label className="text-[9px] uppercase font-black opacity-40 flex items-center gap-1.5"><Palette className="h-3 w-3" /> Variation</Label><Input placeholder="e.g., Red / L" value={item.color || ''} onChange={e => handleItemChange(item.id, 'color', e.target.value)} className="h-9 rounded-[5px] bg-white font-bold text-[10px] uppercase" /></div>
                                                    {!isDropshipper && (
                                                        <div className="md:col-span-1 space-y-1.5"><Label className="text-[9px] uppercase font-black opacity-40">Source</Label><Select value={item.supplierName} onValueChange={v => handleItemChange(item.id, 'supplierName', v)}><SelectTrigger className="h-9 rounded-[5px] bg-white text-[10px] uppercase font-bold"><SelectValue placeholder="Source"/></SelectTrigger><SelectContent className="rounded-[5px]"><SelectItem value="Store Stock">Store Stock</SelectItem>{suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}</SelectContent></Select></div>
                                                    )}
                                                    <div className="md:col-span-1 flex items-center justify-end gap-2 pb-0.5">
                                                        {!isDropshipper && <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} disabled={(currentRowData?.items?.length || 0) <= 1} className="h-9 w-9 text-destructive hover:bg-destructive/10 rounded-md border border-destructive/20"><X className="h-4 w-4" /></Button>}
                                                    </div>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </section>
                            <Separator className="opacity-50" />
                            <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <div className="space-y-6">
                                    <div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 03</Badge><h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Logistics & Settlement</h3></div>
                                    <div className="space-y-6">
                                        {isDropshipper && (
                                            <div className="space-y-4">
                                                <div className="space-y-2">
                                                    <Label className="text-[10px] uppercase font-black opacity-60">Delivery Area</Label>
                                                    <Select value={currentRowData?.deliveryCost === 70 ? 'inside' : 'outside'} onValueChange={v => handleChange('deliveryCost', v === 'inside' ? 70 : 130)}>
                                                        <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-black text-[10px] uppercase"><SelectValue placeholder="Select Area" /></SelectTrigger>
                                                        <SelectContent className="rounded-[5px]"><SelectItem value="inside">Inside Chittagong (৳70)</SelectItem><SelectItem value="outside">Outside Chittagong (৳130)</SelectItem></SelectContent>
                                                    </Select>
                                                </div>
                                                <div className="p-4 rounded-[5px] bg-primary/5 border border-primary/20 animate-in fade-in zoom-in-95 duration-500">
                                                    <div className="flex items-center gap-2 mb-2"><AlertCircle className="h-4 w-4 text-primary" /><p className="text-[10px] font-black uppercase text-primary tracking-widest">Payment Protocol</p></div>
                                                    <p className="text-xs font-bold text-foreground leading-relaxed mb-3">২০০ টাকা অগ্রিম পেমেন্ট করে ট্রানজেকশন আইডি নিচে লিখে অর্ডারটি সাবমিট করুন।</p>
                                                    <div className="flex items-center justify-between p-2 bg-white rounded-md border border-primary/10">
                                                        <div className="flex items-center gap-2"><Smartphone className="h-3 w-3 text-primary" /><span className="text-[10px] font-mono font-bold">01615923340 (bKash)</span></div>
                                                        <Button size="sm" variant="ghost" className="h-6 px-2 text-[8px] font-black uppercase bg-primary/10 text-primary rounded-sm" onClick={() => { navigator.clipboard.writeText("01615923340"); toast({ title: "Copied", description: "bKash number copied." }); }}><Copy className="h-3 w-3 mr-1" /> Copy</Button>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                        {!isDropshipper && (
                                            <>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Logistics Fee</Label><Input type="number" value={currentRowData?.deliveryCost || 0} onChange={e => handleChange('deliveryCost', Number(e.target.value))} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black" /></div>
                                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Advance Credit</Label><Input type="number" value={currentRowData?.advancePayment || 0} onChange={e => handleChange('advancePayment', Number(e.target.value))} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black text-emerald-600" /></div>
                                                </div>
                                                <div className="grid grid-cols-3 gap-2">
                                                    <div className="flex items-center space-x-2 p-3 rounded-md bg-muted/20 border border-border/50 hover:border-primary/30 transition-all"><Checkbox id="is-ex" checked={currentRowData?.isExchange} onCheckedChange={c => handleChange('isExchange', !!c)} className="h-4 w-4" /><label htmlFor="is-ex" className="text-[9px] font-black uppercase cursor-pointer">Exchange</label></div>
                                                    <div className="flex items-center space-x-2 p-3 rounded-md bg-muted/20 border border-border/50 hover:border-primary/30 transition-all"><Checkbox id="cod-c" checked={currentRowData?.applyCodCharge} onCheckedChange={c => handleChange('applyCodCharge', !!c)} className="h-4 w-4" /><label htmlFor="cod-c" className="text-[9px] font-black uppercase cursor-pointer">1% COD</label></div>
                                                    <div className="flex items-center space-x-2 p-3 rounded-md bg-muted/20 border border-border/50 hover:border-primary/30 transition-all"><Checkbox id="ded-d" checked={currentRowData?.deductDeliveryCost} onCheckedChange={c => handleChange('deductDeliveryCost', !!c)} className="h-4 w-4" /><label htmlFor="ded-d" className="text-[9px] font-black uppercase cursor-pointer">Deduct Del</label></div>
                                                </div>
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Order Channel</Label><Select value={currentRowData?.orderSource} onValueChange={v => handleChange('orderSource', v)}><SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-black text-[10px] uppercase"><SelectValue /></SelectTrigger><SelectContent className="rounded-[5px]">{['Direct', 'WooCommerce', 'WhatsApp', 'Facebook', 'Instagram', 'Website', 'Store'].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
                                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Lifecycle</Label><Select value={currentRowData?.deliveryStatus} onValueChange={v => handleChange('deliveryStatus', v)}><SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-black uppercase text-[10px]"><SelectValue /></SelectTrigger><SelectContent className="rounded-[5px]">{['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Assigned to Delivery Man', 'Delivered', 'Walk-in Customer', 'Cancelled', 'Returned', 'Hold', 'In Review'].map(s => (<SelectItem key={s} value={s}>{s}</SelectItem>))}</SelectContent></Select></div>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>
                                <div className="p-8 rounded-3xl bg-slate-900 text-white shadow-2xl relative overflow-hidden flex flex-col justify-between min-h-[240px]"><div className="absolute -right-4 -top-4 h-32 w-32 rounded-full bg-primary/20 blur-3xl"></div><div className="z-10"><p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 mb-6">Settlement Summary</p><div className="space-y-4"><div className="flex justify-between items-center text-xs opacity-60"><span>Market Sum:</span> <span className="font-bold">৳{currentRowData?.sellPrice?.toLocaleString()}</span></div><div className="flex justify-between items-center text-xs opacity-60"><span>Logistics:</span> <span className="font-bold">৳{currentRowData?.deliveryCost?.toLocaleString()}</span></div><div className="flex justify-between items-center text-xs text-primary"><span>Advance:</span> <span className="font-bold">- ৳{currentRowData?.advancePayment?.toLocaleString()}</span></div><Separator className="bg-white/10" /><div className="flex justify-between items-end pt-4"><div><p className="text-[10px] font-black text-primary uppercase tracking-widest">Final COD Sum</p><p className="text-[8px] text-white/30 italic">Payable on delivery</p></div><span className="text-4xl font-black tracking-tighter">৳{(Number(currentRowData?.sellPrice || 0) + (currentRowData?.deductDeliveryCost ? 0 : Number(currentRowData?.deliveryCost || 0)) - Number(currentRowData?.advancePayment || 0)).toLocaleString()}</span></div></div></div></div>
                            </section>
                            <section className="space-y-4">
                                <div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Memo</Badge></div>
                                <Textarea value={currentRowData?.notes || ''} onChange={e => handleChange('notes', e.target.value)} className="rounded-xl min-h-[100px] bg-muted/30 border-none shadow-inner p-6 font-medium text-sm" placeholder={isDropshipper ? "ট্রানজেকশন আইডি এবং বিশেষ নোট এখানে লিখুন..." : "Internal notes..."} />
                            </section>
                        </div>
                        <DialogFooter className="p-6 bg-muted/30 border-t sticky bottom-0 z-20 backdrop-blur-md flex flex-row gap-3"><Button variant="ghost" onClick={handleCancel} className="flex-1 rounded-[5px] uppercase text-[10px] font-black tracking-widest h-14">Abort</Button><Button onClick={handleSave} disabled={isSaving} className="flex-1 rounded-[5px] h-14 shadow-2xl font-black uppercase text-[10px] bg-primary text-white">{isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Commit Record</Button></DialogFooter>
                    </DialogContent>
                </Dialog>
            )}

            {isViewOrderOpen && viewOrderData && (
                <Dialog open={isViewOrderOpen} onOpenChange={setIsViewOrderOpen}>
                    <DialogContent className="max-w-sm w-[95vw] rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl">
                        <div className="bg-primary p-6 text-white flex items-center justify-between"><div className="flex items-center gap-3"><div className="p-2.5 rounded-xl bg-white/20 backdrop-blur-md"><Truck className="h-6 w-6 text-white" /></div><div><DialogTitle className="text-xl font-black uppercase">Order #{viewOrderData.invoiceId}</DialogTitle><DialogDescription className="text-white/60 text-[10px] font-bold uppercase tracking-widest mt-1">Intelligence Report</DialogDescription></div></div><Button variant="ghost" size="icon" onClick={() => setIsViewOrderOpen(false)} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button></div>
                        <ScrollArea className="max-h-[60vh]">
                            <div className="p-6 space-y-8">
                                <section className="space-y-4"><div className="p-5 bg-muted/30 rounded-xl space-y-4 border border-border/50 shadow-inner"><div className="flex justify-between items-start"><span className="text-[10px] font-black uppercase opacity-40">Client</span><span className="font-black text-sm">{viewOrderData.customerName}</span></div><div className="flex justify-between items-center"><span className="text-[10px] font-black uppercase opacity-40">Dial</span><span className="font-mono text-sm font-bold text-primary">{viewOrderData.customerContact}</span></div><div className="space-y-2 pt-2 border-t border-border/30"><span className="text-[10px] font-black uppercase opacity-40">Drop</span><p className="text-muted-foreground font-bold text-xs bg-background/50 p-4 rounded-xl border border-border/30">{viewOrderData.customerAddress}</p></div></div></section>
                                <section className="space-y-4"><div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Ledger</Badge></div><div className="space-y-2">{(viewOrderData.items || []).map((i, idx) => (<div key={idx} className="flex justify-between items-center p-4 rounded-xl bg-muted/20 border border-border/30"><div className="flex flex-col"><span className="font-black text-sm uppercase truncate max-w-[120px]">{i.name}</span>{i.color && <span className="text-[9px] font-black uppercase text-primary/60">{i.color}</span>}</div><div className="flex items-center gap-4"><div className="text-right"><p className="font-black text-xs">৳{(i.price * i.quantity).toLocaleString()}</p></div><span className="font-black text-xs text-primary bg-primary/10 h-8 w-8 flex items-center justify-center rounded-lg flex-shrink-0">x{i.quantity}</span></div></div>))}</div></section>
                                {viewOrderData.notes && (<section className="space-y-4"><div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Internal Notes</Badge></div><div className="p-4 bg-muted/30 rounded-xl border italic text-xs text-muted-foreground leading-relaxed">"{viewOrderData.notes}"</div></section>)}
                            </div>
                        </ScrollArea>
                        <div className="p-6 bg-muted/30 border-t">
                            <div className="flex justify-between items-end mb-6"><div><p className="text-[10px] font-black text-primary uppercase">Final COD Sum</p></div><span className="text-3xl font-black tracking-tighter">৳{(viewOrderData.sellPrice + (viewOrderData.deductDeliveryCost ? 0 : Number(viewOrderData.deliveryCost || 0)) - Number(viewOrderData.advancePayment || 0)).toLocaleString()}</span></div>
                            <div className="flex gap-2">
                                <Button 
                                    className="flex-1 rounded-[5px] font-black uppercase text-[10px] h-10 bg-emerald-600 text-white hover:bg-emerald-700 shadow-xl shadow-emerald-500/20"
                                    onClick={() => {
                                        const phone = viewOrderData.customerContact.replace(/\D/g, '');
                                        const productsList = viewOrderData.items.map(i => `- ${i.name}`).join('\n');
                                        const msg = encodeURIComponent(`হ্যালো স্যার/ম্যাম,
আশা করি আপনি ভালো আছেন।
আমাদের অফিসিয়াল ওয়েবসাইট www.artronyx.com–এর মাধ্যমে আপনি

${productsList}

অর্ডার করেছেন।
আপনার অর্ডার নম্বর (ইনভয়েস আইডি): ${viewOrderData.invoiceId}
আপনি কি অর্ডারটি কনফার্ম করতে আগ্রহী?

ধন্যবাদান্তে, টিম আর্ট্রোনিক্স। ❤️`);
                                        window.open(`https://wa.me/88${phone}?text=${msg}`, '_blank');
                                    }}
                                ><MessageCircle className="mr-2 h-4 w-4" /> WhatsApp</Button>
                                <Button variant="ghost" onClick={() => setIsViewOrderOpen(false)} className="flex-1 rounded-[5px] font-black uppercase text-[10px] h-10">Dismiss</Button>
                            </div>
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            {invoiceOrder && <InvoiceDialog isOpen={!!invoiceOrder} onOpenChange={() => setInvoiceOrder(null)} order={invoiceOrder} resellers={resellers} />}
            {isScannerOpen && <BarcodeScannerDialog isOpen={isScannerOpen} onOpenChange={setIsScannerOpen} onScan={() => { setIsScannerOpen(false); handleAddNew(); }} />}
        </TooltipProvider>
    );
}