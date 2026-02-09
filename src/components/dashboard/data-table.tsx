
'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Upload, Download, FileSpreadsheet, FileUp, Edit, ChevronDown, Search, Barcode, MessageSquareQuote, Truck, Printer, Calendar, Package, Hash, TrendingUp, TrendingDown, Activity, Radio, Percent, DollarSign, BadgePercent, Factory, Share2, User, Phone, Mail, MapPin, Filter, List, ListX, PackageCheck, Hourglass, PackageX, RotateCcw, X, BotMessageSquare, AlertTriangle, ShieldQuestion, UserCheck, HelpCircle, Send, Link2, MessageSquare, AlertCircle, Sparkles, Loader2, Copy, View, CalendarIcon, ShieldAlert, ExternalLink, Palette } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import type { Order, Expense, InventoryItem, OrderItem, Supplier, DeliveryStatus, CashTransaction, Customer, Courier, AdCampaign, WhatsAppStatus, Reseller, User as AppUser, SMSStatus, FraudCheckResult, OrderType } from '@/types';
import { useToast } from "@/hooks/use-toast";
import InvoiceDialog from '@/components/dashboard/invoice-dialog';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import jsbarcode from 'jsbarcode';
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
import { getIntegration } from '@/lib/integrations';
import { sendSms } from '@/lib/communication';
import CourierEntryDialog from '@/components/dashboard/courier-entry-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { format, subDays } from 'date-fns';
import { AppCalendar } from '@/components/ui/app-calendar';
import { Command, CommandEmpty, CommandInput, CommandGroup, CommandList, CommandItem } from '@/components/ui/command';
import { Check } from 'lucide-react';
import dynamic from 'next/dynamic';
import POSReceiptDialog from './pos-receipt-dialog';


const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p>Loading scanner...</p>,
});

const calculateDerivedFields = (order: Partial<Order>): { purchasePrice: number; sellPrice: number; resellerProfit: number; profit: number; profitRatio: number; codCharge: number; returnCharge: number } => {
    const items = order.items || [];
    const purchaseTotal = items.reduce((sum, item) => sum + ((item.purchasePrice || 0) * (item.quantity || 0)), 0);
    const sellTotal = items.reduce((sum, item) => sum + ((item.price || 0) * (item.quantity || 0)), 0);
    
    const advancePayment = Number(order.advancePayment) || 0;
    const deliveryCost = Number(order.deliveryCost) || 0;

    // COD calculation (What the courier collects)
    let amountToCollect = sellTotal;
    if (!order.deductDeliveryCost) {
        amountToCollect += deliveryCost;
    }
    amountToCollect -= advancePayment;
    amountToCollect = Math.max(0, amountToCollect);

    const isCodApplicable = (order.deliveryStatus === 'Delivered' || order.deliveryStatus === 'Sent to Courier' || order.deliveryStatus === 'Confirmed' || order.deliveryStatus === 'Processing') && order.applyCodCharge !== false;
    
    // COD Charge is 1% of the amount the courier collects
    const codCharge = isCodApplicable && amountToCollect > 0 ? amountToCollect * 0.01 : 0;
    
    let orderProfit = 0;
    let resellerProfit = 0;
    let returnCharge = 0;
    
    const status = order.deliveryStatus;

    if (status === 'Delivered' || status === 'Walk-in Customer') {
        if (order.type === 'dropship') {
            const resellerPriceTotal = items.reduce((sum, item) => sum + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
            resellerProfit = sellTotal - resellerPriceTotal;
            orderProfit = resellerPriceTotal - purchaseTotal;
        } else {
            orderProfit = sellTotal - purchaseTotal;
        }

        // Operational deductions from profit
        orderProfit -= codCharge;
        if (order.deductDeliveryCost) {
            orderProfit -= deliveryCost;
        }
    } else if (status === 'Returned' || status === 'Failed') {
        // Return charge: Merchant bears delivery + return handling fee
        returnCharge = deliveryCost + 30; 
        orderProfit = advancePayment - returnCharge;
    }
    
    const profitRatio = sellTotal > 0 && (status === 'Delivered' || status === 'Walk-in Customer')
        ? (orderProfit / sellTotal) * 100 
        : 0;
    
    return { purchasePrice: purchaseTotal, sellPrice: sellTotal, profit: orderProfit, resellerProfit, profitRatio, codCharge, returnCharge };
};


function formatPhoneNumber(phone: string): string {
    if (!phone) return '';
    let cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('880')) {
        cleaned = cleaned.substring(2);
    }
    if (cleaned.length === 10 && !cleaned.startsWith('0')) {
        return '0' + cleaned;
    }
    return cleaned;
}


type DataTableProps = {
    orders: Order[];
    setOrders?: React.Dispatch<React.SetStateAction<Order[]>>;
    selectedRows: string[];
    setSelectedRows: React.Dispatch<React.SetStateAction<string[]>>;
    expenses: Expense[];
    inventory: InventoryItem[];
    resellers?: Reseller[];
    orderTypeFilter?: 'retail' | 'dropship' | 'wholesale';
    user?: AppUser | null;
};

