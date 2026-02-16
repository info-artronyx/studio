
'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Edit, Search, Barcode, Truck, Printer, Calendar, Package, Hash, TrendingUp, TrendingDown, Activity, DollarSign, BadgePercent, User, Phone, Filter, List, PackageCheck, Hourglass, PackageX, RotateCcw, X, ShieldQuestion, UserCheck, Send, MessageSquare, AlertCircle, Loader2, View, CalendarIcon, ShieldAlert, Sparkles, MapPin, Copy, ExternalLink, ChevronDown, Check, Link2, Settings2, Palette } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import type { Order, InventoryItem, OrderItem, Supplier, DeliveryStatus, Reseller, User as AppUser, SMSStatus, CashTransaction, Courier } from '@/types';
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

const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p className="text-[10px] p-2 font-black uppercase tracking-widest animate-pulse text-primary text-center">Initializing Hardware...</p>,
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
    
    const profitRatio = (status === 'Delivered' || status === 'Walk-in Customer') && sellTotal > 0 
        ? (orderProfit / sellTotal) * 100 
        : 0;
    
    return { purchasePrice: purchaseTotal, sellPrice: sellTotal, profit: orderProfit, resellerProfit, profitRatio, codCharge };
};

const getStatusInfo = (status: DeliveryStatus) => {
    switch (status) {
        case 'Delivered': return { color: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300', solidColor: 'bg-green-600', icon: PackageCheck, rowColor: 'bg-green-500/5' };
        case 'Walk-in Customer': return { color: 'bg-purple-100 text-purple-800 dark:bg-purple-900/20 dark:text-purple-300', solidColor: 'bg-purple-600', icon: UserCheck, rowColor: 'bg-green-500/5' };
        case 'Processing': return { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300', solidColor: 'bg-blue-600', icon: Hourglass, rowColor: 'bg-blue-500/5' };
        case 'Booked': return { color: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-300', solidColor: 'bg-cyan-600', icon: Send, rowColor: 'bg-blue-500/5' };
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
    
    const [bulkEditField, setBulkEditField] = useState<string | ''>('');
    const [bulkEditValue, setBulkEditValue] = useState<any>('');

    const isAdmin = user?.role === 'Admin' || user?.role === 'Staff';

    useEffect(() => {
        if (!isAdmin) return;
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        return () => unsubSuppliers();
    }, [isAdmin]);
    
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
        
        if (newOrderData.type === 'dropship') {
            newOrderData.deliveryCost = 130;
            newOrderData.advancePayment = 200;
            if (user?.role === 'dropshipper') {
                newOrderData.resellerId = user.id;
            }
        }

        setCurrentRowData({ ...newOrderData, ...calculateDerivedFields(newOrderData) });
        setEditingRowId('new_order');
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
            
            // Automation: Auto-Fraud and Auto-SMS for new orders
            if (isNewOrder) {
                handleCheckFraud(finalData);
                handleSendSms(finalData);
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
                toast({ title: 'Fraud Check Done', description: 'Intel record updated successfully.' });
            }
        } catch (e) {
            console.error("Auto Fraud Check Failed", e);
        } finally {
            setCheckingFraudId(null);
        }
    };

    const handleSendSms = async (order: Order) => {
        try {
            const smsConfig = await getIntegration('sms');
            if (!smsConfig?.enabled) return;
            
            const brand = smsConfig.brandName || 'ARTRONYX';
            const productList = order.items.map(i => i.name.split(' ').slice(0, 3).join(' ')).join(', ');
            let codAmount = order.sellPrice;
            if(!order.deductDeliveryCost) codAmount += (order.deliveryCost || 0);
            codAmount -= (order.advancePayment || 0);

            const template = smsConfig.statusTemplates?.[order.deliveryStatus] || smsConfig.template || '';
            const message = template
                .replace(/{{name}}/g, order.customerName)
                .replace(/{{order_id}}/g, String(order.invoiceId))
                .replace(/{{product_list}}/g, productList)
                .replace(/{{cod_amount}}/g, String(Math.round(codAmount)))
                .replace(/{{status}}/g, order.deliveryStatus)
                .replace(/{{brand}}/g, brand);

            await sendSms({ name: order.customerName, phone: order.customerContact, message });
            await updateDoc(doc(db, 'orders', order.id), { smsStatus: 'Sent' });
            toast({ title: "SMS Dispatched", description: `Notification sent to ${order.customerName}.` });
        } catch (e: any) {
            await updateDoc(doc(db, 'orders', order.id), { smsStatus: 'Failed' });
            console.error("Auto SMS Failed", e);
        }
    };

    const handleDelete = async (id: string) => {
        await deleteDoc(doc(db, "orders", id));
        toast({ variant: 'destructive', title: "Deleted" });
    };

    const onBarcodeScanned = async (barcode: string) => {
        setIsScannerOpen(false);
        const product = inventory.find(item => item.barcode === barcode);
        if (product) {
            handleAddNew(); 
        }
    };

    const getStatusFilterClass = (status: DeliveryStatus | 'all') => {
        if (statusFilter !== status) return 'bg-muted text-muted-foreground hover:bg-muted/80';
        if (status === 'all') return 'bg-primary text-primary-foreground shadow-lg shadow-primary/20';
        const info = getStatusInfo(status as DeliveryStatus);
        return `${info.solidColor} text-white shadow-lg`;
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
                toast({ title: 'Success', description: `Parcels dispatched.` });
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
                batch.update(orderRef, { [bulkEditField]: bulkEditValue });
            });
            await batch.commit();
            toast({ title: "Updated" });
            setSelectedRows([]);
        } finally {
            setIsSaving(false);
        }
    };

    const renderBulkEditModal = () => (
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Bulk Edit</AlertDialogTitle>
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
                                <SelectItem value="Booked">Booked</SelectItem>
                                <SelectItem value="Sent to Courier">Sent to Courier</SelectItem>
                                <SelectItem value="Delivered">Delivered</SelectItem>
                                <SelectItem value="Cancelled">Cancelled</SelectItem>
                                <SelectItem value="Returned">Returned</SelectItem>
                            </SelectContent>
                        </Select>
                    ) : (
                        <Input className="col-span-3" value={bulkEditValue} onChange={e => setBulkEditValue(e.target.value)} />
                    )}
                </div>
            </div>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => { setBulkEditField(''); setBulkEditValue(''); }}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleApplyBulkEdit} disabled={!bulkEditField || isSaving}>Apply to All</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    );

    const renderViewOrderDialog = () => {
        if (!viewOrderData) return null;
        return (
            <Dialog open={isViewOrderOpen} onOpenChange={setIsViewOrderOpen}>
                <DialogContent className="max-w-md rounded-[2.5rem] border-none shadow-2xl bg-card/95 backdrop-blur-2xl overflow-hidden p-0">
                    <div className="bg-primary/90 p-6 text-white flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-2xl bg-white/20 backdrop-blur-md">
                                <Package className="h-6 w-6 text-white" />
                            </div>
                            <div>
                                <DialogTitle className="text-2xl font-black uppercase tracking-tight">Order #{viewOrderData.invoiceId}</DialogTitle>
                                <DialogDescription className="text-white/60 text-[10px] font-bold uppercase tracking-widest">Cycle Intelligence Report</DialogDescription>
                            </div>
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => setIsViewOrderOpen(false)} className="text-white/60 hover:text-white hover:bg-white/10 rounded-full"><X className="h-5 w-5"/></Button>
                    </div>
                    
                    <ScrollArea className="max-h-[70vh]">
                        <div className="p-6 space-y-8">
                            <section className="space-y-4">
                                <div className="flex items-center gap-2 px-1">
                                    <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black tracking-widest">Section 01</Badge>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Recipient Info</span>
                                </div>
                                <div className="p-5 bg-muted/30 rounded-[2rem] space-y-4 border border-border/50 shadow-inner">
                                    <div className="flex justify-between items-center"><span className="text-[10px] font-black uppercase opacity-40">Client Name</span> <span className="font-black text-sm text-foreground">{viewOrderData.customerName}</span></div>
                                    <div className="flex justify-between items-center"><span className="text-[10px] font-black uppercase opacity-40">Contact Dial</span> <span className="font-mono text-sm font-bold text-primary">{viewOrderData.customerContact}</span></div>
                                    <div className="space-y-2 pt-2 border-t border-border/30">
                                        <span className="text-[10px] font-black uppercase opacity-40">Drop Destination</span> 
                                        <p className="text-muted-foreground leading-relaxed font-bold text-xs bg-background/50 p-4 rounded-2xl border border-border/30 shadow-sm">{viewOrderData.customerAddress}</p>
                                    </div>
                                </div>
                            </section>

                            <section className="space-y-4">
                                <div className="flex items-center gap-2 px-1">
                                    <Badge className="bg-emerald-500/10 text-emerald-600 border-none uppercase text-[9px] font-black tracking-widest">Section 02</Badge>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Logistic Intel</span>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="p-4 bg-muted/20 rounded-3xl border border-border/30 text-center">
                                        <p className="text-[9px] font-black uppercase opacity-40 mb-1">Status</p>
                                        <Badge className={cn("rounded-lg border-none text-[10px] font-black uppercase", getStatusInfo(viewOrderData.deliveryStatus).color)}>{viewOrderData.deliveryStatus}</Badge>
                                    </div>
                                    <div className="p-4 bg-muted/20 rounded-3xl border border-border/30 text-center">
                                        <p className="text-[9px] font-black uppercase opacity-40 mb-1">Network</p>
                                        <span className="font-black text-xs uppercase tracking-tighter">{viewOrderData.courier || 'N/A'}</span>
                                    </div>
                                    <div className="col-span-2 p-4 bg-emerald-500/5 rounded-3xl border border-emerald-500/20 text-center relative overflow-hidden">
                                        <div className="absolute right-0 top-0 p-2 opacity-5"><ShieldAlert className="h-12 w-12 text-emerald-500" /></div>
                                        <p className="text-[9px] font-black uppercase text-emerald-600/60 mb-1">Fraud Shield Intel</p>
                                        <span className="text-lg font-black text-emerald-600">{viewOrderData.fraudCheck ? `${viewOrderData.fraudCheck.successRate.toFixed(0)}% Reliability` : 'Intelligence Pending'}</span>
                                    </div>
                                </div>
                            </section>

                            <section className="space-y-4">
                                <div className="flex items-center gap-2 px-1">
                                    <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black tracking-widest">Section 03</Badge>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Order Ledger</span>
                                </div>
                                <div className="space-y-2">
                                    {viewOrderData.items.map((i, idx) => (
                                        <div key={idx} className="flex justify-between items-center p-4 rounded-2xl bg-muted/20 border border-border/30 group hover:border-primary/30 transition-colors">
                                            <div className="flex flex-col">
                                                <span className="font-black tracking-tight text-sm uppercase">{i.name}</span>
                                                {i.color && <span className="text-[9px] font-black uppercase text-primary/60">{i.color}</span>}
                                            </div>
                                            <div className="flex items-center gap-4">
                                                <div className="text-right">
                                                    <p className="text-[9px] font-bold opacity-40 uppercase">Total</p>
                                                    <p className="font-black text-xs">৳{(i.price * i.quantity).toLocaleString()}</p>
                                                </div>
                                                <span className="font-black text-xs text-primary bg-primary/10 h-8 w-8 flex items-center justify-center rounded-xl">x{i.quantity}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        </div>
                    </ScrollArea>

                    <div className="p-6 bg-muted/30 border-t border-border/50">
                        <div className="flex justify-between items-end mb-6">
                            <div>
                                <p className="text-[10px] font-black text-primary uppercase tracking-widest">Settlement Sum</p>
                                <p className="text-[9px] text-muted-foreground font-bold italic">Inclusive of logistics</p>
                            </div>
                            <span className="text-4xl font-black tracking-tighter text-foreground drop-shadow-sm">৳{(viewOrderData.sellPrice + (viewOrderData.deliveryCost || 0)).toLocaleString()}</span>
                        </div>
                        <div className="flex gap-3">
                            <Button variant="outline" onClick={() => setIsViewOrderOpen(false)} className="flex-1 rounded-2xl font-black uppercase tracking-widest h-12 text-[10px]">Dismiss</Button>
                            <Button onClick={() => {
                                const details = `Order Intel #${viewOrderData.invoiceId}\nRecipient: ${viewOrderData.customerName}\nDial: ${viewOrderData.customerContact}\nDrop: ${viewOrderData.customerAddress}\nPayload: ${viewOrderData.items.map(i => `${i.name} x${i.quantity}`).join(', ')}\nDue: ৳${(viewOrderData.sellPrice + (viewOrderData.deliveryCost || 0))}`;
                                navigator.clipboard.writeText(details);
                                toast({ title: 'Intel Copied', description: 'Records saved to buffer memory.' });
                            }} className="flex-1 rounded-2xl font-black uppercase tracking-widest h-12 text-[10px] shadow-xl shadow-primary/20">
                               <Copy className="mr-2 h-4 w-4" /> Copy Intel
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        );
    };

    const renderEditDialog = () => {
        if (!editingRowId) return null;
        const currentReseller = resellers?.find(r => r.userId === currentRowData?.resellerId);
        const isDropshipperView = user?.role === 'dropshipper';
        
        return (
            <Dialog open={!!editingRowId} onOpenChange={(open) => !open && handleCancel()}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto rounded-[2.5rem] p-0 border-none shadow-2xl">
                    <div className="bg-primary p-6 text-white">
                        <DialogHeader>
                            <div className="flex items-center gap-3">
                                <div className="p-3 bg-white/20 rounded-2xl backdrop-blur-md">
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
                        {isDropshipperView ? (
                            <div className="space-y-10">
                                <section className="space-y-4">
                                    <div className="flex items-center gap-2">
                                        <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 01</Badge>
                                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Recipient Identity</h3>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Full Name*</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} className="h-12 rounded-2xl bg-muted/30 border-none shadow-inner font-bold" /></div>
                                        <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Contact Dial*</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} className="h-12 rounded-2xl bg-muted/30 border-none shadow-inner font-mono font-bold" /></div>
                                        <div className="md:col-span-2 space-y-2 relative">
                                            <Label className="text-[10px] uppercase font-black opacity-60">Drop Location*</Label>
                                            <Textarea value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} className="rounded-2xl min-h-[100px] bg-muted/30 border-none shadow-inner p-4 font-bold" />
                                            <div className="absolute right-2 bottom-2 p-2 rounded-xl bg-primary/10 backdrop-blur-md border border-primary/20"><Sparkles className="h-4 w-4 text-primary" /></div>
                                        </div>
                                    </div>
                                </section>

                                <Separator className="opacity-50" />

                                <section className="space-y-6">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 02</Badge>
                                            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Payload Selection</h3>
                                        </div>
                                        <Button variant="outline" size="sm" onClick={handleAddItem} className="h-9 rounded-xl text-[10px] uppercase font-black tracking-widest border-dashed border-primary/30 hover:bg-primary/5"><PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Append Item</Button>
                                    </div>
                                    <div className="space-y-4">
                                        {currentRowData?.items?.map((item) => (
                                            <div key={item.id} className="relative p-6 rounded-3xl border-2 border-border/50 bg-muted/10 hover:border-primary/30 transition-all duration-300">
                                                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
                                                    <div className="md:col-span-5 space-y-2"><Label className="text-[9px] uppercase font-black opacity-40">Identify Product</Label><ProductSearchCombobox inventory={inventory} onSelect={(p) => handleProductSelect(item.id, p)} value={item.name || ''} isDropshipOnly /></div>
                                                    <div className="md:col-span-2 space-y-2"><Label className="text-[9px] uppercase font-black opacity-40">Units</Label><Input type="number" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-11 rounded-xl bg-white font-black text-center" /></div>
                                                    <div className="md:col-span-2 space-y-2"><Label className="text-[9px] uppercase font-black opacity-40">Drop Price</Label><Input type="number" value={item.priceToReseller || 0} readOnly className="h-11 rounded-xl bg-muted/50 border-none shadow-inner cursor-not-allowed font-black opacity-60" /></div>
                                                    <div className="md:col-span-2 space-y-2"><Label className="text-[9px] uppercase font-black opacity-40 text-primary">Public Price</Label><Input type="number" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-11 rounded-xl bg-white border-primary/30 font-black text-primary text-center" /></div>
                                                    <div className="md:col-span-1 flex justify-end"><Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} disabled={(currentRowData?.items?.length || 0) <= 1} className="h-11 w-11 text-destructive hover:bg-destructive/10 rounded-xl"><X className="h-5 w-5" /></Button></div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </section>

                                <Separator className="opacity-50" />

                                <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                    <div className="space-y-6">
                                        <div className="flex items-center gap-2">
                                            <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 03</Badge>
                                            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Logistics & Settlement</h3>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Logistics Network</Label>
                                                <Select value={String(currentRowData?.deliveryCost || 130)} onValueChange={v => handleChange('deliveryCost', Number(v))}>
                                                    <SelectTrigger className="h-12 rounded-2xl bg-muted/30 border-none shadow-inner font-bold"><SelectValue /></SelectTrigger>
                                                    <SelectContent className="rounded-2xl"><SelectItem value="70">Chittagong (৳70)</SelectItem><SelectItem value="130">Outside (৳130)</SelectItem></SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Advance Credit*</Label><Input type="number" value={currentRowData?.advancePayment || 200} onChange={e => handleChange('advancePayment', Number(e.target.value))} className="h-12 rounded-2xl bg-muted/30 border-none shadow-inner font-black text-primary" /></div>
                                            <div className="sm:col-span-2 space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Transaction Reference (TrxID)</Label><Input value={currentRowData?.transactionId || ''} onChange={e => handleChange('transactionId', e.target.value)} className="h-12 rounded-2xl bg-muted/30 border-none shadow-inner font-mono font-bold uppercase tracking-widest" placeholder="BK-XXXXXX" /></div>
                                        </div>
                                    </div>
                                    <div className="p-8 rounded-[2.5rem] bg-slate-900 text-white shadow-2xl relative overflow-hidden flex flex-col justify-between min-h-[200px]">
                                        <div className="absolute -right-4 -top-4 h-32 w-32 rounded-full bg-primary/20 blur-3xl"></div>
                                        <div className="z-10">
                                            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 mb-6">Financial Summary</p>
                                            <div className="space-y-4">
                                                <div className="flex justify-between items-center text-sm opacity-60"><span>Items Value:</span> <span className="font-bold">৳{currentRowData?.sellPrice?.toLocaleString()}</span></div>
                                                <div className="flex justify-between items-center text-sm opacity-60"><span>Logistics:</span> <span className="font-bold">৳{currentRowData?.deliveryCost?.toLocaleString()}</span></div>
                                                <div className="flex justify-between items-center text-sm text-primary"><span>Advance Paid:</span> <span className="font-bold">- ৳{currentRowData?.advancePayment?.toLocaleString()}</span></div>
                                                <Separator className="bg-white/10" />
                                                <div className="flex justify-between items-end pt-2">
                                                    <div><p className="text-[10px] font-black text-primary uppercase">Due on Drop</p><p className="text-[8px] text-white/30 italic">COD Balance</p></div>
                                                    <span className="text-4xl font-black tracking-tighter">৳{(Number(currentRowData?.sellPrice || 0) + Number(currentRowData?.deliveryCost || 0) - Number(currentRowData?.advancePayment || 0)).toLocaleString()}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </section>
                            </div>
                        ) : (
                            <div className="space-y-10">
                                <section className="space-y-4">
                                    <div className="flex items-center gap-2">
                                        <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 01</Badge>
                                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Recipient Intel</h3>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Recipient Name</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} className="h-12 rounded-2xl bg-muted/30 border-none shadow-inner font-bold" /></div>
                                        <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Contact Dial</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} className="h-12 rounded-2xl bg-muted/30 border-none shadow-inner font-mono font-bold" /></div>
                                        <div className="md:col-span-2 space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Delivery Terminal</Label><Textarea value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} className="rounded-2xl min-h-[100px] bg-muted/30 border-none shadow-inner p-4 font-bold" /></div>
                                    </div>
                                </section>

                                <Separator className="opacity-50" />

                                <section className="space-y-6">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 02</Badge>
                                            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Order Items & Variation</h3>
                                        </div>
                                        <Button variant="outline" size="sm" onClick={handleAddItem} className="h-9 rounded-xl text-[10px] uppercase font-black tracking-widest border-dashed border-primary/30 hover:bg-primary/5"><PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Append Row</Button>
                                    </div>
                                    <div className="space-y-4">
                                        {currentRowData?.items?.map((item) => (
                                            <div key={item.id} className="p-6 rounded-3xl border-2 border-border/50 bg-muted/10 group hover:border-primary/30 transition-all duration-300">
                                                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                                                    <div className="md:col-span-3 space-y-2">
                                                        <Label className="text-[9px] uppercase font-black opacity-40">Product</Label>
                                                        <ProductSearchCombobox inventory={inventory} onSelect={(p) => handleProductSelect(item.id, p)} value={item.name || ''} />
                                                    </div>
                                                    <div className="md:col-span-2 space-y-2">
                                                        <Label className="text-[9px] uppercase font-black opacity-40">Supplier</Label>
                                                        <Select value={item.supplierName} onValueChange={v => handleItemChange(item.id, 'supplierName', v)}>
                                                            <SelectTrigger className="h-11 rounded-xl bg-white"><SelectValue placeholder="Choose"/></SelectTrigger>
                                                            <SelectContent className="rounded-xl">
                                                                {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <div className="md:col-span-2 space-y-2">
                                                        <Label className="text-[9px] uppercase font-black opacity-40 flex items-center gap-1.5"><Palette className="h-3 w-3" /> Variation</Label>
                                                        <Input placeholder="Color/Size" value={item.color || ''} onChange={e => handleItemChange(item.id, 'color', e.target.value)} className="h-11 rounded-xl bg-white font-bold" />
                                                    </div>
                                                    <div className="md:col-span-1 space-y-2"><Label className="text-[9px] uppercase font-black opacity-40">Qty</Label><Input type="number" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-11 rounded-xl bg-white text-center font-black" /></div>
                                                    <div className="md:col-span-2 space-y-2"><Label className="text-[9px] uppercase font-black opacity-40">Sell</Label><Input type="number" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-11 rounded-xl bg-white font-black text-primary" /></div>
                                                    <div className="md:col-span-1 space-y-2"><Label className="text-[9px] uppercase font-black opacity-40">Buy</Label><Input type="number" value={item.purchasePrice} onChange={e => handleItemChange(item.id, 'purchasePrice', e.target.value)} className="h-11 rounded-xl bg-white font-black" /></div>
                                                    <div className="md:col-span-1 flex justify-end"><Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} disabled={(currentRowData?.items?.length || 0) <= 1} className="h-11 w-11 text-destructive hover:bg-destructive/10 rounded-xl"><X className="h-5 w-5" /></Button></div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </section>

                                <Separator className="opacity-50" />

                                <section className="space-y-6">
                                    <div className="flex items-center gap-2">
                                        <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 03</Badge>
                                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Cycle Parameters</h3>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                                        <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Logistics Fee</Label><Input type="number" value={currentRowData?.deliveryCost || 0} onChange={e => handleChange('deliveryCost', Number(e.target.value))} className="h-12 rounded-2xl bg-muted/30 border-none shadow-inner font-bold" /></div>
                                        <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Advance Credit</Label><Input type="number" value={currentRowData?.advancePayment || 0} onChange={e => handleChange('advancePayment', Number(e.target.value))} className="h-12 rounded-2xl bg-muted/30 border-none shadow-inner font-bold text-emerald-600" /></div>
                                        <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Lifecycle Status</Label>
                                            <Select value={currentRowData?.deliveryStatus} onValueChange={v => handleChange('deliveryStatus', v)}>
                                                <SelectTrigger className="h-12 rounded-2xl bg-muted/30 border-none shadow-inner font-black uppercase text-[10px]"><SelectValue /></SelectTrigger>
                                                <SelectContent className="rounded-2xl"><SelectItem value="Unapproved">Unapproved</SelectItem><SelectItem value="Processing">Processing</SelectItem><SelectItem value="Booked">Booked</SelectItem><SelectItem value="Delivered">Delivered</SelectItem><SelectItem value="Cancelled">Cancelled</SelectItem><SelectItem value="Returned">Returned</SelectItem></SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-4 pt-2">
                                            <div className="flex items-center space-x-2"><Checkbox id="is-exchange" checked={currentRowData?.isExchange} onCheckedChange={c => handleChange('isExchange', !!c)} /><label htmlFor="is-exchange" className="text-[10px] font-black uppercase opacity-60">Is Exchange</label></div>
                                            <div className="flex items-center space-x-2"><Checkbox id="cod-charge" checked={currentRowData?.applyCodCharge} onCheckedChange={c => handleChange('applyCodCharge', !!c)} /><label htmlFor="cod-charge" className="text-[10px] font-black uppercase opacity-60">1% COD Charge</label></div>
                                        </div>
                                    </div>
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Communication Memo</Label><Textarea value={currentRowData?.notes || ''} onChange={e => handleChange('notes', e.target.value)} className="rounded-2xl min-h-[100px] bg-muted/30 border-none shadow-inner p-4 font-medium" placeholder="Courier notes or customization info..." /></div>
                                </section>
                            </div>
                        )}
                    </div>

                    <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                        <Button variant="ghost" onClick={handleCancel} className="flex-1 rounded-2xl uppercase text-[10px] font-black tracking-widest h-12">Abort</Button>
                        <Button onClick={handleSave} disabled={isSaving} className="flex-1 rounded-2xl h-12 shadow-xl shadow-primary/20 font-black uppercase tracking-widest text-[10px]">
                            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Commit Record
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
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

    const currentHeaders = user?.role === 'dropshipper' ? dropshipperHeaders : adminHeaders;

    const renderCell = (order: Order, field: string) => {
        if (field === 'priceToReseller') {
            const totalResellerPrice = order.items.reduce((sum, item) => sum + ((Number(item.priceToReseller) || 0) * item.quantity), 0);
            return <span className="font-black text-sm tracking-tighter">৳{totalResellerPrice.toLocaleString()}</span>
        }
        if (field === 'resellerInfo') {
            const reseller = resellers?.find(r => r.userId === order.resellerId);
            return <span className="text-[10px] font-black uppercase tracking-tighter opacity-40">{reseller?.storeName || 'DIRECT'}</span>;
        }
        if (field === 'items') {
            const hasMore = order.items.length > 1;
            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className="text-xs truncate max-w-[150px] cursor-pointer hover:text-primary flex items-center font-bold tracking-tight">
                            <span>{order.items[0]?.name}</span>
                            {hasMore && <Badge variant="secondary" className="ml-1.5 h-4 px-1 text-[8px] font-black bg-primary/10 text-primary border-none">+{order.items.length - 1}</Badge>}
                        </div>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-5 rounded-3xl shadow-2xl border-none bg-card/95 backdrop-blur-2xl z-[150]">
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-primary/60 mb-4">Payload Intel</p>
                        <ul className="space-y-4">
                            {order.items.map((item, idx) => (
                                <li key={idx} className="text-xs flex justify-between border-b border-border/30 pb-3 last:border-0 last:pb-0">
                                    <div className="flex flex-col"><span className="font-black tracking-tight uppercase">{item.name}</span><span className="text-[8px] uppercase opacity-40 font-black tracking-widest">{item.color || 'No variation'}</span></div>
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
                <Badge className={cn("rounded-lg border-none text-[9px] font-black uppercase tracking-widest px-2.5 py-1", info.color)}>
                    {order.deliveryStatus}
                </Badge>
            );
        }
        if (field === 'courierInfo') {
            if (!order.courier) return <span className="text-[9px] font-black opacity-20 tracking-[0.2em] uppercase">Unbooked</span>;
            return <span className="font-black uppercase tracking-tighter text-[10px] text-primary hover:underline cursor-pointer flex items-center gap-1" onClick={() => order.trackingUrl && window.open(order.trackingUrl, '_blank')}><Link2 className="h-3 w-3" />{order.trackingId || 'PENDING'}</span>;
        }
        if (field === 'fraudCheck') {
            if (checkingFraudId === order.id) return <Loader2 className="h-4 w-4 animate-spin opacity-40" />;
            if (!order.fraudCheck) return <span className="opacity-10">-</span>;
            const indicator = order.fraudCheck.indicator || 'neutral';
            const cancelledCount = (order.fraudCheck.totalParcelCount || 0) - (order.fraudCheck.successfulParcelCount || 0);
            const indicatorConfig = {
                green: { glow: 'shadow-emerald-500/40', bg: 'bg-emerald-500', text: 'text-emerald-600', badge: 'bg-emerald-500/20' },
                yellow: { glow: 'shadow-amber-500/40', bg: 'bg-amber-500', text: 'text-amber-600', badge: 'bg-amber-500/20' },
                red: { glow: 'shadow-rose-500/40', bg: 'bg-rose-500', text: 'text-rose-600', badge: 'bg-rose-500/20' },
                neutral: { glow: 'shadow-slate-500/40', bg: 'bg-slate-500', text: 'text-slate-600', badge: 'bg-slate-500/20' }
            };
            const config = indicatorConfig[indicator];

            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className={cn(
                            "px-2.5 py-1 rounded-full text-[10px] font-black text-white text-center shadow-lg cursor-pointer transition-all duration-500 hover:scale-110 backdrop-blur-md border border-white/20",
                            config.bg, config.glow
                        )}>
                            {order.fraudCheck.successRate.toFixed(0)}%
                        </div>
                    </PopoverTrigger>
                    <PopoverContent side="top" className="bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-6 z-[150] rounded-[2rem] w-72 animate-in fade-in zoom-in-95">
                        <div className="space-y-5">
                            <div className="flex items-center justify-between border-b border-border/30 pb-3">
                                <div className="flex items-center gap-2"><ShieldAlert className={cn("h-4 w-4", config.text)} /><p className="font-black uppercase tracking-widest opacity-40 text-[10px]">Logistic Intel</p></div>
                                <Badge className={cn("text-[9px] font-black uppercase rounded-lg border-none", config.badge, config.text)}>{indicator}</Badge>
                            </div>
                            <div className="space-y-3">
                                <div className="flex justify-between items-center p-3 rounded-2xl bg-muted/20 border border-border/30"><span className="text-[10px] font-bold uppercase opacity-40">Lifetime</span> <span className="font-black text-sm">{order.fraudCheck.totalParcelCount} Units</span></div>
                                <div className="flex justify-between items-center p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20"><span className="text-[10px] font-bold uppercase text-emerald-600/60">Received</span> <span className="font-black text-sm text-emerald-600">{order.fraudCheck.successfulParcelCount} Units</span></div>
                                <div className="flex justify-between items-center p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20"><span className="text-[10px] font-bold uppercase text-rose-600/60">Cancelled</span> <span className="font-black text-sm text-rose-600">{cancelledCount} Units</span></div>
                            </div>
                            <p className="text-[9px] font-black text-center uppercase tracking-widest opacity-20 pt-2">Sync: {format(new Date(order.fraudCheck.lastCheckedAt), 'dd MMM yy')}</p>
                        </div>
                    </PopoverContent>
                </Popover>
            );
        }
        if (field === 'smsStatus') {
            const status = order.smsStatus || 'Pending';
            return (
                <div className="flex justify-center">
                    <div className={cn(
                        "h-3 w-3 rounded-full border-2 border-background shadow-xl", 
                        status === 'Sent' ? 'bg-emerald-500 shadow-emerald-500/60' : 
                        status === 'Failed' ? 'bg-rose-500 shadow-rose-500/60' : 
                        'bg-slate-300'
                    )} />
                </div>
            );
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'profit'].includes(field)) return <span className="font-black tracking-tighter text-sm">৳{Number((order as any)[field] || 0).toLocaleString()}</span>;
        if (field === 'profitRatio') return <span className="font-black text-muted-foreground text-[10px] tracking-widest">{Number(order.profitRatio).toFixed(1)}%</span>;
        if (field === 'date') return <span className="text-muted-foreground font-black text-[10px] uppercase tracking-widest">{format(new Date(order.date), 'dd MMM')}</span>;
        return <span className="text-xs font-bold uppercase tracking-tight">{String((order as any)[field] || '')}</span>;
    };

    return (
        <TooltipProvider delayDuration={0}>
            <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[2.5rem] overflow-hidden">
                <CardHeader className="pb-6 p-8">
                    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                            <Button onClick={handleAddNew} size="sm" className="h-11 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20"><PlusCircle className="mr-2 h-4 w-4" /> Create Order</Button>
                            {isAdmin && <Button onClick={() => setIsScannerOpen(true)} variant="outline" size="sm" className="h-11 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px] bg-background/50 border-border/50"><Barcode className="mr-2 h-4 w-4" /> Scan Sensor</Button>}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                            <div className="relative flex-1 lg:w-[320px]">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" />
                                <Input placeholder="Trace cycle records..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-11 h-11 rounded-2xl bg-background/50 border-none shadow-inner text-xs font-bold" />
                            </div>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className="h-11 px-5 bg-background/50 rounded-2xl border-none shadow-inner flex items-center gap-3 transition-all hover:bg-muted"><CalendarIcon className="h-4 w-4 text-primary/60" /><span className="text-[10px] font-black uppercase tracking-[0.2em]">{dateRangeFilter?.from ? format(dateRangeFilter.from, "dd MMM") + (dateRangeFilter.to ? ` - ${format(dateRangeFilter.to, "dd MMM")}` : '') : "Timeline"}</span></Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0 rounded-[2rem] overflow-hidden border-none shadow-2xl" align="end"><AppCalendar initialFocus mode="range" defaultMonth={dateRangeFilter?.from} selected={dateRangeFilter as any} onSelect={(range: any) => setDateRangeFilter(range)} numberOfMonths={2} /></PopoverContent>
                            </Popover>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 rounded-[1.5rem] bg-muted/20 p-1.5 border border-border/30 overflow-x-auto mt-6">
                        <Button className={cn("h-9 flex-shrink-0 px-6 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-all", getStatusFilterClass('all'))} size="sm" onClick={() => setStatusFilter('all')}>Master Ledger</Button>
                        {['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned'].map(s => (
                            <Button key={s} className={cn("h-9 flex-shrink-0 px-6 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-all", getStatusFilterClass(s as DeliveryStatus))} size="sm" onClick={() => setStatusFilter(s as DeliveryStatus)}>{s}</Button>
                        ))}
                    </div>
                </CardHeader>
                <CardContent className="p-0 sm:p-8 pt-0">
                    {selectedRows.length > 0 && isAdmin && (
                        <div className="flex flex-wrap items-center gap-4 p-5 bg-primary/5 rounded-[2rem] border-2 border-primary/20 mb-8 mx-4 sm:mx-0 animate-in slide-in-from-top-4 duration-500">
                            <Badge className="bg-primary text-primary-foreground font-black px-5 py-1.5 rounded-xl text-[10px] tracking-[0.2em]">{selectedRows.length} CYCLES SELECTED</Badge>
                            <AlertDialog><AlertDialogTrigger asChild><Button variant="outline" size="sm" className="h-10 rounded-xl gap-2 font-black uppercase text-[10px] tracking-widest bg-background border-primary/30"><Edit className="h-4 w-4" /> Bulk Refine</Button></AlertDialogTrigger>{renderBulkEditModal()}</AlertDialog>
                            <Button variant="default" size="sm" onClick={() => setIsCourierDialogOpen(true)} className="h-10 rounded-xl gap-2 font-black uppercase text-[10px] tracking-widest shadow-lg shadow-primary/20" disabled={isSendingToCourier}><Send className="h-4 w-4" /> Dispatch Payload</Button>
                            <Button variant="ghost" size="sm" onClick={() => setSelectedRows([])} className="h-10 ml-auto text-[10px] font-black uppercase tracking-widest opacity-40 hover:opacity-100">Reset Buffer</Button>
                        </div>
                    )}
                    <div className="overflow-x-auto">
                        <Table className="w-full">
                            <TableHeader>
                                <TableRow className="bg-slate-900 hover:bg-slate-900 border-none rounded-t-3xl overflow-hidden">
                                    <TableHead className="w-[60px] pl-8"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} className="border-white/30 data-[state=checked]:bg-primary data-[state=checked]:border-primary" /></TableHead>
                                    {currentHeaders.map(h => (
                                        <TableHead key={h.key} className="whitespace-nowrap text-[10px] font-black uppercase tracking-[0.2em] py-6 text-white/60">
                                            <div className="flex items-center gap-2">
                                                {h.icon && <h.icon className="h-3.5 w-3.5 text-primary" />}
                                                {h.label}
                                            </div>
                                        </TableHead>
                                    ))}
                                    <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest text-white/60">Control</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOrders.map(order => {
                                    const statusInfo = getStatusInfo(order.deliveryStatus);
                                    return (
                                        <TableRow key={order.id} className={cn("transition-all group border-b border-border/20 hover:bg-muted/40", statusInfo.rowColor)}>
                                            <TableCell className="pl-8 py-5"><Checkbox checked={selectedRows.includes(order.id)} onCheckedChange={(c) => handleRowSelect(order.id, !!c)} className="border-primary/20 data-[state=checked]:bg-primary" /></TableCell>
                                            {currentHeaders.map(h => (<TableCell key={h.key} className="py-5 text-sm whitespace-nowrap font-medium">{renderCell(order, h.key)}</TableCell>))}
                                            <TableCell className="text-right pr-8">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-10 w-10 rounded-2xl hover:bg-primary/10 hover:text-primary transition-all focus:ring-0 group-hover:bg-background shadow-sm border border-transparent group-hover:border-border/50">
                                                            <MoreHorizontal className="h-5 w-5" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuPortal>
                                                        <DropdownMenuContent align="end" className="w-[240px] rounded-[1.5rem] bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2.5 z-[200] animate-in fade-in zoom-in-95">
                                                            <DropdownMenuLabel className="text-[9px] font-black uppercase tracking-[0.3em] opacity-30 px-3 py-2">Cycle Control</DropdownMenuLabel>
                                                            <DropdownMenuItem onSelect={() => handleEdit(order)} className="rounded-xl h-11 font-black text-[10px] uppercase tracking-widest cursor-pointer focus:bg-primary/10 focus:text-primary"><Edit className="mr-3 h-4 w-4 opacity-50" /> Refine Record</DropdownMenuItem>
                                                            {isAdmin && <DropdownMenuItem onSelect={() => handleCheckFraud(order)} disabled={checkingFraudId === order.id} className="rounded-xl h-11 font-black text-[10px] uppercase tracking-widest cursor-pointer focus:bg-emerald-500/10 focus:text-emerald-600">{checkingFraudId === order.id ? <Loader2 className="mr-3 h-4 w-4 animate-spin" /> : <ShieldAlert className="mr-3 h-4 w-4 opacity-50" />}Verify Intel</DropdownMenuItem>}
                                                            <DropdownMenuItem onSelect={() => { setViewOrderData(order); setIsViewOrderOpen(true); }} className="rounded-xl h-11 font-black text-[10px] uppercase tracking-widest cursor-pointer focus:bg-blue-500/10 focus:text-blue-600"><View className="mr-3 h-4 w-4 opacity-50" /> View Report</DropdownMenuItem>
                                                            {isAdmin && <DropdownMenuItem onSelect={() => { setSelectedRows([order.id]); setIsCourierDialogOpen(true); }} className="rounded-xl h-11 font-black text-[10px] uppercase tracking-widest cursor-pointer focus:bg-cyan-500/10 focus:text-cyan-600"><Truck className="mr-3 h-4 w-4 opacity-50" /> Courier Entry</DropdownMenuItem>}
                                                            <DropdownMenuItem onSelect={() => setInvoiceOrder(order)} className="rounded-xl h-11 font-black text-[10px] uppercase tracking-widest cursor-pointer focus:bg-purple-500/10 focus:text-purple-600"><FileText className="mr-3 h-4 w-4 opacity-50" /> Generate Voucher</DropdownMenuItem>
                                                            
                                                            {isAdmin && (
                                                                <>
                                                                    <DropdownMenuSeparator className="bg-border/30 my-2" />
                                                                    <DropdownMenuItem onSelect={() => handleSendSms(order)} className="rounded-xl h-11 font-black text-[10px] uppercase tracking-widest cursor-pointer focus:bg-amber-500/10 focus:text-amber-600"><MessageSquare className="mr-3 h-4 w-4 opacity-50" /> Send Status SMS</DropdownMenuItem>
                                                                    <DropdownMenuSeparator className="bg-border/30 my-2" />
                                                                    <DropdownMenuItem onSelect={() => handleDelete(order.id)} className="rounded-xl h-11 font-black text-[10px] uppercase tracking-widest text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Purge Cycle</DropdownMenuItem>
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
            {renderEditDialog()}
            {renderViewOrderDialog()}
            {invoiceOrder && <InvoiceDialog isOpen={!!invoiceOrder} onOpenChange={() => setInvoiceOrder(null)} order={invoiceOrder} resellers={resellers} />}
            {isScannerOpen && <BarcodeScannerDialog isOpen={isScannerOpen} onOpenChange={setIsScannerOpen} onScan={onBarcodeScanned} />}
            <AlertDialog open={isCourierDialogOpen} onOpenChange={setIsCourierDialogOpen}>
                <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl p-8 bg-card/95 backdrop-blur-2xl">
                    <AlertDialogHeader>
                        <div className="h-16 w-16 rounded-3xl bg-primary/10 flex items-center justify-center mb-4"><Truck className="h-8 w-8 text-primary" /></div>
                        <AlertDialogTitle className="text-2xl font-black uppercase tracking-tight">Logistics Authorization</AlertDialogTitle>
                        <AlertDialogDescription className="text-sm font-medium leading-relaxed">
                            Initialize secure hand-over of <b>{selectedRows.length}</b> parcel(s) to <b>{selectedCourier}</b> logistics network. 
                            Tracking cycles will be triggered instantly.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="pt-6 flex flex-row gap-3">
                        <Button variant="ghost" onClick={() => { setIsCourierDialogOpen(false); setSelectedRows([]); }} disabled={isSendingToCourier} className="flex-1 h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest hover:bg-muted transition-all">Abort</Button>
                        <Button onClick={handleSendToCourier} disabled={isSendingToCourier} className="flex-1 h-14 rounded-2xl shadow-2xl shadow-primary/30 font-black uppercase text-[10px] tracking-widest bg-primary text-white">
                            {isSendingToCourier ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />} Authorize Dispatch
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </TooltipProvider>
    );
}
