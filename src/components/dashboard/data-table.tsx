
'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Edit, ChevronDown, Search, Barcode, Truck, Printer, Calendar, Package, Hash, TrendingUp, TrendingDown, Activity, DollarSign, BadgePercent, Factory, User, Phone, Mail, MapPin, Filter, List, PackageCheck, Hourglass, PackageX, RotateCcw, X, ShieldQuestion, UserCheck, Send, Link2, MessageSquare, AlertCircle, Sparkles, Loader2, Copy, View, CalendarIcon, ShieldAlert } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import type { Order, Expense, InventoryItem, OrderItem, Supplier, DeliveryStatus, CashTransaction, Customer, Courier, WhatsAppStatus, Reseller, User as AppUser, SMSStatus } from '@/types';
import { useToast } from "@/hooks/use-toast";
import InvoiceDialog from '@/components/dashboard/invoice-dialog';
import { db } from '@/lib/firebase';
import { doc, setDoc, deleteDoc, collection, writeBatch, onSnapshot, getDocs, query, where, orderBy, limit, updateDoc } from 'firebase/firestore';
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
    
    const profitRatio = (status === 'Delivered' || status === 'Walk-in Customer') && sellTotal > 0 ? (orderProfit / sellTotal) * 100 : 0;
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
    const [dateRangeFilter, setDateRangeFilter] = useState<{from: Date | undefined, to: Date | undefined}>({ from: subDays(new Date(), 7), to: new Date() });
    const [isCheckingFraud, setIsCheckingFraud] = useState<string | null>(null);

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
        if (user?.role === 'dropshipper') filtered = filtered.filter(o => o.resellerId === user.id);
        else if (orderTypeFilter) {
            if (orderTypeFilter === 'retail') filtered = filtered.filter(o => !o.type || o.type === 'retail');
            else filtered = filtered.filter(o => o.type === orderTypeFilter);
        }
        if (statusFilter !== 'all') filtered = filtered.filter(o => o.deliveryStatus === statusFilter);
        if (dateRangeFilter?.from) {
            const toDate = dateRangeFilter.to ? new Date(dateRangeFilter.to) : new Date(dateRangeFilter.from);
            toDate.setHours(23, 59, 59, 999);
            filtered = filtered.filter(o => {
                const d = new Date(o.date);
                return d >= dateRangeFilter.from! && d <= toDate;
            });
        }
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            filtered = filtered.filter(o => String(o.invoiceId).toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q) || o.customerContact.includes(q));
        }
        return filtered.sort((a, b) => Number(b.invoiceId) - Number(a.invoiceId));
    }, [orders, searchQuery, statusFilter, dateRangeFilter, orderTypeFilter, user]);

    const handleEdit = (order: Order) => {
        setEditingRowId(order.id);
        setCurrentRowData(JSON.parse(JSON.stringify(order)));
    };

    const handleCancel = () => {
        setEditingRowId(null);
        setCurrentRowData(null);
    };

    const handleCheckFraud = async (order: Order) => {
        if (!order.customerContact) return;
        setIsCheckingFraud(order.id);
        try {
            const res = await fetch('/api/check-fraud', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId: order.id, phone: order.customerContact }),
            });
            const data = await res.json();
            if (res.ok) await updateDoc(doc(db, 'orders', order.id), { fraudCheck: data });
            toast({ title: 'Fraud Check Complete' });
        } catch (e) { toast({ variant: 'destructive', title: 'Check Failed' }); }
        finally { setIsCheckingFraud(null); }
    };

    const handleDelete = async (id: string) => {
        await deleteDoc(doc(db, 'orders', id));
        toast({ title: 'Order Deleted' });
    };

    const handleSendSms = async (order: Order) => {
        toast({ title: 'Preparing SMS...' });
        try {
            await sendSms({ name: order.customerName, phone: order.customerContact, message: `Order #${order.invoiceId} update: ${order.deliveryStatus}` });
            await updateDoc(doc(db, 'orders', order.id), { smsStatus: 'Sent' as SMSStatus });
            toast({ title: 'SMS Sent Successfully' });
        } catch (e) { 
            console.error(e);
            toast({ variant: 'destructive', title: 'SMS Failed' }); 
        }
    };

    const onBarcodeScanned = (barcode: string) => {
        setIsScannerOpen(false);
        setSearchQuery(barcode);
        toast({ title: "Barcode Scanned", description: `Searching for: ${barcode}` });
    };

    const renderCell = (order: Order, field: string) => {
        if (field === 'deliveryStatus') {
            const status = order.deliveryStatus;
            return <span className={cn("px-2 py-1 rounded-full text-[10px] font-bold uppercase", status === 'Delivered' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700')}>{status}</span>;
        }
        if (field === 'fraudCheck') {
            const fc = order.fraudCheck;
            if (isCheckingFraud === order.id) return <Loader2 className="h-4 w-4 animate-spin" />;
            if (!fc) return <span className="text-muted-foreground">-</span>;
            return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold cursor-help", fc.indicator === 'green' ? 'bg-green-500 text-white' : 'bg-red-500 text-white')}>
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
            const s = order.smsStatus;
            const color = s === 'Sent' ? 'bg-green-500' : s === 'Failed' ? 'bg-red-500' : 'bg-muted';
            return <div className={cn("h-2.5 w-2.5 rounded-full mx-auto", color)} />;
        }
        return String((order as any)[field] || '-');
    };

    return (
        <TooltipProvider>
            <Card className="border-none shadow-none">
                <CardHeader className="px-0">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <CardTitle>Order Ledger</CardTitle>
                        <Button onClick={() => setIsScannerOpen(true)} variant="outline" size="sm" className="w-full sm:w-auto">
                            <Barcode className="mr-2 h-4 w-4" /> Scan Barcode
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="px-0">
                    <div className="flex flex-col sm:flex-row gap-2 mb-4">
                        <div className="relative flex-1">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Search invoice, customer..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-8" />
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
                    <div className="rounded-md border overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Invoice</TableHead>
                                    <TableHead>Customer</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Fraud</TableHead>
                                    <TableHead className="text-center">SMS</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOrders.map(o => (
                                    <TableRow key={o.id}>
                                        <TableCell className="font-bold">#{o.invoiceId}</TableCell>
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="font-medium text-sm">{o.customerName}</span>
                                                <span className="text-[10px] text-muted-foreground">{o.customerContact}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>{renderCell(o, 'deliveryStatus')}</TableCell>
                                        <TableCell>{renderCell(o, 'fraudCheck')}</TableCell>
                                        <TableCell>{renderCell(o, 'smsStatus')}</TableCell>
                                        <TableCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuPortal>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onSelect={() => handleEdit(o)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                                        <DropdownMenuItem onSelect={() => handleCheckFraud(o)}><ShieldAlert className="mr-2 h-4 w-4" /> Check Fraud</DropdownMenuItem>
                                                        <DropdownMenuItem onSelect={() => setInvoiceOrder(o)}><FileText className="mr-2 h-4 w-4" /> Invoice</DropdownMenuItem>
                                                        <DropdownMenuItem onSelect={() => handleSendSms(o)}><MessageSquare className="mr-2 h-4 w-4" /> Send SMS</DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem onSelect={() => handleDelete(o.id)} className="text-red-600 focus:text-red-600"><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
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
