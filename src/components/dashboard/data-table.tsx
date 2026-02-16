'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Edit, Search, Barcode, Truck, Printer, Calendar, Package, Hash, TrendingUp, TrendingDown, Activity, DollarSign, BadgePercent, User, Phone, Filter, List, PackageCheck, Hourglass, PackageX, RotateCcw, X, ShieldQuestion, UserCheck, Send, MessageSquare, AlertCircle, Loader2, View, CalendarIcon, ShieldAlert, Sparkles, MapPin, Copy, ExternalLink, ChevronDown, Check, Link2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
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
            const finalData = { ...currentRowData, ...calculateDerivedFields(currentRowData) } as Order;
            const batch = writeBatch(db);
            const orderId = finalData.id && finalData.id !== 'new_order' ? finalData.id : doc(collection(db, 'orders')).id;
            
            if (!(finalData.id && finalData.id !== 'new_order')) {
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
                toast({ title: 'Success' });
            }
        } finally {
            setCheckingFraudId(null);
        }
    };

    const handleSendSms = async (order: Order) => {
        toast({ title: "Processing SMS", description: `Authorizing BulkSMSBD for ${order.customerName}...` });
        try {
            const smsConfig = await getIntegration('sms');
            if (!smsConfig?.enabled) throw new Error("SMS integration disabled.");
            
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
            toast({ title: "SMS Sent Successfully" });
        } catch (e: any) {
            await updateDoc(doc(db, 'orders', order.id), { smsStatus: 'Failed' });
            toast({ variant: 'destructive', title: "SMS Transmission Failed", description: e.message });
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
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto rounded-[2rem]">
                    <DialogHeader>
                        <DialogTitle>{currentRowData?.id && currentRowData.id !== 'new_order' ? 'Edit Order' : 'Create New Order'}</DialogTitle>
                        <DialogDescription>
                            ID: {currentRowData?.invoiceId} {currentReseller && `| Store: ${currentReseller.storeName}`}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-6 py-4">
                        {isDropshipperView ? (
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>Recipient Name*</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} className="rounded-xl" placeholder="Full Name" /></div>
                                    <div className="space-y-2"><Label>Contact Number*</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} className="rounded-xl" placeholder="01XXX-XXXXXX" /></div>
                                    <div className="md:col-span-2 space-y-2 relative">
                                        <Label>Delivery Address*</Label>
                                        <Textarea value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} className="rounded-xl min-h-[80px]" placeholder="Full Address with District" />
                                        <Button size="icon" variant="ghost" className="absolute right-2 bottom-2 h-8 w-8 rounded-full bg-primary/10 hover:bg-primary/20">
                                            <Sparkles className="h-4 w-4 text-primary" />
                                        </Button>
                                    </div>
                                </div>
                                <Separator />
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between"><Label className="font-black uppercase tracking-widest text-[10px] opacity-40">Order Items</Label><Button variant="outline" size="sm" onClick={handleAddItem} className="h-8 rounded-lg text-[10px] uppercase font-black tracking-widest"><PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Add Item</Button></div>
                                    <div className="space-y-3">
                                        {currentRowData?.items?.map((item) => (
                                            <div key={item.id} className="grid grid-cols-12 gap-2 p-3 bg-muted/20 rounded-2xl border border-border/50">
                                                <div className="col-span-12 md:col-span-5"><ProductSearchCombobox inventory={inventory} onSelect={(p) => handleProductSelect(item.id, p)} value={item.name || ''} isDropshipOnly /></div>
                                                <div className="col-span-4 md:col-span-2"><Label className="text-[9px] uppercase font-bold opacity-40 ml-1">Quantity</Label><Input type="number" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-9 rounded-lg" /></div>
                                                <div className="col-span-4 md:col-span-2"><Label className="text-[9px] uppercase font-bold opacity-40 ml-1">Drop Price</Label><Input type="number" value={item.priceToReseller || 0} readOnly className="h-9 rounded-lg bg-muted/50 cursor-not-allowed font-bold" /></div>
                                                <div className="col-span-4 md:col-span-2"><Label className="text-[9px] uppercase font-bold opacity-40 ml-1">Sell Price</Label><Input type="number" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-9 rounded-lg font-bold text-primary" /></div>
                                                <div className="col-span-12 md:col-span-1 flex justify-end items-end"><Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} disabled={(currentRowData?.items?.length || 0) <= 1} className="h-9 w-9 text-destructive"><X className="h-4 w-4" /></Button></div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <Separator />
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    <div className="space-y-2"><Label>Delivery Charge</Label>
                                        <Select value={String(currentRowData?.deliveryCost || 130)} onValueChange={v => handleChange('deliveryCost', Number(v))}>
                                            <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                                            <SelectContent><SelectItem value="70">Inside Chittagong (৳70)</SelectItem><SelectItem value="130">Outside Chittagong (৳130)</SelectItem></SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2"><Label>Advance Paid</Label>
                                        <div className="flex gap-2">
                                            <Input type="number" value={currentRowData?.advancePayment || 200} onChange={e => handleChange('advancePayment', Number(e.target.value))} className="rounded-xl font-bold" />
                                            <Button variant="outline" className="bg-muted h-10 rounded-xl text-xs font-black uppercase" onClick={() => {
                                                navigator.clipboard.writeText('01615923340');
                                                toast({ title: 'Number Copied', description: '০১৬১৫৯২৩৩৪০ মার্চেন্ট নাম্বারটি কপি হয়েছে।' });
                                            }}><Copy className="h-3.5 w-3.5 mr-1.5" /> Copy No</Button>
                                        </div>
                                    </div>
                                    <div className="space-y-2"><Label>Advance Trx ID</Label><Input value={currentRowData?.transactionId || ''} onChange={e => handleChange('transactionId', e.target.value)} className="rounded-xl font-mono uppercase" placeholder="e.g., BK12345" /></div>
                                </div>
                                <div className="p-4 bg-primary/5 rounded-2xl border border-primary/20 space-y-2">
                                    <p className="text-xs font-bold text-primary flex items-center gap-2"><AlertCircle className="h-4 w-4" /> Payment Instruction</p>
                                    <p className="text-[11px] text-muted-foreground leading-relaxed font-medium">
                                        বিকাশ অ্যাপের <b>'Payment'</b> অপশন ব্যবহার করে ০১৬১৫৯২৩৩৪০ নাম্বারে পেমেন্ট সম্পন্ন করুন। 
                                        মিনিমাম ২০০ টাকা বা ফুল এডভান্স না নিলে অর্ডার কনফার্ম করা হবে না। 
                                        আপনার প্রফিট ডেলিভারি হওয়ার ২৪-৪৮ ঘণ্টার মধ্যে ব্যালেন্সে যোগ হবে।
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>Recipient Name</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} className="rounded-xl" /></div>
                                    <div className="space-y-2"><Label>Contact Number</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} className="rounded-xl" /></div>
                                    <div className="md:col-span-2 space-y-2"><Label>Delivery Address</Label><Textarea value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} className="rounded-xl min-h-[80px]" /></div>
                                </div>
                                <Separator />
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between"><Label className="font-black uppercase tracking-widest text-[10px] opacity-40">Order Items</Label><Button variant="outline" size="sm" onClick={handleAddItem} className="h-8 rounded-lg text-[10px] uppercase font-black tracking-widest"><PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Add Item</Button></div>
                                    <div className="space-y-3">
                                        {currentRowData?.items?.map((item) => (
                                            <div key={item.id} className="grid grid-cols-12 gap-2 p-3 bg-muted/20 rounded-2xl border border-border/50">
                                                <div className="col-span-12 md:col-span-4"><ProductSearchCombobox inventory={inventory} onSelect={(p) => handleProductSelect(item.id, p)} value={item.name || ''} /></div>
                                                <div className="col-span-4 md:col-span-1"><Input type="number" placeholder="Qty" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-9 rounded-lg" /></div>
                                                <div className="col-span-4 md:col-span-2"><Input type="number" placeholder="Price" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-9 rounded-lg" /></div>
                                                <div className="col-span-4 md:col-span-2"><Input type="number" placeholder="Buy" value={item.purchasePrice} onChange={e => handleItemChange(item.id, 'purchasePrice', e.target.value)} className="h-9 rounded-lg" /></div>
                                                <div className="col-span-12 md:col-span-2">
                                                    <Select value={item.supplierName} onValueChange={v => handleItemChange(item.id, 'supplierName', v)}>
                                                        <SelectTrigger className="h-9 rounded-lg"><SelectValue placeholder="Supplier"/></SelectTrigger>
                                                        <SelectContent>
                                                            {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <div className="col-span-12 md:col-span-1 flex justify-end"><Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} disabled={(currentRowData?.items?.length || 0) <= 1} className="h-9 w-9 text-destructive"><X className="h-4 w-4" /></Button></div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <Separator />
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    <div className="space-y-2"><Label>Logistics Fee</Label><Input type="number" value={currentRowData?.deliveryCost || 0} onChange={e => handleChange('deliveryCost', Number(e.target.value))} className="rounded-xl" /></div>
                                    <div className="space-y-2"><Label>Advance Credit</Label><Input type="number" value={currentRowData?.advancePayment || 0} onChange={e => handleChange('advancePayment', Number(e.target.value))} className="rounded-xl" /></div>
                                    <div className="space-y-2"><Label>Order Status</Label>
                                        <Select value={currentRowData?.deliveryStatus} onValueChange={v => handleChange('deliveryStatus', v)}>
                                            <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                                            <SelectContent><SelectItem value="Unapproved">Unapproved</SelectItem><SelectItem value="Processing">Processing</SelectItem><SelectItem value="Booked">Booked</SelectItem><SelectItem value="Delivered">Delivered</SelectItem><SelectItem value="Cancelled">Cancelled</SelectItem><SelectItem value="Returned">Returned</SelectItem></SelectContent>
                                        </Select>
                                    </div>
                                    <div className="flex items-center space-x-2 pt-8">
                                        <Checkbox id="is-exchange" checked={currentRowData?.isExchange} onCheckedChange={c => handleChange('isExchange', !!c)} />
                                        <label htmlFor="is-exchange" className="text-sm font-medium">Is Exchange</label>
                                    </div>
                                    <div className="flex items-center space-x-2 pt-8">
                                        <Checkbox id="cod-charge" checked={currentRowData?.applyCodCharge} onCheckedChange={c => handleChange('applyCodCharge', !!c)} />
                                        <label htmlFor="cod-charge" className="text-sm font-medium">Apply 1% COD Charge</label>
                                    </div>
                                </div>
                                <div className="space-y-2"><Label>Notes</Label><Textarea value={currentRowData?.notes || ''} onChange={e => handleChange('notes', e.target.value)} className="rounded-xl min-h-[80px]" /></div>
                            </div>
                        )}
                    </div>
                    <DialogFooter className="gap-3">
                        <Button variant="ghost" onClick={handleCancel} className="rounded-xl uppercase text-[10px] font-black tracking-widest">Abort</Button>
                        <Button onClick={handleSave} disabled={isSaving} className="rounded-xl h-11 px-8 font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20">{isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Save Order</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    const dropshipperHeaders = [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Recipient', icon: User },
        { key: 'items', label: 'Items', icon: Package },
        { key: 'priceToReseller', label: 'Your Price', icon: DollarSign },
        { key: 'sellPrice', label: 'Sell Price', icon: TrendingUp },
        { key: 'deliveryCost', label: 'Logistics', icon: Truck },
        { key: 'deliveryStatus', label: 'Status', icon: Activity },
        { key: 'courierInfo', label: 'Courier', icon: Truck },
    ];

    const adminHeaders = [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Customer', icon: User },
        { key: 'items', label: 'Items', icon: Package },
        { key: 'resellerInfo', label: 'Store', icon: User },
        { key: 'courierInfo', label: 'Track ID', icon: Truck },
        { key: 'purchasePrice', label: 'Buy', icon: TrendingDown },
        { key: 'sellPrice', label: 'Sell', icon: TrendingUp },
        { key: 'deliveryCost', label: 'Logistics', icon: Truck },
        { key: 'profit', label: 'Net Gain', icon: DollarSign },
        { key: 'profitRatio', label: '%', icon: BadgePercent },
        { key: 'fraudCheck', label: '', icon: ShieldAlert },
        { key: 'smsStatus', label: '', icon: MessageSquare },
    ];

    const currentHeaders = user?.role === 'dropshipper' ? dropshipperHeaders : adminHeaders;

    const renderCell = (order: Order, field: string) => {
        if (field === 'priceToReseller') {
            const totalResellerPrice = order.items.reduce((sum, item) => sum + ((Number(item.priceToReseller) || 0) * item.quantity), 0);
            return <span className="font-semibold text-sm">৳{totalResellerPrice.toLocaleString()}</span>
        }
        if (field === 'resellerInfo') {
            const reseller = resellers?.find(r => r.userId === order.resellerId);
            return <span className="text-[10px] font-bold uppercase tracking-tighter opacity-60">{reseller?.storeName || 'Store'}</span>;
        }
        if (field === 'items') {
            const hasMore = order.items.length > 1;
            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className="text-xs truncate max-w-[150px] cursor-pointer hover:text-primary flex items-center font-medium tracking-tight">
                            <span>{order.items[0]?.name}</span>
                            {hasMore && <Badge variant="secondary" className="ml-1.5 h-4 px-1 text-[8px] font-bold">+{order.items.length - 1}</Badge>}
                        </div>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-4 rounded-2xl shadow-2xl border-none bg-card/95 backdrop-blur-xl">
                        <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-primary/60 mb-3">Item Details</p>
                        <ul className="space-y-3">
                            {order.items.map((item, idx) => (
                                <li key={idx} className="text-xs flex justify-between border-b border-muted pb-2 last:border-0 last:pb-0">
                                    <div className="flex flex-col"><span className="font-semibold tracking-tight">{item.name}</span><span className="text-[8px] uppercase opacity-40 font-medium">{item.color || 'No variation'}</span></div><span className="text-primary font-bold">x{item.quantity}</span>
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
                <Badge className={cn("rounded-lg border-none text-[9px] font-bold uppercase tracking-widest px-2 py-0.5", info.color)}>
                    {order.deliveryStatus}
                </Badge>
            );
        }
        if (field === 'courierInfo') {
            if (!order.courier) return <span className="text-[9px] font-bold opacity-30 tracking-widest uppercase">Unbooked</span>;
            return <span className="font-bold uppercase tracking-tighter text-[10px] text-primary hover:underline cursor-pointer" onClick={() => order.trackingUrl && window.open(order.trackingUrl, '_blank')}>{order.trackingId || 'PENDING'}</span>;
        }
        if (field === 'fraudCheck') {
            if (checkingFraudId === order.id) return <Loader2 className="h-4 w-4 animate-spin opacity-40" />;
            if (!order.fraudCheck) return '-';
            const indicator = order.fraudCheck.indicator || 'neutral';
            const cancelledCount = order.fraudCheck.totalParcelCount - order.fraudCheck.successfulParcelCount;
            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className={cn(
                            "px-2 py-0.5 rounded-full text-[9px] font-black text-white text-center shadow-lg cursor-pointer transition-all duration-300 hover:scale-110 backdrop-blur-md border border-white/20",
                            indicator === 'green' ? 'bg-emerald-500/80 shadow-emerald-500/40' : 
                            indicator === 'yellow' ? 'bg-amber-500/80 shadow-amber-500/40' : 
                            'bg-rose-500/80 shadow-rose-500/40'
                        )}>
                            {order.fraudCheck.successRate.toFixed(0)}%
                        </div>
                    </PopoverTrigger>
                    <PopoverContent side="top" className="bg-popover/90 backdrop-blur-xl text-popover-foreground border-none shadow-2xl p-4 z-[100] rounded-[1.5rem] w-64 animate-in fade-in zoom-in-95">
                        <div className="space-y-3">
                            <div className="flex items-center justify-between border-b border-border/30 pb-2">
                                <p className="font-black uppercase tracking-widest opacity-50 text-[10px]">Logistics Intel</p>
                                <Badge className={cn("text-[8px] font-black uppercase rounded-md border-none", indicator === 'green' ? "bg-emerald-500/20 text-emerald-600" : indicator === 'yellow' ? "bg-amber-500/20 text-amber-600" : "bg-rose-500/20 text-rose-600")}>{indicator}</Badge>
                            </div>
                            <div className="space-y-2 text-xs">
                                <p className="flex justify-between items-center"><span>Total Parcels:</span> <span className="font-bold">{order.fraudCheck.totalParcelCount}</span></p>
                                <p className="flex justify-between items-center text-emerald-600"><span>Successful Received:</span> <span className="font-black">{order.fraudCheck.successfulParcelCount}</span></p>
                                <p className="flex justify-between items-center text-rose-600"><span>Cancelled/Returned:</span> <span className="font-black">{cancelledCount}</span></p>
                            </div>
                            <Separator className="bg-border/30" />
                            <p className="text-[9px] italic opacity-50 text-center">Last synced: {new Date(order.fraudCheck.lastCheckedAt).toLocaleDateString()}</p>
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
                        "h-2.5 w-2.5 rounded-full border-2 border-background shadow-lg", 
                        status === 'Sent' ? 'bg-emerald-500 shadow-emerald-500/60 animate-pulse' : 
                        status === 'Failed' ? 'bg-rose-500 shadow-rose-500/60' : 
                        'bg-slate-300 shadow-slate-300/40'
                    )} />
                </div>
            );
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'profit'].includes(field)) return <span className="font-semibold tracking-tighter text-sm">৳{Number((order as any)[field] || 0).toLocaleString()}</span>;
        if (field === 'profitRatio') return <span className="font-medium text-muted-foreground text-xs">{Number(order.profitRatio).toFixed(1)}%</span>;
        if (field === 'date') return <span className="text-muted-foreground font-medium text-xs">{format(new Date(order.date), 'dd MMM')}</span>;
        return <span className="text-sm font-medium">{String((order as any)[field] || '')}</span>;
    };

    return (
        <TooltipProvider delayDuration={0}>
            <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[2rem] overflow-hidden">
                <CardHeader className="pb-6 p-8">
                    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                            <Button onClick={handleAddNew} size="sm" className="h-10 px-6 rounded-xl font-bold uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20"><PlusCircle className="mr-2 h-4 w-4" /> Create New Order</Button>
                            {isAdmin && <Button onClick={() => setIsScannerOpen(true)} variant="outline" size="sm" className="h-10 px-6 rounded-xl font-bold uppercase tracking-widest text-[10px] bg-background/50"><Barcode className="mr-2 h-4 w-4" /> Barcode Scan</Button>}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                            <div className="relative flex-1 lg:w-[300px]">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-50" />
                                <Input placeholder="Search records..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10 h-10 rounded-xl bg-background/50 border-none shadow-inner" />
                            </div>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className="h-10 px-4 bg-background/50 rounded-xl border-none shadow-inner flex items-center gap-3"><CalendarIcon className="h-4 w-4 text-primary/60" /><span className="text-[10px] font-bold uppercase tracking-widest">{dateRangeFilter?.from ? format(dateRangeFilter.from, "dd MMM") + (dateRangeFilter.to ? ` - ${format(dateRangeFilter.to, "dd MMM")}` : '') : "Timeline"}</span></Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0 rounded-3xl overflow-hidden border-none shadow-2xl" align="end"><AppCalendar initialFocus mode="range" defaultMonth={dateRangeFilter?.from} selected={dateRangeFilter as any} onSelect={(range: any) => setDateRangeFilter(range)} numberOfMonths={2} /></PopoverContent>
                            </Popover>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 rounded-2xl bg-muted/30 p-1.5 border border-border/50 overflow-x-auto mt-4">
                        <Button className={cn("h-8 flex-shrink-0 px-4 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all", getStatusFilterClass('all'))} size="sm" onClick={() => setStatusFilter('all')}>All Orders</Button>
                        {['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned'].map(s => (
                            <Button key={s} className={cn("h-8 flex-shrink-0 px-4 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all", getStatusFilterClass(s as DeliveryStatus))} size="sm" onClick={() => setStatusFilter(s as DeliveryStatus)}>{s}</Button>
                        ))}
                    </div>
                </CardHeader>
                <CardContent className="p-0 sm:p-8 pt-0">
                    {selectedRows.length > 0 && isAdmin && (
                        <div className="flex flex-wrap items-center gap-3 p-4 bg-primary/5 rounded-[1.5rem] border border-primary/20 mb-6 mx-4 sm:mx-0 animate-in fade-in zoom-in-95">
                            <Badge className="bg-primary text-primary-foreground font-bold px-4 py-1 rounded-xl text-[10px] tracking-widest">{selectedRows.length} RECORDS SELECTED</Badge>
                            <AlertDialog><AlertDialogTrigger asChild><Button variant="outline" size="sm" className="h-9 rounded-xl gap-2 font-bold uppercase text-[10px] tracking-widest bg-background"><Edit className="h-3.5 w-3.5" /> Bulk Edit</Button></AlertDialogTrigger>{renderBulkEditModal()}</AlertDialog>
                            <Button variant="outline" size="sm" onClick={() => setIsCourierDialogOpen(true)} className="h-9 rounded-xl gap-2 font-bold uppercase text-[10px] tracking-widest bg-background" disabled={isSendingToCourier}><Send className="h-3.5 w-3.5" /> Dispatch</Button>
                            <Button variant="ghost" size="sm" onClick={() => setSelectedRows([])} className="h-9 ml-auto text-[10px] font-bold uppercase tracking-widest opacity-50">Cancel</Button>
                        </div>
                    )}
                    <div className="overflow-x-auto">
                        <Table className="w-full">
                            <TableHeader>
                                <TableRow className="bg-slate-900 hover:bg-slate-900 border-none">
                                    <TableHead className="w-[50px] pl-6"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} /></TableHead>
                                    {currentHeaders.map(h => (
                                        <TableHead key={h.key} className="whitespace-nowrap text-[10px] font-black uppercase tracking-[0.2em] py-5 text-white">
                                            <div className="flex items-center gap-2">
                                                {h.icon && <h.icon className="h-3.5 w-3.5 text-primary" />}
                                                {h.label}
                                            </div>
                                        </TableHead>
                                    ))}
                                    <TableHead className="text-right pr-6 text-[10px] font-black uppercase tracking-widest text-white">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOrders.map(order => {
                                    const statusInfo = getStatusInfo(order.deliveryStatus);
                                    return (
                                        <TableRow key={order.id} className={cn("transition-all group border-b border-border/30 hover:bg-muted/30", statusInfo.rowColor)}>
                                            <TableCell className="pl-6"><Checkbox checked={selectedRows.includes(order.id)} onCheckedChange={(c) => handleRowSelect(order.id, !!c)} /></TableCell>
                                            {currentHeaders.map(h => (<TableCell key={h.key} className="py-5 text-sm whitespace-nowrap">{renderCell(order, h.key)}</TableCell>))}
                                            <TableCell className="text-right pr-6">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl hover:bg-muted focus:ring-0">
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-[220px] rounded-2xl bg-card/95 backdrop-blur-xl border-none shadow-2xl p-2 z-[150]">
                                                        <DropdownMenuItem onSelect={() => handleEdit(order)} className="rounded-xl h-10 font-semibold text-xs uppercase tracking-tight cursor-pointer"><Edit className="mr-3 h-4 w-4 opacity-50" /> Edit Order</DropdownMenuItem>
                                                        {isAdmin && <DropdownMenuItem onSelect={() => handleCheckFraud(order)} disabled={checkingFraudId === order.id} className="rounded-xl h-10 font-semibold text-xs uppercase tracking-tight cursor-pointer">{checkingFraudId === order.id ? <Loader2 className="mr-3 h-4 w-4 animate-spin" /> : <ShieldAlert className="mr-3 h-4 w-4 opacity-50" />}Fraud Check</DropdownMenuItem>}
                                                        <DropdownMenuItem onSelect={() => { setViewOrderData(order); setIsViewOrderOpen(true); }} className="rounded-xl h-10 font-semibold text-xs uppercase tracking-tight cursor-pointer"><View className="mr-3 h-4 w-4 opacity-50" /> View Order</DropdownMenuItem>
                                                        {isAdmin && <DropdownMenuItem onSelect={() => { setSelectedRows([order.id]); setIsCourierDialogOpen(true); }} className="rounded-xl h-10 font-semibold text-xs uppercase tracking-tight cursor-pointer"><Truck className="mr-3 h-4 w-4 opacity-50" /> Dispatch Parcel</DropdownMenuItem>}
                                                        <DropdownMenuItem onSelect={() => setInvoiceOrder(order)} className="rounded-xl h-10 font-semibold text-xs uppercase tracking-tight cursor-pointer"><FileText className="mr-3 h-4 w-4 opacity-50" /> View Invoice</DropdownMenuItem>
                                                        
                                                        {isAdmin && (
                                                            <>
                                                                <DropdownMenuSeparator className="bg-muted my-2" />
                                                                <DropdownMenuItem onSelect={() => handleSendSms(order)} className="rounded-xl h-10 font-semibold text-xs uppercase tracking-tight cursor-pointer"><MessageSquare className="mr-3 h-4 w-4 opacity-50" /> Send Status SMS</DropdownMenuItem>
                                                                <DropdownMenuSeparator className="bg-muted my-2" />
                                                                <DropdownMenuItem onSelect={() => handleDelete(order.id)} className="rounded-xl h-10 font-semibold text-xs uppercase tracking-tight text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Delete Order</DropdownMenuItem>
                                                            </>
                                                        )}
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
            <AlertDialog open={isCourierDialogOpen} onOpenChange={setIsCourierDialogOpen}>
                <AlertDialogContent className="rounded-[2rem] border-none shadow-2xl">
                    <AlertDialogHeader><AlertDialogTitle className="text-xl font-bold uppercase tracking-tighter">Logistics Approval</AlertDialogTitle><AlertDialogDescription className="text-sm font-medium">Proceed with sending {selectedRows.length} parcel(s) to <b>{selectedCourier}</b> logistics network?</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter className="pt-4 flex flex-row gap-3"><Button variant="ghost" onClick={() => setSelectedRows([])} disabled={isSendingToCourier} className="flex-1 h-12 rounded-xl uppercase text-[10px] font-bold tracking-widest">Abort</Button><Button onClick={handleSendToCourier} disabled={isSendingToCourier} className="flex-1 h-12 rounded-xl shadow-xl shadow-primary/20 uppercase text-[10px] font-bold tracking-widest">{isSendingToCourier && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Authorize Dispatch</Button></AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </TooltipProvider>
    );
}
