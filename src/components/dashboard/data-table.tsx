'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
    MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Edit, Search, 
    Barcode as BarcodeIcon, Truck, Printer, Calendar, Package, Hash, Activity, DollarSign, 
    BadgePercent, User, List, PackageCheck, Hourglass, PackageX, 
    RotateCcw, X, ShieldQuestion, UserCheck, Send, MessageSquare, AlertCircle, 
    Loader2, View, CalendarIcon, ShieldAlert, Copy, Link2, Settings2, Palette, 
    Check, TrendingUp, TrendingDown, MessageCircle, AlertTriangle, ClipboardCopy, ExternalLink
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import type { Order, InventoryItem, OrderItem, Supplier, DeliveryStatus, Reseller, User as AppUser, SMSStatus, CashTransaction, Courier, Customer } from '@/types';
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
import { format, subDays, isValid } from 'date-fns';
import { getIntegration } from '@/lib/integrations';
import { AppCalendar } from '@/components/ui/app-calendar';
import { Badge } from '@/components/ui/badge';
import { sendSms } from '@/lib/communication';
import { ScrollArea } from '@/components/ui/scroll-area';
import dynamic from 'next/dynamic';
import jsbarcode from 'jsbarcode';

const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p className="text-[10px] p-2 font-black uppercase tracking-widest animate-pulse">Initializing...</p>,
});

