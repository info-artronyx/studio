
'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Upload, Download, FileSpreadsheet, FileUp, Edit, ChevronDown, Search, Barcode, MessageSquareQuote, Truck, Printer, Calendar, Package, Hash, TrendingUp, TrendingDown, Activity, Radio, Percent, DollarSign, BadgePercent, Factory, Share2, User, Phone, Mail, MapPin, Filter, List, ListX, PackageCheck, Hourglass, PackageX, RotateCcw, X, BotMessageSquare, AlertTriangle, ShieldQuestion, UserCheck, HelpCircle, Send, Link2, MessageSquare, AlertCircle, Sparkles, Loader2, Copy, View, CalendarIcon, ShieldAlert, ExternalLink } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import type { Order, Expense, InventoryItem, OrderItem, Supplier, DeliveryStatus, CashTransaction, Customer, Courier, AdCampaign, WhatsAppStatus, Reseller, User as AppUser, SMSStatus } from '@/types';
import { useToast } from "@/hooks/use-toast";
import InvoiceDialog from '@/components/dashboard/invoice-dialog';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { ProductSearchCombobox } from '@/components/dashboard/product-search-combobox';
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, writeBatch, onSnapshot, getDocs, query, where, orderBy, limit, updateDoc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { sendSms } from '@/lib/communication';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format, subDays } from 'date-fns';
import { AppCalendar } from '@/components/ui/app-calendar';
import dynamic from 'next/dynamic';

