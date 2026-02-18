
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
import { format, subDays } from 'date-fns';
import { getIntegration } from '@/lib/integrations';
import { AppCalendar } from '@/components/ui/app-calendar';
import { Badge } from '@/components/ui/badge';
import { sendSms } from '@/lib/communication';
import { ScrollArea } from '@/components/ui/scroll-area';
import dynamic from 'next/dynamic';
import jsbarcode from 'jsbarcode';

const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p className="text-[10px] p-2 font-black uppercase tracking-widest animate-pulse text-primary text-center">Initializing Hardware...</p>,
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

const getStatusInfo = (status: DeliveryStatus | 'all') => {
    switch (status) {
        case 'Delivered': return { color: 'text-emerald-600 bg-emerald-50 border-emerald-100', icon: PackageCheck, filterColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
        case 'Walk-in Customer': return { color: 'text-purple-600 bg-purple-50 border-purple-100', icon: UserCheck, filterColor: 'bg-purple-50 text-purple-700 border-purple-200' };
        case 'Processing': return { color: 'text-blue-600 bg-blue-50 border-blue-100', icon: Hourglass, filterColor: 'bg-blue-50 text-blue-700 border-blue-200' };
        case 'Booked': return { color: 'text-cyan-600 bg-cyan-50 border-cyan-100', icon: Send, filterColor: 'bg-cyan-50 text-cyan-700 border-cyan-200' };
        case 'Sent to Courier': 
        case 'Assigned to Delivery Man':
            return { color: 'text-teal-600 bg-teal-50 border-teal-100', icon: UserCheck, filterColor: 'bg-teal-50 text-teal-700 border-teal-200' };
        case 'Cancelled': return { color: 'text-rose-600 bg-rose-50 border-rose-100', icon: PackageX, filterColor: 'bg-rose-50 text-rose-700 border-rose-200' };
        case 'Returned': return { color: 'text-amber-600 bg-amber-50 border-amber-100', icon: RotateCcw, filterColor: 'bg-amber-50 text-amber-700 border-amber-200' };
        case 'Failed': return { color: 'text-slate-600 bg-slate-50 border-slate-100', icon: AlertCircle, filterColor: 'bg-slate-50 text-slate-700 border-slate-200' };
        case 'Unapproved': return { color: 'text-orange-600 bg-orange-50 border-orange-100', icon: ShieldQuestion, filterColor: 'bg-orange-50 text-orange-700 border-orange-200' };
        default: return { color: 'text-slate-600 bg-slate-50 border-slate-100', icon: List, filterColor: 'bg-slate-900 text-white border-slate-800' };
    }
};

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

    const [deleteConfirmOrder, setDeleteConfirmOrder] = useState<Order | null>(null);
    const [showFinalDeleteConfirm, setShowFinalDeleteConfirm] = useState(false);

    const isAdmin = user?.role === 'Admin' || user?.role === 'Staff';
    const isDropshipper = user?.role === 'dropshipper';

    useEffect(() => {
        const unsubs = [
            onSnapshot(collection(db, 'suppliers'), (snapshot) => {
                setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
            }),
            onSnapshot(collection(db, 'customers'), (snapshot) => {
                setCustomers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer)));
            })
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
        if (!smsConfig?.enabled) {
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

    const handleConfirmSendSms = async () => {
        setIsSendingSms(true);
        let successCount = 0;
        let failCount = 0;

        for (const item of smsPreviewItems) {
            try {
                await sendSms({ name: item.order.customerName, phone: item.order.customerContact, message: item.message });
                await updateDoc(doc(db, 'orders', item.order.id), { smsStatus: 'Sent' });
                successCount++;
            } catch (e) {
                await updateDoc(doc(db, 'orders', item.order.id), { smsStatus: 'Failed' });
                failCount++;
            }
        }

        toast({ title: "SMS Process Complete", description: `${successCount} sent, ${failCount} failed.` });
        setIsSendingSms(false);
        setIsSmsPreviewOpen(false);
        setSmsPreviewItems([]);
        if (selectedRows.length > 0) setSelectedRows([]);
    };

    const handleFinalDelete = async () => {
        if (!deleteConfirmOrder) return;
        await deleteDoc(doc(db, "orders", deleteConfirmOrder.id));
        toast({ variant: 'destructive', title: "Purged", description: `Order #${deleteConfirmOrder.invoiceId} removed from database.` });
        setDeleteConfirmOrder(null);
        setShowFinalDeleteConfirm(false);
    };

    const handleBulkPrint = () => {
        if (selectedRows.length === 0) return;
        
        const selectedOrders = orders.filter(o => selectedRows.includes(o.id));
        
        const allInvoicesHtml = selectedOrders.map(order => {
            const subtotal = order.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
            const totalDiscount = order.items.reduce((sum, item) => sum + (item.discount || 0), 0);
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
                                ${order.items.map((item, idx) => `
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

    const onBarcodeScanned = async (barcode: string) => {
        setIsScannerOpen(false);
        const product = inventory.find(item => item.barcode === barcode);
        if (product) {
            handleAddNew(); 
        }
    };

    const getStatusFilterClass = (status: DeliveryStatus | 'all') => {
        const info = getStatusInfo(status);
        const isActive = statusFilter === status;
        if (!isActive) return 'bg-white text-muted-foreground hover:bg-muted border border-border';
        return `${info.filterColor} font-black shadow-lg`;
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
            if (response.ok) {
                toast({ title: 'Success', description: `Parcels dispatched and marked as Booked.` });
                setSelectedRows([]);
            }
        } finally {
            setIsSendingToCourier(false);
            setIsCourierDialogOpen(false);
        }
    };

    const handleApplyBulkEdit = async () => {
        if (!bulkEditField || selectedRows.length === 0) return;
        setIsSaving(true);
        try {
            const batch = writeBatch(db);
            selectedRows.forEach(id => {
                const orderRef = doc(db, 'orders', id);
                const order = orders.find(o => o.id === id);
                
                if (bulkEditField === 'supplierName' && order) {
                    const updatedItems = (order.items || []).map(item => ({
                        ...item,
                        supplierName: bulkEditValue
                    }));
                    batch.update(orderRef, { 
                        supplierName: bulkEditValue,
                        items: updatedItems 
                    });
                } else {
                    batch.update(orderRef, { [bulkEditField]: bulkEditValue });
                }
            });
            await batch.commit();
            toast({ title: "Updated" });
            setSelectedRows([]);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    const renderBulkEditModal = () => (
        <AlertDialogContent className="rounded-[5px] border-none shadow-2xl p-8 bg-card/95 backdrop-blur-2xl">
            <AlertDialogHeader>
                <AlertDialogTitle className="text-2xl font-black uppercase tracking-tight">Bulk Record Edit</AlertDialogTitle>
                <AlertDialogDescription className="text-sm font-medium">Update multiple cycles simultaneously.</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-6 py-6">
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase opacity-40 ml-1">Attribute Selector</Label>
                    <Select onValueChange={setBulkEditField} value={bulkEditField}>
                        <SelectTrigger className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold"><SelectValue placeholder="Choose Field"/></SelectTrigger>
                        <SelectContent className="rounded-xl">
                            <SelectItem value="deliveryStatus">Delivery Status</SelectItem>
                            <SelectItem value="supplierName">Main Supplier</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase opacity-40 ml-1">New Value Buffer</Label>
                    {bulkEditField === 'deliveryStatus' ? (
                        <Select onValueChange={setBulkEditValue} value={bulkEditValue}>
                            <SelectTrigger className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold"><SelectValue placeholder="Select Status"/></SelectTrigger>
                            <SelectContent className="rounded-xl">
                                {['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned', 'Walk-in Customer'].map(s => (
                                    <SelectItem key={s} value={s}>{s}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    ) : bulkEditField === 'supplierName' ? (
                        <Select onValueChange={setBulkEditValue} value={bulkEditValue}>
                            <SelectTrigger className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold"><SelectValue placeholder="Select Supplier"/></SelectTrigger>
                            <SelectContent className="rounded-xl">
                                <SelectItem value="Store Stock">Store Stock</SelectItem>
                                {suppliers.map(s => (
                                    <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    ) : (
                        <Input className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold" value={bulkEditValue} onChange={e => setBulkEditValue(e.target.value)} />
                    )}
                </div>
            </div>
            <AlertDialogFooter className="flex flex-row gap-3">
                <AlertDialogCancel onClick={() => { setBulkEditField(''); setBulkEditValue(''); }} className="flex-1 h-12 rounded-xl font-black text-[10px] uppercase">Abort</AlertDialogCancel>
                <AlertDialogAction onClick={handleApplyBulkEdit} disabled={!bulkEditField || isSaving} className="flex-1 h-12 rounded-xl bg-primary text-white shadow-xl shadow-primary/20">Authorize Change</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    );

    const renderViewOrderDialog = () => {
        if (!viewOrderData) return null;
        const statusInfo = getStatusInfo(viewOrderData.deliveryStatus);
        
        // Custom calculation for dropshipper
        const isDropshipView = user?.role === 'dropshipper';
        const dropCostTotal = viewOrderData.items.reduce((sum, item) => sum + ((item.priceToReseller || 0) * item.quantity), 0);
        const myProfit = viewOrderData.sellPrice - dropCostTotal;
        const settlementSum = viewOrderData.sellPrice + (viewOrderData.deductDeliveryCost ? 0 : (viewOrderData.deliveryCost || 0)) - (viewOrderData.advancePayment || 0);

        const handleWhatsAppDirect = () => {
            const productList = viewOrderData.items.map(i => i.name).join(', ');
            const whatsappMsg = `হ্যালো স্যার/ম্যাম,\nআশা করি আপনি ভালো আছেন।\nআমাদের অফিসিয়াল ওয়েবসাইট www.artronyx.com–এর মাধ্যমে আপনি “${productList}” অর্ডার করেছেন।\nআপনার অর্ডার নম্বর (ইনভয়েস আইডি): ${viewOrderData.invoiceId}\nঅর্ডারটি দ্রুত প্রসেস করার জন্য অনুগ্রহ করে জানাবেন, আপনি কি অর্ডারটি কনফার্ম করতে আগ্রহী?\n\nধন্যবাদান্তে, টিম আর্ট্রোনিক্স।`;
            const encodedMsg = encodeURIComponent(whatsappMsg);
            const cleanPhone = viewOrderData.customerContact.replace(/\D/g, '');
            const whatsappUrl = `https://wa.me/${cleanPhone.startsWith('88') ? cleanPhone : '88' + cleanPhone}?text=${encodedMsg}`;
            window.open(whatsappUrl, '_blank');
        };

        return (
            <Dialog open={isViewOrderOpen} onOpenChange={setIsViewOrderOpen}>
                <DialogContent className="max-w-sm rounded-[5px] border-none shadow-2xl bg-card/95 backdrop-blur-2xl overflow-hidden p-0">
                    <div className={cn("p-4 text-foreground border-b-2", statusInfo.color)}>
                        <DialogHeader>
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-xl bg-white/20 backdrop-blur-md shadow-sm border border-white/30">
                                    <Package className="h-4 w-4" />
                                </div>
                                <div>
                                    <DialogTitle className="text-lg font-black uppercase tracking-tight">Order #{viewOrderData.invoiceId}</DialogTitle>
                                    <DialogDescription className="text-foreground/60 text-[8px] font-bold uppercase tracking-widest">{viewOrderData.deliveryStatus}</DialogDescription>
                                </div>
                            </div>
                        </DialogHeader>
                    </div>
                    <ScrollArea className="max-h-[60vh]">
                        <div className="p-4 space-y-5">
                            <div className="p-4 bg-muted/30 border border-border/50 rounded-[5px] space-y-1.5 shadow-inner">
                                <p className="font-black text-xs text-foreground uppercase">{viewOrderData.customerName}</p>
                                <p className="font-mono text-xs font-bold text-primary">{viewOrderData.customerContact}</p>
                                <Separator className="my-2 bg-border/50" />
                                <p className="text-muted-foreground leading-relaxed font-medium text-[11px]">{viewOrderData.customerAddress}</p>
                            </div>

                            {isDropshipView && (
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="p-3 bg-primary/5 rounded-xl border border-primary/20 text-center">
                                        <p className="text-[8px] font-black uppercase text-primary/60 mb-1">Your Profit</p>
                                        <span className="font-black text-xs text-primary">৳{myProfit.toLocaleString()}</span>
                                    </div>
                                    <div className="p-3 bg-muted/20 rounded-xl border border-border/30 text-center">
                                        <p className="text-[8px] font-black uppercase opacity-40 mb-1">Drop Price</p>
                                        <span className="font-black text-xs">৳{dropCostTotal.toLocaleString()}</span>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-3">
                                <div className="p-3 bg-muted/20 rounded-xl border border-border/30 text-center">
                                    <p className="text-[8px] font-black uppercase opacity-40 mb-1">Network</p>
                                    {viewOrderData.trackingUrl ? (
                                        <a href={viewOrderData.trackingUrl} target="_blank" rel="noopener noreferrer" className="font-black text-[10px] text-primary hover:underline flex items-center justify-center gap-1">
                                            <ExternalLink className="h-2.5 w-2.5" /> Track Now
                                        </a>
                                    ) : (
                                        <span className="font-black text-[10px] uppercase tracking-tighter">{viewOrderData.courier || 'Pending'}</span>
                                    )}
                                </div>
                                <div className="p-3 bg-emerald-500/5 rounded-xl border border-emerald-500/20 text-center"><p className="text-[8px] font-black uppercase text-emerald-600/60 mb-1">Intel</p><span className="text-[10px] font-black text-emerald-600">{viewOrderData.fraudCheck ? `${(viewOrderData.fraudCheck?.successRate ?? 0).toFixed(0)}%` : '-'}</span></div>
                            </div>
                            
                            <div className="space-y-2">
                                <p className="text-[8px] font-black uppercase opacity-40 tracking-widest px-1">Payload Intel</p>
                                <div className="space-y-1.5">
                                    {viewOrderData.items.map((i, idx) => (
                                        <div key={idx} className="flex justify-between items-center p-2.5 rounded-lg bg-muted/10 border border-border/30">
                                            <div className="flex flex-col">
                                                <span className="font-black tracking-tight text-[10px] uppercase truncate max-w-[180px]">{i.name}</span>
                                                <span className="text-[7px] font-black uppercase text-primary/60">{i.color || 'No Variation'}</span>
                                            </div>
                                            <span className="font-black text-[9px] text-primary bg-primary/5 px-1.5 py-0.5 rounded">x{i.quantity}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {viewOrderData.notes && (
                                <div className="space-y-1">
                                    <p className="text-[8px] font-black uppercase opacity-40 tracking-widest px-1">Member Notes</p>
                                    <div className="p-3 bg-yellow-50/50 border border-yellow-100 rounded-lg italic text-[10px] text-muted-foreground">
                                        "{viewOrderData.notes}"
                                    </div>
                                </div>
                            )}
                        </div>
                    </ScrollArea>
                    <div className="p-4 bg-muted/30 border-t border-border/50 space-y-3">
                        <div className="flex justify-between items-end">
                            <div><p className="text-[8px] font-black text-primary uppercase tracking-widest">Settlement Sum</p><p className="text-[7px] text-muted-foreground font-bold italic">Due on Delivery</p></div>
                            <span className="text-2xl font-black tracking-tighter text-foreground">৳{Math.round(settlementSum).toLocaleString()}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <Button variant="outline" onClick={() => {
                                const intel = `${viewOrderData.customerName}\n${viewOrderData.customerContact}\n${viewOrderData.customerAddress}`;
                                navigator.clipboard.writeText(intel);
                                toast({ title: 'Intel Copied' });
                            }} className="rounded-[5px] font-black uppercase text-[9px] h-11"><Copy className="mr-2 h-3.5 w-3.5" /> Copy Intel</Button>
                            <Button onClick={handleWhatsAppDirect} className="rounded-[5px] font-black uppercase text-[9px] h-11 bg-emerald-600 hover:bg-emerald-700 text-white border-none shadow-lg shadow-emerald-500/20"><MessageCircle className="mr-2 h-3.5 w-3.5" /> WhatsApp</Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        );
    };

    const renderEditDialog = () => {
        if (!editingRowId) return null;
        const currentReseller = resellers?.find(r => r.userId === currentRowData?.resellerId);
        
        const copyAdvanceNumber = () => {
            navigator.clipboard.writeText("01615923340");
            toast({ title: "Number Copied", description: "01615923340 copied to clipboard." });
        };

        return (
            <Dialog open={!!editingRowId} onOpenChange={(open) => !open && handleCancel()}>
                <DialogContent className="max-w-4xl max-h-[95vh] overflow-y-auto rounded-[5px] p-0 border-none shadow-2xl">
                    <div className="bg-primary p-6 text-white sticky top-0 z-20">
                        <DialogHeader>
                            <div className="flex items-center gap-3">
                                <div className="p-3 bg-white/20 rounded-2xl backdrop-blur-md shadow-sm border border-white/30">
                                    <Settings2 className="h-6 w-6 text-white" />
                                </div>
                                <div>
                                    <DialogTitle className="text-2xl font-black tracking-tighter uppercase">{currentRowData?.id && currentRowData.id !== 'new_order' ? 'Refine Record' : 'Initialize Order'}</DialogTitle>
                                    <DialogDescription className="text-white/70 text-xs font-bold uppercase tracking-widest">
                                        ID: {currentRowData?.invoiceId} {currentReseller && `| Store: ${currentReseller.storeName}`}
                                    </DialogDescription>
                                </div>
                            </div>
                        </DialogHeader>
                    </div>

                    <div className="p-8 space-y-10">
                        {isDropshipper && (
                            <div className="p-5 bg-blue-50 border-2 border-blue-100 rounded-[5px] flex items-start gap-4">
                                <div className="p-2 bg-blue-500 rounded-lg text-white shadow-lg"><AlertCircle className="h-5 w-5" /></div>
                                <div className="flex-1">
                                    <h4 className="text-sm font-black text-blue-900 uppercase mb-1">Advance Payment Notice</h4>
                                    <p className="text-xs font-medium text-blue-700 leading-relaxed">অর্ডার কনফার্ম করতে এবং দ্রুত শিপমেন্ট নিশ্চিত করতে অনুগ্রহ করে ৳২০০ অগ্রিম প্রদান করুন।</p>
                                    <div className="mt-3 flex items-center gap-3">
                                        <div className="px-3 py-1.5 bg-white border border-blue-200 rounded-md font-mono text-sm font-black text-blue-600 shadow-sm">01615923340</div>
                                        <Button size="sm" variant="outline" onClick={copyAdvanceNumber} className="h-8 text-[10px] font-black uppercase bg-white border-blue-200 text-blue-600 hover:bg-blue-600 hover:text-white transition-all"><ClipboardCopy className="mr-1.5 h-3.5 w-3.5"/> Copy Number</Button>
                                    </div>
                                </div>
                            </div>
                        )}

                        <section className="space-y-4">
                            <div className="flex items-center gap-2">
                                <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black tracking-widest">Section 01</Badge>
                                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Recipient Identity</h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Recipient Name*</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold" /></div>
                                <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Contact Dial*</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono font-bold" /></div>
                                <div className="md:col-span-2 space-y-2 relative">
                                    <Label className="text-[10px] uppercase font-black opacity-60">Delivery Terminal*</Label>
                                    <Textarea value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} className="rounded-[5px] min-h-[80px] bg-muted/30 border-none shadow-inner p-4 font-bold" />
                                </div>
                            </div>
                        </section>

                        <Separator className="opacity-50" />

                        <section className="space-y-6">
                            <div className="flex items-center gap-2">
                                <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black tracking-widest">Section 02</Badge>
                                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Payload Selection</h3>
                            </div>
                            <div className="space-y-4">
                                {currentRowData?.items?.map((item, idx) => (
                                    <div key={item.id} className="p-5 rounded-[5px] border-2 border-border/50 bg-muted/10 space-y-4">
                                        <div className="space-y-1.5">
                                            <div className="flex items-center justify-between mb-1">
                                                <Label className="text-[9px] uppercase font-black opacity-40">Line {idx+1}: Product Identification</Label>
                                                {!isDropshipper && (
                                                    <div className="flex items-center space-x-2">
                                                        <Checkbox id={`custom-product-${item.id}`} checked={!!customProductFlags[item.id]} onCheckedChange={(checked) => setCustomProductFlags(prev => ({ ...prev, [item.id]: !!checked}))}/>
                                                        <label htmlFor={`custom-product-${item.id}`} className="text-[9px] font-black uppercase tracking-widest text-primary cursor-pointer">New Item</label>
                                                    </div>
                                                )}
                                            </div>
                                            {(customProductFlags[item.id] || !inventory.length) ? (
                                                <Input placeholder="Full Product Title*" className="h-10 rounded-[5px] bg-white font-bold" value={item.name} onChange={e => handleItemChange(item.id, 'name', e.target.value)} />
                                            ) : (
                                                <ProductSearchCombobox inventory={inventory} onSelect={(p) => handleProductSelect(item.id, p)} value={item.name || ''} isDropshipOnly={isDropshipper} />
                                            )}
                                        </div>

                                        <div className="grid grid-cols-3 gap-4">
                                            <div className="space-y-1.5">
                                                <Label className="text-[9px] uppercase font-black opacity-40">Quantity</Label>
                                                <Input type="number" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-10 rounded-[5px] bg-white font-black text-center" />
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label className="text-[9px] uppercase font-black opacity-40 text-primary">Selling Price</Label>
                                                <Input type="number" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-10 rounded-[5px] bg-white border-primary/30 font-black text-primary text-center" />
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label className="text-[9px] uppercase font-black opacity-40">{isDropshipper ? 'Drop Price' : 'Buy Price'}</Label>
                                                <div className="h-10 rounded-[5px] bg-muted/50 border border-border flex items-center justify-center font-black text-xs text-muted-foreground">
                                                    ৳{(isDropshipper ? (item.priceToReseller || 0) : (item.purchasePrice || 0)).toLocaleString()}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-12 gap-4 items-end">
                                            <div className="col-span-10 grid grid-cols-2 gap-4">
                                                <div className="space-y-1.5">
                                                    <Label className="text-[9px] uppercase font-black opacity-40 flex items-center gap-1.5"><Palette className="h-3 w-3" /> Variation</Label>
                                                    <Input placeholder="Color/Size" value={item.color || ''} onChange={e => handleItemChange(item.id, 'color', e.target.value)} className="h-10 rounded-[5px] bg-white font-bold text-xs" />
                                                </div>
                                                {!isDropshipper && (
                                                    <div className="space-y-1.5">
                                                        <Label className="text-[9px] uppercase font-black opacity-40">Source Supplier</Label>
                                                        <Select value={item.supplierName} onValueChange={v => handleItemChange(item.id, 'supplierName', v)}>
                                                            <SelectTrigger className="h-10 rounded-[5px] bg-white"><SelectValue placeholder="Choose"/></SelectTrigger>
                                                            <SelectContent className="rounded-xl">
                                                                <SelectItem value="Store Stock">Store Stock</SelectItem>
                                                                {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="col-span-2 flex justify-end gap-1.5 pb-0.5">
                                                <Button variant="ghost" size="icon" onClick={handleAddItem} className="h-9 w-9 text-primary border border-primary/20 rounded-[5px]"><PlusCircle className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} disabled={(currentRowData?.items?.length || 0) <= 1} className="h-9 w-9 text-destructive border border-destructive/20 rounded-[5px]"><Trash2 className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>

                        <Separator className="opacity-50" />

                        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            <div className="space-y-6">
                                <div className="flex items-center gap-2">
                                    <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black tracking-widest">Section 03</Badge>
                                    <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Cycle Parameters</h3>
                                </div>
                                <div className="space-y-6">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label className="text-[10px] uppercase font-black opacity-60">Logistics Destination</Label>
                                            <Select value={String(currentRowData?.deliveryCost)} onValueChange={v => handleChange('deliveryCost', Number(v))}>
                                                <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black text-xs">
                                                    <SelectValue placeholder="Location" />
                                                </SelectTrigger>
                                                <SelectContent className="rounded-xl">
                                                    <SelectItem value="130">Outside Chittagong (৳130)</SelectItem>
                                                    <SelectItem value="70">Inside Chittagong (৳70)</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Advance Credit</Label><Input type="number" value={currentRowData?.advancePayment || 0} onChange={e => handleChange('advancePayment', Number(e.target.value))} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black text-emerald-600" /></div>
                                    </div>
                                    
                                    {!isDropshipper && (
                                        <div className="grid grid-cols-1 gap-4">
                                            <div className="flex items-center space-x-3 p-4 rounded-[5px] bg-muted/20 border border-border/50">
                                                <Checkbox id="cod-charge" checked={currentRowData?.applyCodCharge} onCheckedChange={c => handleChange('applyCodCharge', !!c)} />
                                                <label htmlFor="cod-charge" className="text-[10px] font-black uppercase tracking-widest opacity-60">1% COD Charge</label>
                                            </div>
                                            <div className="flex items-center space-x-3 p-4 rounded-[5px] bg-rose-500/5 border border-rose-500/20">
                                                <Checkbox id="deduct-delivery" checked={currentRowData?.deductDeliveryCost} onCheckedChange={c => handleChange('deductDeliveryCost', !!c)} />
                                                <label htmlFor="deduct-delivery" className="text-[10px] font-black uppercase tracking-widest text-rose-600">Deduct Delivery from Profit</label>
                                            </div>
                                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Cycle Lifecycle</Label>
                                                <Select value={currentRowData?.deliveryStatus} onValueChange={v => handleChange('deliveryStatus', v)}>
                                                    <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black uppercase text-[10px]"><SelectValue /></SelectTrigger>
                                                    <SelectContent className="rounded-xl">
                                                        {['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned', 'Walk-in Customer'].map(s => (
                                                            <SelectItem key={s} value={s}>{s}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="p-8 rounded-[5px] bg-slate-900 text-white shadow-2xl relative overflow-hidden flex flex-col justify-between min-h-[240px]">
                                <div className="absolute -right-4 -top-4 h-32 w-32 rounded-full bg-primary/20 blur-3xl"></div>
                                <div className="z-10 w-full space-y-4">
                                    <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 mb-6">Settlement Summary</p>
                                    <div className="space-y-4">
                                        <div className="flex justify-between items-center text-xs opacity-60"><span>Market Sum:</span> <span className="font-bold">৳{currentRowData?.sellPrice?.toLocaleString()}</span></div>
                                        <div className="flex justify-between items-center text-xs opacity-60"><span>Logistics Hub:</span> <span className="font-bold">৳{currentRowData?.deliveryCost?.toLocaleString()}</span></div>
                                        <div className="flex justify-between items-center text-xs text-primary"><span>Advance Buffer:</span> <span className="font-bold">- ৳{currentRowData?.advancePayment?.toLocaleString()}</span></div>
                                        <Separator className="bg-white/10" />
                                        <div className="flex justify-between items-end pt-4">
                                            <div><p className="text-[10px] font-black text-primary uppercase tracking-widest">Final COD Sum</p><p className="text-[8px] text-white/30 italic">Payable on delivery</p></div>
                                            <span className="text-4xl font-black tracking-tighter text-foreground">৳{(Number(currentRowData?.sellPrice || 0) + (currentRowData?.deductDeliveryCost ? 0 : Number(currentRowData?.deliveryCost || 0)) - Number(currentRowData?.advancePayment || 0)).toLocaleString()}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section className="space-y-4">
                            <div className="flex items-center gap-2">
                                <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black tracking-widest">Memo</Badge>
                                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Communication & Internal Notes</h3>
                            </div>
                            <Textarea value={currentRowData?.notes || ''} onChange={e => handleChange('notes', e.target.value)} className="rounded-[5px] min-h-[100px] bg-muted/30 border-none shadow-inner p-6 font-medium text-sm" placeholder="Add customization details or courier instructions..." />
                        </section>
                    </div>

                    <DialogFooter className="p-6 bg-muted/30 border-t sticky bottom-0 z-20 backdrop-blur-md flex flex-row gap-3">
                        <Button variant="outline" onClick={handleCancel} className="flex-1 rounded-[5px] uppercase text-[10px] font-black tracking-widest h-14">Abort Cycle</Button>
                        <Button onClick={handleSave} disabled={isSaving} className="flex-1 rounded-[5px] h-14 shadow-2xl shadow-primary/30 font-black uppercase tracking-widest text-[10px] bg-primary text-white">
                            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Commit Record
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    const adminHeaders = [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Recipient', icon: User },
        { key: 'items', label: 'Payload', icon: Package },
        { key: 'courierInfo', label: 'Trace ID', icon: Truck },
        { key: 'purchasePrice', label: 'Buy', icon: TrendingDown },
        { key: 'sellPrice', label: 'Sell', icon: TrendingUp },
        { key: 'deliveryCost', label: 'DC', icon: Truck },
        { key: 'profit', label: 'Gain', icon: DollarSign },
        { key: 'profitRatio', label: '%', icon: BadgePercent },
        { key: 'fraudCheck', label: 'Intel', icon: ShieldAlert },
        { key: 'smsStatus', label: '', icon: MessageSquare },
    ];

    const currentHeaders = isDropshipper ? [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Recipient', icon: User },
        { key: 'items', label: 'Payload', icon: Package },
        { key: 'priceToReseller', label: 'Drop Cost', icon: DollarSign },
        { key: 'sellPrice', label: 'Sell', icon: TrendingUp },
        { key: 'deliveryCost', label: 'DC', icon: Truck },
        { key: 'deliveryStatus', label: 'Status', icon: Activity },
        { key: 'courierInfo', label: 'Network', icon: Truck },
    ] : adminHeaders;

    const renderCell = (order: Order, field: string) => {
        if (field === 'invoiceId') {
            const info = getStatusInfo(order.deliveryStatus);
            return <Badge className={cn("rounded-[5px] font-semibold text-[10px] border-none shadow-sm h-6 min-w-[60px] justify-center", info.color)}>#{order.invoiceId}</Badge>;
        }
        if (field === 'customerName') {
            return <div className="text-[11px] truncate max-w-[100px] font-medium tracking-tight" title={order.customerName}>{order.customerName}</div>;
        }
        if (field === 'items') {
            const hasMore = order.items.length > 1;
            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className="text-[11px] truncate max-w-[120px] cursor-pointer hover:text-primary flex items-center font-medium tracking-tight">
                            <span>{order.items[0]?.name}</span>
                            {hasMore && <Badge variant="secondary" className="ml-1 h-3.5 px-1 text-[7px] font-semibold bg-primary/10 text-primary border-none">+{order.items.length - 1}</Badge>}
                        </div>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-5 rounded-[5px] shadow-2xl border-none bg-card/95 backdrop-blur-2xl z-[150]">
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-primary/60 mb-4">Payload Intel</p>
                        <ul className="space-y-4">
                            {order.items.map((item, idx) => (
                                <li key={idx} className="text-xs flex justify-between border-b border-border/30 pb-3 last:border-0 last:pb-0">
                                    <div className="flex flex-col">
                                        <span className="font-semibold tracking-tight uppercase">{item.name}</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[8px] uppercase opacity-40 font-medium tracking-widest">{item.color || 'No variation'}</span>
                                            {item.supplierName && <span className="text-[8px] uppercase text-primary/60 font-medium tracking-widest">| {item.supplierName}</span>}
                                        </div>
                                    </div>
                                    <span className="text-primary font-semibold bg-primary/5 h-6 w-6 flex items-center justify-center rounded-lg">x{item.quantity}</span>
                                </li>
                            ))}
                        </ul>
                    </PopoverContent>
                </Popover>
            );
        }
        if (field === 'deliveryStatus') {
            const info = getStatusInfo(order.deliveryStatus);
            return <Badge className={cn("rounded-[5px] border-none text-[8px] font-semibold uppercase tracking-widest px-2 py-0.5", info.color)}>{order.deliveryStatus}</Badge>;
        }
        if (field === 'courierInfo') {
            const tracking = order.trackingId || order.trackingCode;
            if (tracking) return <span className="font-medium uppercase tracking-tighter text-[9px] text-primary hover:underline cursor-pointer flex items-center gap-1" onClick={() => order.trackingUrl && window.open(order.trackingUrl, '_blank')}><Link2 className="h-3 w-3" />{tracking}</span>;
            if (isAdmin) return <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); setSelectedRows([order.id]); setIsCourierDialogOpen(true); }} className="h-6 px-3 rounded-[5px] bg-primary/10 border-primary/20 text-primary font-semibold text-[8px] uppercase hover:bg-primary hover:text-white transition-all"><Send className="mr-1 h-2.5 w-2.5" /> Dispatch</Button>;
            return <span className="text-[8px] font-medium opacity-20 tracking-[0.2em] uppercase">Unbooked</span>;
        }
        if (field === 'fraudCheck') {
            if (checkingFraudId === order.id) return <Loader2 className="h-3 w-3 animate-spin opacity-40" />;
            if (!order.fraudCheck) return <span className="opacity-10">-</span>;
            const indicator = order.fraudCheck.indicator || 'neutral';
            const indicatorConfig: any = {
                green: { bg: 'bg-emerald-500', text: 'text-emerald-600', badge: 'bg-emerald-500/20' },
                yellow: { bg: 'bg-amber-500', text: 'text-amber-600', badge: 'bg-amber-500/20' },
                red: { bg: 'bg-rose-500', text: 'text-rose-600', badge: 'bg-rose-500/20' },
                neutral: { bg: 'bg-slate-500', text: 'text-slate-600', badge: 'bg-slate-500/20' }
            };
            const config = indicatorConfig[indicator];
            return (
                <Popover>
                    <PopoverTrigger asChild><div className={cn("px-1.5 py-0.5 rounded-full text-[9px] font-semibold text-white text-center shadow-md cursor-pointer transition-all duration-500 backdrop-blur-md border border-white/20", config.bg)}>{(order.fraudCheck?.successRate ?? 0).toFixed(0)}%</div></PopoverTrigger>
                    <PopoverContent side="top" className="bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-3 z-[150] rounded-[5px] w-56 animate-in fade-in zoom-in-95">
                        <div className="space-y-3">
                            <div className="flex items-center justify-between border-b border-border/30 pb-2"><div className="flex items-center gap-1.5"><ShieldAlert className={cn("h-3.5 w-3.5", config.text)} /><p className="font-black uppercase tracking-widest opacity-40 text-[8px]">Intelligence</p></div><Badge className={cn("text-[8px] font-black uppercase rounded-[3px] border-none h-4 px-1.5", config.badge, config.text)}>{indicator}</Badge></div>
                            <div className="space-y-1.5">
                                <div className="flex justify-between items-center p-2 rounded-[4px] bg-muted/20 border border-border/30"><span className="text-[9px] font-bold uppercase opacity-40">Lifetime</span> <span className="font-semibold text-xs">{order.fraudCheck.totalParcelCount}</span></div>
                                <div className="flex justify-between items-center p-2 rounded-[4px] bg-emerald-500/5 border border-emerald-500/10"><span className="text-[9px] font-bold uppercase text-emerald-600/60">Success</span> <span className="font-semibold text-xs text-emerald-600">{order.fraudCheck.successfulParcelCount}</span></div>
                                <div className="flex justify-between items-center p-2 rounded-[4px] bg-rose-500/5 border border-rose-500/10"><span className="text-[9px] font-bold uppercase text-rose-600/60">Returns</span> <span className="font-semibold text-xs text-rose-600">{(order.fraudCheck.totalParcelCount || 0) - (order.fraudCheck.successfulParcelCount || 0)}</span></div>
                            </div>
                            <p className="text-[8px] font-black text-center uppercase tracking-widest opacity-20">Sync: {order.fraudCheck.lastCheckedAt ? format(new Date(order.fraudCheck.lastCheckedAt), 'dd MMM yy') : '-'}</p>
                        </div>
                    </PopoverContent>
                </Popover>
            );
        }
        if (field === 'smsStatus') {
            const status = order.smsStatus || 'Pending';
            return <div className="flex justify-center"><div className={cn("h-2.5 w-2.5 rounded-full border border-background shadow-lg", status === 'Sent' ? 'bg-emerald-500' : status === 'Failed' ? 'bg-rose-500' : 'bg-slate-300')} /></div>;
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'profit', 'priceToReseller'].includes(field)) {
            const val = field === 'priceToReseller' ? order.items.reduce((sum, item) => sum + ((Number(item.priceToReseller) || 0) * item.quantity), 0) : (order as any)[field];
            return <span className="font-semibold tracking-tighter text-[13px]">৳{Number(val || 0).toLocaleString()}</span>;
        }
        if (field === 'profitRatio') return <span className="font-medium text-muted-foreground text-[9px] tracking-widest">{(Number(order.profitRatio) || 0).toFixed(1)}%</span>;
        if (field === 'date') return <span className="text-muted-foreground font-medium text-[9px] uppercase tracking-widest">{format(new Date(order.date), 'dd MMM')}</span>;
        return <span className="text-[11px] font-medium uppercase tracking-tight">{String((order as any)[field] || '')}</span>;
    };

    const handleSendToCourierAction = () => {
        if (selectedRows.length === 0) return;
        setIsCourierDialogOpen(true);
    };

    const renderBulkEditModalContent = () => (
        <AlertDialogContent className="rounded-[5px] border-none shadow-2xl p-8 bg-card/95 backdrop-blur-2xl">
            <AlertDialogHeader>
                <AlertDialogTitle className="text-2xl font-black uppercase tracking-tight">Bulk Record Edit</AlertDialogTitle>
                <AlertDialogDescription className="text-sm font-medium">Update multiple cycles simultaneously.</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-6 py-6">
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase opacity-40 ml-1">Attribute Selector</Label>
                    <Select onValueChange={setBulkEditField} value={bulkEditField}>
                        <SelectTrigger className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold"><SelectValue placeholder="Choose Field"/></SelectTrigger>
                        <SelectContent className="rounded-xl">
                            <SelectItem value="deliveryStatus">Delivery Status</SelectItem>
                            <SelectItem value="supplierName">Main Supplier</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase opacity-40 ml-1">New Value Buffer</Label>
                    {bulkEditField === 'deliveryStatus' ? (
                        <Select onValueChange={setBulkEditValue} value={bulkEditValue}>
                            <SelectTrigger className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold"><SelectValue placeholder="Select Status"/></SelectTrigger>
                            <SelectContent className="rounded-xl">
                                {['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned', 'Walk-in Customer'].map(s => (
                                    <SelectItem key={s} value={s}>{s}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    ) : bulkEditField === 'supplierName' ? (
                        <Select onValueChange={setBulkEditValue} value={bulkEditValue}>
                            <SelectTrigger className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold"><SelectValue placeholder="Select Supplier"/></SelectTrigger>
                            <SelectContent className="rounded-xl">
                                <SelectItem value="Store Stock">Store Stock</SelectItem>
                                {suppliers.map(s => (
                                    <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    ) : (
                        <Input className="h-12 rounded-xl bg-muted/30 border-none shadow-inner font-bold" value={bulkEditValue} onChange={e => setBulkEditValue(e.target.value)} />
                    )}
                </div>
            </div>
            <AlertDialogFooter className="flex flex-row gap-3">
                <AlertDialogCancel onClick={() => { setBulkEditField(''); setBulkEditValue(''); }} className="flex-1 h-12 rounded-xl font-black text-[10px] uppercase">Abort</AlertDialogCancel>
                <AlertDialogAction onClick={handleApplyBulkEdit} disabled={!bulkEditField || isSaving} className="flex-1 h-12 rounded-xl bg-primary text-white shadow-xl shadow-primary/20">Authorize Change</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    );

    const renderSmsPreviewDialog = () => (
        <Dialog open={isSmsPreviewOpen} onOpenChange={(open) => !open && setIsSmsPreviewOpen(false)}>
            <DialogContent className="max-w-md rounded-[5px] border-none shadow-2xl bg-card/95 backdrop-blur-2xl p-0 overflow-hidden">
                <div className="bg-amber-500 p-4 text-white">
                    <DialogHeader>
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-xl bg-white/20 backdrop-blur-md border border-white/30"><MessageSquare className="h-5 w-5" /></div>
                            <div>
                                <DialogTitle className="text-lg font-black uppercase tracking-tight">SMS Sync Preview</DialogTitle>
                                <DialogDescription className="text-white/70 text-[8px] font-bold uppercase tracking-widest">Verifying Dispatch Message</DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                </div>
                <div className="p-6 space-y-6">
                    <div className="space-y-4">
                        <div className="flex items-center gap-2">
                            <Badge className="bg-amber-500/10 text-amber-600 border-none text-[9px] font-black">Target: {smsPreviewItems.length} Recipients</Badge>
                        </div>
                        {smsPreviewItems.length > 0 && (
                            <div className="p-4 bg-muted/30 border border-border/50 rounded-[5px] space-y-3">
                                <p className="text-[10px] font-black uppercase opacity-40 tracking-widest">Message Content</p>
                                <p className="text-xs leading-relaxed font-medium whitespace-pre-wrap">{smsPreviewItems[0].message}</p>
                                {smsPreviewItems.length > 1 && <p className="text-[9px] text-muted-foreground italic text-center pt-2 border-t border-border/30">+ {smsPreviewItems.length - 1} more customized messages</p>}
                            </div>
                        )}
                    </div>
                    <div className="flex items-center gap-2 p-3 bg-blue-50 border border-blue-100 rounded-lg">
                        <AlertCircle className="h-4 w-4 text-blue-500" />
                        <p className="text-[10px] font-medium text-blue-700 leading-tight">Messages are customized per order using dynamic placeholders.</p>
                    </div>
                </div>
                <DialogFooter className="p-4 bg-muted/30 border-t flex flex-row gap-3">
                    <Button variant="outline" onClick={() => setIsSmsPreviewOpen(false)} disabled={isSendingSms} className="flex-1 h-12 rounded-[5px] font-black text-[10px] uppercase">Cancel</Button>
                    <Button onClick={handleConfirmSendSms} disabled={isSendingSms} className="flex-1 h-12 rounded-[5px] font-black text-[10px] uppercase bg-primary text-white shadow-xl shadow-primary/20">
                        {isSendingSms ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-3.5 w-3.5" />} Confirm Sync
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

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
                            <PopoverContent className="w-auto p-0 rounded-[2rem] overflow-hidden border-none shadow-2xl" align="end"><AppCalendar initialFocus mode="range" defaultMonth={dateRangeFilter?.from} selected={dateRangeFilter as any} onSelect={(range: any) => setDateRangeFilter(range)} numberOfMonths={2} /></PopoverContent>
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
                            <div className="flex items-center gap-2 px-3 py-1 bg-primary text-white rounded-[2px] shadow-sm"><span className="text-[10px] font-black uppercase tracking-widest">{selectedRows.length} CYCLES</span></div>
                            <Button onClick={handleBulkPrint} variant="ghost" size="sm" className="h-8 hover:bg-muted rounded-[5px] font-black text-[9px] uppercase gap-2"><Printer className="h-3 w-3 text-primary" /> Print</Button>
                            <Button onClick={prepareBulkSmsPreview} variant="ghost" size="sm" className="h-8 hover:bg-muted rounded-[5px] font-black text-[9px] uppercase gap-2"><MessageSquare className="h-3 w-3 text-primary" /> SMS</Button>
                            <Button onClick={handleBulkFraudCheck} variant="ghost" size="sm" className="h-8 hover:bg-muted rounded-[5px] font-black text-[9px] uppercase gap-2"><ShieldAlert className="h-3 w-3 text-primary" /> Intel</Button>
                            <Button onClick={handleSendToCourierAction} variant="ghost" size="sm" className="h-8 hover:bg-muted rounded-[5px] font-black text-[9px] uppercase gap-2"><Send className="h-3 w-3 text-primary" /> Dispatch</Button>
                            <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="sm" className="h-8 hover:bg-muted rounded-[5px] font-black text-[9px] uppercase gap-2"><Edit className="h-3 w-3 text-primary" /> Refine</Button></AlertDialogTrigger>{renderBulkEditModalContent()}</AlertDialog>
                            <Button variant="ghost" size="sm" onClick={() => setSelectedRows([])} className="h-8 ml-auto text-muted-foreground hover:text-foreground uppercase text-[9px] font-black tracking-widest">Clear</Button>
                        </div>
                    )}

                    <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                        <CardContent className="p-0">
                            <div className="overflow-x-auto">
                                <Table className="w-full">
                                    <TableHeader>
                                        <TableRow className="bg-slate-900 hover:bg-slate-900 border-none">
                                            <TableHead className="w-[50px] pl-8 py-2"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} className="border-white/30 data-[state=checked]:bg-primary" /></TableHead>
                                            {currentHeaders.map(h => (<TableHead key={h.key} className="whitespace-nowrap text-[9px] font-black uppercase tracking-[0.2em] py-2 text-white/60"><div className="flex items-center gap-2">{h.icon && <h.icon className="h-3 w-3 text-primary" />}{h.label}</div></TableHead>))}
                                            <TableHead className="text-right pr-8 py-2 text-[9px] font-black uppercase tracking-widest text-white/60">Control</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredOrders.map(order => (
                                            <TableRow key={order.id} className="group border-b border-border/20 hover:bg-muted/40">
                                                <TableCell className="pl-8 py-1"><Checkbox checked={selectedRows.includes(order.id)} onCheckedChange={(c) => handleRowSelect(order.id, !!c)} className="border-primary/20 data-[state=checked]:bg-primary" /></TableCell>
                                                {currentHeaders.map(h => (<TableCell key={h.key} className="py-1 text-sm whitespace-nowrap font-medium">{renderCell(order, h.key)}</TableCell>))}
                                                <TableCell className="text-right pr-8 py-1">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7 rounded-md group-hover:bg-background shadow-sm border border-transparent group-hover:border-border/50"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                        <DropdownMenuPortal>
                                                            <DropdownMenuContent align="end" className="w-[240px] rounded-xl bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2 z-[100] animate-in fade-in zoom-in-95">
                                                                <DropdownMenuLabel className="text-[9px] font-black uppercase opacity-30 px-3 py-2">Cycle Control</DropdownMenuLabel>
                                                                
                                                                <DropdownMenuItem onSelect={() => setTimeout(() => { setViewOrderData(order); setIsViewOrderOpen(true); }, 150)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-blue-600"><View className="mr-3 h-4 w-4 opacity-50" /> See Order</DropdownMenuItem>
                                                                
                                                                <DropdownMenuItem onSelect={() => setTimeout(() => handleEdit(order), 150)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Edit className="mr-3 h-4 w-4 opacity-50" /> Edit</DropdownMenuItem>
                                                                
                                                                <DropdownMenuItem onSelect={() => setTimeout(() => setInvoiceOrder(order), 150)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-purple-600"><FileText className="mr-3 h-4 w-4 opacity-50" /> Invoice</DropdownMenuItem>

                                                                {isAdmin && (
                                                                    <>
                                                                        <DropdownMenuSeparator className="bg-border/30 my-2" />
                                                                        <DropdownMenuItem onSelect={() => setTimeout(() => { setSelectedRows([order.id]); setIsCourierDialogOpen(true); }, 150)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-cyan-600">
                                                                            <Truck className="mr-3 h-4 w-4 opacity-50" /> Dispatch / Book Now
                                                                        </DropdownMenuItem>
                                                                        <DropdownMenuItem onSelect={() => setTimeout(() => handleCheckFraud(order), 150)} disabled={checkingFraudId === order.id} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-emerald-600">{checkingFraudId === order.id ? <Loader2 className="mr-3 h-4 w-4 animate-spin" /> : <ShieldAlert className="mr-3 h-4 w-4 opacity-50" />}Verify Intel</DropdownMenuItem>
                                                                        <DropdownMenuItem onSelect={() => setTimeout(() => prepareSmsPreview(order), 150)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-amber-600"><MessageSquare className="mr-3 h-4 w-4 opacity-50" /> Send Status SMS</DropdownMenuItem>
                                                                        <DropdownMenuSeparator className="bg-border/30 my-2" />
                                                                        <DropdownMenuItem onSelect={() => setTimeout(() => setDeleteConfirmOrder(order), 150)} className="rounded-lg h-10 font-black text-[10px] uppercase text-destructive cursor-pointer"><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Purge Cycle</DropdownMenuItem>
                                                                    </>
                                                                )}
                                                            </DropdownMenuContent>
                                                        </DropdownMenuPortal>
                                                    </DropdownMenu>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>

            {renderEditDialog()}
            {renderViewOrderDialog()}
            {renderSmsPreviewDialog()}
            {invoiceOrder && <InvoiceDialog isOpen={!!invoiceOrder} onOpenChange={() => setInvoiceOrder(null)} order={invoiceOrder} resellers={resellers} />}
            {isScannerOpen && <BarcodeScannerDialog isOpen={isScannerOpen} onOpenChange={setIsScannerOpen} onScan={onBarcodeScanned} />}
            
            <AlertDialog open={isCourierDialogOpen} onOpenChange={setIsCourierDialogOpen}>
                <AlertDialogContent className="rounded-[5px] border-none shadow-2xl p-8 bg-card/95 backdrop-blur-2xl">
                    <AlertDialogHeader>
                        <div className="h-16 w-16 rounded-3xl bg-primary/10 flex items-center justify-center mb-4"><Truck className="h-8 w-8 text-primary" /></div>
                        <AlertDialogTitle className="text-2xl font-black uppercase">Logistics Entry</AlertDialogTitle>
                        <AlertDialogDescription className="text-sm font-medium">Authorizing secure dispatch for <b>{selectedRows.length}</b> parcel(s). Status will be set to <b>Booked</b>.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="pt-6 flex flex-row gap-3">
                        <Button variant="outline" onClick={() => { setIsCourierDialogOpen(false); setSelectedRows([]); }} disabled={isSendingToCourier} className="flex-1 h-14 rounded-xl font-black text-[10px] uppercase">Abort</Button>
                        <Button onClick={handleSendToCourier} disabled={isSendingToCourier} className="flex-1 h-14 rounded-xl shadow-2xl font-black text-[10px] bg-primary text-white">{isSendingToCourier ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />} Authorize</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={!!deleteConfirmOrder && !showFinalDeleteConfirm} onOpenChange={(open) => !open && setDeleteConfirmOrder(null)}>
                <AlertDialogContent className="rounded-[5px] border-none shadow-2xl p-8 bg-card/95 backdrop-blur-2xl">
                    <AlertDialogHeader>
                        <div className="h-16 w-16 rounded-3xl bg-destructive/10 flex items-center justify-center mb-4"><AlertTriangle className="h-8 w-8 text-destructive" /></div>
                        <AlertDialogTitle className="text-2xl font-black uppercase text-destructive">Purge Warning</AlertDialogTitle>
                        <AlertDialogDescription className="text-sm font-medium">
                            Are you certain you wish to initiate the purge sequence for Order <b>#{deleteConfirmOrder?.invoiceId}</b>? 
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="pt-6 flex flex-row gap-3">
                        <AlertDialogCancel className="flex-1 h-12 rounded-xl font-black text-[10px] uppercase">Abort</AlertDialogCancel>
                        <Button onClick={() => setShowFinalDeleteConfirm(true)} className="flex-1 h-12 rounded-xl font-black text-[10px] uppercase bg-destructive text-white">Continue Purge</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={showFinalDeleteConfirm} onOpenChange={(open) => !open && setShowFinalDeleteConfirm(false)}>
                <AlertDialogContent className="rounded-[5px] border-none shadow-2xl p-8 bg-card/95 backdrop-blur-2xl border-2 border-destructive/50">
                    <AlertDialogHeader>
                        <div className="h-16 w-16 rounded-3xl bg-destructive flex items-center justify-center mb-4"><XCircle className="h-8 w-8 text-white" /></div>
                        <AlertDialogTitle className="text-2xl font-black uppercase text-destructive">Final Authorization</AlertDialogTitle>
                        <AlertDialogDescription className="text-sm font-black text-destructive/80 leading-relaxed">
                            CRITICAL: THIS ACTION IS IRREVERSIBLE.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="pt-6 flex flex-row gap-3">
                        <AlertDialogCancel onClick={() => { setDeleteConfirmOrder(null); setShowFinalDeleteConfirm(false); }} className="flex-1 h-12 rounded-xl font-black text-[10px] uppercase">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleFinalDelete} className="flex-1 h-12 rounded-xl font-black text-[10px] uppercase bg-destructive text-white shadow-2xl shadow-destructive/40">Authorize Purge</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </TooltipProvider>
    );
}