export function DataTable({ orders, setOrders, selectedRows, setSelectedRows, expenses, inventory, resellers = [], orderTypeFilter, user }: DataTableProps) {
    const [editingRowId, setEditingRowId] = useState<string | null>(null);
    const [currentRowData, setCurrentRowData] = useState<Partial<Order> | null>(null);
    const { toast } = useToast();
    const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [bulkEditField, setBulkEditField] = useState<keyof Order | ''>('');
    const [bulkEditValue, setBulkEditValue] = useState<string | number | boolean>('');
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<DeliveryStatus | 'all'>('all');
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>([]);
    const [isCourierDialogOpen, setIsCourierDialogOpen] = useState(false);
    const [selectedCourier, setSelectedCourier] = useState<Courier>("Steadfast");
    const [orderForManualCourier, setOrderForManualCourier] = useState<Order | null>(null);
    const [exportDateRange, setExportDateRange] = useState<DateRange | undefined>({ from: subDays(new Date(), 30), to: new Date() });
    const [isExportPopoverOpen, setIsExportPopoverOpen] = useState(false);
    const [isParsingAddress, setIsParsingAddress] = useState(false);
    const [isViewOrderOpen, setIsViewOrderOpen] = useState(false);
    const [viewOrderData, setViewOrderData] = useState<Order | null>(null);
    const [dateRangeFilter, setDateRangeFilter] = useState<DateRange | undefined>({
        from: subDays(new Date(), 7),
        to: new Date(),
    });
    const [customProductFlags, setCustomProductFlags] = useState<{ [itemId: string]: boolean }>({});
    const [isCheckingFraud, setIsCheckingFraud] = useState<string | null>(null);
    const [posReceiptOrder, setPosReceiptOrder] = useState<Order | null>(null);
    const [smsOrder, setSmsOrder] = useState<Order | null>(null);
    const [isSmsDialogOpen, setIsSmsDialogOpen] = useState(false);
    const [isBulkSmsDialogOpen, setIsBulkSmsDialogOpen] = useState(false);
    const [bulkSmsMessage, setBulkSmsMessage] = useState('Dear {{name}},');
    const [smsMessage, setSmsMessage] = useState('');
    const [isSendingSms, setIsSendingSms] = useState(false);
    const [sendSmsOnBulkUpdate, setSendSmsOnBulkUpdate] = useState(true);

    const cleanSmsForDropship = (msg: string) => {
        return msg
            .replace(/(flash sale|best deal)[^,\n]*/gi, '') 
            .replace(/https?:\/\/[^\s]+(flash-sale|best-deal|deal|sale)[^\s]*/gi, '')
            .replace(/\s+/g, ' ')
            .trim();
    };

    const getSmsTemplateForStatus = (status: DeliveryStatus, orderType?: OrderType): string => {
        switch(status) {
            case 'Unapproved':
                return `Dear {{name}}, Your order #{{order_id}} has been received. To confirm your order, please contact us on WhatsApp: https://wa.me/8801615923340. Thank you, {{brand}}.`;
            case 'Confirmed':
                return `Dear {{name}}, Your order #{{order_id}} with {{brand}} is confirmed. Payable Amount: ৳{{cod_amount}}. We will notify you again once it is shipped. Thank you.`;
            case 'Processing':
                return `Dear {{name}}, Your order #{{order_id}} is currently being processed. We will send you the tracking details shortly. Thanks, {{brand}}.`;
            case 'Sent to Courier':
                return `Dear {{name}}, Your order #{{order_id}} ({{product_list}}) is being prepared and will be picked up by the courier soon. Payable Amount: ৳{{cod_amount}}. Thanks, {{brand}}.`;
            case 'Assigned to Delivery Man':
                 return `Dear {{name}}, Your order #{{order_id}} ({{product_list}}) has been shipped! You'll likely receive it within 3 days. Track here: {{tracking_link}}. Thanks, {{brand}}.`;
            case 'Cancelled':
            case 'Returned':
            case 'Failed':
                return `Dear {{name}}, We are sorry to inform you that your order #{{order_id}} has been {{status}}. Please contact us for more information. - {{brand}}`;
            case 'Delivered':
            case 'Walk-in Customer':
                if (orderType === 'dropship') {
                    return `প্রিয় {{name}},\nআশাকরি আপনি আমাদের পণ্য ও সার্ভিস এ সন্তুষ্ট। আপনার ফিডব্যাক আমাদের জন্য অত্যন্ত গুরুত্বপূর্ণ।\nধন্যবাদ — {{brand}} 💙`;
                }
                return `প্রিয় {{name}},\nআমাদের পণ্য ও সার্ভিস কেমন লেগেছে, সেটা যদি সংক্ষেপে আমাদের কমিউনিটি গ্রুপে শেয়ার করেন, আমরা খুবই কৃতজ্ঞ থাকবো এবং আপনার মতামত আমাদের সার্ভিস আরও উন্নত করতে সাহায্য করে। আশাকরি আপনি আমাদের সার্ভিস এ সন্তুষ্ট।\nধন্যবাদ — {{brand}} 💙\nhttps://www.facebook.com/groups/810261204434350/?ref=share&mibextid=NSMWBT`;
            default:
                return `Dear {{name}}, The status of your order #{{order_id}} has been updated to {{status}}. Thank you for shopping with {{brand}}.`;
        }
    };

    const bulkSmsPreviewTemplate = useMemo(() => {
        if (bulkEditField !== 'deliveryStatus' || !bulkEditValue) return '';
        const status = bulkEditValue as DeliveryStatus;
        // Just previewing retail version for simplicity, actual sending will clean for dropship
        return getSmsTemplateForStatus(status);
    }, [bulkEditField, bulkEditValue]);
    
    useEffect(() => {
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        const unsubCustomers = onSnapshot(collection(db, 'customers'), (snapshot) => {
            setCustomers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer)));
        });
         const unsubCampaigns = onSnapshot(collection(db, 'adCampaigns'), (snapshot) => {
            setAdCampaigns(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AdCampaign)));
        });
        return () => {
            unsubSuppliers();
            unsubCustomers();
            unsubCampaigns();
        };
    }, []);

    const ordersWithDerivedFields = useMemo(() => {
        return orders.map(order => {
            const derivedFields = calculateDerivedFields(order);
            return { ...order, ...derivedFields };
        });
    }, [orders]);

    const filteredOrders = useMemo(() => {
        let filtered = ordersWithDerivedFields;
        
        if (user && user.role === 'dropshipper') {
             filtered = filtered.filter(order => order.resellerId === user.id);
        } else if (orderTypeFilter) { 
            if (orderTypeFilter === 'retail') {
                filtered = filtered.filter(order => !order.type || order.type === 'retail');
            } else {
                filtered = filtered.filter(order => order.type === orderTypeFilter);
            }
        }

        if (statusFilter !== 'all') {
            filtered = filtered.filter(order => order.deliveryStatus === statusFilter);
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
            const lowercasedQuery = searchQuery.toLowerCase();
            filtered = filtered.filter(order =>
                String(order.invoiceId).toLowerCase().includes(lowercasedQuery) ||
                order.items.some(item => item.name.toLowerCase().includes(lowercasedQuery)) ||
                order.items.some(item => item.supplierName && item.supplierName.toLowerCase().includes(lowercasedQuery)) ||
                (order.customerName && order.customerName.toLowerCase().includes(lowercasedQuery))
            );
        }
        
        return filtered.sort((a, b) => Number(b.invoiceId) - Number(a.invoiceId));
    }, [ordersWithDerivedFields, searchQuery, statusFilter, dateRangeFilter, orderTypeFilter, user]);


    const isAllSelected = useMemo(() => filteredOrders.length > 0 && selectedRows.length === filteredOrders.length, [filteredOrders, selectedRows]);

    const handleSelectAll = (checked: boolean) => {
        if (checked) {
            setSelectedRows(filteredOrders.map(o => o.id));
        } else {
            setSelectedRows([]);
        }
    };

    const handleRowSelect = (id: string, checked: boolean) => {
        if (checked) {
            setSelectedRows(prev => [...prev, id]);
        } else {
            setSelectedRows(prev => prev.filter(rowId => rowId !== id));
        }
    };
    
    const updateInventoryForStatusChange = async (oldOrder: Order, newOrder: Order, batch: any) => {
        const oldStatus = oldOrder.deliveryStatus;
        const newStatus = newOrder.deliveryStatus;

        if (oldStatus === newStatus) {
            return false; 
        }
    
        let inventoryNeedsUpdate = false;
        
        const getChange = (oldS: string, newS: string) => {
            const delivered = ['Delivered', 'Walk-in Customer'];
            const returned = ['Returned', 'Cancelled', 'Failed'];

            if (delivered.includes(newS) && !delivered.includes(oldS)) return -1; 
            if (returned.includes(newS) && !returned.includes(oldS)) return 1;  
            if (delivered.includes(oldS) && !delivered.includes(newS)) return 1; 
            if (returned.includes(oldS) && !returned.includes(newS)) return -1; 
            return 0;
        }

        const change = getChange(oldStatus, newStatus);
        
        if (change !== 0) {
            newOrder.items.forEach(item => {
                if (!item.supplierName) {
                    const inventoryItem = inventory.find(inv => inv.name === item.name);
                    if (inventoryItem) {
                        const newQuantity = inventoryItem.quantity + (item.quantity * change);
                        const invRef = doc(db, "inventory", inventoryItem.id);
                        batch.update(invRef, { quantity: newQuantity });
                        inventoryNeedsUpdate = true;
                    }
                }
            });
        }
        
        return inventoryNeedsUpdate;
    };
    
    const updateCashFlowForStatusChange = async (order: Order, batch: any) => {
        const isCashInStatus = ['Delivered', 'Walk-in Customer'].includes(order.deliveryStatus);
        const isCashOutStatus = ['Returned', 'Failed'].includes(order.deliveryStatus);
        
        const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "==", order.id));
        const existingCashTransactions = await getDocs(cashQuery);
        existingCashTransactions.forEach(doc => {
            batch.delete(doc.ref);
        });

        if (isCashInStatus) {
            let amountToAdd: number;
            let memo: string;
            
            const { sellPrice, codCharge, deliveryCost, deductDeliveryCost, type, items, invoiceId, advancePayment } = order;

            // The net income from this order that enters our bank/cash
            let totalNetFromOrder = sellPrice;
            if (!deductDeliveryCost) {
                totalNetFromOrder += (deliveryCost || 0);
            }
            totalNetFromOrder -= (codCharge || 0);
            
            // Advance is already assumed to be in cash flow (or will be handled as part of order lifecycle)
            // But usually, we only add the "new" money coming from the courier + the advance we already have.
            // Simplified: Net Order value minus expenses.
            
            if (type === 'dropship') {
                 const resellerPriceTotal = items.reduce((sum, item) => sum + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
                 // ARTRONYX gets the reseller price portion minus costs
                 amountToAdd = resellerPriceTotal - (codCharge || 0) - (deductDeliveryCost ? (deliveryCost || 0) : 0);
                 memo = `Revenue from Dropship Order: ${invoiceId}`;
            } else { 
                 amountToAdd = totalNetFromOrder;
                 memo = `Revenue from Order: ${invoiceId}`;
            }

            if (amountToAdd > 0) {
                const cashTransactionData: Omit<CashTransaction, 'id'> = {
                    date: new Date().toISOString().split('T')[0],
                    amount: amountToAdd,
                    type: 'reserve',
                    memo: memo,
                    orderId: order.id,
                };
                const cashRef = doc(collection(db, 'cashTransactions'));
                batch.set(cashRef, cashTransactionData);
            }
        } else if (isCashOutStatus) {
            const { returnCharge } = calculateDerivedFields(order);
            if (returnCharge > 0) {
                 const cashTransactionData: Omit<CashTransaction, 'id'> = {
                    date: new Date().toISOString().split('T')[0],
                    amount: returnCharge,
                    type: 'manual_expense',
                    memo: `Return/Fail Charge for Order: ${order.invoiceId}`,
                    orderId: order.id,
                };
                const cashRef = doc(collection(db, 'cashTransactions'));
                batch.set(cashRef, cashTransactionData);
            }
        }
    };
    
    const autoCreateOrUpdateCustomer = async (order: Order, batch: any) => {
        if (!order.customerContact) {
            return;
        }

        const customersRef = collection(db, 'customers');
        const q = query(customersRef, where("phone", "==", order.customerContact));
        
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            const newCustomer: Omit<Customer, 'id'> = {
                name: order.customerName,
                phone: order.customerContact,
                address: order.customerAddress,
                email: order.customerEmail || '',
                tags: [],
                orderHistory: [order.id],
            };
            const customerDocRef = doc(collection(db, 'customers'));
            batch.set(customerDocRef, newCustomer);
            toast({ title: 'New Customer Added', description: `${order.customerName} has been automatically added to the Customer Book.` });
        } else {
            const customerDoc = querySnapshot.docs[0];
            const customerData = customerDoc.data() as Customer;
            const updatedData: Partial<Customer> = {};
            
            if (!customerData.orderHistory?.includes(order.id)) {
                updatedData.orderHistory = [...(customerData.orderHistory || []), order.id];
            }
            if (order.customerAddress && customerData.address !== order.customerAddress) {
                updatedData.address = order.customerAddress;
            }
             if (order.customerEmail && customerData.email !== order.customerEmail) {
                updatedData.email = order.customerEmail;
            }

            if (Object.keys(updatedData).length > 0) {
                 batch.update(customerDoc.ref, updatedData);
            }
        }
    };

    const handleConfirmAndSendSms = async () => {
        if (!smsOrder || !smsMessage) {
            toast({ variant: 'destructive', title: 'Error', description: 'Order or message is missing.' });
            return;
        }
        setIsSendingSms(true);
        try {
            let finalMessage = smsMessage;
            if (smsOrder.type === 'dropship') {
                finalMessage = cleanSmsForDropship(finalMessage);
            }

            await sendSms({
                name: smsOrder.customerName,
                phone: smsOrder.customerContact,
                message: finalMessage,
            });
            await updateDoc(doc(db, 'orders', smsOrder.id), { smsStatus: 'Sent' as SMSStatus });
            toast({ title: 'SMS Sent', description: `Message sent to ${smsOrder.customerName}.` });
        } catch (error: any) {
            console.error(error);
            await updateDoc(doc(db, 'orders', smsOrder.id), { smsStatus: 'Failed' as SMSStatus });
            toast({ variant: 'destructive', title: 'SMS Failed', description: 'Could not send the message.' });
        } finally {
            setIsSendingSms(false);
            setIsSmsDialogOpen(false);
            setSmsOrder(null);
            setSmsMessage('');
        }
    };

    const handleOpenSmsDialog = async (order: Order) => {
        setSmsOrder(order);
        const smsConfig = await getIntegration('sms');
        const reseller = resellers.find(r => r.userId === order.resellerId);
        const brandName = reseller?.storeName || smsConfig?.brandName || 'ARTRONYX';

        let codAmount = (order.sellPrice || 0);
        if (!order.deductDeliveryCost) {
            codAmount += (order.deliveryCost || 0);
        }
        codAmount -= (order.advancePayment || 0);
        codAmount = Math.max(0, codAmount);

        let template = getSmsTemplateForStatus(order.deliveryStatus, order.type);
        
        if (order.deliveryStatus === 'Sent to Courier' && smsConfig?.template) {
            template = smsConfig.template;
        }

        const productList = (order.items || []).map(item => {
            const nameWords = item.name.split(' ');
            if (nameWords.length > 4) {
                return `${nameWords.slice(0, 4).join(' ')}...`;
            }
            return item.name;
        }).join(', ');

        let message = template
            .replace(/{{name}}/g, order.customerName)
            .replace(/{{phone}}/g, order.customerContact)
            .replace(/{{order_id}}/g, String(order.invoiceId))
            .replace(/{{product_list}}/g, productList)
            .replace(/{{tracking_code}}/g, order.trackingCode || 'N/A')
            .replace(/{{trackingUrl}}/g, order.trackingUrl || 'N/A')
            .replace(/{{tracking_link}}/g, order.trackingUrl || 'N/A')
            .replace(/{{cod_amount}}/g, String(codAmount))
            .replace(/{{status}}/g, order.deliveryStatus)
            .replace(/{{brand}}/g, brandName);

        if (order.type === 'dropship') {
            message = cleanSmsForDropship(message);
        }

        setSmsMessage(message);
        setIsSmsDialogOpen(true);
    };

    const handleCheckFraud = async (order: Order) => {
        if (!order.customerContact) {
            toast({ variant: 'destructive', title: 'Error', description: 'Customer phone number is missing.' });
            return;
        }
        setIsCheckingFraud(order.id);
        try {
            const response = await fetch('/api/check-fraud', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId: order.id, phone: order.customerContact }),
            });
            
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to check fraud status.');
            }
            const data: FraudCheckResult = await response.json();
            
            if(setOrders) { 
                setOrders(prevOrders => prevOrders.map(o => 
                    o.id === order.id ? { ...o, fraudCheck: data } : o
                ));
            }
            
            await updateDoc(doc(db, "orders", order.id), { fraudCheck: data });

            toast({ title: 'Success', description: 'Fraud check complete. The status has been updated.' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Fraud Check Failed', description: error.message });
        } finally {
            setIsCheckingFraud(null);
        }
    };
    
    const handleSave = async () => {
        if (!currentRowData) return;

        let finalData = { ...currentRowData };
        
        if (finalData.deliveryStatus === 'Walk-in Customer' && !finalData.customerName?.trim() && !finalData.customerContact?.trim() && !finalData.customerAddress?.trim()) {
            finalData.customerName = 'Walk-in Customer';
        }
        
        finalData = { ...finalData, ...calculateDerivedFields(finalData) } as Order;

        const batch = writeBatch(db);
        let originalOrder = null;
        let shouldSendSms = false;

        if (currentRowData.id && currentRowData.id !== 'new_order') { 
            originalOrder = orders.find(o => o.id === currentRowData.id);
            if (!originalOrder) {
                toast({ variant: 'destructive', title: "Error", description: "Original order not found." });
                return;
            }
             if (originalOrder.deliveryStatus !== finalData.deliveryStatus) {
                shouldSendSms = true;
                finalData.smsStatus = 'Pending';
            }
            await updateInventoryForStatusChange(originalOrder, finalData as Order, batch);
        } else { 
            const orderRef = doc(collection(db, 'orders'));
            finalData.id = orderRef.id;
            if (user?.role === 'dropshipper') {
                finalData.resellerId = user.id;
            }
            originalOrder = { ...finalData, deliveryStatus: 'Processing', id: 'new_order_placeholder' } as Order;
        }
        
        await updateCashFlowForStatusChange(finalData as Order, batch);
        
        for (const item of finalData.items || []) {
            if (customProductFlags[item.id]) {
                 const newProductRef = doc(collection(db, 'inventory'));
                 const newProductData: Omit<InventoryItem, 'id'> = {
                    name: item.name,
                    sku: `CUSTOM-${Date.now()}`,
                    barcode: `CUSTOM-${Date.now()}`,
                    quantity: 0,
                    purchasePrice: item.purchasePrice,
                    sellPrice: item.price,
                    imageUrl: 'https://placehold.co/400x400.png',
                };
                batch.set(newProductRef, newProductData);
            } else {
                 const inventoryItem = inventory.find(inv => inv.name === item.name);
                if (inventoryItem && item.purchasePrice > 0 && inventoryItem.purchasePrice !== item.purchasePrice) {
                    const invRef = doc(db, "inventory", inventoryItem.id);
                    batch.update(invRef, { purchasePrice: item.purchasePrice });
                }
            }
        }


        const { id, ...dataToSave } = finalData;
        batch.set(doc(db, "orders", id!), dataToSave);
        
        await autoCreateOrUpdateCustomer(finalData as Order, batch);
        
        await batch.commit();

        if (finalData.deliveryStatus === 'Walk-in Customer') {
            setPosReceiptOrder(finalData as Order);
        }


        if (shouldSendSms) {
            handleOpenSmsDialog(finalData as Order);
        }

        setEditingRowId(null);
        setCurrentRowData(null);
        setCustomProductFlags({});
        toast({ title: "Success", description: "Order saved successfully." });
    };

    const handleChange = (field: keyof Order, value: any) => {
        if (!currentRowData) return;
        let updatedData = { ...currentRowData, [field]: value };
        
        const numericFields = ['deliveryCost', 'advancePayment'];
        if (numericFields.includes(field)) {
             const parsedValue = parseFloat(value);
              updatedData[field as 'deliveryCost' | 'advancePayment'] = isNaN(parsedValue) ? 0 : parsedValue;
        }

        if (field === 'customerContact') {
            const customer = customers.find(c => c.phone === value);
            if (customer) {
                updatedData.customerName = customer.name;
                updatedData.customerAddress = customer.address;
                updatedData.customerEmail = customer.email || '';
                toast({ title: 'Customer Found', description: 'Customer details have been auto-filled.' });
            }
        }

        const derivedFields = calculateDerivedFields(updatedData);
        setCurrentRowData({ ...updatedData, ...derivedFields });
    };

    const handleParseAddress = async () => {
        if (!currentRowData?.customerAddress) return;
        setIsParsingAddress(true);
        try {
            toast({
                title: "Feature unavailable",
                description: "AI address parsing is temporarily disabled.",
            });
        } catch (error) {
            console.error("Address parsing failed:", error);
            toast({ variant: 'destructive', title: 'Parsing Failed', description: "Could not automatically parse the address." });
        } finally {
            setIsParsingAddress(false);
        }
    };


    const handleItemChange = (itemId: string, field: keyof OrderItem, value: any) => {
        if (!currentRowData || !currentRowData.items) return;
        
        const updatedItems = currentRowData.items.map(item => {
            if (item.id === itemId) {
                const numericFields = ['quantity', 'price', 'purchasePrice', 'priceToReseller'];
                let finalValue = value;
                if(numericFields.includes(field as string)) {
                    finalValue = parseFloat(value) || 0;
                }
                return { ...item, [field]: finalValue };
            }
            return item;
        });

        const updatedData = { ...currentRowData, items: updatedItems };
        const derivedFields = calculateDerivedFields(updatedData);
        setCurrentRowData({ ...updatedData, ...derivedFields });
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
                    supplierName: item.supplierName || ''
                };
            }
            return item;
        });
        
        const updatedData = { ...currentRowData, items: updatedItems };
        const derivedFields = calculateDerivedFields(updatedData);
        setCurrentRowData({ ...updatedData, ...derivedFields });
    };

    const handleAddItem = (product: InventoryItem | null = null) => {
        if (!currentRowData || !currentRowData.items) return;
        const newItem: OrderItem = {
            id: `item-${Date.now()}`,
            name: product ? product.name : '',
            quantity: 1,
            price: product ? product.sellPrice : 0,
            purchasePrice: product ? product.purchasePrice : 0,
            priceToReseller: 0,
            supplierName: '',
        };
        
        setCurrentRowData(prev => {
            if (!prev || !prev.items) return prev;
            const updatedData = { ...prev, items: [...prev.items, newItem] };
            const derivedFields = calculateDerivedFields(updatedData);
            return { ...updatedData, ...derivedFields };
        });
    };

    const handleRemoveItem = (itemId: string) => {
        if (!currentRowData || !currentRowData.items) return;
        const updatedItems = currentRowData.items.filter(item => item.id !== itemId);
        const updatedData = { ...currentRowData, items: updatedItems };
        const derivedFields = calculateDerivedFields(updatedData);
        setCurrentRowData({ ...updatedData, ...derivedFields });
    };
    
    const handleAddNew = async () => {
        setCustomProductFlags({});
        
        const ordersRef = collection(db, 'orders');
        const q = query(ordersRef, orderBy("invoiceId", "desc"), limit(1));
        const querySnapshot = await getDocs(q);

        let maxId = 0;
        if (!querySnapshot.empty) {
            const lastOrder = querySnapshot.docs[0].data();
            const lastId = Number(String(lastOrder.invoiceId).replace(/[^0-9]/g, ''));
             if (!isNaN(lastId)) {
                maxId = lastId;
            }
        } else {
             orders.forEach(order => {
                const idAsNumber = Number(String(order.invoiceId).replace(/[^0-9]/g, ''));
                if (!isNaN(idAsNumber) && idAsNumber > maxId) {
                    maxId = idAsNumber;
                }
            });
        }
        
        const newInvoiceId = maxId > 0 ? maxId + 1 : 2021;


        const newOrderData: Partial<Order> = {
            date: new Date().toISOString().split('T')[0], 
            items: [{id: `item-${Date.now()}`, name: '', quantity: 1, price: 0, purchasePrice: 0, priceToReseller: 0, supplierName: ''}], 
            invoiceId: newInvoiceId,
            deliveryStatus: 'Processing', 
            orderSource: 'Direct',
            applyCodCharge: true,
            notes: 'প্রোডাক্ট দেওয়া/আনবক্সিং করার সময় ভিডিও করুন। অথবা কাস্টমারকে বলুন আনবক্সিং এর ভিডিও রাখতে। কোন সমস্যা থাকলে রিপ্লেসমেন্ট দেওয়া হবে।',
            type: orderTypeFilter || (user?.role === 'dropshipper' ? 'dropship' : 'retail'),
        };
        
        if (newOrderData.type === 'dropship') {
            newOrderData.deliveryCost = 130;
            newOrderData.advancePayment = 200;
             if (user?.role === 'dropshipper') {
                newOrderData.resellerId = user.id;
            }
        }

        const derivedFields = calculateDerivedFields(newOrderData);
        
        setCurrentRowData({ ...newOrderData, ...derivedFields });
        setEditingRowId('new_order');
    };
    
    const handleDelete = async (id: string) => {
        const batch = writeBatch(db);
        
        const orderRef = doc(db, "orders", id);
        batch.delete(orderRef);
        
        const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "==", id));
        const cashTransactions = await getDocs(cashQuery);
        cashTransactions.forEach(doc => batch.delete(doc.ref));
        
        await batch.commit();

        toast({ variant: 'destructive', title: "Deleted", description: "Order has been removed." });
    };

    const handleBulkDelete = async () => {
        const batch = writeBatch(db);
        
        const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "in", selectedRows));
        const cashTransactions = await getDocs(cashQuery);
        cashTransactions.forEach(doc => batch.delete(doc.ref));
        
        selectedRows.forEach(id => {
            batch.delete(doc(db, "orders", id));
        });
        
        await batch.commit();
        
        setSelectedRows([]);
        toast({ variant: 'destructive', title: "Deleted", description: `${selectedRows.length} orders have been removed.` });
    };

    const handleApplyBulkEdit = async (sendSmsNotification: boolean = false) => {
        if (!bulkEditField || selectedRows.length === 0) return;
        
        const batch = writeBatch(db);
        const updatedOrderIds: string[] = [];

        const promises = selectedRows.map(async (id) => {
             const orderRef = doc(db, "orders", id);
             const order = orders.find(o => o.id === id);
             if (order) {
                 updatedOrderIds.push(id);
                 let valueToApply: any = bulkEditValue;
                 let updatePayload: any = { [bulkEditField]: valueToApply };
                 
                 if (bulkEditField === 'deliveryStatus') {
                    const updatedOrderForStatus = { ...order, deliveryStatus: valueToApply };
                    await updateInventoryForStatusChange(order, updatedOrderForStatus as Order, batch);
                    await updateCashFlowForStatusChange(updatedOrderForStatus as Order, batch);
                    
                    updatePayload = { deliveryStatus: valueToApply };
                    if (sendSmsNotification) {
                        updatePayload.smsStatus = 'Pending';
                    }
                 } else if (bulkEditField === 'supplierName') {
                     const finalSupplierName = valueToApply === '__store-stock__' ? '' : valueToApply;
                     updatePayload = {
                         supplierName: finalSupplierName,
                         items: (order.items || []).map(item => ({
                             ...item,
                             supplierName: finalSupplierName
                         }))
                     };
                 } else if (typeof order[bulkEditField as keyof Order] === 'number') {
                     valueToApply = Number(bulkEditValue);
                     updatePayload[bulkEditField] = valueToApply;
                 }

                 const updatedOrder = { ...order, ...updatePayload };
                 const derived = calculateDerivedFields(updatedOrder);
                 batch.update(orderRef, { ...derived, ...updatePayload });
             }
        });

        await Promise.all(promises);
        await batch.commit();
        
        toast({ title: "Success", description: `Updated ${selectedRows.length} orders.` });
        
        if (bulkEditField === 'deliveryStatus' && sendSmsNotification) {
            toast({ title: 'SMS Queued', description: `Sending status updates to ${updatedOrderIds.length} customers.` });
            const smsConfig = await getIntegration('sms');

            for (const orderId of updatedOrderIds) {
                const order = orders.find(o => o.id === orderId);
                if (order && order.customerContact) {
                    try {
                        const reseller = resellers.find(r => r.userId === order.resellerId);
                        const brandName = reseller?.storeName || smsConfig?.brandName || 'ARTRONYX';
                        
                        let codAmount = (order.sellPrice || 0);
                        if (!order.deductDeliveryCost) {
                          codAmount += (order.deliveryCost || 0);
                        }
                        codAmount -= (order.advancePayment || 0);
                        codAmount = Math.max(0, codAmount);

                        let template = getSmsTemplateForStatus(bulkEditValue as DeliveryStatus, order.type);
                        if (bulkEditValue === 'Sent to Courier' && smsConfig?.template) {
                            template = smsConfig.template;
                        }

                        const productList = (order.items || []).map(item => {
                            const nameWords = item.name.split(' ');
                            if (nameWords.length > 4) {
                                return `${nameWords.slice(0, 4).join(' ')}...`;
                            }
                            return item.name;
                        }).join(', ');

                        let message = template
                            .replace(/{{name}}/g, order.customerName)
                            .replace(/{{phone}}/g, order.customerContact)
                            .replace(/{{order_id}}/g, String(order.invoiceId))
                            .replace(/{{product_list}}/g, productList)
                            .replace(/{{tracking_code}}/g, order.trackingCode || 'N/A')
                            .replace(/{{trackingUrl}}/g, order.trackingUrl || 'N/A')
                            .replace(/{{tracking_link}}/g, order.trackingUrl || 'N/A')
                            .replace(/{{cod_amount}}/g, String(codAmount))
                            .replace(/{{status}}/g, bulkEditValue as string)
                            .replace(/{{brand}}/g, brandName);
                        
                        if (order.type === 'dropship') {
                            message = cleanSmsForDropship(message);
                        }

                        await sendSms({
                            name: order.customerName,
                            phone: order.customerContact,
                            message: message,
                        });
                        await updateDoc(doc(db, 'orders', order.id), { smsStatus: 'Sent' as SMSStatus });
                    } catch (e: any) {
                        console.error(`SMS failed for order ${order.invoiceId}`, e);
                        await updateDoc(doc(db, 'orders', order.id), { smsStatus: 'Failed' as SMSStatus });
                    }
                }
            }
        }
        
        setBulkEditField('');
        setBulkEditValue('');
        setSelectedRows([]);
        setSendSmsOnBulkUpdate(true);
    };
    
    const handleBulkPrint = (type: 'a4' | 'a5') => {
        if (selectedRows.length === 0) return;

        const selectedOrders = orders.filter(o => selectedRows.includes(o.id));
        
        const printWindow = window.open('', '', 'height=1123,width=794');
        if (!printWindow) {
            toast({ variant: 'destructive', title: 'Print Error', description: 'Could not open print dialog. Please disable your pop-up blocker.' });
            return;
        }

        let styles = `
            @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap'); 
            @font-face {
                font-family: 'Gegola';
                src: url('/fonts/Gegola.woff2') format('woff2');
                font-weight: normal;
                font-style: normal;
            }
            body { 
                margin: 0; 
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
            }
             @page { size: ${type.toUpperCase()}; margin: 0; }
        `;


        const allInvoicesHtml = selectedOrders.map(order => {
            const reseller = resellers.find(r => r.userId === order.resellerId);
            const isDropshipOrder = order.type === 'dropship' && reseller;
            const subtotal = order.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
            const totalAfterDiscount = subtotal;
            const deliveryCost = order.deliveryCost || 0;
            
            // Re-calculate COD Amount for display
            let codToCollect = subtotal;
            if (!order.deductDeliveryCost) codToCollect += deliveryCost;
            codToCollect -= (order.advancePayment || 0);
            codToCollect = Math.max(0, codToCollect);

            // Re-calculate COD Charge (merchant fee)
            const codCharge = codToCollect * 0.01;
            
            const total = totalAfterDiscount + deliveryCost + (order.applyCodCharge ? codCharge : 0) - (order.advancePayment || 0);
            const consignmentId = order.trackingId || (order as any).consignment_id;

            let barcodeDataUrl = '';
            if (consignmentId) {
                const canvas = document.createElement('canvas');
                try {
                    jsbarcode(canvas, consignmentId, {
                        format: 'CODE128',
                        displayValue: false,
                        height: 40,
                        width: 1.5,
                        margin: 0,
                    });
                    barcodeDataUrl = canvas.toDataURL('image/png');
                } catch (e) {
                    console.error("Barcode generation failed for:", consignmentId, e);
                }
            }
            
            return `<div style="page-break-after: always; font-family: 'Poppins', sans-serif; background-color: white; color: black; padding: 32px; width: ${type === 'a4' ? '210mm' : '148mm'}; min-height: ${type === 'a4' ? '297mm' : '210mm'}; box-sizing: border-box; display: flex; flex-direction: column;">
                    <main style="flex: 1;">
                        <header style="display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 1rem; border-bottom: 1px solid #e5e7eb;">
                            <div style="display: flex; flex-direction: column; align-items: flex-start; gap: 0.5rem;">
                                ${isDropshipOrder ? `
                                    <div style="font-family: 'Gegola', sans-serif; font-size: 2.25rem; line-height: 2.5rem;">
                                        <span style="color: black;">${reseller.storeName}</span>
                                    </div>
                                    ${reseller.phone ? `<p style="font-size: 0.875rem; line-height: 1.25rem; color: #4b5563; padding-left: 0.25rem;">${reseller.phone}</p>` : ''}
                                    ${reseller.address ? `<p style="font-size: 0.875rem; line-height: 1.25rem; color: #4b5563; padding-left: 0.25rem;">${reseller.address}</p>` : ''}
                                ` : `
                                    <div style="font-family: 'Gegola', sans-serif; font-size: 2.25rem; line-height: 2.5rem;">
                                        <span style="color: black;">artronyx</span><span style="color: #e11d48; font-weight: bold;">.</span>
                                    </div>
                                    <p style="font-size: 0.875rem; line-height: 1.25rem; color: #4b5563; padding-left: 0.25rem;">+880 1615923340</p>
                                    <p style="font-size: 0.875rem; line-height: 1.25rem; color: #4b5563; padding-left: 0.25rem;">Shop 346/A, Level 3, Khulshi Town Center, South Khulshi, Chittagong.</p>
                                `}
                            </div>
                            <div style="text-align: right; line-height: 1.25;">
                                <div style="font-size: 1.125rem; line-height: 1.75rem; font-weight: 600; color: #1f2937;">INVOICE</div>
                                <div style="font-size: 0.875rem; line-height: 1.25rem;"><span style="font-weight: 500;">Date:</span> ${new Date(order.date).toLocaleDateString('en-CA')}</div>
                                <div style="font-size: 0.875rem; line-height: 1.25rem;"><span style="font-weight: 500;">Invoice No:</span> ${order.invoiceId}</div>
                            </div>
                        </header>
                        
                         <section style="margin-top: 3rem; margin-bottom: 2rem; display: flex; justify-content: space-between; align-items: center; font-size: 0.875rem; line-height: 1.25rem;">
                            <div>
                                <div style="text-transform: uppercase; color: #6b7280; font-weight: 600; margin-bottom: 0.25rem;">BILL TO</div>
                                <div style="font-weight: 700; font-size: 1.125rem; line-height: 1.75rem;">${order.customerName}</div>
                            </div>
                            ${barcodeDataUrl ? `<div style="text-align: center;"><img src="${barcodeDataUrl}" alt="barcode" style="display: inline-block; height: 40px;" /></div>` : '<div></div>'}
                            ${consignmentId ? `<div style="text-align: right;"><div style="text-transform: uppercase; color: #6b7280; font-weight: 600; margin-bottom: 0.25rem;">Consignment ID</div><div style="font-weight: 700; font-size: 1.125rem; line-height: 1.75rem;">${consignmentId}</div></div>` : '<div></div>'}
                        </section>
                        <section style="width: 100%; line-height: 1.25rem; margin-top: 1rem; margin-bottom: 2rem;">
                            <table style="width: 100%; table-layout: fixed;">
                                <thead style="text-align: left;">
                                    <tr style="background-color: #f8d7da; color: black;">
                                        <th style="padding: 0.5rem; height: 2rem; font-weight: 600; font-size: 0.875rem; line-height: 1.25rem; width: 8%;">SL</th>
                                        <th style="padding: 0.5rem; height: 2rem; font-weight: 600; font-size: 0.875rem; line-height: 1.25rem; width: 52%;">Product Name</th>
                                        <th style="padding: 0.5rem; height: 2rem; font-weight: 600; text-align: center; font-size: 0.875rem; line-height: 1.25rem; width: 10%;">Qty</th>
                                        <th style="padding: 0.5rem; height: 2rem; font-weight: 600; text-align: right; font-size: 0.875rem; line-height: 1.25rem; width: 15%;">Rate</th>
                                        <th style="padding: 0.5rem; height: 2rem; font-weight: 600; text-align: right; font-size: 0.875rem; line-height: 1.25rem; width: 15%;">Total</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${order.items.map((item, index) => `
                                        <tr style="border-bottom: 1px solid #e5e7eb;">
                                            <td style="padding: 0.5rem; vertical-align: top; text-align: center; font-size: 0.875rem; line-height: 1.25rem;">${index + 1}</td>
                                            <td style="padding: 0.5rem; vertical-align: top; white-space: normal; word-break: break-word; font-size: 0.875rem; line-height: 1.25rem;">
                                                <div style="display: flex; align-items: center; gap: 8px;">
                                                    ${item.color ? `<span style="height: 10px; width: 10px; border-radius: 9999px; background-color: ${item.color}; border: 1px solid rgba(0,0,0,0.1); display: inline-block;"></span>` : ''}
                                                    <span>${item.name}</span>
                                                </div>
                                            </td>
                                            <td style="padding: 0.5rem; vertical-align: top; text-align: center; font-size: 0.875rem; line-height: 1.25rem;">${item.quantity}</td>
                                            <td style="padding: 0.5rem; vertical-align: top; text-align: right; font-size: 0.875rem; line-height: 1.25rem;">৳${item.price.toLocaleString()}</td>
                                            <td style="padding: 0.5rem; vertical-align: top; text-align: right; font-weight: 500; font-size: 0.875rem; line-height: 1.25rem;">৳${((item.quantity * item.price)).toLocaleString()}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </section>
                    </main>
                    <footer style="padding-top: 1rem; padding-bottom: 1rem; line-height: 1rem;">
                        <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: flex-end;">
                            <div style="color: #4b5563; font-style: italic; text-align: left; display: flex; flex-direction: column; justify-content: flex-end; height: 100%; font-size: 0.75rem; line-height: 1rem;">
                                <p style="margin-bottom: 0.5rem;">Thank you for your purchase.</p>
                                <div style="margin-top: auto;"><div style="border-top: 1px solid #6b7280; width: 8rem; padding-top: 0.25rem; text-align: center; font-weight: 600; font-size: 0.875rem; line-height: 1.25rem;">Signature</div></div>
                            </div>
                            <div style="line-height: 1.25; font-size: 1rem; margin-top: 1rem;">
                                <div style="display: flex; justify-content: space-between;"><span>Subtotal</span><span style="font-weight: 500;">৳ ${subtotal.toLocaleString()}</span></div>
                                ${deliveryCost > 0 ? `<div style="display: flex; justify-content: space-between;"><span>Delivery Charge</span><span style="font-weight: 500;">৳ ${deliveryCost.toLocaleString()}</span></div>` : ''}
                                ${order.applyCodCharge ? `<div style="display: flex; justify-content: space-between;"><span>COD Charge (1%)</span><span style="font-weight: 500;">৳ ${codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>` : ''}
                                ${(order.advancePayment || 0) > 0 ? `<div style="display: flex; justify-content: space-between; color: #ef4444;"><span>Advance Paid</span><span style="font-weight: 500;">- ৳ ${(order.advancePayment || 0).toLocaleString()}</span></div>` : ''}
                                <hr style="margin-top: 0.25rem; margin-bottom: 0.25rem; border-color: #d1d5db;" />
                                <div style="display: flex; justify-content: space-between; font-weight: 700; font-size: 1.125rem; line-height: 1.75rem;"><span>Grand Total</span><span>৳ ${total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>
                            </div>
                        </div>
                    </footer>
                </div>
            `;
        }).join('');
        
        printWindow.document.write(`<html><head><title>Invoices</title><style>${styles}</style></head><body>${allInvoicesHtml}</body></html>`);
        printWindow.document.close();
        setTimeout(() => {
            printWindow.print();
            printWindow.close();
        }, 500);
    };
    
    const getFilteredOrdersForExport = () => {
        let ordersToProcess = [...orders];

        if (exportDateRange?.from) {
            const toDate = exportDateRange.to ? new Date(exportDateRange.to) : new Date(exportDateRange.from);
            toDate.setHours(23, 59, 59, 999);
            ordersToProcess = ordersToProcess.filter(order => {
                const orderDate = new Date(order.date);
                return orderDate >= exportDateRange.from! && orderDate <= toDate;
            });
        }
        return ordersToProcess;
    };

    const handleExportExcel = () => {
        const ordersToExport = getFilteredOrdersForExport().map(order => {
            const { profit, profitRatio } = calculateDerivedFields(order);
            const { notes, customerContact, items, ...restOfOrder } = order;
            return {
                ...restOfOrder,
                'Items': order.items.map(item => item.name).join(', '),
                'Total Quantity': order.items.reduce((sum, item) => sum + item.quantity, 0),
                'Tracking ID': order.trackingId || '',
                profit: profit,
                profitRatio: `${profitRatio.toFixed(2)}%`,
            };
        });

        const worksheet = XLSX.utils.json_to_sheet(ordersToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Orders');
        const fileName = `orders_${format(exportDateRange?.from || new Date(), 'yyyy-MM-dd')}_to_${format(exportDateRange?.to || new Date(), 'yyyy-MM-dd')}.xlsx`;
        XLSX.writeFile(workbook, fileName);
        setIsExportPopoverOpen(false);
        toast({ title: "Export Successful", description: `${ordersToExport.length} orders exported to ${fileName}.` });
    };

    const handleExportPdf = () => {
        const ordersToExport = getFilteredOrdersForExport();
        const doc = new jsPDF();
        const pdfHeaders = ['Invoice ID', 'Product Name', 'Purchase Price', 'Sell Price', 'Profit'];
        const body = ordersToExport.map(order => [
            order.invoiceId,
            order.items.map(item => item.name).join(', '),
            `৳${order.purchasePrice.toLocaleString()}`,
            `৳${order.sellPrice.toLocaleString()}`,
            `৳${order.profit.toLocaleString()}`,
        ]);

        (doc as any).autoTable({
            head: [pdfHeaders],
            body: body,
        });
        doc.save(`orders_summary_${format(exportDateRange?.from || new Date(), 'yyyy-MM-dd')}_to_${format(exportDateRange?.to || new Date(), 'yyyy-MM-dd')}.pdf`);
        setIsExportPopoverOpen(false);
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
                if (typeof lastInvoiceId === 'number') {
                    newInvoiceId = lastInvoiceId + 1;
                }
            }
            

            const newOrderData: Partial<Order> = {
                date: new Date().toISOString().split('T')[0],
                items: [{
                    id: `item-${Date.now()}`,
                    name: product.name,
                    quantity: 1,
                    price: product.sellPrice,
                    purchasePrice: product.purchasePrice,
                    priceToReseller: 0,
                    supplierName: '',
                }],
                invoiceId: newInvoiceId,
                deliveryStatus: 'Processing',
                orderSource: 'Direct',
            };
            const derivedFields = calculateDerivedFields(newOrderData);
            
            setCurrentRowData({ ...newOrderData, ...derivedFields });
            setEditingRowId('new_order');
            toast({ title: "Product Added", description: `${product.name} added to a new order.` });
        } else {
            toast({ variant: 'destructive', title: "Product Not Found", description: `No product with barcode ${barcode} found.` });
        }
    };
    
    const getStatusInfo = (status: DeliveryStatus) => {
        switch (status) {
            case 'Delivered': return { color: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300', hoverColor: 'hover:bg-green-600/90', solidColor: 'bg-green-600', icon: PackageCheck, rowColor: 'bg-green-500/5' };
            case 'Walk-in Customer': return { color: 'bg-purple-100 text-purple-800 dark:bg-purple-900/20 dark:text-purple-300', hoverColor: 'hover:bg-purple-600/90', solidColor: 'bg-purple-600', icon: UserCheck, rowColor: 'bg-green-500/5' };
            case 'Processing': return { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300', hoverColor: 'hover:bg-blue-600/90', solidColor: 'bg-blue-600', icon: Hourglass, rowColor: 'bg-blue-500/5' };
            case 'Sent to Courier': return { color: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-300', hoverColor: 'hover:bg-cyan-600/90', solidColor: 'bg-cyan-600', icon: Send, rowColor: 'bg-blue-500/5' };
            case 'Assigned to Delivery Man': return { color: 'bg-teal-100 text-teal-800 dark:bg-teal-900/20 dark:text-teal-300', hoverColor: 'hover:bg-teal-600/90', solidColor: 'bg-teal-600', icon: UserCheck, rowColor: 'bg-blue-500/5' };
            case 'Confirmed': return { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300', hoverColor: 'hover:bg-blue-600/90', solidColor: 'bg-blue-600', icon: Hourglass, rowColor: 'bg-blue-500/5' };
            case 'Cancelled': return { color: 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300', hoverColor: 'hover:bg-red-600/90', solidColor: 'bg-red-600', icon: PackageX, rowColor: 'bg-red-500/5' };
            case 'Returned': return { color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300', hoverColor: 'hover:bg-yellow-500/90', solidColor: 'bg-yellow-500', icon: RotateCcw, rowColor: 'bg-red-500/5' };
            case 'Failed': return { color: 'bg-slate-100 text-slate-800 dark:bg-slate-900/20 dark:text-slate-300', hoverColor: 'hover:bg-slate-600/90', solidColor: 'bg-slate-600', icon: AlertCircle, rowColor: 'bg-red-500/5' };
            case 'Unapproved': return { color: 'bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300', hoverColor: 'hover:bg-orange-500/90', solidColor: 'bg-orange-500', icon: ShieldQuestion, rowColor: 'bg-orange-500/5' };
            default: return { color: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300', hoverColor: 'hover:bg-gray-600/90', solidColor: 'bg-gray-600', icon: Package, rowColor: '' };
        }
    };
    
    const getStatusFilterClass = (status: DeliveryStatus | 'all') => {
        if (statusFilter !== status) return 'bg-muted text-muted-foreground hover:bg-muted/80';
        if(status === 'all') return 'bg-primary text-primary-foreground';
        
        const { solidColor, hoverColor } = getStatusInfo(status as DeliveryStatus);
        return `${solidColor} text-white ${hoverColor}`;
    };

    const isAdminView = user?.role !== 'dropshipper';
    
    
    const dropshipperHeaders: { key: keyof Order | string; label: string | React.ReactNode, icon?: React.ElementType }[] = [
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Customer', icon: User },
        { key: 'customerContact', label: 'Contact', icon: Phone },
        { key: 'priceToReseller', label: 'Your Price', icon: DollarSign },
        { key: 'sellPrice', label: 'Sell Price', icon: TrendingUp },
        { key: 'deliveryCost', label: 'DC', icon: Truck },
        { key: 'codCharge', label: 'COD', icon: BadgePercent },
        { key: 'deliveryStatus', label: 'Status', icon: Activity },
        { key: 'courierInfo', label: 'Courier', icon: Truck },
    ];

    const adminHeaders: { key: keyof Order | "notes" | "courierInfo" | "whatsAppStatus" | "fraudCheck" | "resellerInfo" | "smsStatus"; label: string | React.ReactNode, minWidth?: string, maxWidth?: string, icon?: React.ElementType, className?: string }[] = [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'ID', icon: Hash },
        { key: 'customerName', label: 'Customer', icon: User },
        { key: 'items', label: 'Product', minWidth: '150px', maxWidth: '250px', icon: Package },
        { key: 'resellerInfo', label: 'Reseller', icon: User },
        { key: 'courierInfo', label: 'Courier', icon: Truck },
        { key: 'purchasePrice', label: 'Purchase', icon: TrendingDown },
        { key: 'sellPrice', label: 'Sell', icon: TrendingUp },
        { key: 'deliveryCost', label: 'DC', icon: Truck },
        { key: 'profit', label: <DollarSign className="h-4 w-4" /> },
        { key: 'profitRatio', label: <BadgePercent className="h-4 w-4" /> },
        { key: 'fraudCheck', label: 'Check', icon: ShieldAlert },
        { key: 'smsStatus', label: <MessageSquare className="h-4 w-4" /> },
    ];

    const tableHeaders = useMemo(() => {
        if (!isAdminView) return dropshipperHeaders;
        if (orderTypeFilter === 'retail') {
            return adminHeaders.filter(h => h.key !== 'resellerInfo');
        }
        return adminHeaders;
    }, [isAdminView, orderTypeFilter]);
    
    
    
    const renderCell = (order: Order, field: string) => {
        if (field === 'resellerInfo') {
            if (!order.resellerId) return <span className="text-xs text-muted-foreground">N/A</span>;
            const reseller = resellers?.find(r => r.userId === order.resellerId);
            if (!reseller) return <span className="text-xs text-muted-foreground">{order.resellerId.slice(0,6)}...</span>;
            
            return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger>
                            <div className="font-medium truncate max-w-[100px]">
                                {`${reseller.storeName.substring(0,6)}... (${reseller.userId.slice(-6)})`}
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>{reseller.storeName}</p>
                            <p className="text-muted-foreground">{reseller.userId}</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
        
        if (field === 'items') {
            const itemsContent = (
                <ul className="list-none p-0 m-0 space-y-1">
                    {order.items.map((item, index) => (
                        <li key={index} className="flex items-center gap-2">
                            {item.color && (
                                <span className="h-2.5 w-2.5 rounded-full border" style={{ backgroundColor: item.color }}></span>
                            )}
                            <span>{item.name} (x{item.quantity})</span>
                        </li>
                    ))}
                </ul>
            );
             return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger>
                            <div className="truncate max-w-[200px]">
                                {order.items.length > 0 && (
                                    <div className="flex items-center">
                                        {order.items[0].color && (
                                             <span className="h-2.5 w-2.5 rounded-full mr-2 border flex-shrink-0" style={{ backgroundColor: order.items[0].color }}></span>
                                        )}
                                        <span className="truncate">{order.items[0].name} (x{order.items[0].quantity})</span>
                                        {order.items.length > 1 && <span className="ml-1 text-muted-foreground">+{order.items.length - 1} more</span>}
                                    </div>
                                )}
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            {itemsContent}
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
        if (field === 'deliveryStatus') {
            const {color, icon: Icon} = getStatusInfo(order.deliveryStatus);
            let statusText = order.deliveryStatus;
            if (statusText === 'Assigned to Delivery Man') statusText = 'Assigned';
            return (
                <span className={cn('px-2 py-1 text-xs font-medium rounded-full flex items-center gap-1.5 whitespace-nowrap', color)}>
                    <Icon className="h-3.5 w-3.5"/> 
                    {statusText}
                </span>
            );
        }
        if (field === 'courierInfo') {
            if (!order.courier) return <span className="text-xs text-muted-foreground">N/A</span>;
            
            const content = (
                <div className="flex items-center gap-1">
                    {order.trackingUrl && <Link2 className="h-4 w-4" />}
                    <span>{order.trackingId || order.courier}</span>
                </div>
            );

            if (order.trackingUrl) {
                return (
                    <a href={order.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                        {content}
                    </a>
                )
            }
            return <span className="text-xs">{content}</span>;
        }
         if (field === 'fraudCheck') {
            const { fraudCheck } = order;
            if (isCheckingFraud === order.id || fraudCheck?.status === 'processing') {
                return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />;
            }
            if (!fraudCheck || fraudCheck.status === 'failed' || fraudCheck.indicator === 'neutral') {
                return <span className="text-xs text-muted-foreground">N/A</span>;
            }
            const indicatorClasses = {
                green: 'text-green-500 bg-green-500/10 shadow-lg shadow-green-500/30',
                yellow: 'text-yellow-500 bg-yellow-500/10 shadow-lg shadow-yellow-500/30',
                red: 'text-red-500 bg-red-500/10 shadow-lg shadow-red-500/30',
            };
            const indicatorColor = indicatorClasses[fraudCheck.indicator];

            return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger>
                            <div className={cn("flex items-center gap-1.5 px-2 py-1 rounded-full transition-shadow duration-300", indicatorColor)}>
                                <div className={cn("h-2 w-2 rounded-full", indicatorColor.replace('text-', 'bg-').split(' ')[0])}></div>
                                <span className="text-xs font-medium">{fraudCheck.successRate.toFixed(0)}%</span>
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>{fraudCheck.successfulParcelCount} / {fraudCheck.totalParcelCount} parcels received</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
         if (field === 'smsStatus') {
            if (!order.smsStatus || order.smsStatus === 'Pending') {
                return (
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger>
                                <div className="h-2.5 w-2.5 rounded-full bg-muted" />
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Pending</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                );
            }
            const color = order.smsStatus === 'Sent' ? 'bg-green-500' : 'bg-red-500';
            return (
                 <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger>
                           <div className={cn("h-2.5 w-2.5 rounded-full", color)} />
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>{order.smsStatus}</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'distributedAdCost', 'codCharge'].includes(field as string)) {
            const value = order[field as keyof Order] || 0;

            const currencyPrefix = '৳';
            
            return <span>{currencyPrefix}{Number(value).toLocaleString('en-IN')}</span>;
        }

        if (field === 'profit') {
            const value = order.profit || 0;
             const isNegative = value < 0;
            return <span className={isNegative ? "text-destructive" : ""}>৳{Number(value).toLocaleString('en-IN')}</span>;
        }

        if (field === 'profitRatio') return `${Number(order.profitRatio).toFixed(2)}%`;
        if (field === 'date') return new Date(order.date).toLocaleDateString('en-CA');
        
        if (field === 'supplierName') {
            const itemSuppliers = [...new Set(order.items.map(i => i.supplierName).filter(Boolean))];
            if (itemSuppliers.length === 0) {
                return 'Store Stock';
            }
            if (itemSuppliers.length === 1) {
                return itemSuppliers[0];
            }
            return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger>
                            <span>Multiple</span>
                        </TooltipTrigger>
                        <TooltipContent>
                            <ul className="list-disc pl-4">
                                {itemSuppliers.map(s => <li key={s}>{s}</li>)}
                            </ul>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
        
        if (field === 'customerName') {
            const name = order.customerName || '';
            const words = name.split(' ');
            const shortName = words.length > 2 ? `${words.slice(0, 2).join(' ')}...` : name;
             return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <span className="truncate max-w-[150px]">{shortName}</span>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>{name}</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            )
        }
        return String(order[field as keyof Order] || '');
    };
    
    const handleSendToCourier = async () => {
        const response = await fetch('/api/send-to-courier', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderIds: selectedRows, courier: selectedCourier })
        });
        
        const result = await response.json();

        if (!response.ok) {
            toast({ variant: 'destructive', title: `Error: ${result.error}`, description: result.details || 'An unknown error occurred' });
            return;
        }
        
        const successCount = result.results.filter((r: any) => r.success).length;
        const failureCount = result.results.length - successCount;

        if (successCount > 0) {
            toast({ title: 'Success', description: `${successCount} order(s) sent to ${selectedCourier}.` });
        }
        if (failureCount > 0) {
            const failedOrders = result.results
                .filter((r: any) => !r.success)
                .map((r: any) => `#${r.orderId}: ${r.error}`)
                .join('\n');
            toast({ 
                variant: 'destructive', 
                title: `${failureCount} order(s) failed`, 
                description: <pre className="mt-2 w-[340px] rounded-md bg-slate-950 p-4"><code className="text-white whitespace-pre-wrap">{failedOrders}</code></pre>
            });
        }
        
        setIsCourierDialogOpen(false);
        setSelectedRows([]);
    };

    const handleSendToCourierAction = (order?: Order) => {
        if (order) {
            setSelectedRows([order.id]);
        }
        setIsCourierDialogOpen(true);
    };

    const handleSendSelectedToCourier = () => {
        if (selectedRows.length === 0) {
            toast({ variant: 'destructive', title: 'No orders selected', description: 'Please select one or more orders to send.' });
            return;
        }
        setIsCourierDialogOpen(true);
    };

    

    const handleBulkSendSms = async () => {
        if (selectedRows.length === 0 || !bulkSmsMessage.trim()) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select customers and write a message.' });
            return;
        }

        const selectedOrders = orders.filter(o => selectedRows.includes(o.id));
        
        try {
            const results = await Promise.all(selectedOrders.map(async (o) => {
                let msg = bulkSmsMessage.replace(/{{name}}/g, o.customerName);
                if (o.type === 'dropship') {
                    msg = cleanSmsForDropship(msg);
                }
                return { name: o.customerName, phone: o.customerContact, message: msg };
            }));

            const response = await fetch('/api/bulk-sms', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phones: results, message: '{{message}}' }), // Placeholder since results carry their own message
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to send bulk SMS.');
            }

            const result = await response.json();
            toast({
                title: 'Bulk SMS Sent',
                description: `${result.successCount} messages sent successfully. ${result.failureCount} failed.`,
            });
            setIsBulkSmsDialogOpen(false);
            setBulkSmsMessage('Dear {{name}},');
            setSelectedRows([]);

        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Bulk SMS Error', description: error.message });
        }
    };


    const renderBulkEditModal = () => (
         <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Bulk Edit</AlertDialogTitle>
                <AlertDialogDescription>
                    Select a field and enter a new value to apply to all {selectedRows.length} selected orders.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex flex-col gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="bulk-edit-field" className="text-right">Field</Label>
                    <Select onValueChange={(value) => setBulkEditField(value as keyof Order)}>
                         <SelectTrigger id="bulk-edit-field" className="col-span-3">
                             <SelectValue placeholder="Select a field" />
                         </SelectTrigger>
                         <SelectContent>
                             <SelectItem value="purchasePrice">Purchase Price</SelectItem>
                             <SelectItem value="supplierName">Supplier</SelectItem>
                             <SelectItem value="deliveryStatus">Delivery Status</SelectItem>
                         </SelectContent>
                     </Select>
                </div>
                 <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="bulk-edit-value" className="text-right">Value</Label>
                    { bulkEditField === 'deliveryStatus' ? (
                        <Select onValueChange={(value) => setBulkEditValue(value)}>
                            <SelectTrigger id="bulk-edit-value" className="col-span-3">
                                <SelectValue placeholder="Select status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Unapproved">Unapproved</SelectItem>
                                <SelectItem value="Processing">Processing</SelectItem>
                                <SelectItem value="Sent to Courier">Sent to Courier</SelectItem>
                                <SelectItem value="Assigned to Delivery Man">Assigned to Delivery Man</SelectItem>
                                <SelectItem value="Delivered">Delivered</SelectItem>
                                <SelectItem value="Cancelled">Cancelled</SelectItem>
                                <SelectItem value="Returned">Returned</SelectItem>
                                <SelectItem value="Failed">Failed</SelectItem>
                                <SelectItem value="Walk-in Customer">Walk-in Customer</SelectItem>
                            </SelectContent>
                        </Select>
                    ) : bulkEditField === 'supplierName' ? (
                         <Select onValueChange={(value) => setBulkEditValue(value)}>
                            <SelectTrigger id="bulk-edit-value" className="col-span-3">
                                <SelectValue placeholder="Select a supplier" />
                            </SelectTrigger>
                            <SelectContent>
                               <SelectItem value="__store-stock__">Store Stock</SelectItem>
                               {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    ) : (
                        <Input
                            id="bulk-edit-value"
                            value={bulkEditValue as string}
                            onChange={(e) => setBulkEditValue(e.target.value)}
                            className="col-span-3"
                            type={bulkEditField === 'purchasePrice' ? 'number' : 'text'}
                        />
                    )}
                </div>
                 {bulkEditField === 'deliveryStatus' && (
                    <div className="space-y-4 pt-4 border-t">
                        <div className="flex items-center space-x-2">
                            <Checkbox id="send-sms-checkbox" checked={sendSmsOnBulkUpdate} onCheckedChange={(checked) => setSendSmsOnBulkUpdate(Boolean(checked))}/>
                            <Label htmlFor="send-sms-checkbox">Send SMS notification to customers.</Label>
                        </div>
                        {sendSmsOnBulkUpdate && (
                            <div className="p-3 bg-muted rounded-md text-xs text-muted-foreground">
                                <p className="font-semibold mb-1 text-foreground">SMS Preview:</p>
                                <p className="whitespace-pre-wrap">{bulkSmsPreviewTemplate}</p>
                            </div>
                        )}
                    </div>
                )}
            </div>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setBulkEditField('')}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => handleApplyBulkEdit(bulkEditField === 'deliveryStatus' ? sendSmsOnBulkUpdate : false)} disabled={!bulkEditField}>Apply</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    );
    
    const renderViewOrderDialog = () => {
        if (!viewOrderData) return null;
        const total = viewOrderData.sellPrice + (viewOrderData.deliveryCost || 0);
        const detailsToCopy = [
            `Items: ${viewOrderData.items.map(i => `${i.name}${i.color ? ` (${i.color})` : ''} (x${i.quantity})`).join(', ')}`,
            `Name: ${viewOrderData.customerName}`,
            `Contact: ${viewOrderData.customerContact}`,
            `Address: ${viewOrderData.customerAddress}`,
            viewOrderData.customerEmail ? `Email: ${viewOrderData.customerEmail}` : null,
            viewOrderData.notes ? `Note: ${viewOrderData.notes}` : null,
            `Total: ৳${total.toLocaleString()}`
        ].filter(Boolean).join('\n');
        
        return (
            <Dialog open={isViewOrderOpen} onOpenChange={setIsViewOrderOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Order Details: #{viewOrderData.invoiceId}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4 text-sm">
                        <div className="space-y-1">
                            <h4 className="font-semibold">Items</h4>
                            <ul className="list-none space-y-1 pl-2">
                                {viewOrderData.items.map(i => (
                                    <li key={i.id} className="flex items-center">
                                        {i.color && (
                                            <span className="h-2.5 w-2.5 rounded-full mr-2 border" style={{ backgroundColor: i.color }}></span>
                                        )}
                                        <span>{i.name} (x{i.quantity})</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <Separator />
                        <div className="space-y-1">
                             <h4 className="font-semibold">Customer Details</h4>
                            <p><strong>Name:</strong> {viewOrderData.customerName}</p>
                            <p><strong>Contact:</strong> {viewOrderData.customerContact}</p>
                            <p><strong>Address:</strong> {viewOrderData.customerAddress}</p>
                            {viewOrderData.customerEmail && <p><strong>Email:</strong> {viewOrderData.customerEmail}</p>}
                        </div>
                        {viewOrderData.notes && <div className="space-y-1 pt-2 border-t"><h4 className="font-semibold">Note</h4><p>{viewOrderData.notes}</p></div>}
                        <p className="font-bold pt-2 border-t"><strong>Total Price:</strong> ৳{total.toLocaleString()}</p>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsViewOrderOpen(false)}>Close</Button>
                        <Button onClick={() => {
                            navigator.clipboard.writeText(detailsToCopy);
                            toast({ title: 'Copied!', description: 'Order details copied to clipboard.' });
                        }}>
                           <Copy className="mr-2 h-4 w-4" /> Copy Details
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    const PREDEFINED_COLORS = ["#FF6B6B", "#4ECDC4", "#45B7D1", "#FED766", "#2D2A32", "#9C89B8", "#F0A6CA", "#A1E8AF", "#F7B267", "#F25F5C"];

    const renderEditDialog = () => {
        if (!editingRowId) return null;
        const currentReseller = resellers?.find(r => r.userId === currentRowData?.resellerId);

        const isDropshipperView = user?.role === 'dropshipper';
        
        return (
            <Dialog open={!!editingRowId} onOpenChange={(open) => !open && handleCancel()}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{currentRowData?.id ? 'Edit Order' : 'Add New Order'}</DialogTitle>
                        <DialogDescription>
                            Invoice ID: {currentRowData?.invoiceId}
                            {currentReseller && ` | Reseller: ${currentReseller.storeName}`}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        {isDropshipperView ? (
                           <div className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div><Label>Customer Name</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} /></div>
                                    <div><Label>Customer Contact</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} /></div>
                                </div>
                                <div className="md:col-span-2 relative">
                                    <Label>Customer Address</Label>
                                    <Input value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} onBlur={handleParseAddress} />
                                    <Button size="icon" variant="ghost" className="absolute right-1 bottom-1 h-8 w-8 rounded-full bg-primary/10 hover:bg-primary/20" onClick={handleParseAddress} disabled={isParsingAddress}>
                                        {isParsingAddress ? <Loader2 className="h-4 w-4 animate-spin"/> : <Sparkles className="h-4 w-4 text-primary" />}
                                    </Button>
                                </div>
                                <Separator />
                                <div>
                                    <Label className="mb-2 block">Order Items</Label>
                                    <div className="space-y-2">
                                        {currentRowData?.items?.map((item) => (
                                            <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                                                <div className="col-span-12 sm:col-span-6">
                                                    <ProductSearchCombobox inventory={inventory} onSelect={(product) => handleProductSelect(item.id, product)} value={item.name || ''} isDropshipOnly/>
                                                </div>
                                                <div className="col-span-12 sm:col-span-6 flex items-center gap-2">
                                                    <div className="w-[60px]"><Label htmlFor={`qty-${item.id}`} className="sr-only">Qty</Label><Input id={`qty-${item.id}`} type="number" placeholder="Qty" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-8 w-full text-center" /></div>
                                                    <div className="flex-1"><Label htmlFor={`dropprice-${item.id}`} className="sr-only">Drop Price</Label><Input id={`dropprice-${item.id}`} type="number" placeholder="Drop Price" value={item.priceToReseller || ''} onChange={e => handleItemChange(item.id, 'priceToReseller', e.target.value)} className="h-8 w-full" readOnly/></div>
                                                    <div className="flex-1"><Label htmlFor={`sellprice-${item.id}`} className="sr-only">Sell Price</Label><Input id={`sellprice-${item.id}`} type="number" placeholder="Sell Price" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-8 w-full" /></div>
                                                    <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} className="shrink-0 h-8 w-8" disabled={(currentRowData?.items?.length || 0) <= 1}><X className="h-4 w-4" /></Button>
                                                </div>
                                            </div>
                                        ))}
                                        <Button variant="outline" size="sm" onClick={() => handleAddItem()}><PlusCircle className="mr-2 h-4 w-4" /> Add Item</Button>
                                    </div>
                                </div>
                                <Separator />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                     <div className="space-y-1.5">
                                        <Label>Delivery Charge</Label>
                                        <Select value={String(currentRowData?.deliveryCost || 130)} onValueChange={val => handleChange('deliveryCost', Number(val))}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="70">Inside Chittagong (70 Tk)</SelectItem>
                                                <SelectItem value="130">Outside Chittagong (130 Tk)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Advance Payment</Label>
                                        <Input type="number" value={currentRowData?.advancePayment || 200} onChange={(e) => handleChange('advancePayment', e.target.value)} />
                                         <div className='mt-2 p-3 bg-muted rounded-md text-xs text-muted-foreground space-y-1'>
                                            <p className='font-semibold'>অর্ডার কনফার্ম করতে কাস্টমারের কাছ থেকে কমপক্ষে ২০০ টাকা অগ্রিম পেমেন্ট নিন।</p>
                                            <p>বিকাশ অ্যাপের **পেমেন্ট** অপশন থেকে পেমেন্ট করুন।</p>
                                            <p>
                                                <strong className='text-foreground'>bKash Number:</strong> 
                                                <Button variant="link" size="sm" className="p-0 h-auto ml-1" onClick={() => navigator.clipboard.writeText('01615923340')}>01615923340</Button>
                                            </p>
                                            <p>রেফারেন্স হিসেবে এই অর্ডারের ইনভয়েস আইডি দিন।</p>
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Advance Trx ID</Label>
                                        <Input value={(currentRowData as any)?.transactionId || ''} onChange={(e) => handleChange('transactionId' as any, e.target.value)} />
                                    </div>
                                </div>
                                <div>
                                    <Label>Notes</Label>
                                    <Textarea placeholder="e.g : Courier / Customize info" value={currentRowData?.notes || ''} onChange={e => handleChange('notes', e.target.value)} />
                                </div>
                            </div>
                        ) : (
                            <>
                                { /* Admin Full Form */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div><Label>Customer Name</Label><Input value={currentRowData?.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} /></div>
                                    <div><Label>Customer Contact</Label><Input value={currentRowData?.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} /></div>
                                    <div className="md:col-span-2 relative">
                                        <Label>Customer Address</Label>
                                        <Input value={currentRowData?.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} onBlur={handleParseAddress} />
                                        <Button size="icon" variant="ghost" className="absolute right-1 bottom-1 h-8 w-8 rounded-full bg-primary/10 hover:bg-primary/20" onClick={handleParseAddress} disabled={isParsingAddress}>
                                            {isParsingAddress ? <Loader2 className="h-4 w-4 animate-spin"/> : <Sparkles className="h-4 w-4 text-primary" />}
                                        </Button>
                                    </div>
                                    <div><Label>Customer Email</Label><Input type="email" value={currentRowData?.customerEmail || ''} onChange={(e) => handleChange('customerEmail', e.target.value)} /></div>
                                    <div><Label>Order Date</Label><Input type="date" value={currentRowData?.date || ''} onChange={(e) => handleChange('date', e.target.value)} /></div>
                                </div>

                                <Separator />
                                <div>
                                    <Label className="mb-2 block">Order Items</Label>
                                    <div className="space-y-2">
                                        {currentRowData?.items?.map((item, index) => (
                                            <div key={item.id} className="space-y-2 p-2 border rounded-md">
                                                <div className="grid grid-cols-12 gap-2 items-start">
                                                    <div className="col-span-12 sm:col-span-4">
                                                        {customProductFlags[index] ? (
                                                            <Input placeholder="Custom Product Name" value={item.name} onChange={e => handleItemChange(item.id, 'name', e.target.value)} className="h-9" />
                                                        ) : (
                                                            <ProductSearchCombobox inventory={inventory} onSelect={(product) => handleProductSelect(item.id, product)} value={item.name || ''} />
                                                        )}
                                                        <div className="flex items-center space-x-2 mt-2">
                                                            <Checkbox id={`custom-product-${item.id}`} checked={!!customProductFlags[index]} onCheckedChange={(checked) => setCustomProductFlags(prev => ({ ...prev, [index]: !!checked}))}/>
                                                            <label htmlFor={`custom-product-${item.id}`} className="text-xs font-medium leading-none">New Product</label>
                                                        </div>
                                                    </div>
                                                    <div className="col-span-12 sm:col-span-8 flex flex-wrap items-center gap-2">
                                                        {customProductFlags[index] && <div className="w-24"><Label htmlFor={`sku-${item.id}`} className="sr-only">SKU</Label><Input id={`sku-${item.id}`} placeholder="SKU" value={item.sku || ''} onChange={e => handleItemChange(item.id, 'sku', e.target.value)} className="h-9" /></div>}
                                                        <div className="w-16"><Label htmlFor={`qty-${item.id}`} className="sr-only">Qty</Label><Input id={`qty-${item.id}`} type="number" placeholder="Qty" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-9 text-center" /></div>
                                                        <div className="flex-1 min-w-[5rem]"><Label htmlFor={`sell-price-${item.id}`} className="sr-only">Sell Price</Label><Input id={`sell-price-${item.id}`} type="number" placeholder="Sell Price" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-9" /></div>
                                                        {orderTypeFilter === 'dropship' && <div className="flex-1 min-w-[5rem]"><Label htmlFor={`reseller-price-${item.id}`} className="sr-only">Reseller Price</Label><Input id={`reseller-price-${item.id}`} type="number" placeholder="Reseller Price" value={item.priceToReseller || ''} onChange={e => handleItemChange(item.id, 'priceToReseller', e.target.value)} className="h-9" /></div>}
                                                        <div className="flex-1 min-w-[5rem]"><Label htmlFor={`purchase-price-${item.id}`} className="sr-only">Purchase Price</Label><Input id={`purchase-price-${item.id}`} type="number" placeholder="Purchase Price" value={item.purchasePrice} onChange={e => handleItemChange(item.id, 'purchasePrice', e.target.value)} className="h-9" /></div>
                                                        <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} className="h-9" disabled={(currentRowData?.items?.length || 0) <= 1}><X className="h-4 w-4" /></Button>
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-12 gap-2 items-center">
                                                    <div className="col-span-6">
                                                        <Label className="text-xs flex items-center gap-1"><Factory className="h-3 w-3" /> Supplier</Label>
                                                        <Select
                                                            value={item.supplierName || '__store-stock__'}
                                                            onValueChange={val => handleItemChange(item.id, 'supplierName', val === '__store-stock__' ? '' : val)}
                                                        >
                                                            <SelectTrigger className="h-9"><SelectValue placeholder="Store Stock" /></SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="__store-stock__">Store Stock</SelectItem>
                                                                {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <div className="col-span-6">
                                                        <Label className="text-xs flex items-center gap-1"><Palette className="h-3 w-3" /> Color</Label>
                                                        <Popover>
                                                            <PopoverTrigger asChild>
                                                                <Button variant="outline" className="w-full justify-start font-normal h-9">
                                                                    {item.color ? (
                                                                        <div className="flex items-center gap-2">
                                                                            <div className="h-4 w-4 rounded-full border" style={{ backgroundColor: item.color }} />
                                                                            {item.color}
                                                                        </div>
                                                                    ) : "Select Color"}
                                                                </Button>
                                                            </PopoverTrigger>
                                                            <PopoverContent className="w-auto p-2 space-y-2">
                                                                <div className="grid grid-cols-5 gap-2">
                                                                    {PREDEFINED_COLORS.map(color => (
                                                                        <Button key={color} variant="outline" size="icon" className="h-8 w-8" onClick={() => handleItemChange(item.id, 'color', color)}>
                                                                            <div className="h-4 w-4 rounded-full border" style={{ backgroundColor: color }} />
                                                                        </Button>
                                                                    ))}
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <Input type="color" value={item.color || "#000000"} onChange={(e) => handleItemChange(item.id, 'color', e.target.value)} className="h-9 w-10 p-1" />
                                                                    <Input type="text" value={item.color || ""} onChange={(e) => handleItemChange(item.id, 'color', e.target.value)} placeholder="#RRGGBB" className="h-9"/>
                                                                </div>
                                                                <Button variant="ghost" size="sm" onClick={() => handleItemChange(item.id, 'color', '')} className="w-full">Clear Color</Button>
                                                            </PopoverContent>
                                                        </Popover>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <Button variant="outline" size="sm" onClick={() => handleAddItem()}><PlusCircle className="mr-2 h-4 w-4" /> Add Item</Button>
                                            <Button variant="outline" size="sm" onClick={() => setIsScannerOpen(true)}><Barcode className="mr-2 h-4 w-4" /> Scan Product</Button>
                                        </div>
                                    </div>
                                </div>
                                <Separator />
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {orderTypeFilter === 'dropship' && !isDropshipperView && (
                                        <div className="space-y-1.5">
                                            <Label>Reseller</Label>
                                            <Select value={currentRowData?.resellerId || ''} onValueChange={val => handleChange('resellerId', val)}>
                                                <SelectTrigger><SelectValue placeholder="Select Reseller"/></SelectTrigger>
                                                <SelectContent>
                                                    {resellers?.map(r => <SelectItem key={r.userId} value={r.userId}>{r.storeName}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    )}
                                   
                                    <div className="space-y-1.5">
                                        <Label>Order Source</Label>
                                        <Select value={currentRowData?.orderSource || 'Direct'} onValueChange={val => handleChange('orderSource', val)}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="WooCommerce">WooCommerce</SelectItem>
                                                <SelectItem value="Direct">Direct</SelectItem>
                                                <SelectItem value="Other">Other</SelectItem>
                                                <SelectItem value="Excel">Excel</SelectItem>
                                                <SelectItem value="Facebook">Facebook</SelectItem>
                                                <SelectItem value="Instagram">Instagram</SelectItem>
                                                <SelectItem value="Website">Website</SelectItem>
                                                <SelectItem value="Store">Store</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Delivery Cost</Label>
                                        <Input type="number" value={currentRowData?.deliveryCost || 0} onChange={(e) => handleChange('deliveryCost', e.target.value)} />
                                        <div className="flex items-center space-x-2 mt-2">
                                            <Checkbox id="deduct-delivery" checked={currentRowData?.deductDeliveryCost} onCheckedChange={checked => handleChange('deductDeliveryCost', checked)} />
                                            <label htmlFor="deduct-delivery" className="text-xs font-medium leading-none">Deduct From Profit</label>
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Advance Payment</Label>
                                        <Input type="number" value={currentRowData?.advancePayment || 0} onChange={(e) => handleChange('advancePayment', e.target.value)} />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t">
                                    {!isDropshipperView && (
                                        <div>
                                            <Label>Status</Label>
                                            <Select value={currentRowData?.deliveryStatus} onValueChange={(val: DeliveryStatus) => handleChange('deliveryStatus', val)}>
                                                <SelectTrigger className={cn(getStatusInfo(currentRowData?.deliveryStatus as DeliveryStatus).color)}>
                                                <SelectValue placeholder="Select Status" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                <SelectItem value="Unapproved">Unapproved</SelectItem>
                                                <SelectItem value="Processing">Processing</SelectItem>
                                                <SelectItem value="Sent to Courier">Sent to Courier</SelectItem>
                                                <SelectItem value="Assigned to Delivery Man">Assigned to Delivery Man</SelectItem>
                                                <SelectItem value="Delivered">Delivered</SelectItem>
                                                <SelectItem value="Cancelled">Cancelled</SelectItem>
                                                <SelectItem value="Returned">Returned</SelectItem>
                                                <SelectItem value="Failed">Failed</SelectItem>
                                                <SelectItem value="Walk-in Customer">Walk-in Customer</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    )}
                                    <div>
                                        <Label>Notes</Label>
                                        <Textarea placeholder="e,g : Courier / Customize info" value={currentRowData?.notes || ''} onChange={e => handleChange('notes', e.target.value)} />
                                    </div>
                                </div>
                                <div className="flex items-center space-x-4 pt-2">
                                    {!isDropshipperView && (
                                        <div className="flex items-center space-x-2">
                                            <Checkbox id="cod-charge" checked={currentRowData?.applyCodCharge} onCheckedChange={checked => handleChange('applyCodCharge', checked)} />
                                            <label
                                                htmlFor="cod-charge"
                                                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                            >
                                                Apply 1% COD Charge
                                            </label>
                                        </div>
                                    )}
                                     <div className="flex items-center space-x-2">
                                        <Checkbox id="is-exchange" checked={currentRowData?.isExchange} onCheckedChange={checked => handleChange('isExchange', checked)} />
                                        <label htmlFor="is-exchange" className="text-sm font-medium leading-none">Is Exchange Parcel</label>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button type="button" variant="secondary">Cancel</Button>
                        </DialogClose>
                        <Button type="button" onClick={() => handleSave()}>Save changes</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    }


    return (
        <TooltipProvider>
            <Card>
                <CardHeader>
                    <CardTitle>Orders</CardTitle>
                    <CardDescription>Manage and track all your customer orders.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="mb-4 border-b pb-4 flex flex-col sm:flex-row items-center justify-between gap-2">
                        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                            <Button onClick={handleAddNew} className="w-full sm:w-auto">
                                <PlusCircle className="mr-2 h-4 w-4" /> Add New Order
                            </Button>
                            {isAdminView && <Button onClick={() => setIsScannerOpen(true)} variant="outline" title="Scan a product to add to a new order" className="w-full sm:w-auto">
                                <Barcode className="mr-2 h-4 w-4" /> Scan Product
                            </Button>}
                        </div>
                        {isAdminView && <Popover open={isExportPopoverOpen} onOpenChange={setIsExportPopoverOpen}>
                            <PopoverTrigger asChild>
                                <Button variant="outline" className="whitespace-nowrap w-full sm:w-auto">
                                    Export <ChevronDown className="ml-2 h-4 w-4" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="end">
                                <div className="p-4 space-y-2">
                                     <h4 className="font-medium leading-none">Export Options</h4>
                                     <p className="text-sm text-muted-foreground">Select a date range for your export.</p>
                                    <AppCalendar
                                        mode="range"
                                        selected={exportDateRange}
                                        onSelect={setExportDateRange}
                                    />
                                    <div className="flex gap-2 pt-2">
                                        <Button onClick={handleExportExcel} size="sm" className="w-full">
                                            <FileSpreadsheet className="mr-2 h-4 w-4"/> Export Excel
                                        </Button>
                                        <Button onClick={handleExportPdf} size="sm" className="w-full">
                                             <Download className="mr-2 h-4 w-4"/> Export PDF
                                        </Button>
                                    </div>
                                </div>
                            </PopoverContent>
                        </Popover>}
                    </div>
                    <div className="space-y-4 mb-4">
                        <div className="flex flex-col sm:flex-row gap-2">
                            <div className="relative w-full sm:w-auto sm:min-w-[300px] flex-grow">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    type="search"
                                    placeholder="Search orders..."
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    className="pl-8 w-full"
                                />
                            </div>
                            <Popover>
                                <PopoverTrigger asChild>
                                  <Button id="date" variant={"outline"} className="w-full sm:w-auto justify-start text-left font-normal">
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {dateRangeFilter?.from ? (
                                      dateRangeFilter.to ? (
                                        <>
                                          {format(dateRangeFilter.from, "LLL dd, y")} -{" "}
                                          {format(dateRangeFilter.to, "LLL dd, y")}
                                        </>
                                      ) : (
                                        format(dateRangeFilter.from, "LLL dd, y")
                                      )
                                    ) : (
                                      <span>Filter by date</span>
                                    )}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="end">
                                  <AppCalendar
                                    initialFocus
                                    mode="range"
                                    defaultMonth={dateRangeFilter?.from}
                                    selected={dateRangeFilter}
                                    onSelect={(range) => setDateRangeFilter(range)}
                                    numberOfMonths={2}
                                  />
                                </PopoverContent>
                            </Popover>
                        </div>
                        <div className="flex items-center gap-2 rounded-md bg-muted p-1 overflow-x-auto">
                             <Tooltip>
                                <TooltipTrigger asChild>
                                    <Filter className="h-5 w-5 mx-2 text-muted-foreground" />
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>Filter by Status</p>
                                </TooltipContent>
                            </Tooltip>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('all'))} size="sm" onClick={() => setStatusFilter('all')}><List className="h-4 w-4" />All</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Unapproved'))} size="sm" onClick={() => setStatusFilter('Unapproved')}><ShieldQuestion className="h-4 w-4" />Unapproved</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Processing'))} size="sm" onClick={() => setStatusFilter('Processing')}><Hourglass className="h-4 w-4" />Processing</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Sent to Courier'))} size="sm" onClick={() => setStatusFilter('Sent to Courier')}><Send className="h-4 w-4" />Sent to Courier</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Assigned to Delivery Man'))} size="sm" onClick={() => setStatusFilter('Assigned to Delivery Man')}><UserCheck className="h-4 w-4" />Assigned</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Delivered'))} size="sm" onClick={() => setStatusFilter('Delivered')}><PackageCheck className="h-4 w-4" />Delivered</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Cancelled'))} size="sm" onClick={() => setStatusFilter('Cancelled')}><PackageX className="h-4 w-4" />Cancelled</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Returned'))} size="sm" onClick={() => setStatusFilter('Returned')}><RotateCcw className="h-4 w-4" />Returned</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Failed'))} size="sm" onClick={() => setStatusFilter('Failed')}><AlertCircle className="h-4 w-4" />Failed</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Walk-in Customer'))} size="sm" onClick={() => setStatusFilter('Walk-in Customer')}><UserCheck className="h-4 w-4" />Walk-in</Button>
                        </div>
                    </div>
                    {isAdminView && <div className="flex flex-col sm:flex-row items-center gap-2 justify-end flex-wrap mb-4">
                         {selectedRows.length > 0 && (
                             <>
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="outline" size="sm" className="w-full sm:w-auto">
                                            <Edit className="mr-2 h-4 w-4" />
                                            Bulk Edit ({selectedRows.length})
                                        </Button>
                                    </AlertDialogTrigger>
                                    {renderBulkEditModal()}
                                </AlertDialog>

                                <Button variant="default" size="sm" className="w-full sm:w-auto" onClick={handleSendSelectedToCourier}>
                                    <Send className="mr-2 h-4 w-4" />
                                    Courier Entry ({selectedRows.length})
                                </Button>
                                
                                <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => setIsBulkSmsDialogOpen(true)}>
                                    <MessageSquare className="mr-2 h-4 w-4" />
                                    Send SMS ({selectedRows.length})
                                </Button>

                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="outline" size="sm" className="w-full sm:w-auto">
                                            <Printer className="mr-2 h-4 w-4" />
                                            Print ({selectedRows.length})
                                            <ChevronDown className="ml-2 h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent>
                                        <DropdownMenuItem onSelect={() => handleBulkPrint('a4')}>
                                            <FileText className="mr-2 h-4 w-4" /> A4 Invoices
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => handleBulkPrint('a5')}>
                                            <FileText className="mr-2 h-4 w-4" /> A5 Invoices
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>

                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="destructive" size="sm" className="w-full sm:w-auto">
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            Delete ({selectedRows.length})
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                This action cannot be undone. This will permanently delete {selectedRows.length} selected orders.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                            <AlertDialogAction onClick={handleBulkDelete} className="bg-destructive hover:bg-destructive/90">
                                                Yes, delete
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                             </>
                         )}
                    </div>}
                    <div className="relative max-h-[65vh] overflow-auto">
                        <Table>
                            <TableHeader className="sticky top-0 z-10 bg-card/80 backdrop-blur-sm">
                                <TableRow className="border-b border-primary/30 hover:bg-transparent">
                                    <TableHead className="px-2">
                                        <Checkbox
                                            checked={isAllSelected}
                                            onCheckedChange={(checked) => handleSelectAll(Boolean(checked))}
                                            aria-label="Select all"
                                        />
                                    </TableHead>
                                    {tableHeaders.map(h => {
                                        const label = h.label as string;
                                        return (
                                            <TableHead key={h.key as string} className={cn("whitespace-nowrap", h.className)} style={{ minWidth: h.minWidth, maxWidth: h.maxWidth }}>
                                                <Tooltip>
                                                    <TooltipTrigger className="flex items-center gap-2">
                                                        {h.icon && <h.icon className="h-4 w-4" />}
                                                        {label}
                                                    </TooltipTrigger>
                                                    <TooltipContent>
                                                        <p>{h.label}</p>
                                                    </TooltipContent>
                                                </Tooltip>
                                            </TableHead>
                                        )
                                    })}
                                    <TableHead><span className="sr-only">Actions</span></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOrders.map(order => {
                                    const statusInfo = getStatusInfo(order.deliveryStatus);
                                    return (
                                    <TableRow 
                                        key={order.id} 
                                        data-state={selectedRows.includes(order.id) ? 'selected' : ''}
                                        className={cn('transition-colors', statusInfo.rowColor)}
                                    >
                                        <TableCell className="px-2">
                                            <Checkbox
                                                checked={selectedRows.includes(order.id)}
                                                onCheckedChange={(checked) => handleRowSelect(order.id, Boolean(checked))}
                                                aria-label="Select row"
                                            />
                                        </TableCell>
                                        {tableHeaders.map(h => {
                                            const cellContent = renderCell(order as Order, h.key as any);
                                            return (
                                                <TableCell key={h.key as string} className={cn("whitespace-nowrap py-2 align-top", h.className)}>
                                                    {h.key === 'invoiceId' && isAdminView ? 
                                                        <span className={cn('px-2 py-1 text-xs font-medium rounded-full', statusInfo.color)}>
                                                            {cellContent}
                                                        </span>
                                                        : cellContent
                                                    }
                                                </TableCell>
                                            )
                                        })}
                                        <TableCell className="py-2 align-top">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem onSelect={() => handleEdit(order)}><Edit className="mr-2 h-4 w-4" />Edit</DropdownMenuItem>
                                                    {isAdminView && <DropdownMenuItem onSelect={() => handleCheckFraud(order)} disabled={!order.customerContact || isCheckingFraud === order.id}>
                                                        {isCheckingFraud === order.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <ShieldAlert className="mr-2 h-4 w-4" />}
                                                        Check Fraud Record
                                                    </DropdownMenuItem>}
                                                     <DropdownMenuItem onSelect={() => { setViewOrderData(order); setIsViewOrderOpen(true); }}><View className="mr-2 h-4 w-4" />View Order</DropdownMenuItem>
                                                    {isAdminView && <DropdownMenuItem onSelect={() => handleSendToCourierAction(order)}><Truck className="mr-2 h-4 w-4"/>Courier Entry</DropdownMenuItem>}
                                                    <DropdownMenuItem onSelect={() => setInvoiceOrder(order)}><FileText className="mr-2 h-4 w-4" />Invoice</DropdownMenuItem>
                                                    {isAdminView && <>
                                                      <DropdownMenuItem onSelect={() => handleOpenSmsDialog(order)}>
                                                          <MessageSquare className="mr-2 h-4 w-4" /> Send SMS
                                                      </DropdownMenuItem>
                                                    </>}
                                                    {isAdminView && <>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem className="text-destructive focus:text-destructive focus:bg-destructive/10" onSelect={() => handleDelete(order.id)}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                                                    </>}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                )})}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
            {renderEditDialog()}
            {renderViewOrderDialog()}
            {invoiceOrder && <InvoiceDialog order={invoiceOrder} resellers={resellers} isOpen={!!invoiceOrder} onOpenChange={(open) => {
                if(!open) setInvoiceOrder(null);
            }} 
            />}
            {posReceiptOrder && <POSReceiptDialog isOpen={!!posReceiptOrder} onOpenChange={() => setPosReceiptOrder(null)} order={posReceiptOrder} />}
            {isScannerOpen && <BarcodeScannerDialog 
                isOpen={isScannerOpen}
                onOpenChange={setIsScannerOpen}
                onScan={onBarcodeScanned}
            />}
            <AlertDialog open={isCourierDialogOpen} onOpenChange={setIsCourierDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                    <AlertDialogTitle>Courier Entry</AlertDialogTitle>
                    <AlertDialogDescription>
                        You are about to create a courier entry for {selectedRows.length} order(s) with Steadfast. This action cannot be undone.
                    </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => { setSelectedRows([]); }}>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleSendToCourier}>
                        Confirm & Send
                    </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <Dialog open={isSmsDialogOpen} onOpenChange={setIsSmsDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Send SMS to {smsOrder?.customerName}</DialogTitle>
                        <DialogDescription>
                            Review and edit the message before sending.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Textarea
                            value={smsMessage}
                            onChange={(e) => setSmsMessage(e.target.value)}
                            rows={6}
                            className="text-sm"
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsSmsDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleConfirmAndSendSms} disabled={isSendingSms}>
                            {isSendingSms ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                            Send
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <Dialog open={isBulkSmsDialogOpen} onOpenChange={setIsBulkSmsDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Send Bulk SMS</DialogTitle>
                        <DialogDescription>
                            Write a marketing message to send to {selectedRows.length} selected customer(s).
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                             <Label htmlFor="bulk-sms-message">Message</Label>
                            <Textarea
                                id="bulk-sms-message"
                                placeholder="Write your SMS message here..."
                                value={bulkSmsMessage}
                                onChange={(e) => setBulkSmsMessage(e.target.value)}
                                rows={5}
                            />
                        </div>
                        <p className="text-xs text-muted-foreground">
                            You can use <code className="bg-muted px-1 py-0.5 rounded-sm">{"{{name}}"}</code> to insert the customer's name and <code className="bg-muted px-1 py-0.5 rounded-sm">{"{{brand}}"}</code> to insert your brand name.
                        </p>
                    </div>
                    <DialogFooter>
                         <DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose>
                        <Button onClick={handleBulkSendSms}>
                            <MessageSquare className="mr-2 h-4 w-4"/> Send Message
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </TooltipProvider>
    );
}

export default DataTable;