const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p>Loading scanner...</p>,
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
    
    const profitRatio = (status === 'Delivered' || status === 'Walk-in Customer') && sellTotal > 0 
        ? (orderProfit / sellTotal) * 100 
        : 0;
    
    return { purchasePrice: purchaseTotal, sellPrice: sellTotal, profit: orderProfit, resellerProfit, profitRatio, codCharge };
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
    
    useEffect(() => {
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        const unsubCustomers = onSnapshot(collection(db, 'customers'), (snapshot) => {
            setCustomers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer)));
        });
        return () => { unsubSuppliers(); unsubCustomers(); };
    }, []);

    const filteredOrders = useMemo(() => {
        let filtered = orders.map(o => ({ ...o, ...calculateDerivedFields(o) }));
        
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
                (order.customerName && order.customerName.toLowerCase().includes(q))
            );
        }
        
        return filtered.sort((a, b) => Number(b.invoiceId) - Number(a.invoiceId));
    }, [orders, searchQuery, statusFilter, dateRangeFilter, orderTypeFilter, user]);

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
        toast({ title: 'Preparing SMS...' });
        try {
            await sendSms({
                name: order.customerName,
                phone: order.customerContact,
                message: `Hello ${order.customerName}, your order #${order.invoiceId} is currently ${order.deliveryStatus}. Tracking: ${order.trackingId || 'N/A'}`
            });
            await updateDoc(doc(db, 'orders', order.id), { smsStatus: 'Sent' as SMSStatus });
            toast({ title: 'SMS Sent Successfully' });
        } catch (e) {
            console.error(e);
            await updateDoc(doc(db, 'orders', order.id), { smsStatus: 'Failed' as SMSStatus });
            toast({ variant: 'destructive', title: 'SMS Failed' });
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
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'Invoice', icon: Hash },
        { key: 'customerName', label: 'Customer', icon: User },
        { key: 'items', label: 'Product', icon: Package },
        { key: 'resellerInfo', label: 'Reseller', icon: User },
        { key: 'courierInfo', label: 'Courier', icon: Truck },
        { key: 'supplierName', label: 'Supplier', icon: Factory },
        { key: 'purchasePrice', label: 'Purchase', icon: TrendingDown },
        { key: 'sellPrice', label: 'Sell', icon: TrendingUp },
        { key: 'deliveryCost', label: 'DC', icon: Truck },
        { key: 'profit', label: 'Profit', icon: DollarSign },
        { key: 'profitRatio', label: 'Profit %', icon: BadgePercent },
        { key: 'fraudCheck', label: 'Check', icon: ShieldAlert },
        { key: 'smsStatus', label: 'SMS', icon: MessageSquare },
    ];

    const getStatusInfo = (status: DeliveryStatus) => {
        switch (status) {
            case 'Delivered': return { color: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300', icon: PackageCheck };
            case 'Processing': return { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300', icon: Hourglass };
            case 'Cancelled': return { color: 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300', icon: PackageX };
            case 'Returned': return { color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300', icon: RotateCcw };
            default: return { color: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300', icon: Package };
        }
    };

    const renderCell = (order: Order, field: string) => {
        if (field === 'resellerInfo') {
            const reseller = resellers?.find(r => r.userId === order.resellerId);
            return <span className="text-xs">{reseller?.storeName || 'Store'}</span>;
        }
        if (field === 'items') {
            return <span className="text-xs truncate max-w-[150px] block">{order.items.map(i => i.name).join(', ')}</span>;
        }
        if (field === 'fraudCheck') {
            const fc = order.fraudCheck;
            if (checkingFraudId === order.id) return <Loader2 className="h-4 w-4 animate-spin" />;
            if (!fc) return '-';
            return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold text-white", fc.indicator === 'green' ? 'bg-green-500' : fc.indicator === 'yellow' ? 'bg-yellow-500' : 'bg-red-500')}>
                                {fc.successRate.toFixed(0)}%
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>{fc.successfulParcelCount} Delivered / {fc.totalParcelCount} Total</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
        if (field === 'smsStatus') {
            const color = order.smsStatus === 'Sent' ? 'bg-green-500' : order.smsStatus === 'Failed' ? 'bg-red-500' : 'bg-muted';
            return <div className={cn("h-2.5 w-2.5 rounded-full mx-auto", color)} />;
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'profit'].includes(field)) {
            return `৳${Number((order as any)[field] || 0).toLocaleString()}`;
        }
        if (field === 'profitRatio') return `${Number(order.profitRatio).toFixed(1)}%`;
        if (field === 'date') return new Date(order.date).toLocaleDateString('en-CA');
        return String((order as any)[field] || '');
    };

    return (
        <TooltipProvider>
            <Card>
                <CardHeader>
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                            <CardTitle>Order Management</CardTitle>
                            <CardDescription>Track and manage sales lifecycle.</CardDescription>
                        </div>
                        <Button onClick={() => setIsScannerOpen(true)} variant="outline" size="sm">
                            <Barcode className="mr-2 h-4 w-4" /> Barcode Search
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col sm:flex-row gap-2 mb-4">
                        <div className="relative flex-1">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Search invoice or customer..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-8" />
                        </div>
                        <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
                            <SelectTrigger className="w-full sm:w-[180px]"><SelectValue placeholder="Status" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Status</SelectItem>
                                <SelectItem value="Processing">Processing</SelectItem>
                                <SelectItem value="Delivered">Delivered</SelectItem>
                                <SelectItem value="Cancelled">Cancelled</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="overflow-x-auto rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[40px]"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} /></TableHead>
                                    {adminHeaders.map(h => <TableHead key={h.key} className="whitespace-nowrap text-[11px] font-bold uppercase tracking-tight">{h.label}</TableHead>)}
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOrders.map(order => (
                                    <TableRow key={order.id}>
                                        <TableCell><Checkbox checked={selectedRows.includes(order.id)} onCheckedChange={(c) => handleRowSelect(order.id, !!c)} /></TableCell>
                                        {adminHeaders.map(h => <TableCell key={h.key} className="py-2">{renderCell(order, h.key)}</TableCell>)}
                                        <TableCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuPortal>
                                                    <DropdownMenuContent align="end" className="w-[180px]">
                                                        <DropdownMenuLabel>Manage Order</DropdownMenuLabel>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem onSelect={() => handleEdit(order)}><Edit className="mr-2 h-4 w-4" /> Edit Details</DropdownMenuItem>
                                                        <DropdownMenuItem onSelect={() => handleCheckFraud(order)}><ShieldAlert className="mr-2 h-4 w-4" /> Check Fraud</DropdownMenuItem>
                                                        <DropdownMenuItem onSelect={() => { setViewOrderData(order); setIsViewOrderOpen(true); }}><View className="mr-2 h-4 w-4" /> View Order</DropdownMenuItem>
                                                        <DropdownMenuItem onSelect={() => { setSelectedRows([order.id]); setIsCourierDialogOpen(true); }}><Truck className="mr-2 h-4 w-4" /> Send Courier</DropdownMenuItem>
                                                        <DropdownMenuItem onSelect={() => setInvoiceOrder(order)}><FileText className="mr-2 h-4 w-4" /> Generate Invoice</DropdownMenuItem>
                                                        <DropdownMenuItem onSelect={() => handleSendSmsAction(order)}><MessageSquare className="mr-2 h-4 w-4" /> Send SMS</DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem onSelect={() => handleDelete(order.id)} className="text-destructive focus:text-destructive focus:bg-destructive/10"><Trash2 className="mr-2 h-4 w-4" /> Delete Order</DropdownMenuItem>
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
            {invoiceOrder && <InvoiceDialog isOpen={!!invoiceOrder} onOpenChange={() => setInvoiceOrder(null)} order={invoiceOrder} resellers={resellers} />}
            {isScannerOpen && <BarcodeScannerDialog isOpen={isScannerOpen} onOpenChange={setIsScannerOpen} onScan={onBarcodeScanned} />}
        </TooltipProvider>
    );
}