const calculateDerivedFields = (order: Partial<Order>): { purchasePrice: number; sellPrice: number; resellerProfit: number; profit: number; profitRatio: number; codCharge: number; } => {
    const items = order.items || [];
    const purchaseTotal = items.reduce((sum, item) => sum + ((Number(item.purchasePrice) || 0) * (item.quantity || 0)), 0);
    const sellTotal = items.reduce((sum, item) => sum + ((Number(item.price) || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
    
    const advancePayment = Number(order.advancePayment) || 0;
    const isCodApplicable = (order.deliveryStatus === 'Delivered' || order.deliveryStatus === 'Walk-in Customer') && order.applyCodCharge !== false;
    const codCharge = isCodApplicable ? (sellTotal - advancePayment) * 0.01 : 0;
    const deliveryCost = Number(order.deliveryCost) || 0;
    
    let orderProfit = 0;
    let resellerProfit = 0;
    const status = order.deliveryStatus;

    if (status !== 'Cancelled' && status !== 'Failed' && status !== 'Returned') {
        const resellerPriceTotal = items.reduce((sum, item) => sum + ((Number(item.priceToReseller) || 0) * item.quantity), 0);
        if (order.type === 'dropship') {
            resellerProfit = sellTotal - resellerPriceTotal;
            orderProfit = resellerPriceTotal - purchaseTotal - codCharge;
        } else {
            orderProfit = sellTotal - purchaseTotal - codCharge;
        }

        if (order.deductDeliveryCost) {
            orderProfit -= deliveryCost;
        }
    }
    
    const profitRatio = (status === 'Delivered' || status === 'Walk-in Customer') && sellTotal > 0 
        ? (orderProfit / sellTotal) * 100 
        : 0;
    
    return { purchasePrice: purchaseTotal, sellPrice: sellTotal, profit: orderProfit, resellerProfit, profitRatio, codCharge };
};

export function DataTable({ orders, selectedRows, setSelectedRows, inventory, resellers = [], orderTypeFilter, user }: DataTableProps) {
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
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [bulkEditField, setBulkEditField] = useState<string | ''>('');
    const [bulkEditValue, setBulkEditValue] = useState<any>('');

    const [isSmsPreviewOpen, setIsSmsPreviewOpen] = useState(false);
    const [smsPreviewItems, setSmsPreviewItems] = useState<{order: Order, message: string}[]>([]);
    const [isSendingSms, setIsSendingSms] = useState(false);

    const isAdmin = user?.role === 'Admin' || user?.role === 'Staff';
    const isDropshipper = user?.role === 'dropshipper';

    const getStatusInfo = (status: DeliveryStatus | 'all') => {
        switch (status) {
            case 'Delivered': return { color: 'text-emerald-600 bg-emerald-50 border-emerald-100', icon: PackageCheck, filterColor: 'bg-emerald-50 text-emerald-700 border-emerald-200', badge: 'bg-emerald-500 text-white', rowColor: 'bg-emerald-500/5' };
            case 'Walk-in Customer': return { color: 'text-purple-600 bg-purple-50 border-purple-100', icon: UserCheck, filterColor: 'bg-purple-50 text-purple-700 border-purple-200', badge: 'bg-purple-600 text-white', rowColor: 'bg-emerald-500/5' };
            case 'Processing': return { color: 'text-blue-600 bg-blue-50 border-blue-100', icon: Hourglass, filterColor: 'bg-blue-50 text-blue-700 border-blue-200', badge: 'bg-blue-600 text-white', rowColor: 'bg-blue-500/5' };
            case 'Booked': return { color: 'text-cyan-600 bg-cyan-50 border-cyan-100', icon: Send, filterColor: 'bg-cyan-50 text-cyan-700 border-cyan-200', badge: 'bg-blue-600 text-white', rowColor: 'bg-blue-500/5' };
            case 'Sent to Courier': 
            case 'Assigned to Delivery Man':
                return { color: 'text-teal-600 bg-teal-50 border-teal-100', icon: UserCheck, filterColor: 'bg-teal-50 text-teal-700 border-teal-200', badge: 'bg-blue-600 text-white', rowColor: 'bg-blue-500/5' };
            case 'Cancelled': return { color: 'text-rose-600 bg-rose-50 border-rose-100', icon: PackageX, filterColor: 'bg-rose-50 text-rose-700 border-rose-200', badge: 'bg-rose-600 text-white', rowColor: 'bg-rose-500/5' };
            case 'Returned': return { color: 'text-amber-600 bg-amber-50 border-amber-100', icon: RotateCcw, filterColor: 'bg-amber-50 text-amber-700 border-amber-200', badge: 'bg-slate-500 text-white', rowColor: 'bg-rose-500/5' };
            case 'Failed': return { color: 'text-slate-600 bg-slate-50 border-slate-100', icon: AlertCircle, filterColor: 'bg-slate-700 text-slate-100 border-slate-600', badge: 'bg-slate-500 text-white', rowColor: 'bg-rose-500/5' };
            case 'Unapproved': return { color: 'text-orange-600 bg-orange-50 border-orange-100', icon: ShieldQuestion, filterColor: 'bg-orange-50 text-orange-700 border-orange-200', badge: 'bg-yellow-500 text-white', rowColor: 'bg-orange-500/5' };
            default: return { color: 'text-slate-600 bg-slate-50 border-slate-100', icon: List, filterColor: 'bg-slate-900 text-white border-slate-800', badge: 'bg-slate-900 text-white', rowColor: '' };
        }
    };

    useEffect(() => {
        const unsubs = [
            onSnapshot(collection(db, 'suppliers'), snap => setSuppliers(snap.docs.map(d => ({ id: d.id, ...d.data() } as Supplier)))),
            onSnapshot(collection(db, 'customers'), snap => setCustomers(snap.docs.map(d => ({ id: d.id, ...d.data() } as Customer))) )
        ];
        return () => unsubs.forEach(u => u());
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
        if (isDropshipper) {
            filtered = filtered.filter(order => order.resellerId === user?.id);
        } else if (orderTypeFilter) {
            if (orderTypeFilter === 'retail') {
                filtered = filtered.filter(order => !order.type || order.type === 'retail');
            } else {
                filtered = filtered.filter(order => order.type === orderTypeFilter);
            }
        }
        if (statusFilter !== 'all') {
            if (statusFilter === 'Sent to Courier') {
                filtered = filtered.filter(order => order.deliveryStatus === 'Sent to Courier' || order.deliveryStatus === 'Assigned to Delivery Man' as any);
            } else {
                filtered = filtered.filter(order => order.deliveryStatus === statusFilter);
            }
        }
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
    }, [processedOrders, searchQuery, statusFilter, dateRangeFilter, orderTypeFilter, user, isDropshipper]);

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
            deductDeliveryCost: false,
            type: orderTypeFilter || (isDropshipper ? 'dropship' : 'retail'),
        };
        
        if (newOrderData.type === 'dropship') {
            newOrderData.deliveryCost = 130;
            newOrderData.advancePayment = 200;
            if (isDropshipper) {
                newOrderData.resellerId = user?.id;
            }
        }

        setCurrentRowData({ ...newOrderData, ...calculateDerivedFields(newOrderData) });
        setEditingRowId('new_order');
    };

    const handleCheckFraud = async (order: Order) => {
        if (!order.customerContact) return;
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
            }
        } catch (e) {
            console.error("Auto Fraud Check Failed", e);
        } finally {
            setCheckingFraudId(null);
        }
    };

    const prepareSmsPreview = async (order: Order) => {
        const smsConfig = await getIntegration('sms');
        if (!smsConfig?.enabled) {
            toast({ variant: 'destructive', title: 'SMS Integration Disabled', description: 'Enable SMS in settings first.' });
            return;
        }

        const brand = smsConfig.brandName || 'ARTRONYX';
        const productList = order.items.map(i => i.name.split(' ').slice(0, 3).join(' ')).join(', ');
        let codAmount = order.sellPrice;
        if(!order.deductDeliveryCost) codAmount += (order.deliveryCost || 0);
        codAmount -= (order.advancePayment || 0);

        let statusKey = order.deliveryStatus as string;
        if (statusKey === 'Assigned to Delivery Man') statusKey = 'Sent to Courier';

        const template = smsConfig.statusTemplates?.[statusKey] || smsConfig.template || '';
        const message = template
            .replace(/{{name}}/g, order.customerName)
            .replace(/{{order_id}}/g, String(order.invoiceId))
            .replace(/{{product_list}}/g, productList)
            .replace(/{{cod_amount}}/g, String(Math.round(codAmount)))
            .replace(/{{status}}/g, order.deliveryStatus)
            .replace(/{{brand}}/g, brand)
            .replace(/{{tracking_link}}/g, order.trackingUrl || '')
            .replace(/{{tracking_code}}/g, (order.trackingId || order.trackingCode) || '');

        setSmsPreviewItems([{ order, message }]);
        setIsSmsPreviewOpen(true);
    };

    const prepareBulkSmsPreview = async () => {
        if (selectedRows.length === 0) return;
        const smsConfig = await getIntegration('sms');
        if (! smsConfig?.enabled) {
            toast({ variant: 'destructive', title: 'SMS Integration Disabled', description: 'Enable SMS in settings first.' });
            return;
        }

        const brand = smsConfig.brandName || 'ARTRONYX';
        const previews: { order: Order, message: string }[] = [];

        for (const id of selectedRows) {
            const order = orders.find(o => o.id === id);
            if (order) {
                const productList = order.items.map(i => i.name.split(' ').slice(0, 3).join(' ')).join(', ');
                let codAmount = order.sellPrice;
                if(!order.deductDeliveryCost) codAmount += (order.deliveryCost || 0);
                codAmount -= (order.advancePayment || 0);

                let statusKey = order.deliveryStatus as string;
                if (statusKey === 'Assigned to Delivery Man') statusKey = 'Sent to Courier';

                const template = smsConfig.statusTemplates?.[statusKey] || smsConfig.template || '';
                const message = template
                    .replace(/{{name}}/g, order.customerName)
                    .replace(/{{order_id}}/g, String(order.invoiceId))
                    .replace(/{{product_list}}/g, productList)
                    .replace(/{{cod_amount}}/g, String(Math.round(codAmount)))
                    .replace(/{{status}}/g, order.deliveryStatus)
                    .replace(/{{brand}}/g, brand)
                    .replace(/{{tracking_link}}/g, order.trackingUrl || '')
                    .replace(/{{tracking_code}}/g, (order.trackingId || order.trackingCode) || '');
                
                previews.push({ order, message });
            }
        }

        setSmsPreviewItems(previews);
        setIsSmsPreviewOpen(true);
    };

    const handleConfirmSendSms = async () => {
        setIsSendingSms(true);
        try {
            for (const item of smsPreviewItems) {
                await sendSms({ name: item.order.customerName, phone: item.order.customerContact, message: item.message });
                await updateDoc(doc(db, 'orders', item.order.id), { smsStatus: 'Sent' });
            }
            toast({ title: "SMS Sync Successful", description: `${smsPreviewItems.length} notifications dispatched.` });
            setIsSmsPreviewOpen(false);
            setSmsPreviewItems([]);
            setSelectedRows([]);
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'SMS Failed', description: e.message });
        } finally {
            setIsSendingSms(false);
        }
    };

    const handleBulkFraudCheck = async () => {
        if (selectedRows.length === 0) return;
        toast({ title: "Verifying Cycles...", description: `Gathering intelligence for ${selectedRows.length} units.` });
        for (const id of selectedRows) {
            const order = orders.find(o => o.id === id);
            if (order) await handleCheckFraud(order);
        }
        toast({ title: "Intel Sync Complete" });
        setSelectedRows([]);
    };

    const handleSave = async () => {
        if (!currentRowData) return;
        setIsSaving(true);
        try {
            const isNewOrder = !currentRowData.id || currentRowData.id === 'new_order';
            const finalData = { ...currentRowData, ...calculateDerivedFields(currentRowData) } as Order;
            const batch = writeBatch(db);
            const orderId = isNewOrder ? doc(collection(db, 'orders')).id : finalData.id;
            
            if (isNewOrder) {
                finalData.id = orderId;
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

            const isCompleted = finalData.deliveryStatus === 'Delivered' || finalData.deliveryStatus === 'Walk-in Customer';
            const cashRef = doc(db, 'cashTransactions', `reserve_${orderId}`);
            
            if (isCompleted) {
                const { sellPrice, codCharge, deliveryCost, deductDeliveryCost } = calculateDerivedFields(finalData);
                let finalAmountToAdd = sellPrice - codCharge;
                if (deductDeliveryCost) finalAmountToAdd -= deliveryCost;

                if (finalAmountToAdd > 0) {
                    batch.set(cashRef, {
                        date: new Date().toISOString().split('T')[0],
                        amount: finalAmountToAdd,
                        type: 'reserve',
                        memo: `Revenue from Order: #${finalData.invoiceId}`,
                        orderId: orderId,
                    });
                }
            } else {
                batch.delete(cashRef);
            }

            await batch.commit();
            
            if (isNewOrder) {
                handleCheckFraud(finalData);
                setTimeout(() => {
                    prepareSmsPreview(finalData);
                }, 500);
            }

            setEditingRowId(null);
            setCurrentRowData(null);
            toast({ title: "Success", description: "Order saved successfully." });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    const handleApplyBulkEdit = async () => {
        if (!bulkEditField || selectedRows.length === 0) return;
        setIsSaving(true);
        try {
            const batch = writeBatch(db);
            const today = new Date().toISOString().split('T')[0];

            for (const id of selectedRows) {
                const orderRef = doc(db, 'orders', id);
                const orderSnap = await getDoc(orderRef);
                if (!orderSnap.exists()) continue;

                const orderData = { id: orderSnap.id, ...orderSnap.data() } as Order;
                const updatedOrderData = { ...orderData, [bulkEditField]: bulkEditValue };
                const fields = calculateDerivedFields(updatedOrderData);
                
                batch.update(orderRef, { ...updatedOrderData, ...fields });

                const cashRef = doc(db, 'cashTransactions', `reserve_${id}`);
                const isNowCompleted = (bulkEditField === 'deliveryStatus' && (bulkEditValue === 'Delivered' || bulkEditValue === 'Walk-in Customer'));
                
                if (isNowCompleted) {
                    let finalAmountToAdd = fields.sellPrice - fields.codCharge;
                    if (updatedOrderData.deductDeliveryCost) finalAmountToAdd -= (updatedOrderData.deliveryCost || 0);

                    if (finalAmountToAdd > 0) {
                        batch.set(cashRef, {
                            date: today,
                            amount: finalAmountToAdd,
                            type: 'reserve',
                            memo: `Revenue from Order: #${updatedOrderData.invoiceId}`,
                            orderId: id,
                        });
                    }
                } else if (bulkEditField === 'deliveryStatus') {
                    batch.delete(cashRef);
                }
            }
            
            await batch.commit();
            toast({ title: "Updated", description: `${selectedRows.length} cycles processed.` });
            setSelectedRows([]);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Bulk Action Failed', description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    const handleFinalDelete = async (id: string) => {
        try {
            const batch = writeBatch(db);
            batch.delete(doc(db, "orders", id));
            batch.delete(doc(db, 'cashTransactions', `reserve_${id}`));
            await batch.commit();
            toast({ variant: 'destructive', title: "Purged", description: `Record removed from database.` });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        }
    };

    const handleBulkPrint = () => {
        if (selectedRows.length === 0) return;
        
        const selectedOrders = orders.filter(o => selectedRows.includes(o.id));
        
        const allInvoicesHtml = selectedOrders.map(order => {
            const subtotal = (order.items || []).reduce((sum, item) => sum + (item.quantity * item.price), 0);
            const totalDiscount = (order.items || []).reduce((sum, item) => sum + (item.discount || 0), 0);
            const totalAfterDiscount = subtotal - totalDiscount;
            const deliveryCost = order.deductDeliveryCost ? 0 : (Number(order.deliveryCost) || 0);
            const codCharge = order.codCharge || 0;
            const total = totalAfterDiscount + deliveryCost + codCharge - (Number(order.advancePayment) || 0);
            const consignmentId = order.trackingId || order.trackingCode;
            const isDropshipOrder = order.type === 'dropship';
            const reseller = resellers.find(r => r.userId === order.resellerId);
            const storeName = isDropshipOrder && reseller ? reseller.storeName : 'artronyx';

            let barcodeImg = '';
            if (consignmentId) {
                const canvas = document.createElement('canvas');
                try {
                    jsbarcode(canvas, consignmentId, { format: "CODE128", displayValue: false, height: 40, width: 2 });
                    barcodeImg = canvas.toDataURL('image/png');
                } catch (e) { console.error(e); }
            }

             return `
                <div class="a4-container" style="page-break-after: always; font-family: 'Poppins', sans-serif; background-color: white; color: black; padding: 15mm; width: 210mm; min-height: 297mm; box-sizing: border-box; display: flex; flex-direction: column;">
                    <header style="display: flex; justify-content: space-between; align-items: stretch; margin-bottom: 2rem;">
                        <div style="flex: 1; display: flex; flex-direction: column; gap: 0.5rem;">
                            <div style="font-size: 3rem; line-height: 1; ${isDropshipOrder ? '' : "font-family: 'Gegola', sans-serif; text-transform: lowercase;"}">
                                <span style="color: #0A0A0A;">${isDropshipOrder ? storeName : storeName.toLowerCase()}</span>${!isDropshipOrder ? '<span style="color: #EF4444; font-weight: bold;">.</span>' : ''}
                            </div>
                            <div style="font-size: 10pt; color: #555; font-weight: 300;">
                                <p style="margin: 0;">Phone: ${isDropshipOrder ? (reseller?.phone || 'N/A') : '+880 1615923340'}</p>
                                <p style="margin: 0;">Address: ${isDropshipOrder ? (reseller?.address || 'N/A') : '346/A, Level 2, Khulshi Town Center, Chittagong.'}</p>
                            </div>
                        </div>
                        <div style="margin: 0 2rem; width: 3px; background: linear-gradient(to bottom, #EF4444 60%, rgba(38, 38, 38, 0.1) 40%); border-radius: 9999px;"></div>
                        <div style="text-align: right; display: flex; flex-direction: column; gap: 0.25rem;">
                            <h1 style="font-size: 3rem; font-weight: 200; margin: 0; tracking-tighter; text-transform: uppercase;">INVOICE</h1>
                            <p style="font-size: 9pt; font-weight: 700; color: #888; margin: 0; tracking-widest; text-transform: uppercase;">ID: ${order.invoiceId}</p>
                            <p style="font-size: 9pt; font-weight: 700; color: #888; margin: 0; tracking-widest; text-transform: uppercase;">Date: ${order.date}</p>
                        </div>
                    </header>

                    <div style="width: 100%; border-top: 2px solid black; margin-bottom: 2rem;"></div>

                    <section style="margin-bottom: 3rem; display: flex; justify-content: space-between; align-items: center;">
                        <div style="width: 60%;">
                            <h3 style="font-size: 8pt; font-weight: 700; color: #BBB; text-transform: uppercase; letter-spacing: 0.2em; margin-bottom: 0.5rem;">Ship To</h3>
                            <p style="font-weight: 600; color: #0A0A0A; font-size: 1.25rem; text-transform: uppercase; margin: 0;">${order.customerName}</p>
                            <p style="font-weight: 500; color: #0A0A0A; font-size: 1.125rem; margin: 0;">${order.customerContact}</p>
                            <p style="color: #666; font-size: 0.875rem; font-weight: 300; margin: 0.25rem 0 0 0;">${order.customerAddress}</p>
                        </div>
                        ${consignmentId ? `
                            <div style="padding: 1rem; background: #fef2f2; border: 1px solid #fee2e2; border-radius: 5px; text-align: center;">
                                <p style="font-size: 8pt; font-weight: 700; color: #EF4444; opacity: 0.6; text-transform: uppercase; letter-spacing: 0.2em; margin-bottom: 0.5rem;">Consignment</p>
                                <img src="${barcodeImg}" style="display: block; margin: 0 auto; height: 40px;" />
                                <div style="font-size: 10pt; font-weight: 700; color: #0A0A0A; text-transform: uppercase; margin-top: 4px;">SF-ID: ${consignmentId}</div>
                            </div>
                        ` : ''}
                    </section>

                    <section style="flex: 1;">
                        <table style="width: 100%; border-collapse: collapse;">
                            <thead>
                                <tr style="background-color: #fee2e2; color: black;">
                                    <th style="padding: 1rem; font-size: 9pt; font-weight: 700; text-transform: uppercase; tracking-widest; text-align: center; width: 10%;">Line</th>
                                    <th style="padding: 1rem; font-size: 9pt; font-weight: 700; text-transform: uppercase; tracking-widest; text-align: left; width: 50%;">Item Description</th>
                                    <th style="padding: 1rem; font-size: 9pt; font-weight: 700; text-transform: uppercase; tracking-widest; text-align: right;">Rate</th>
                                    <th style="padding: 1rem; font-size: 9pt; font-weight: 700; text-transform: uppercase; tracking-widest; text-align: center;">Qty</th>
                                    <th style="padding: 1rem; font-size: 9pt; font-weight: 700; text-transform: uppercase; tracking-widest; text-align: right;">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${(order.items || []).map((item, idx) => `
                                    <tr style="border-bottom: 1px solid #F0F0F0;">
                                        <td style="padding: 1.25rem 1rem; text-align: center; color: #888; font-size: 0.875rem;">${(idx + 1).toString().padStart(2, '0')}</td>
                                        <td style="padding: 1.25rem 1rem;"><p style="font-weight: 400; text-transform: uppercase; margin: 0; font-size: 1rem;">${item.name}</p></td>
                                        <td style="padding: 1.25rem 1rem; text-align: right; font-size: 0.875rem;">৳${item.price.toLocaleString()}</td>
                                        <td style="padding: 1.25rem 1rem; text-align: center; font-size: 0.875rem;">${item.quantity}</td>
                                        <td style="padding: 1.25rem 1rem; text-align: right; font-weight: 300; font-size: 1rem;">৳${(item.price * item.quantity).toLocaleString()}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </section>

                    <footer style="margin-top: 3rem; padding-top: 2rem; border-top: 2px solid black; display: flex; justify-content: space-between; align-items: flex-end;">
                        <div style="font-size: 0.875rem; color: #4b5563; font-style: italic;">
                            <p style="margin-bottom: 1rem;">Thank you for your purchase.</p>
                            <div style="border-top: 1px solid #6b7280; width: 8rem; padding-top: 0.5rem; text-align: center; font-weight: 600; font-style: normal;">Signature</div>
                        </div>
                        <div style="width: 320px; display: flex; flex-direction: column; gap: 0.75rem;">
                            <div style="display: flex; justify-content: space-between; font-size: 0.875rem; color: #888;"><span>Subtotal</span><span style="color: #0A0A0A;">৳${subtotal.toLocaleString()}</span></div>
                            ${totalDiscount > 0 ? `<div style="display: flex; justify-content: space-between; font-size: 0.875rem; color: #EF4444;"><span>Discount</span><span>- ৳${totalDiscount.toLocaleString()}</span></div>` : ''}
                            ${deliveryCost > 0 ? `<div style="display: flex; justify-content: space-between; font-size: 0.875rem; color: #888;"><span>Logistics</span><span style="color: #0A0A0A;">+ ৳${deliveryCost.toLocaleString()}</span></div>` : ''}
                            ${codCharge > 0 ? `<div style="display: flex; justify-content: space-between; font-size: 0.875rem; color: #888;"><span>COD Fee (1%)</span><span style="color: #0A0A0A;">+ ৳${codCharge.toLocaleString()}</span></div>` : ''}
                            ${(order.advancePayment || 0) > 0 ? `<div style="display: flex; justify-content: space-between; font-size: 0.875rem; color: #16a34a;"><span>Paid</span><span>- ৳${order.advancePayment?.toLocaleString()}</span></div>` : ''}
                            <div style="border-top: 2px solid black; padding-top: 1rem; display: flex; justify-content: space-between; align-items: baseline;">
                                <span style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.2em; color: #0A0A0A;">Settlement</span>
                                <span style="font-size: 2rem; font-weight: 500; color: #EF4444; letter-spacing: -0.05em;">৳${Math.round(total).toLocaleString()}</span>
                            </div>
                        </div>
                    </footer>
                </div>
            `;
        }).join('');
        
        const printWindow = window.open('', '', 'height=1123,width=794');
        if (!printWindow) return;

        printWindow.document.write(`<html><head><title>Bulk Invoices</title><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@200;300;400;500;600;700&display=swap" rel="stylesheet"><style>@font-face { font-family: 'Gegola'; src: url('/fonts/Gegola.woff2') format('woff2'); font-weight: normal; font-style: normal; } @page { size: A4; margin: 0; } body { margin: 0; padding: 0; background: #eee; } .a4-container { background: white; box-shadow: 0 0 10px rgba(0,0,0,0.1); margin: 0 auto; }</style></head><body>${allInvoicesHtml}</body></html>`);
        printWindow.document.close();
        setTimeout(() => {
            printWindow.print();
            printWindow.close();
        }, 800);
    };

    const handleChange = (field: keyof Order, value: any) => {
        if (!currentRowData) return;
        const updatedData = { ...currentRowData, [field]: value };

        if (field === 'customerContact') {
            const cleanPhone = String(value).replace(/\D/g, '');
            if (cleanPhone.length >= 10) {
                const repeatCustomer = customers.find(c => c.phone.includes(cleanPhone) || cleanPhone.includes(c.phone));
                if (repeatCustomer) {
                    updatedData.customerName = repeatCustomer.name;
                    updatedData.customerAddress = repeatCustomer.address;
                    updatedData.customerEmail = repeatCustomer.email || '';
                    toast({ title: "Repeat Customer identified", description: `Details filled for ${repeatCustomer.name}` });
                }
            }
        }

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
        
        const lastOrderWithThisProduct = processedOrders.find(o => 
            o.items.some(i => i.name === product.name) && o.deliveryStatus !== 'Cancelled'
        );
        const historyPrice = lastOrderWithThisProduct?.items.find(i => i.name === product.name)?.purchasePrice;
        const purchasePrice = historyPrice || product.purchasePrice;

        const updatedItems = currentRowData.items.map(item => {
            if (item.id === itemId) {
                return {
                    ...item,
                    name: product.name,
                    price: product.sellPrice,
                    purchasePrice: purchasePrice,
                    priceToReseller: product.priceToReseller || purchasePrice,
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

    const handleBarcodeScanned = (barcode: string) => {
        const product = inventory.find(i => i.barcode === barcode || i.sku === barcode);
        if (product) {
            if (editingRowId) {
                const newItemId = `item-${Date.now()}`;
                const newItem: OrderItem = { id: newItemId, name: product.name, quantity: 1, price: product.sellPrice, purchasePrice: product.purchasePrice, discount: 0, priceToReseller: product.priceToReseller || product.purchasePrice };
                const updatedItems = [...(currentRowData?.items || []), newItem];
                setCurrentRowData(prev => ({ ...prev!, items: updatedItems, ...calculateDerivedFields({...prev!, items: updatedItems}) }));
            } else {
                handleAddNew().then(() => {
                    const newItem: OrderItem = { id: `item-${Date.now()}`, name: product.name, quantity: 1, price: product.sellPrice, purchasePrice: product.purchasePrice, discount: 0, priceToReseller: product.priceToReseller || product.purchasePrice };
                    setCurrentRowData(prev => ({ ...prev!, items: [newItem], ...calculateDerivedFields({...prev!, items: [newItem]}) }));
                });
            }
            toast({ title: "Product Added", description: product.name });
        } else {
            toast({ variant: 'destructive', title: "Not Found", description: `Barcode ${barcode} unrecognized.` });
        }
        setIsScannerOpen(false);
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
            if (response.ok) {
                toast({ title: 'Success', description: `${selectedRows.length} parcels dispatched to ${selectedCourier}.` });
                setSelectedRows([]);
            } else {
                throw new Error(result.error || 'Dispatch failed');
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Dispatch Error', description: e.message });
        } finally {
            setIsSendingToCourier(false);
            setIsCourierDialogOpen(false);
        }
    };

    const dropshipperHeaders = [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Recipient', icon: User },
        { key: 'items', label: 'Payload', icon: Package },
        { key: 'priceToReseller', label: 'Drop Cost', icon: DollarSign },
        { key: 'sellPrice', label: 'Retail Sum', icon: TrendingUp },
        { key: 'deliveryCost', label: 'Logistics', icon: Truck },
        { key: 'deliveryStatus', label: 'Status', icon: Activity },
        { key: 'courierInfo', label: 'Network', icon: Truck },
    ];

    const adminHeaders = [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Recipient', icon: User },
        { key: 'items', label: 'Payload', icon: Package },
        { key: 'resellerInfo', label: 'Source', icon: User },
        { key: 'courierInfo', label: 'Trace ID', icon: Truck },
        { key: 'purchasePrice', label: 'Buy Sum', icon: TrendingDown },
        { key: 'sellPrice', label: 'Retail Sum', icon: TrendingUp },
        { key: 'deliveryCost', label: 'Logistics', icon: Truck },
        { key: 'profit', label: 'Net Gain', icon: DollarSign },
        { key: 'profitRatio', label: '%', icon: BadgePercent },
        { key: 'fraudCheck', label: 'Intel', icon: ShieldAlert },
        { key: 'smsStatus', label: 'Notify', icon: MessageSquare },
    ];

    const currentHeaders = isDropshipper ? dropshipperHeaders : adminHeaders;

    const renderCell = (order: Order, field: string) => {
        if (field === 'priceToReseller') {
            const totalResellerPrice = (order.items || []).reduce((sum, item) => sum + ((Number(item.priceToReseller) || 0) * item.quantity), 0);
            return <span className="font-semibold text-[13px] tracking-tighter">৳{totalResellerPrice.toLocaleString()}</span>
        }
        if (field === 'customerName') {
            return (
                <div className="text-[11px] font-medium truncate max-w-[100px]" title={order.customerName}>
                    {order.customerName}
                </div>
            );
        }
        if (field === 'items') {
            const hasMore = (order.items || []).length > 1;
            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className="text-[11px] truncate max-w-[120px] cursor-pointer hover:text-primary flex items-center font-medium tracking-tight">
                            <span>{order.items?.[0]?.name || 'N/A'}</span>
                            {hasMore && <Badge variant="secondary" className="ml-1 h-3.5 px-1 text-[7px] font-black bg-primary/10 text-primary border-none">+{order.items.length - 1}</Badge>}
                        </div>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-5 rounded-3xl shadow-2xl border-none bg-card/95 backdrop-blur-2xl z-[150]">
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-primary/60 mb-4">Payload Intel</p>
                        <ul className="space-y-4">
                            {(order.items || []).map((item, idx) => (
                                <li key={idx} className="text-xs flex justify-between border-b border-border/30 pb-3 last:border-0 last:pb-0">
                                    <div className="flex flex-col"><span className="font-semibold tracking-tight uppercase">{item.name}</span><span className="text-[8px] uppercase opacity-40 font-black tracking-widest">{item.color || 'No variation'}</span></div>
                                    <span className="text-primary font-black bg-primary/5 h-6 w-6 flex items-center justify-center rounded-lg">x{item.quantity}</span>
                                </li>
                            ))}
                        </ul>
                    </PopoverContent>
                </Popover>
            );
        }
        if (field === 'deliveryStatus') {
            const info = getStatusInfo(order.deliveryStatus);
            return (
                <Badge className={cn("rounded-lg border-none text-[8px] font-black uppercase tracking-widest px-2 py-0.5", info.color)}>
                    {order.deliveryStatus}
                </Badge>
            );
        }
        if (field === 'invoiceId') {
            const info = getStatusInfo(order.deliveryStatus);
            return <Badge className={cn("rounded-md border-none text-[10px] font-black px-2 py-0.5 shadow-sm", info.badge)}>{order.invoiceId}</Badge>;
        }
        if (field === 'resellerInfo') {
            const reseller = resellers?.find(r => r.userId === order.resellerId);
            return <span className="text-[9px] font-black uppercase tracking-tighter opacity-40">{reseller?.storeName || 'DIRECT'}</span>;
        }
        if (field === 'courierInfo') {
            if (!order.courier) return <span className="text-[8px] font-black opacity-20 tracking-[0.2em] uppercase">Unbooked</span>;
            return <span className="font-black uppercase tracking-tighter text-[9px] text-primary hover:underline cursor-pointer flex items-center gap-1" onClick={() => order.trackingUrl && window.open(order.trackingUrl, '_blank')}><Link2 className="h-3 w-3" />{order.trackingId || 'PENDING'}</span>;
        }
        if (field === 'fraudCheck') {
            if (checkingFraudId === order.id) return <Loader2 className="h-3 w-3 animate-spin opacity-40" />;
            if (!order.fraudCheck) return <span className="opacity-10">-</span>;
            const indicator = order.fraudCheck.indicator || 'neutral';
            const config = {
                green: { glow: 'shadow-emerald-500/40', bg: 'bg-emerald-500', text: 'text-emerald-600', badge: 'bg-emerald-500/20' },
                yellow: { glow: 'shadow-amber-500/40', bg: 'bg-amber-500', text: 'text-amber-600', badge: 'bg-amber-500/20' },
                red: { glow: 'shadow-rose-500/40', bg: 'bg-rose-500', text: 'text-rose-600', badge: 'bg-rose-500/20' },
                neutral: { glow: 'shadow-slate-500/40', bg: 'bg-slate-500', text: 'text-slate-600', badge: 'bg-slate-500/20' }
            }[indicator] || { glow: '', bg: 'bg-slate-500', text: 'text-slate-600', badge: 'bg-slate-500/20' };

            const isDateValid = order.fraudCheck.lastCheckedAt && isValid(new Date(order.fraudCheck.lastCheckedAt));
            const lastChecked = isDateValid ? format(new Date(order.fraudCheck.lastCheckedAt), 'dd MMM yy') : 'Pending';

            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className={cn("px-1.5 py-0.5 rounded-full text-[9px] font-black text-white text-center shadow-md cursor-pointer transition-all hover:scale-110", config.bg, config.glow)}>
                            {(order.fraudCheck?.successRate ?? 0).toFixed(0)}%
                        </div>
                    </PopoverTrigger>
                    <PopoverContent side="top" className="bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-6 z-[150] rounded-xl w-72">
                        <div className="space-y-5">
                            <div className="flex items-center justify-between border-b border-border/30 pb-3">
                                <div className="flex items-center gap-2"><ShieldAlert className={cn("h-4 w-4", config.text)} /><p className="font-black uppercase tracking-widest opacity-40 text-[10px]">Logistic Intel</p></div>
                                <Badge className={cn("text-[9px] font-black uppercase rounded-lg border-none", config.badge, config.text)}>{indicator}</Badge>
                            </div>
                            <div className="space-y-3">
                                <div className="flex justify-between items-center p-3 rounded-xl bg-muted/20 border border-border/30"><span className="text-[10px] font-bold uppercase opacity-40">Lifetime</span> <span className="font-black text-sm">{order.fraudCheck.totalParcelCount || 0} Units</span></div>
                                <div className="flex justify-between items-center p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20"><span className="text-[10px] font-bold uppercase text-emerald-600/60">Received</span> <span className="font-black text-sm text-emerald-600">{order.fraudCheck.successfulParcelCount || 0} Units</span></div>
                            </div>
                            <p className="text-[9px] font-black text-center uppercase opacity-20 pt-2">Sync: {lastChecked}</p>
                        </div>
                    </PopoverContent>
                </Popover>
            );
        }
        if (field === 'smsStatus') {
            const status = order.smsStatus || 'Pending';
            return (
                <div className="flex justify-center">
                    <div className={cn("h-2.5 w-2.5 rounded-full border border-background shadow-lg", status === 'Sent' ? 'bg-emerald-500 shadow-emerald-500/60' : status === 'Failed' ? 'bg-rose-500 shadow-rose-500/60' : 'bg-slate-300')} />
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
                        <Button onClick={handleAddNew} size="sm" className="h-9 px-8 rounded-[5px] font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20"><PlusCircle className="mr-2 h-4 w-4" /> Create Order</Button>
                        {isAdmin && <Button onClick={() => setIsScannerOpen(true)} variant="outline" size="sm" className="h-9 px-8 rounded-[5px] font-black uppercase tracking-widest text-[10px] bg-background/50 border-border/50"><BarcodeIcon className="mr-2 h-4 w-4" /> Scan Sensor</Button>}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                        <div className="relative flex-1 lg:w-[320px]"><Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" /><Input placeholder="Trace records..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-11 h-9 rounded-[5px] bg-background/50 border-none shadow-inner text-xs font-medium" /></div>
                        <Popover>
                            <PopoverTrigger asChild><Button variant="outline" className="h-9 px-5 bg-background/50 rounded-[5px] border-none shadow-inner flex items-center gap-3"><CalendarIcon className="h-4 w-4 text-primary/60" /><span className="text-[10px] font-black uppercase tracking-[0.2em]">{dateRangeFilter?.from ? format(dateRangeFilter.from, "dd MMM") + (dateRangeFilter.to ? ` - ${format(dateRangeFilter.to, "dd MMM")}` : '') : "Timeline"}</span></Button></PopoverTrigger>
                            <PopoverContent className="w-auto p-0 rounded-2xl overflow-hidden border-none shadow-2xl" align="end"><AppCalendar initialFocus mode="range" defaultMonth={dateRangeFilter?.from} selected={dateRangeFilter as any} onSelect={(range: any) => setDateRangeFilter(range)} numberOfMonths={2} /></PopoverContent>
                        </Popover>
                    </div>
                </div>

                <div className="flex items-center gap-2 rounded-[5px] bg-slate-900/5 p-1 border border-border shadow-sm overflow-x-auto scrollbar-hide h-10">
                    {['all', 'Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned', 'Walk-in Customer'].map(s => {
                        const status = s as DeliveryStatus | 'all';
                        const info = getStatusInfo(status);
                        const Icon = info.icon;
                        const isActive = statusFilter === status;
                        return (
                            <Button key={s} className={cn("h-7 flex-shrink-0 px-4 rounded-[5px] text-[9px] font-black uppercase tracking-widest transition-all border shadow-none", isActive ? info.filterColor : "bg-white text-muted-foreground hover:bg-muted border-transparent")} size="sm" onClick={() => setStatusFilter(status)}>
                                <Icon className="mr-1.5 h-3 w-3" /> {s === 'all' ? 'Master Ledger' : s}
                            </Button>
                        );
                    })}
                </div>

                <div className="relative mt-2">
                    {selectedRows.length > 0 && isAdmin && (
                        <div className="sticky top-0 z-[40] flex flex-wrap items-center gap-3 p-2 bg-white rounded-[5px] border border-border shadow-[0_10px_40px_rgba(0,0,0,0.1)] animate-in slide-in-from-top-4 duration-500 mb-4">
                            <div className="flex items-center gap-2 px-3 py-1 bg-primary text-white rounded-[2px] shadow-sm"><span className="text-[10px] font-black uppercase tracking-widest">{selectedRows.length} UNITS</span></div>
                            <Button onClick={handleBulkPrint} variant="ghost" size="sm" className="h-8 hover:bg-muted rounded-[5px] font-black text-[9px] uppercase gap-2"><Printer className="h-3 w-3 text-primary" /> Print</Button>
                            <Button onClick={prepareBulkSmsPreview} variant="ghost" size="sm" className="h-8 hover:bg-muted rounded-[5px] font-black text-[9px] uppercase gap-2"><MessageSquare className="h-3 w-3 text-primary" /> SMS</Button>
                            <Button onClick={handleBulkFraudCheck} variant="ghost" size="sm" className="h-8 hover:bg-muted rounded-[5px] font-black text-[9px] uppercase gap-2"><ShieldAlert className="h-3 w-3 text-primary" /> Intel</Button>
                            <Button onClick={() => setIsCourierDialogOpen(true)} variant="ghost" size="sm" className="h-8 hover:bg-muted rounded-[5px] font-black text-[9px] uppercase gap-2"><Send className="h-3 w-3 text-primary" /> Dispatch</Button>
                            <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="sm" className="h-8 hover:bg-muted rounded-[5px] font-black text-[9px] uppercase gap-2"><Edit className="h-3 w-3 text-primary" /> Refine</Button></AlertDialogTrigger>
                                <AlertDialogContent className="rounded-[5px] border-none shadow-2xl p-8 bg-card/95 backdrop-blur-2xl">
                                    <AlertDialogHeader><AlertDialogTitle className="text-2xl font-black uppercase tracking-tight">Bulk Record Edit</AlertDialogTitle><AlertDialogDescription className="text-sm font-medium">Update multiple cycles simultaneously.</AlertDialogDescription></AlertDialogHeader>
                                    <div className="space-y-6 py-6">
                                        <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Attribute Selector</Label>
                                            <Select onValueChange={setBulkEditField} value={bulkEditField}>
                                                <SelectTrigger className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold"><SelectValue placeholder="Choose Field"/></SelectTrigger>
                                                <SelectContent className="rounded-xl"><SelectItem value="deliveryStatus">Delivery Status</SelectItem><SelectItem value="supplierName">Main Supplier</SelectItem></SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">New Value Buffer</Label>
                                            {bulkEditField === 'deliveryStatus' ? (
                                                <Select onValueChange={setBulkEditValue} value={bulkEditValue}>
                                                    <SelectTrigger className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold"><SelectValue placeholder="Select Status"/></SelectTrigger>
                                                    <SelectContent className="rounded-xl">{['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned', 'Walk-in Customer'].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                                                </Select>
                                            ) : bulkEditField === 'supplierName' ? (
                                                <Select onValueChange={setBulkEditValue} value={bulkEditValue}>
                                                    <SelectTrigger className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold"><SelectValue placeholder="Select Supplier"/></SelectTrigger>
                                                    <SelectContent className="rounded-xl"><SelectItem value="Store Stock">Store Stock</SelectItem>{suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}</SelectContent>
                                                </Select>
                                            ) : <Input className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold" value={bulkEditValue} onChange={e => setBulkEditValue(e.target.value)} />}
                                        </div>
                                    </div>
                                    <AlertDialogFooter className="flex flex-row gap-3"><AlertDialogCancel onClick={() => { setBulkEditField(''); setBulkEditValue(''); }} className="flex-1 h-12 rounded-xl font-black text-[10px] uppercase">Abort</AlertDialogCancel><AlertDialogAction onClick={handleApplyBulkEdit} disabled={!bulkEditField || isSaving} className="flex-1 h-12 rounded-xl bg-primary text-white shadow-xl shadow-primary/20">Authorize Change</AlertDialogAction></AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                            <Button variant="ghost" size="sm" onClick={() => setSelectedRows([])} className="h-8 ml-auto text-muted-foreground hover:text-foreground uppercase text-[9px] font-black tracking-widest">Clear</Button>
                        </div>
                    )}

                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                        <CardContent className="p-0">
                            <div className="overflow-x-auto">
                                <Table className="w-full">
                                    <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="w-[50px] pl-8 py-2"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} className="border-white/30 data-[state=checked]:bg-primary" /></TableHead>{currentHeaders.map(h => (<TableHead key={h.key} className="whitespace-nowrap text-[9px] font-black uppercase tracking-[0.2em] py-2 text-white/60"><div className="flex items-center gap-2">{h.icon && <h.icon className="h-3 w-3 text-primary" />}{h.label}</div></TableHead>))}<TableHead className="text-right pr-8 py-2 text-[9px] font-black uppercase tracking-widest text-white/60">Control</TableHead></TableRow></TableHeader>
                                    <TableBody>
                                        {filteredOrders.map(order => {
                                            const statusInfo = getStatusInfo(order.deliveryStatus);
                                            return (
                                                <TableRow key={order.id} className={cn("group border-b border-border/20 transition-all duration-300 hover:bg-muted/40", statusInfo.rowColor)}>
                                                    <TableCell className="pl-8 py-1"><Checkbox checked={selectedRows.includes(order.id)} onCheckedChange={(c) => handleRowSelect(order.id, !!c)} className="border-primary/20 data-[state=checked]:bg-primary" /></TableCell>
                                                    {currentHeaders.map(h => (<TableCell key={h.key} className="py-1 text-sm whitespace-nowrap font-medium">{renderCell(order, h.key)}</TableCell>))}
                                                    <TableCell className="text-right pr-8 py-1">
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7 rounded-md group-hover:bg-background shadow-sm border border-transparent group-hover:border-border/50"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                            <DropdownMenuPortal>
                                                                <DropdownMenuContent align="end" className="w-[240px] rounded-xl bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2 z-[100] animate-in fade-in zoom-in-95">
                                                                    <DropdownMenuLabel className="text-[9px] font-black uppercase opacity-30 px-3 py-2">Cycle Control</DropdownMenuLabel>
                                                                    <DropdownMenuItem onSelect={() => { setViewOrderData(order); setIsViewOrderOpen(true); }} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-blue-600"><View className="mr-3 h-4 w-4 opacity-50" /> See Order</DropdownMenuItem>
                                                                    <DropdownMenuItem onSelect={() => handleEdit(order)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Edit className="mr-3 h-4 w-4 opacity-50" /> Edit</DropdownMenuItem>
                                                                    <DropdownMenuItem onSelect={() => setInvoiceOrder(order)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-purple-600"><FileText className="mr-3 h-4 w-4 opacity-50" /> Invoice</DropdownMenuItem>
                                                                    {isAdmin && (
                                                                        <>
                                                                            <DropdownMenuSeparator className="bg-border/30 my-2" />
                                                                            <DropdownMenuItem onSelect={() => { setSelectedRows([order.id]); setIsCourierDialogOpen(true); }} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-cyan-600"><Truck className="mr-3 h-4 w-4 opacity-50" /> Dispatch / Book Now</DropdownMenuItem>
                                                                            <DropdownMenuItem onSelect={() => handleCheckFraud(order)} disabled={checkingFraudId === order.id} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-emerald-600">{checkingFraudId === order.id ? <Loader2 className="mr-3 h-4 w-4 animate-spin" /> : <ShieldAlert className="mr-3 h-4 w-4 opacity-50" />}Verify Intel</DropdownMenuItem>
                                                                            <DropdownMenuItem onSelect={() => prepareSmsPreview(order)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-amber-600"><MessageSquare className="mr-3 h-4 w-4 opacity-50" /> Send Status SMS</DropdownMenuItem>
                                                                            <DropdownMenuSeparator className="bg-border/30 my-2" />
                                                                            <DropdownMenuItem onSelect={() => handleFinalDelete(order.id)} className="rounded-lg h-10 font-black text-[10px] uppercase text-destructive cursor-pointer"><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Purge Cycle</DropdownMenuItem>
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

            {/* Helper Components */}
            {editingRowId && currentRowData && (
                <Dialog open={!!editingRowId} onOpenChange={(open) => !open && handleCancel()}>
                    <DialogContent className="max-w-4xl max-h-[95vh] overflow-y-auto rounded-[5px] p-0 border-none shadow-2xl">
                        <div className="bg-primary p-6 text-white sticky top-0 z-20">
                            <DialogHeader>
                                <div className="flex items-center gap-3">
                                    <div className="p-3 bg-white/20 rounded-xl backdrop-blur-md border border-white/30"><Settings2 className="h-6 w-6 text-white" /></div>
                                    <div>
                                        <DialogTitle className="text-2xl font-black tracking-tighter uppercase">{currentRowData?.id && currentRowData.id !== 'new_order' ? 'Refine Record' : 'Initialize Cycle'}</DialogTitle>
                                        <DialogDescription className="text-white/70 text-xs font-bold uppercase tracking-widest">ID: {currentRowData?.invoiceId}</DialogDescription>
                                    </div>
                                </div>
                            </DialogHeader>
                        </div>

                        <div className="p-8 space-y-10">
                            <section className="space-y-4">
                                <div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 01</Badge><h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Recipient Identity</h3></div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Recipient Name*</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold" /></div>
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Contact Dial*</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono font-bold" /></div>
                                    <div className="md:col-span-2 space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Delivery Terminal*</Label><Textarea value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} className="rounded-[5px] min-h-[80px] bg-muted/30 border-none shadow-inner p-4 font-bold" /></div>
                                </div>
                            </section>

                            <Separator className="opacity-50" />

                            <section className="space-y-6">
                                <div className="flex items-center justify-between"><div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 02</Badge><h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Payload Selection</h3></div></div>
                                <div className="space-y-4">
                                    {currentRowData?.items?.map((item, idx) => (
                                        <div key={item.id} className="p-5 rounded-xl border-2 border-border/50 bg-muted/10 space-y-4 hover:border-primary/30 transition-all">
                                            <div className="space-y-1.5">
                                                <div className="flex items-center justify-between mb-1"><Label className="text-[9px] uppercase font-black opacity-40">Line {idx+1}: Product Identification</Label>
                                                    {!isDropshipper && (
                                                        <div className="flex items-center space-x-2"><Checkbox id={`custom-${item.id}`} checked={!!customProductFlags[item.id]} onCheckedChange={(c) => setCustomProductFlags(prev => ({ ...prev, [item.id]: !!c}))}/><label htmlFor={`custom-${item.id}`} className="text-[9px] font-black uppercase tracking-widest text-primary cursor-pointer">New Item</label></div>
                                                    )}
                                                </div>
                                                <ProductSearchCombobox inventory={inventory} onSelect={(p) => handleProductSelect(item.id, p)} value={item.name || ''} isDropshipOnly={isDropshipper} />
                                            </div>
                                            <div className="grid grid-cols-3 gap-4">
                                                <div className="space-y-1.5"><Label className="text-[9px] uppercase font-black opacity-40">Quantity</Label><Input type="number" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-10 rounded-[5px] bg-white font-black text-center" /></div>
                                                <div className="space-y-1.5"><Label className="text-[9px] uppercase font-black opacity-40 text-primary">Retail Price</Label><Input type="number" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-10 rounded-[5px] bg-white border-primary/30 font-black text-primary text-center" /></div>
                                                <div className="space-y-1.5"><Label className="text-[9px] uppercase font-black opacity-40">Buy Price</Label><Input type="number" value={item.purchasePrice} onChange={e => handleItemChange(item.id, 'purchasePrice', e.target.value)} className="h-10 rounded-[5px] bg-white font-black text-center" disabled={isDropshipper} /></div>
                                            </div>
                                            <div className="grid grid-cols-12 gap-4 items-end">
                                                <div className="col-span-5 space-y-1.5"><Label className="text-[9px] uppercase font-black opacity-40">Source Supplier</Label>
                                                    <Select value={item.supplierName} onValueChange={v => handleItemChange(item.id, 'supplierName', v)} disabled={isDropshipper}>
                                                        <SelectTrigger className="h-10 rounded-[5px] bg-white"><SelectValue placeholder="Choose"/></SelectTrigger>
                                                        <SelectContent className="rounded-[5px]"><SelectItem value="Store Stock">Store Stock</SelectItem>{suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}</SelectContent>
                                                    </Select>
                                                </div>
                                                <div className="col-span-5 space-y-1.5"><Label className="text-[9px] uppercase font-black opacity-40 flex items-center gap-1.5"><Palette className="h-3 w-3" /> Variation</Label><Input placeholder="Red / Large" value={item.color || ''} onChange={e => handleItemChange(item.id, 'color', e.target.value)} className="h-10 rounded-[5px] bg-white font-bold text-xs" /></div>
                                                <div className="col-span-2 flex justify-end gap-1.5 pb-0.5"><Button variant="ghost" size="icon" onClick={handleAddItem} className="h-9 w-9 text-primary hover:bg-primary/10 rounded-lg border border-primary/20"><PlusCircle className="h-4 w-4" /></Button><Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} disabled={(currentRowData?.items?.length || 0) <= 1} className="h-9 w-9 text-destructive hover:bg-destructive/10 rounded-lg border border-destructive/20"><X className="h-4 w-4" /></Button></div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>

                            <Separator className="opacity-50" />

                            <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <div className="space-y-6">
                                    <div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 03</Badge><h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Cycle Parameters</h3></div>
                                    <div className="space-y-6">
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Logistics Fee</Label><Input type="number" value={currentRowData?.deliveryCost || 0} onChange={e => handleChange('deliveryCost', Number(e.target.value))} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black" /></div>
                                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Advance Credit</Label><Input type="number" value={currentRowData?.advancePayment || 0} onChange={e => handleChange('advancePayment', Number(e.target.value))} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black text-emerald-600" /></div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="flex items-center space-x-3 p-4 rounded-xl bg-muted/20 border border-border/50"><Checkbox id="is-exch" checked={currentRowData?.isExchange} onCheckedChange={c => handleChange('isExchange', !!c)} /><label htmlFor="is-exch" className="text-[10px] font-black uppercase opacity-60">Exchange</label></div>
                                            <div className="flex items-center space-x-3 p-4 rounded-xl bg-muted/20 border border-border/50"><Checkbox id="cod-c" checked={currentRowData?.applyCodCharge} onCheckedChange={c => handleChange('applyCodCharge', !!c)} /><label htmlFor="cod-c" className="text-[10px] font-black uppercase opacity-60">1% COD Fee</label></div>
                                        </div>
                                        {!isDropshipper && (
                                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Cycle Lifecycle</Label>
                                                <Select value={currentRowData?.deliveryStatus} onValueChange={v => handleChange('deliveryStatus', v)}><SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-black uppercase text-[10px]"><SelectValue /></SelectTrigger>
                                                    <SelectContent className="rounded-[5px]">{['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned', 'Walk-in Customer'].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                                                </Select>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className="p-8 rounded-3xl bg-slate-900 text-white shadow-2xl relative overflow-hidden flex flex-col justify-between min-h-[240px]">
                                    <div className="absolute -right-4 -top-4 h-32 w-32 rounded-full bg-primary/20 blur-3xl"></div>
                                    <div className="z-10"><p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 mb-6">Settlement Summary</p>
                                        <div className="space-y-4">
                                            <div className="flex justify-between items-center text-xs opacity-60"><span>Market Sum:</span> <span className="font-bold">৳{currentRowData?.sellPrice?.toLocaleString()}</span></div>
                                            <div className="flex justify-between items-center text-xs opacity-60"><span>Logistics Hub:</span> <span className="font-bold">৳{currentRowData?.deliveryCost?.toLocaleString()}</span></div>
                                            <div className="flex justify-between items-center text-xs text-primary"><span>Advance Buffer:</span> <span className="font-bold">- ৳{currentRowData?.advancePayment?.toLocaleString()}</span></div>
                                            <Separator className="bg-white/10" />
                                            <div className="flex justify-between items-end pt-4"><div><p className="text-[10px] font-black text-primary uppercase">Final COD Sum</p><p className="text-[8px] text-white/30 italic">Payable on delivery</p></div><span className="text-4xl font-black tracking-tighter">৳{(Number(currentRowData?.sellPrice || 0) + (currentRowData?.deductDeliveryCost ? 0 : Number(currentRowData?.deliveryCost || 0)) - Number(currentRowData?.advancePayment || 0)).toLocaleString()}</span></div>
                                        </div>
                                    </div>
                                </div>
                            </section>
                        </div>

                        <DialogFooter className="p-6 bg-muted/30 border-t sticky bottom-0 z-20 backdrop-blur-md flex flex-row gap-3">
                            <Button variant="ghost" onClick={handleCancel} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-14">Abort</Button>
                            <Button onClick={handleSave} disabled={isSaving} className="flex-1 rounded-[5px] h-14 shadow-2xl font-black uppercase text-[10px] bg-primary text-white">
                                {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Commit Record
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}

            {isViewOrderOpen && viewOrderData && (
                <Dialog open={isViewOrderOpen} onOpenChange={setIsViewOrderOpen}>
                    <DialogContent className="max-w-md rounded-[5px] border-none shadow-2xl bg-card/95 backdrop-blur-2xl overflow-hidden p-0">
                        <div className="bg-primary/90 p-6 text-white flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-white/20 backdrop-blur-md"><Package className="h-6 w-6 text-white" /></div>
                                <div><DialogTitle className="text-2xl font-black uppercase tracking-tight">Order #{viewOrderData.invoiceId}</DialogTitle><DialogDescription className="text-white/60 text-[10px] font-bold uppercase tracking-widest">Cycle Intelligence Report</DialogDescription></div>
                            </div>
                            <Button variant="ghost" size="icon" onClick={() => setIsViewOrderOpen(false)} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button>
                        </div>
                        
                        <ScrollArea className="max-h-[70vh]">
                            <div className="p-6 space-y-8">
                                <section className="space-y-4">
                                    <div className="flex items-center gap-2 px-1"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Recipient</Badge></div>
                                    <div className="p-5 bg-muted/30 rounded-xl space-y-4 border border-border/50 shadow-inner">
                                        <div className="flex justify-between items-center"><span className="text-[10px] font-black uppercase opacity-40">Client Name</span> <span className="font-black text-sm">{viewOrderData.customerName}</span></div>
                                        <div className="flex justify-between items-center"><span className="text-[10px] font-black uppercase opacity-40">Contact Dial</span> <span className="font-mono text-sm font-bold text-primary">{viewOrderData.customerContact}</span></div>
                                        <div className="space-y-2 pt-2 border-t border-border/30"><span className="text-[10px] font-black uppercase opacity-40">Drop Destination</span><p className="text-muted-foreground font-bold text-xs bg-background/50 p-4 rounded-xl border border-border/30 shadow-sm">{viewOrderData.customerAddress}</p></div>
                                    </div>
                                </section>

                                <section className="space-y-4">
                                    <div className="flex items-center gap-2 px-1"><Badge className="bg-emerald-500/10 text-emerald-600 border-none uppercase text-[9px] font-black">Logistics</Badge></div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="p-4 bg-muted/20 rounded-xl border border-border/30 text-center"><p className="text-[9px] font-black uppercase opacity-40 mb-1">Status</p><Badge className={cn("rounded-lg border-none text-[9px] font-black uppercase", getStatusInfo(viewOrderData.deliveryStatus).color)}>{viewOrderData.deliveryStatus}</Badge></div>
                                        <div className="p-4 bg-muted/20 rounded-xl border border-border/30 text-center"><p className="text-[9px] font-black uppercase opacity-40 mb-1">Network</p><span className="font-black text-xs uppercase tracking-tighter">{viewOrderData.courier || 'N/A'}</span></div>
                                    </div>
                                </section>

                                <section className="space-y-4">
                                    <div className="flex items-center gap-2 px-1"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Ledger</Badge></div>
                                    <div className="space-y-2">
                                        {viewOrderData.items.map((i, idx) => (
                                            <div key={idx} className="flex justify-between items-center p-4 rounded-xl bg-muted/20 border border-border/30">
                                                <div className="flex flex-col"><span className="font-black tracking-tight text-sm uppercase">{i.name}</span>{i.color && <span className="text-[9px] font-black uppercase text-primary/60">{i.color}</span>}</div>
                                                <div className="flex items-center gap-4"><div className="text-right"><p className="text-[9px] font-bold opacity-40 uppercase">Total</p><p className="font-black text-xs">৳{(i.price * i.quantity).toLocaleString()}</p></div><span className="font-black text-xs text-primary bg-primary/10 h-8 w-8 flex items-center justify-center rounded-lg">x{i.quantity}</span></div>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            </div>
                        </ScrollArea>

                        <div className="p-6 bg-muted/30 border-t">
                            <div className="flex justify-between items-end mb-6"><div><p className="text-[10px] font-black text-primary uppercase">Final COD Sum</p></div><span className="text-4xl font-black tracking-tighter">৳{(viewOrderData.sellPrice + (viewOrderData.deductDeliveryCost ? 0 : Number(viewOrderData.deliveryCost || 0)) - Number(viewOrderData.advancePayment || 0)).toLocaleString()}</span></div>
                            <div className="flex gap-3">
                                <Button variant="outline" onClick={() => setIsViewOrderOpen(false)} className="flex-1 rounded-[5px] font-black uppercase text-[10px] h-12">Dismiss</Button>
                                <Button onClick={() => {
                                    const details = `Order #${viewOrderData.invoiceId}\nName: ${viewOrderData.customerName}\nPhone: ${viewOrderData.customerContact}\nAddress: ${viewOrderData.customerAddress}\nProducts: ${viewOrderData.items.map(i => `${i.name} x${i.quantity}`).join(', ')}\nDue: ৳${(viewOrderData.sellPrice + (viewOrderData.deductDeliveryCost ? 0 : Number(viewOrderData.deliveryCost || 0)) - Number(viewOrderData.advancePayment || 0))}`;
                                    window.open(`https://wa.me/?text=${encodeURIComponent(details)}`, '_blank');
                                }} className="flex-1 rounded-[5px] font-black uppercase text-[10px] h-12 bg-[#25D366] text-white hover:bg-[#128C7E]"><MessageCircle className="mr-2 h-4 w-4" /> WhatsApp</Button>
                            </div>
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            {isSmsPreviewOpen && (
                <Dialog open={isSmsPreviewOpen} onOpenChange={(open) => !open && setIsSmsPreviewOpen(false)}>
                    <DialogContent className="max-w-md rounded-[5px] border-none shadow-2xl bg-card/95 backdrop-blur-2xl p-0 overflow-hidden">
                        <div className="bg-amber-500 p-4 text-white"><DialogHeader><div className="flex items-center gap-3"><div className="p-2 rounded-xl bg-white/20 backdrop-blur-md border border-white/30"><MessageSquare className="h-5 w-5" /></div><div><DialogTitle className="text-lg font-black uppercase tracking-tight">SMS Sync Preview</DialogTitle></div></div></DialogHeader></div>
                        <div className="p-6 space-y-6">
                            {smsPreviewItems.length > 0 && (
                                <div className="p-4 bg-muted/30 border border-border/50 rounded-[5px] space-y-3">
                                    <p className="text-[10px] font-black uppercase opacity-40">Message Content</p>
                                    <p className="text-xs leading-relaxed font-medium whitespace-pre-wrap">{smsPreviewItems[0].message}</p>
                                </div>
                            )}
                        </div>
                        <DialogFooter className="p-4 bg-muted/30 border-t flex flex-row gap-3"><Button variant="outline" onClick={() => setIsSmsPreviewOpen(false)} disabled={isSendingSms} className="flex-1 h-12 rounded-[5px] font-black text-[10px] uppercase">Cancel</Button><Button onClick={handleConfirmSendSms} disabled={isSendingSms} className="flex-1 h-12 rounded-[5px] font-black text-[10px] uppercase bg-primary text-white shadow-xl shadow-primary/20">{isSendingSms ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-3.5 w-3.5" />} Confirm Sync</Button></DialogFooter>
                    </DialogContent>
                </Dialog>
            )}

            {invoiceOrder && <InvoiceDialog isOpen={!!invoiceOrder} onOpenChange={() => setInvoiceOrder(null)} order={invoiceOrder} resellers={resellers} />}
            {isScannerOpen && <BarcodeScannerDialog isOpen={isScannerOpen} onOpenChange={setIsScannerOpen} onScan={handleBarcodeScanned} />}
            
            <AlertDialog open={isCourierDialogOpen} onOpenChange={setIsCourierDialogOpen}>
                <AlertDialogContent className="rounded-[5px] border-none shadow-2xl p-8 bg-card/95 backdrop-blur-2xl">
                    <AlertDialogHeader><div className="h-16 w-16 rounded-3xl bg-primary/10 flex items-center justify-center mb-4"><Truck className="h-8 w-8 text-primary" /></div><AlertDialogTitle className="text-2xl font-black uppercase">Logistics Entry</AlertDialogTitle><AlertDialogDescription className="text-sm font-medium">Authorizing secure dispatch for <b>{selectedRows.length}</b> parcel(s). Status will be set to <b>Booked</b>.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter className="pt-6 flex flex-row gap-3"><Button variant="outline" onClick={() => { setIsCourierDialogOpen(false); setSelectedRows([]); }} className="flex-1 h-14 rounded-xl font-black text-[10px] uppercase">Abort</Button><Button onClick={handleSendToCourier} disabled={isSendingToCourier} className="flex-1 h-14 rounded-xl shadow-2xl font-black text-[10px] bg-primary text-white">{isSendingToCourier ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />} Authorize</Button></AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </TooltipProvider>
    );
}