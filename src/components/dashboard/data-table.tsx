
'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Edit, Search, Barcode, Truck, Printer, Calendar, Package, Hash, TrendingUp, TrendingDown, Activity, DollarSign, BadgePercent, User, Phone, Filter, List, PackageCheck, Hourglass, PackageX, RotateCcw, X, ShieldQuestion, UserCheck, Send, MessageSquare, AlertCircle, Loader2, View, CalendarIcon, ShieldAlert, Sparkles, MapPin, Copy, ExternalLink } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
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
            
            let template = '';
            if (effectiveStatus === 'Unapproved') {
                template = "Hi {{name}}, We’ve received your order ({{order_id}}) for {{product_list}}.\nTo confirm and get fast delivery, please confirm now on WhatsApp: wa.me/8801615923340\nWe’re ready to process your order!\nThanks for choosing {{brand}} ❤";
            } else {
                template = smsConfig?.statusTemplates?.[effectiveStatus] || smsConfig?.template || "Hello {{name}}, your order #{{order_id}} is {{status}}.";
            }
            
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

    const getStatusFilterClass = (status: DeliveryStatus | 'all') => {
        if (statusFilter !== status) return 'bg-muted text-muted-foreground hover:bg-muted/80';
        if (status === 'all') return 'bg-primary text-primary-foreground shadow-lg shadow-primary/20';
        
        const info = getStatusInfo(status as DeliveryStatus);
        return `${info.solidColor} text-white shadow-lg`;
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
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto rounded-[2rem]">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-black uppercase tracking-tighter">{currentRowData?.id ? 'Edit Order Protocol' : 'Initiate New Order'}</DialogTitle>
                        <DialogDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Invoice ID: {currentRowData?.invoiceId} {currentReseller && `| Store: ${currentReseller.storeName}`}</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-6 py-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Recipient Name</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} className="rounded-xl h-11" /></div>
                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Contact Terminal</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} className="rounded-xl h-11" /></div>
                            <div className="md:col-span-2 space-y-2">
                                <Label className="text-[10px] uppercase font-black opacity-60">Delivery Coordinates</Label>
                                <Input value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} className="rounded-xl h-11" />
                            </div>
                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Entry Date</Label><Input type="date" value={currentRowData?.date || ''} onChange={(e) => handleChange('date', e.target.value)} className="rounded-xl h-11" /></div>
                            {!isDropshipperView && (
                                <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Transmission Status</Label>
                                    <Select value={currentRowData?.deliveryStatus} onValueChange={(val: DeliveryStatus) => handleChange('deliveryStatus', val)}>
                                        <SelectTrigger className="rounded-xl h-11"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            {['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned', 'Walk-in Customer'].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                        <Separator />
                        <div className="space-y-4">
                            <Label className="text-[10px] uppercase font-black opacity-60">Manifest Items</Label>
                            {currentRowData?.items?.map((item) => (
                                <div key={item.id} className="grid grid-cols-12 gap-3 mb-2 items-center p-4 rounded-2xl bg-muted/20 border border-border/50 transition-all hover:border-primary/30">
                                    <div className="col-span-12 lg:col-span-5 space-y-2">
                                        {customProductFlags[item.id] ? (
                                            <Input placeholder="Product Title" value={item.name} onChange={e => handleItemChange(item.id, 'name', e.target.value)} className="h-10 rounded-xl" />
                                        ) : (
                                            <ProductSearchCombobox inventory={inventory} value={item.name} onSelect={(p) => handleProductSelect(item.id, p)} isDropshipOnly={isDropshipperView} />
                                        )}
                                        {!isDropshipperView && (
                                            <div className="flex items-center space-x-2 px-1">
                                                <Checkbox id={`custom-product-${item.id}`} checked={!!customProductFlags[item.id]} onCheckedChange={(checked) => setCustomProductFlags(prev => ({ ...prev, [item.id]: !!checked}))}/>
                                                <label htmlFor={`custom-product-${item.id}`} className="text-[10px] font-black uppercase tracking-tighter text-primary">New Protocol</label>
                                            </div>
                                        )}
                                    </div>
                                    <div className="col-span-12 lg:col-span-7 grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
                                        <div className="space-y-1"><Label className="text-[9px] uppercase font-black opacity-40">Qty</Label><Input type="number" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-10 text-center rounded-xl font-bold" /></div>
                                        <div className="space-y-1"><Label className="text-[9px] uppercase font-black opacity-40">Sell</Label><Input type="number" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-10 rounded-xl font-bold" /></div>
                                        {isDropshipperView ? (
                                            <div className="space-y-1"><Label className="text-[9px] uppercase font-black opacity-40">Your Price</Label><Input type="number" value={item.priceToReseller || ''} disabled className="h-10 rounded-xl bg-primary/5 font-bold text-primary" /></div>
                                        ) : (
                                            <div className="space-y-1"><Label className="text-[9px] uppercase font-black opacity-40">Buy</Label><Input type="number" value={item.purchasePrice} onChange={e => handleItemChange(item.id, 'purchasePrice', e.target.value)} className="h-10 rounded-xl font-bold" /></div>
                                        )}
                                        <div className="flex justify-end pb-1"><Button size="icon" variant="ghost" className="h-9 w-9 text-destructive hover:bg-destructive/10 rounded-xl" onClick={() => handleRemoveItem(item.id)} disabled={(currentRowData?.items?.length || 0) <= 1}><Trash2 className="h-4 w-4" /></Button></div>
                                    </div>
                                </div>
                            ))}
                            <div className="flex flex-wrap gap-2 items-center pt-2">
                                <Button variant="outline" size="sm" onClick={handleAddItem} className="rounded-xl h-9 text-[10px] font-black uppercase tracking-widest border-dashed"><PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Append Item</Button>
                                {!isDropshipperView && <Button variant="outline" size="sm" onClick={() => setIsScannerOpen(true)} className="rounded-xl h-9 text-[10px] font-black uppercase tracking-widest border-dashed"><Barcode className="mr-1.5 h-3.5 w-3.5" /> Sensor Scan</Button>}
                            </div>
                        </div>
                        <Separator />
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Logistics Payload</Label><Input type="number" value={currentRowData?.deliveryCost || 0} onChange={e => handleChange('deliveryCost', e.target.value)} className="h-11 rounded-xl" />
                                <div className="flex items-center space-x-2 mt-2 px-1"><Checkbox id="deduct-delivery" checked={currentRowData?.deductDeliveryCost} onCheckedChange={c => handleChange('deductDeliveryCost', !!c)} /><label htmlFor="deduct-delivery" className="text-[10px] font-black uppercase tracking-tighter opacity-60">Deduct From Profit</label></div>
                            </div>
                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Advance Credit</Label><Input type="number" value={currentRowData?.advancePayment || 0} onChange={e => handleChange('advancePayment', e.target.value)} className="h-11 rounded-xl" />
                                {isDropshipperView && <Button variant="secondary" onClick={() => window.open('https://shop.bkash.com/artronyx01615923340/paymentlink/', '_blank')} className="w-full mt-2 rounded-xl h-9 bg-pink-500 hover:bg-pink-600 text-white text-[9px] font-black uppercase tracking-widest"><ExternalLink className="mr-2 h-3 w-3" /> Execute bKash Transfer</Button>}
                            </div>
                            <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Internal Notes</Label><Textarea placeholder="Contextual data..." value={currentRowData?.notes || ''} onChange={e => handleChange('notes', e.target.value)} className="h-11 min-h-[44px] rounded-xl" /></div>
                        </div>
                        <div className="flex flex-wrap gap-6 pt-4 border-t">
                            <div className="flex items-center space-x-2"><Checkbox id="exchange-parcel" checked={currentRowData?.isExchange} onCheckedChange={c => handleChange('isExchange', !!c)} /><label htmlFor="exchange-parcel" className="text-sm font-black uppercase tracking-tighter text-primary">Logistics Exchange</label></div>
                            {!isDropshipperView && (
                                <div className="flex items-center space-x-2"><Checkbox id="cod-charge" checked={currentRowData?.applyCodCharge} onCheckedChange={c => handleChange('applyCodCharge', !!c)} /><label htmlFor="cod-charge" className="text-sm font-black uppercase tracking-tighter opacity-60">Apply 1% Settlement Fee</label></div>
                            )}
                        </div>
                    </div>
                    <DialogFooter className="bg-muted/30 p-6 -mx-6 -mb-6 border-t rounded-b-[2rem]">
                        <Button variant="ghost" onClick={handleCancel} className="h-12 rounded-2xl uppercase text-[10px] font-black tracking-widest">Abort</Button>
                        <Button onClick={handleSave} disabled={isSaving} className="h-12 px-10 rounded-2xl shadow-xl shadow-primary/20 uppercase text-[10px] font-black tracking-widest">{isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Finalize Record</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    const dropshipperHeaders = [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Recipient', icon: User },
        { key: 'items', label: 'Manifest', icon: Package },
        { key: 'priceToReseller', label: 'Your Price', icon: DollarSign },
        { key: 'sellPrice', label: 'Sell Price', icon: TrendingUp },
        { key: 'deliveryCost', label: 'Logistics', icon: Truck },
        { key: 'deliveryStatus', label: 'Protocol', icon: Activity },
        { key: 'courierInfo', label: 'Courier', icon: Truck },
    ];

    const adminHeaders = [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Customer', icon: User },
        { key: 'items', label: 'Manifest', icon: Package },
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
            return <span className="font-bold">৳{totalResellerPrice.toLocaleString()}</span>
        }
        if (field === 'resellerInfo') {
            const reseller = resellers?.find(r => r.userId === order.resellerId);
            return <span className="text-[10px] font-black uppercase tracking-tighter opacity-60">{reseller?.storeName || 'Store'}</span>;
        }
        if (field === 'items') {
            const hasMore = order.items.length > 1;
            return (
                <Popover>
                    <PopoverTrigger asChild>
                        <div className="text-xs truncate max-w-[150px] cursor-pointer hover:text-primary flex items-center font-bold tracking-tight">
                            <span>{order.items[0]?.name}</span>
                            {hasMore && <Badge variant="secondary" className="ml-1.5 h-4 px-1 text-[8px] font-black">+{order.items.length - 1}</Badge>}
                        </div>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-4 rounded-2xl shadow-2xl border-none bg-card/95 backdrop-blur-xl">
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-primary/60 mb-3">Manifest Itemization</p>
                        <ul className="space-y-3">
                            {order.items.map((item, idx) => (
                                <li key={idx} className="text-xs flex justify-between border-b border-muted pb-2 last:border-0 last:pb-0">
                                    <div className="flex flex-col"><span className="font-black tracking-tight">{item.name}</span><span className="text-[8px] uppercase opacity-40 font-bold">{item.color || 'No variation'}</span></div><span className="text-primary font-black">x{item.quantity}</span>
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
                <Badge className={cn("rounded-lg border-none text-[9px] font-black uppercase tracking-widest px-2 py-0.5", info.color)}>
                    {order.deliveryStatus}
                </Badge>
            );
        }
        if (field === 'courierInfo') {
            if (!order.courier) return <span className="text-[9px] font-black opacity-30 tracking-widest uppercase">Unbooked</span>;
            const displayId = order.trackingId || 'PENDING';
            return (
                <span className={cn("font-black uppercase tracking-tighter text-[10px]", order.trackingUrl ? "text-primary hover:underline cursor-pointer" : "text-muted-foreground")} onClick={() => order.trackingUrl && window.open(order.trackingUrl, '_blank')}>
                    {displayId}
                </span>
            );
        }
        if (field === 'fraudCheck') {
            const fc = order.fraudCheck;
            if (checkingFraudId === order.id) return <Loader2 className="h-4 w-4 animate-spin opacity-40" />;
            if (!fc) return '-';
            const indicator = fc.indicator || 'neutral';
            return (
                <div className={cn("px-2 py-0.5 rounded-full text-[9px] font-black text-white text-center shadow-lg", indicator === 'green' ? 'bg-emerald-500' : indicator === 'yellow' ? 'bg-amber-500' : 'bg-rose-500')}>
                    {fc.successRate.toFixed(0)}%
                </div>
            );
        }
        if (field === 'smsStatus') {
            const status = order.smsStatus || 'Pending';
            const color = status === 'Sent' ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.6)]' : status === 'Failed' ? 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.6)]' : 'bg-slate-300';
            return <div className={cn("h-2 w-2 rounded-full mx-auto border-2 border-background", color)} title={`SMS: ${status}`} />;
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'profit'].includes(field)) {
            return <span className="font-black tracking-tighter">৳{Number((order as any)[field] || 0).toLocaleString()}</span>;
        }
        if (field === 'profitRatio') return <span className="font-bold text-muted-foreground">{Number(order.profitRatio).toFixed(1)}%</span>;
        if (field === 'date') return <span className="text-muted-foreground font-medium">{format(new Date(order.date), 'dd MMM')}</span>;
        return String((order as any)[field] || '');
    };

    return (
        <TooltipProvider delayDuration={0}>
            <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[2rem] overflow-hidden">
                <CardHeader className="pb-6 p-8">
                    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                            <Button onClick={handleAddNew} size="sm" className="h-10 px-6 rounded-xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20"><PlusCircle className="mr-2 h-4 w-4" /> Initiate Protocol</Button>
                            {isAdmin && <Button onClick={() => setIsScannerOpen(true)} variant="outline" size="sm" className="h-10 px-6 rounded-xl font-black uppercase tracking-widest text-[10px] bg-background/50"><Barcode className="mr-2 h-4 w-4" /> Sensor Scan</Button>}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                            <div className="relative flex-1 lg:w-[300px]">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-50" />
                                <Input placeholder="Search records..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10 h-10 rounded-xl bg-background/50 border-none shadow-inner" />
                            </div>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className="h-10 px-4 bg-background/50 rounded-xl border-none shadow-inner flex items-center gap-3"><CalendarIcon className="h-4 w-4 text-primary/60" /><span className="text-[10px] font-black uppercase tracking-widest">{dateRangeFilter?.from ? format(dateRangeFilter.from, "dd MMM") + (dateRangeFilter.to ? ` - ${format(dateRangeFilter.to, "dd MMM")}` : '') : "Timeline"}</span></Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0 rounded-3xl overflow-hidden border-none shadow-2xl" align="end"><AppCalendar initialFocus mode="range" defaultMonth={dateRangeFilter?.from} selected={dateRangeFilter as any} onSelect={(range: any) => setDateRangeFilter(range)} numberOfMonths={2} /></PopoverContent>
                            </Popover>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 rounded-2xl bg-muted/30 p-1.5 border border-border/50 overflow-x-auto mt-4">
                        <Button className={cn("h-8 flex-shrink-0 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all", getStatusFilterClass('all'))} size="sm" onClick={() => setStatusFilter('all')}>All Protocols</Button>
                        {['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned'].map(s => (
                            <Button key={s} className={cn("h-8 flex-shrink-0 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all", getStatusFilterClass(s as DeliveryStatus))} size="sm" onClick={() => setStatusFilter(s as DeliveryStatus)}>{s}</Button>
                        ))}
                    </div>
                </CardHeader>
                <CardContent className="p-0 sm:p-8 pt-0">
                    {selectedRows.length > 0 && isAdmin && (
                        <div className="flex flex-wrap items-center gap-3 p-4 bg-primary/5 rounded-[1.5rem] border border-primary/20 mb-6 mx-4 sm:mx-0 animate-in fade-in zoom-in-95">
                            <Badge className="bg-primary text-primary-foreground font-black px-4 py-1 rounded-xl text-[10px] tracking-widest">{selectedRows.length} RECORDS SELECTED</Badge>
                            <AlertDialog><AlertDialogTrigger asChild><Button variant="outline" size="sm" className="h-9 rounded-xl gap-2 font-black uppercase text-[10px] tracking-widest bg-background"><Edit className="h-3.5 w-3.5" /> Bulk Protocol</Button></AlertDialogTrigger>{renderBulkEditModal()}</AlertDialog>
                            <Button variant="outline" size="sm" onClick={() => setIsCourierDialogOpen(true)} className="h-9 rounded-xl gap-2 font-black uppercase text-[10px] tracking-widest bg-background" disabled={isSendingToCourier}><Send className="h-3.5 w-3.5" /> Dispatch</Button>
                            <Button variant="outline" size="sm" onClick={() => setIsBulkSmsOpen(true)} className="h-9 rounded-xl gap-2 font-black uppercase text-[10px] tracking-widest bg-background"><MessageSquare className="h-3.5 w-3.5" /> SMS Hub</Button>
                            <Button variant="ghost" size="sm" onClick={() => setSelectedRows([])} className="h-9 ml-auto text-[10px] font-black uppercase tracking-widest opacity-50">Cancel</Button>
                        </div>
                    )}
                    <div className="overflow-x-auto">
                        <Table className="w-full">
                            <TableHeader>
                                <TableRow className="bg-muted/20 hover:bg-muted/20 border-none">
                                    <TableHead className="w-[50px] pl-6"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} /></TableHead>
                                    {currentHeaders.map(h => (<TableHead key={h.key} className="whitespace-nowrap text-[10px] font-black uppercase tracking-[0.2em] py-5 opacity-40"><div className="flex items-center gap-2">{h.label}</div></TableHead>))}
                                    <TableHead className="text-right pr-6 opacity-40 text-[10px] font-black uppercase tracking-widest">Actions</TableHead>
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
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl hover:bg-muted"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuPortal>
                                                        <DropdownMenuContent align="end" className="w-[200px] rounded-2xl bg-card/95 backdrop-blur-xl border-none shadow-2xl p-2">
                                                            <DropdownMenuItem onSelect={() => handleEdit(order)} className="rounded-xl h-10 font-bold text-xs uppercase tracking-tight"><Edit className="mr-3 h-4 w-4 opacity-50" /> Modify Protocol</DropdownMenuItem>
                                                            {isAdmin && <DropdownMenuItem onSelect={() => handleCheckFraud(order)} disabled={checkingFraudId === order.id} className="rounded-xl h-10 font-bold text-xs uppercase tracking-tight">{checkingFraudId === order.id ? <Loader2 className="mr-3 h-4 w-4 animate-spin" /> : <ShieldAlert className="mr-3 h-4 w-4 opacity-50" />}Security Scan</DropdownMenuItem>}
                                                            <DropdownMenuItem onSelect={() => { setViewOrderData(order); setIsViewOrderOpen(true); }} className="rounded-xl h-10 font-bold text-xs uppercase tracking-tight"><View className="mr-3 h-4 w-4 opacity-50" /> Expand Record</DropdownMenuItem>
                                                            {isAdmin && <DropdownMenuItem onSelect={() => { setSelectedRows([order.id]); setIsCourierDialogOpen(true); }} className="rounded-xl h-10 font-bold text-xs uppercase tracking-tight"><Truck className="mr-3 h-4 w-4 opacity-50" /> Dispatch Parcel</DropdownMenuItem>}
                                                            <DropdownMenuItem onSelect={() => setInvoiceOrder(order)} className="rounded-xl h-10 font-bold text-xs uppercase tracking-tight"><FileText className="mr-3 h-4 w-4 opacity-50" /> View Invoice</DropdownMenuItem>
                                                            <DropdownMenuItem onSelect={() => handleSendSmsAction(order)} className="rounded-xl h-10 font-bold text-xs uppercase tracking-tight"><MessageSquare className="mr-3 h-4 w-4 opacity-50" /> Send Protocol</DropdownMenuItem>
                                                            <DropdownMenuSeparator className="bg-muted my-2" /><DropdownMenuItem onSelect={() => handleDelete(order.id)} className="rounded-xl h-10 font-bold text-xs uppercase tracking-tight text-destructive focus:text-destructive focus:bg-destructive/10"><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Purge Entry</DropdownMenuItem>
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
            <Dialog open={isBulkSmsOpen} onOpenChange={(open) => { setIsBulkSmsOpen(open); if(!open) setBulkSmsMessage(''); }}>
                <DialogContent className="rounded-[2rem] max-w-lg border-none shadow-2xl">
                    <DialogHeader><DialogTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-3"><div className="p-2 rounded-xl bg-primary/10"><MessageSquare className="h-5 w-5 text-primary" /></div> SMS Command Hub</DialogTitle><DialogDescription className="text-[10px] font-black uppercase tracking-widest opacity-50">Target Population: {selectedRows.length} Recipients</DialogDescription></DialogHeader>
                    <div className="py-6 space-y-4"><Label className="text-[10px] uppercase font-black opacity-60">Payload Context</Label><Textarea placeholder="Construct transmission message..." value={bulkSmsMessage} onChange={e => setBulkSmsMessage(e.target.value)} rows={6} className="rounded-2xl bg-muted/30 border-none shadow-inner p-4 text-sm font-medium" /></div>
                    <DialogFooter className="bg-muted/30 -mx-6 -mb-6 p-6 border-t flex flex-row gap-3"><Button variant="ghost" onClick={() => setIsBulkSmsOpen(false)} className="flex-1 h-12 rounded-xl uppercase text-[10px] font-black tracking-widest">Abort</Button><Button onClick={handleSendBulkSms} disabled={isSendingSms || !bulkSmsMessage.trim()} className="flex-1 h-12 rounded-xl shadow-xl shadow-primary/20 uppercase text-[10px] font-black tracking-widest">{isSendingSms ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Execute Broadcast</Button></DialogFooter>
                </DialogContent>
            </Dialog>
            <AlertDialog open={isCourierDialogOpen} onOpenChange={setIsCourierDialogOpen}>
                <AlertDialogContent className="rounded-[2rem] border-none shadow-2xl">
                    <AlertDialogHeader><AlertDialogTitle className="text-xl font-black uppercase tracking-tighter">Logistics Authorization</AlertDialogTitle><AlertDialogDescription className="text-sm font-medium">Proceed with sending {selectedRows.length} parcel(s) to <b>{selectedCourier}</b> logistics network?</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter className="pt-4 flex flex-row gap-3">
                        <Button variant="ghost" onClick={() => setSelectedRows([])} disabled={isSendingToCourier} className="flex-1 h-12 rounded-xl uppercase text-[10px] font-black tracking-widest">Abort</Button>
                        <Button onClick={handleSendToCourier} disabled={isSendingToCourier} className="flex-1 h-12 rounded-xl shadow-xl shadow-primary/20 uppercase text-[10px] font-black tracking-widest">{isSendingToCourier && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Authorize Dispatch</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </TooltipProvider>
    );
}
