

'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Upload, Download, FileSpreadsheet, FileUp, Edit, ChevronDown, Search, BarChartBig, ScanBarcode, MessageSquareQuote, Truck, Printer, Calendar, Package, Hash, TrendingUp, TrendingDown, Activity, Radio, Percent, DollarSign, BadgePercent, Factory, Share2, User, Phone, Mail, MapPin, Filter, List, ListX, PackageCheck, Hourglass, PackageX, RotateCcw, X, BotMessageSquare, AlertTriangle, ShieldQuestion, UserCheck, HelpCircle, Send, Link2, MessageSquare, AlertCircle, Sparkles, Loader2, Copy, View } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import type { Order, Expense, InventoryItem, OrderItem, Supplier, DeliveryStatus, CashTransaction, Customer, Courier, AdCampaign, WhatsAppStatus } from '@/types';
import { useToast } from "@/hooks/use-toast";
import InvoiceDialog from './invoice-dialog';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Label } from '../ui/label';
import { ProductSearchCombobox } from './product-search-combobox';
import BarcodeScannerDialog from './barcode-scanner-dialog';
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, writeBatch, onSnapshot, getDocs, query, where, orderBy, limit, updateDoc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { Textarea } from '../ui/textarea';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Separator } from '../ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import CourierEntryDialog from './courier-entry-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { DateRange } from 'react-day-picker';
import { format, subDays } from 'date-fns';
import { AppCalendar } from '../ui/app-calendar';
import { CITIES, ZONES, AREAS } from '@/lib/pathao-locations';
import { parseAddress } from '@/ai/flows/address-parser-flow';
import { Command, CommandEmpty, CommandInput, CommandGroup, CommandList, CommandItem } from '@/components/ui/command';
import { Check } from 'lucide-react';

const RETURN_CHARGE = 20;

const calculateDerivedFields = (order: Partial<Order>, distributedAdCost: number = 0): { purchasePrice: number, sellPrice: number, profit: number; profitRatio: number, codCharge: number, distributedAdCost: number } => {
    const items = order.items || [];
    const purchasePrice = items.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
    const sellPrice = items.reduce((sum, item) => sum + (item.price * item.quantity) - (item.discount || 0), 0);
    
    const deliveryCost = Number(order.deliveryCost) || 0;
    
    const isCodApplicable = order.deliveryStatus !== 'Walk-in Customer' && order.deliveryStatus !== 'Returned' && order.applyCodCharge !== false;
    const codCharge = isCodApplicable ? sellPrice * 0.01 : 0;
    
    let profit = 0;
    if (order.deliveryStatus === 'Failed' || order.deliveryStatus === 'Returned') {
        profit = -(deliveryCost + RETURN_CHARGE);
    } else if (order.deliveryStatus === 'Delivered' || order.deliveryStatus === 'Walk-in Customer') {
        profit = sellPrice - purchasePrice - distributedAdCost - codCharge;
        if(order.deductDeliveryCost) {
          profit -= deliveryCost;
        }
    } else if (order.deliveryStatus === 'Cancelled') {
        profit = 0;
    }
    
    const profitRatio = sellPrice > 0 ? (profit / sellPrice) * 100 : 0;
    
    return { purchasePrice, sellPrice, profit, profitRatio, codCharge, distributedAdCost };
};


type DataTableProps = {
    orders: Order[];
    selectedRows: string[];
    setSelectedRows: React.Dispatch<React.SetStateAction<string[]>>;
    expenses: Expense[];
    inventory: InventoryItem[];
};

export function DataTable({ orders, selectedRows, setSelectedRows, expenses, inventory }: DataTableProps) {
    const [editingRowId, setEditingRowId] = useState<string | null>(null);
    const [currentRowData, setCurrentRowData] = useState<Partial<Order> | null>(null);
    const [wooCommerceId, setWooCommerceId] = useState('');
    const { toast } = useToast();
    const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [bulkEditField, setBulkEditField] = useState<keyof Order | ''>('');
    const [bulkEditValue, setBulkEditValue] = useState<string | number | boolean>('');
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<DeliveryStatus | 'all'>('all');
    const [supplierFilter, setSupplierFilter] = useState<string>('all');
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>([]);
    const [isCourierDialogOpen, setIsCourierDialogOpen] = useState(false);
    const [selectedCourier, setSelectedCourier] = useState<Courier | ''>('');
    const [isManualCourierDialogOpen, setIsManualCourierDialogOpen] = useState(false);
    const [orderForManualCourier, setOrderForManualCourier] = useState<Order | null>(null);
    const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: subDays(new Date(), 30), to: new Date() });
    const [isActionsPopoverOpen, setIsActionsPopoverOpen] = useState(false);
    const [isParsingAddress, setIsParsingAddress] = useState(false);
    const [isViewOrderOpen, setIsViewOrderOpen] = useState(false);
    const [viewOrderData, setViewOrderData] = useState<Order | null>(null);
    const [customProductFlags, setCustomProductFlags] = useState<{[itemId: string]: boolean}>({});

    
    useEffect(() => {
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            const fetchedSuppliers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier));
            setSuppliers(fetchedSuppliers);
        });
        const unsubCustomers = onSnapshot(collection(db, 'customers'), (snapshot) => {
            const fetchedCustomers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));
            setCustomers(fetchedCustomers);
        });
         const unsubCampaigns = onSnapshot(collection(db, 'adCampaigns'), (snapshot) => {
            const fetchedCampaigns = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AdCampaign));
            setAdCampaigns(fetchedCampaigns);
        });
        return () => {
            unsubSuppliers();
            unsubCustomers();
            unsubCampaigns();
        };
    }, []);

    const ordersWithDistributedAdCost = useMemo(() => {
        if (adCampaigns.length === 0) return orders.map(o => ({...o, distributedAdCost: 0}));

        return orders.map(order => {
            if (order.deliveryStatus !== 'Delivered') {
                return { ...order, distributedAdCost: 0, profit: calculateDerivedFields(order, 0).profit };
            }

            let totalDistributedAdCost = 0;

            adCampaigns.forEach(campaign => {
                const startDate = new Date(campaign.startDate);
                const endDate = new Date(campaign.endDate);

                if (new Date(order.date) < startDate || new Date(order.date) > endDate) {
                    return;
                }

                const orderHasCampaignProduct = order.items.some(item => {
                    const inventoryItem = inventory.find(inv => inv.name === item.name);
                    return inventoryItem && campaign.productIds.includes(inventoryItem.id);
                });

                if (orderHasCampaignProduct) {
                    const campaignOrders = orders.filter(o => {
                        if (o.deliveryStatus !== 'Delivered') return false;
                        const oDate = new Date(o.date);
                        if (oDate < startDate || oDate > endDate) return false;
                        return o.items.some(item => {
                            const inventoryItem = inventory.find(inv => inv.name === item.name);
                            return inventoryItem && campaign.productIds.includes(inventoryItem.id);
                        });
                    });

                    if (campaignOrders.length > 0) {
                        totalDistributedAdCost += campaign.cost / campaignOrders.length;
                    }
                }
            });
            
            const { profit } = calculateDerivedFields(order, totalDistributedAdCost);

            return { ...order, distributedAdCost: totalDistributedAdCost, profit };
        });
    }, [orders, adCampaigns, inventory]);

    const filteredOrders = useMemo(() => {
        let filtered = ordersWithDistributedAdCost;

        if (statusFilter !== 'all') {
            filtered = filtered.filter(order => order.deliveryStatus === statusFilter);
        }
        
        if (supplierFilter !== 'all') {
            if (supplierFilter === 'none') {
                filtered = filtered.filter(order => !order.supplierName || order.supplierName === 'Store Stock');
            } else {
                filtered = filtered.filter(order => order.supplierName === supplierFilter);
            }
        }
        
        if (dateRange?.from && dateRange?.to) {
            filtered = filtered.filter(order => {
                const orderDate = new Date(order.date);
                return orderDate >= (dateRange.from as Date) && orderDate <= (dateRange.to as Date);
            });
        }


        if (searchQuery) {
            const lowercasedQuery = searchQuery.toLowerCase();
            filtered = filtered.filter(order =>
                String(order.invoiceId).toLowerCase().includes(lowercasedQuery) ||
                order.items.some(item => item.name.toLowerCase().includes(lowercasedQuery)) ||
                (order.supplierName && order.supplierName.toLowerCase().includes(lowercasedQuery)) ||
                (order.customerName && order.customerName.toLowerCase().includes(lowercasedQuery))
            );
        }
        
        return filtered.sort((a, b) => {
            const dateA = new Date(a.date).getTime();
            const dateB = new Date(b.date).getTime();
            if (dateA !== dateB) {
                return dateB - dateA;
            }
            return Number(b.invoiceId) - Number(a.invoiceId);
        });
    }, [ordersWithDistributedAdCost, searchQuery, statusFilter, supplierFilter, dateRange]);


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
    
    const handleEdit = (order: Order) => {
        const initialFlags: {[key: string]: boolean} = {};
        order.items.forEach(item => {
            // If item is not in inventory, mark it as custom
            if(!inventory.some(iv => iv.name === item.name)) {
                initialFlags[item.id] = true;
            }
        });
        setCustomProductFlags(initialFlags);
        setEditingRowId(order.id);
        setCurrentRowData(JSON.parse(JSON.stringify(order)));
    };

    const handleCancel = () => {
        setEditingRowId(null);
        setCurrentRowData(null);
        setCustomProductFlags({});
    };
    
    const updateInventoryForStatusChange = async (oldOrder: Order, newOrder: Order, batch: any) => {
        const oldStatus = oldOrder.deliveryStatus;
        const newStatus = newOrder.deliveryStatus;

        if (oldStatus === newStatus || newOrder.supplierName === 'By Cash Balance') {
            return false; 
        }
    
        let inventoryNeedsUpdate = false;
        
        if (newStatus === 'Returned' && oldStatus !== 'Returned') {
             newOrder.items.forEach(item => {
                const inventoryItem = inventory.find(inv => inv.name === item.name);
                if (inventoryItem) {
                    const newQuantity = inventoryItem.quantity + item.quantity;
                    const invRef = doc(db, "inventory", inventoryItem.id);
                    batch.update(invRef, { quantity: newQuantity });
                    inventoryNeedsUpdate = true;
                }
            });
        } 
        else if (oldStatus === 'Returned' && newStatus !== 'Returned') {
             newOrder.items.forEach(item => {
                const inventoryItem = inventory.find(inv => inv.name === item.name);
                if (inventoryItem) {
                    const newQuantity = inventoryItem.quantity - item.quantity;
                    const invRef = doc(db, "inventory", inventoryItem.id);
                    batch.update(invRef, { quantity: newQuantity });
                    inventoryNeedsUpdate = true;
                }
            });
        } else if (newStatus === 'Delivered' && oldStatus !== 'Delivered') {
            newOrder.items.forEach(item => {
                const inventoryItem = inventory.find(inv => inv.name === item.name);
                if (inventoryItem) {
                    const newQuantity = inventoryItem.quantity - item.quantity;
                    const invRef = doc(db, "inventory", inventoryItem.id);
                    batch.update(invRef, { quantity: newQuantity });
                    inventoryNeedsUpdate = true;
                }
            });
        }
        return inventoryNeedsUpdate;
    };
    
    const updateCashFlowForStatusChange = async (oldOrder: Order, newOrder: Order, batch: any) => {
        const oldStatusIsCash = ['Delivered', 'Walk-in Customer'].includes(oldOrder.deliveryStatus);
        const newStatusIsCash = ['Delivered', 'Walk-in Customer'].includes(newOrder.deliveryStatus);
    
        const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "==", newOrder.id));
        const existingCashTransactions = await getDocs(cashQuery);
        
        const supplier = suppliers.find(s => s.name === newOrder.supplierName);
        const isDropshipping = supplier?.sourceType === 'Dropshipping/Reselling';

        // Case 1: Status changed TO a cash-generating status from a non-cash one
        if (newStatusIsCash && !oldStatusIsCash) {
            // Add revenue transaction if it doesn't exist
            if (!existingCashTransactions.docs.some(d => d.data().type === 'reserve')) {
                const revenue = isDropshipping ? newOrder.profit : (newOrder.sellPrice - (newOrder.codCharge || 0) + (newOrder.deductDeliveryCost ? 0 : (newOrder.deliveryCost || 0)));
                
                const cashTransactionData: Omit<CashTransaction, 'id'> = {
                    date: new Date().toISOString().split('T')[0],
                    amount: revenue,
                    type: 'reserve',
                    memo: `Revenue from Invoice ID: ${newOrder.invoiceId}`,
                    orderId: newOrder.id,
                };
                const cashRef = doc(collection(db, 'cashTransactions'));
                batch.set(cashRef, cashTransactionData);
            }
             // Add COGS expense transaction for "By Cash Balance" orders
            if (newOrder.supplierName === 'By Cash Balance' && !existingCashTransactions.docs.some(d => d.data().type === 'manual_expense')) {
                const cogsData: Omit<CashTransaction, 'id'> = {
                     date: new Date().toISOString().split('T')[0],
                     amount: newOrder.purchasePrice,
                     type: 'manual_expense',
                     memo: `COGS for Order: #${newOrder.invoiceId}`,
                     orderId: newOrder.id
                };
                const cogsRef = doc(collection(db, 'cashTransactions'));
                batch.set(cogsRef, cogsData);
            }
        }
        // Case 2: Status changed FROM a cash-generating status to a non-cash one
        else if (!newStatusIsCash && oldStatusIsCash) {
            // Delete all transactions (revenue and cogs) associated with this order
            if (!existingCashTransactions.empty) {
                existingCashTransactions.forEach(doc => {
                    batch.delete(doc.ref);
                });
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
    
    const handleSave = async () => {
        if (!currentRowData) return;

        let finalData = { ...currentRowData };
        
        if (finalData.deliveryStatus === 'Walk-in Customer' && !finalData.customerName?.trim() && !finalData.customerContact?.trim() && !finalData.customerAddress?.trim()) {
            finalData.customerName = 'Walk-in Customer';
        }
        
        finalData = { ...finalData, ...calculateDerivedFields(finalData) } as Order;

        const batch = writeBatch(db);
        let originalOrder = null;
        let shouldSendWhatsApp = false;

        if (currentRowData.id && currentRowData.id !== 'new_order') { 
            originalOrder = orders.find(o => o.id === currentRowData.id);
            if (!originalOrder) {
                toast({ variant: 'destructive', title: "Error", description: "Original order not found." });
                return;
            }
             if (originalOrder.deliveryStatus !== finalData.deliveryStatus) {
                shouldSendWhatsApp = true;
                finalData.whatsAppStatus = 'Pending';
                await updateCashFlowForStatusChange(originalOrder, finalData as Order, batch);
            }
            await updateInventoryForStatusChange(originalOrder, finalData as Order, batch);
        } else { 
            const orderRef = doc(collection(db, 'orders'));
            finalData.id = orderRef.id;
             originalOrder = { ...finalData, deliveryStatus: 'Processing', id: 'new_order_placeholder' } as Order;
             await updateCashFlowForStatusChange(originalOrder, finalData as Order, batch);
        }
        
        const { id, ...dataToSave } = finalData;
        batch.set(doc(db, "orders", id!), dataToSave);
        
        await autoCreateOrUpdateCustomer(finalData as Order, batch);
        
        await batch.commit();

        if (shouldSendWhatsApp) {
            try {
                await sendWhatsAppMessage(finalData as Order);
                await updateDoc(doc(db, 'orders', finalData.id!), { whatsAppStatus: 'Sent' as WhatsAppStatus });
                toast({ title: 'WhatsApp Sent', description: `Status update sent to ${finalData.customerName}.` });
            } catch (error) {
                console.error("WhatsApp Error:", error);
                await updateDoc(doc(db, 'orders', finalData.id!), { whatsAppStatus: 'Failed' as WhatsAppStatus });
                toast({ variant: 'destructive', title: 'WhatsApp Failed', description: 'Could not send status update.' });
            }
        }

        setEditingRowId(null);
        setCurrentRowData(null);
        toast({ title: "Success", description: "Order saved successfully." });
    };

    const handleChange = (field: keyof Order, value: any) => {
        if (!currentRowData) return;
        let updatedData = { ...currentRowData, [field]: value };
        
        const numericFields = ['deliveryCost', 'recipientCity', 'recipientZone', 'recipientArea'];
        if (numericFields.includes(field)) {
             const parsedValue = parseFloat(value);
              updatedData[field as 'deliveryCost' | 'recipientCity' | 'recipientZone' | 'recipientArea'] = isNaN(parsedValue) ? undefined : parsedValue;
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
        
        if (field === 'recipientCity') {
            updatedData.recipientZone = undefined;
            updatedData.recipientArea = undefined;
        }
        if(field === 'recipientZone') {
            updatedData.recipientArea = undefined;
        }


        const derivedFields = calculateDerivedFields(updatedData);
        setCurrentRowData({ ...updatedData, ...derivedFields });
    };

    const handleParseAddress = async () => {
        if (!currentRowData?.customerAddress) return;
        setIsParsingAddress(true);
        try {
            const result = await parseAddress({ text: currentRowData.customerAddress });
            const updatedData = { ...currentRowData };
            if(result.customerName) updatedData.customerName = result.customerName;
            if(result.customerContact) updatedData.customerContact = result.customerContact;
            if(result.recipientCityId) updatedData.recipientCity = result.recipientCityId;
            if(result.recipientZoneId) updatedData.recipientZone = result.recipientZoneId;
            if(result.recipientAreaId) updatedData.recipientArea = result.recipientAreaId;
            setCurrentRowData(updatedData);
            toast({ title: "Address Parsed", description: "Customer details extracted successfully." });
        } catch (error) {
            console.error("AI address parsing failed:", error);
            toast({ variant: 'destructive', title: 'Parsing Failed', description: "Could not automatically parse the address." });
        } finally {
            setIsParsingAddress(false);
        }
    };


    const handleItemChange = (itemId: string, field: keyof OrderItem, value: any) => {
        if (!currentRowData || !currentRowData.items) return;
        
        const updatedItems = currentRowData.items.map(item => {
            if (item.id === itemId) {
                const numericFields = ['quantity', 'price', 'discount', 'purchasePrice'];
                let finalValue = value;
                if(numericFields.includes(field)) {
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
                    purchasePrice: product.purchasePrice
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
            discount: 0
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
        let maxId = 0;
        orders.forEach(order => {
            if (order.invoiceId) {
                const idAsNumber = Number(String(order.invoiceId).replace(/[^0-9]/g, ''));
                if (!isNaN(idAsNumber) && idAsNumber > maxId) {
                    maxId = idAsNumber;
                }
            }
        });
        const newInvoiceId = maxId > 0 ? maxId + 1 : 2021;

        const newOrderData: Partial<Order> = {
            date: new Date().toISOString().split('T')[0], 
            items: [{id: `item-${Date.now()}`, name: '', quantity: 1, price: 0, purchasePrice: 0, discount: 0}], 
            invoiceId: newInvoiceId,
            deliveryStatus: 'Processing', 
            orderSource: 'Direct',
            applyCodCharge: true,
            deductDeliveryCost: false,
        };
        const derivedFields = calculateDerivedFields(newOrderData);
        
        setCustomProductFlags({});
        setCurrentRowData({ ...newOrderData, ...derivedFields });
        setEditingRowId('new_order');
    };
    
    const handleDelete = async (orderId: string) => {
        const batch = writeBatch(db);
        
        const orderRef = doc(db, "orders", orderId);
        batch.delete(orderRef);
        
        // Find and delete associated cash transaction
        const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "==", orderId));
        const cashTransactions = await getDocs(cashQuery);
        cashTransactions.forEach(doc => batch.delete(doc.ref));
        
        await batch.commit();

        toast({ variant: 'destructive', title: "Deleted", description: "Order and related cash transaction have been removed." });
    };

    const handleBulkDelete = async () => {
        const batch = writeBatch(db);
        
        // Find and delete associated cash transactions for all selected orders
        const cashQuery = query(collection(db, "cashTransactions"), where("orderId", "in", selectedRows));
        const cashTransactions = await getDocs(cashQuery);
        cashTransactions.forEach(doc => batch.delete(doc.ref));
        
        selectedRows.forEach(id => {
            batch.delete(doc(db, "orders", id));
        });
        
        await batch.commit();
        
        setSelectedRows([]);
        toast({ variant: 'destructive', title: "Deleted", description: `${selectedRows.length} orders and their related cash transactions have been removed.` });
    };

    const handleApplyBulkEdit = async () => {
        if (!bulkEditField || selectedRows.length === 0) return;
        
        const batch = writeBatch(db);
        const promises = selectedRows.map(async (id) => {
             const orderRef = doc(db, "orders", id);
             const order = orders.find(o => o.id === id);
             if (order) {
                 let valueToApply: any = bulkEditValue;
                  if (bulkEditField === 'deliveryStatus') {
                    const updatedOrderForStatus = { ...order, deliveryStatus: valueToApply as DeliveryStatus };
                    await updateCashFlowForStatusChange(order, updatedOrderForStatus, batch);
                    await updateInventoryForStatusChange(order, updatedOrderForStatus, batch);
                 } else if (typeof order[bulkEditField] === 'number') {
                     valueToApply = Number(bulkEditValue);
                 }
                 const updatedOrder = { ...order, [bulkEditField]: valueToApply };
                 const derived = calculateDerivedFields(updatedOrder);
                 batch.update(orderRef, { ...derived, [bulkEditField]: valueToApply });
             }
        });

        await Promise.all(promises);
        await batch.commit();
        
        toast({ title: "Success", description: `Updated ${selectedRows.length} orders.` });
        setBulkEditField('');
        setBulkEditValue('');
        setSelectedRows([]);
    };
    
    const handleBulkPrint = () => {
        if(selectedRows.length === 0) return;
        
        const selectedOrders = orders.filter(o => selectedRows.includes(o.id));
        
        const allInvoicesHtml = selectedOrders.map(order => {
             const subtotal = order.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
             const totalDiscount = order.items.reduce((sum, item) => sum + (item.discount || 0), 0);
             const totalAfterDiscount = subtotal - totalDiscount;
             const deliveryCost = order.deductDeliveryCost ? 0 : (order.deliveryCost || 0);
             const codCharge = order.codCharge || 0;
             const total = totalAfterDiscount + deliveryCost + codCharge;
             
             return `
                <div class="a4-container" style="page-break-after: always; font-family: 'Poppins', sans-serif; background-color: white; color: black; padding: 32px; width: 210mm; min-height: 297mm; box-sizing: border-box;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 32px;">
                        <div>
                           <h1 style="font-size: 36px; font-weight: 700; color: #111827;">INVOICE</h1>
                           <div style="margin-top: 8px; color: #6b7280; font-size: 14px;">
                                <div><span style="font-weight: 600; color: #374151;">Invoice #:</span> ${order.invoiceId}</div>
                                <div><span style="font-weight: 600; color: #374151;">Date:</span> ${new Date(order.date).toLocaleDateString('en-CA')}</div>
                           </div>
                        </div>
                        <div style="text-align: right;">
                            <h2 style="font-size: 24px; font-weight: 700; color: #059669;">ARTRONYX.COM</h2>
                            <div style="font-size: 12px; color: #4b5563; margin-top: 4px; line-height: 1.2;">
                                <p>346/A, 2nd Floor, Khulshi Town Center, Zakir Hossen Road, Chittagong.</p>
                                <p>info.artronyx@gmail.com</p>
                                <p>+880 1615923340</p>
                            </div>
                        </div>
                    </div>
                    <hr style="margin: 32px 0;"/>
                     <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 32px; margin-bottom: 32px;">
                        <div>
                            <h3 style="font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">BILL TO</h3>
                            <div style="line-height: 1.5; font-size: 14px; color: #1f2937;">
                                <p style="font-weight: 700; font-size: 16px;">${order.customerName}</p>
                                <p class="line-clamp-3" style="max-width: 70%; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical;">${order.customerAddress}</p>
                                <p>${order.customerContact}</p>
                            </div>
                        </div>
                         ${order.notes ? `
                            <div>
                                <h3 style="font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">Notes</h3>
                                <p style="font-size: 14px; color: #1f2937;">${order.notes}</p>
                            </div>` : ''
                         }
                    </div>
                    <table style="width: 100%; border-collapse: collapse;">
                        <thead>
                            <tr style="background-color: #f9fafb;">
                                <th style="padding: 8px; text-align: left; font-weight: 600; color: #4b5563; text-transform: uppercase; letter-spacing: 0.05em; font-size: 12px; width: 45%">Item</th>
                                <th style="padding: 8px; text-align: right; font-weight: 600; color: #4b5563; text-transform: uppercase; letter-spacing: 0.05em; font-size: 12px; width: 15%">Rate</th>
                                <th style="padding: 8px; text-align: right; font-weight: 600; color: #4b5563; text-transform: uppercase; letter-spacing: 0.05em; font-size: 12px; width: 10%">Qty</th>
                                <th style="padding: 8px; text-align: right; font-weight: 600; color: #4b5563; text-transform: uppercase; letter-spacing: 0.05em; font-size: 12px; width: 15%">Discount</th>
                                <th style="padding: 8px; text-align: right; font-weight: 600; color: #4b5563; text-transform: uppercase; letter-spacing: 0.05em; font-size: 12px; width: 15%">Subtotal</th>
                            </tr>
                        </thead>
                        <tbody>
                             ${order.items.map(item => `
                                <tr style="border-bottom: 1px solid #e5e7eb; font-size: 14px;">
                                    <td style="padding: 8px; font-weight: 500;">${item.name}</td>
                                    <td style="padding: 8px; text-align: right;">৳${item.price.toLocaleString()}</td>
                                    <td style="padding: 8px; text-align: right;">${item.quantity}</td>
                                    <td style="padding: 8px; text-align: right;">৳${(item.discount || 0).toLocaleString()}</td>
                                    <td style="padding: 8px; text-align: right; font-weight: 500;">৳${((item.quantity * item.price) - (item.discount || 0)).toLocaleString()}</td>
                                </tr>
                             `).join('')}
                        </tbody>
                    </table>
                     <div style="display: flex; justify-content: flex-end; margin-top: 32px;">
                        <div style="width: 100%; max-width: 280px; font-size: 14px;">
                            <div style="display: flex; justify-content: space-between; align-items: center;"><span style="color: #6b7280;">Subtotal</span><span style="font-weight: 500; color: #1f2937;">৳ ${subtotal.toLocaleString()}</span></div>
                            <div style="display: flex; justify-content: space-between; align-items: center;"><span style="color: #6b7280;">Total Discount</span><span style="font-weight: 500; color: #1f2937;">- ৳ ${totalDiscount.toLocaleString()}</span></div>
                            <hr style="margin: 8px 0;"/>
                            <div style="display: flex; justify-content: space-between; align-items: center; font-weight: 500;"><span style="color: #6b7280;">Total After Discount</span><span style="color: #1f2937;">৳ ${totalAfterDiscount.toLocaleString()}</span></div>
                            ${deliveryCost > 0 ? `<div style="display: flex; justify-content: space-between; align-items: center;"><span style="color: #6b7280;">Delivery Charge</span><span style="font-weight: 500; color: #1f2937;">৳ ${deliveryCost.toLocaleString()}</span></div>` : ''}
                            ${codCharge > 0 ? `<div style="display: flex; justify-content: space-between; align-items: center;"><span style="color: #6b7280;">COD Charge (1%)</span><span style="font-weight: 500; color: #1f2937;">৳ ${codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>` : ''}
                            <hr style="margin: 8px 0; border-top: 2px solid #111827;"/>
                            <div style="display: flex; justify-content: space-between; font-weight: 700; font-size: 18px; color: #111827; padding-top: 4px;"><span>Grand Total</span><span>৳ ${total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
        
        const printWindow = window.open('', '', 'height=1123,width=794');
        if (!printWindow) {
            toast({ variant: 'destructive', title: 'Print Error', description: 'Could not open print dialog. Please disable your pop-up blocker.' });
            return;
        }

        printWindow.document.write(`<html><head><title>Invoices</title><style>@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap'); @page { size: A4; margin: 0; } body { margin: 0; }</style></head><body>${allInvoicesHtml}</body></html>`);
        printWindow.document.close();
        setTimeout(() => {
            printWindow.print();
            printWindow.close();
        }, 500);
    };
    
    const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = new Uint8Array(e.target?.result as ArrayBuffer);
                const workbook = XLSX.read(data, { type: 'array', cellDates: true });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const json: any[] = XLSX.utils.sheet_to_json(worksheet, { raw: false, header: 1 });
                
                const header = json[0];
                const rows = json.slice(1);

                const dateColumnCandidates = ['date', 'created_at', 'timestamp', 'time', 'created', 'createdAt'];
                let dateColumnIndex = -1;

                for (const candidate of dateColumnCandidates) {
                    const index = header.findIndex((h: string) => h && h.toLowerCase().trim() === candidate);
                    if (index !== -1) {
                        dateColumnIndex = index;
                        break;
                    }
                }
                
                let unparseableRows: number[] = [];

                if (dateColumnIndex !== -1) {
                    rows.sort((a, b) => {
                        const dateA = a[dateColumnIndex];
                        const dateB = b[dateColumnIndex];
                        
                        const parsedA = dateA ? new Date(dateA).getTime() : 0;
                        const parsedB = dateB ? new Date(dateB).getTime() : 0;
                        
                        if(isNaN(parsedA)) unparseableRows.push(json.indexOf(a));
                        if(isNaN(parsedB)) unparseableRows.push(json.indexOf(b));

                        return (isNaN(parsedB) ? 0 : parsedB) - (isNaN(parsedA) ? 0 : parsedA);
                    });
                }
                
                if (unparseableRows.length > 0) {
                     toast({
                        variant: 'destructive',
                        title: 'Unparseable Dates Found',
                        description: `Could not parse dates for ${unparseableRows.length} row(s). They have been placed at the bottom.`
                    });
                }

                const sortedJson = XLSX.utils.sheet_to_json(XLSX.utils.aoa_to_sheet([header, ...rows]));

                const batch = writeBatch(db);
                const filteredRows = sortedJson.filter((row: any) => row['Delivery Status']?.toLowerCase() !== 'cancelled');

                for (const row of filteredRows) {
                    const sellPrice = Number(row['COD Amount']) || 0;
                    const deliveryCost = Number(row['Shipping Charge']) || 0;
                    
                    let orderDate = new Date();
                    if (row['Date']) {
                       const parsedDate = new Date(row['Date']);
                       if (!isNaN(parsedDate.getTime())) {
                           orderDate = parsedDate;
                       }
                    }

                    const items: Omit<OrderItem, 'id'>[] = [{ 
                        name: row['Invoice'] || 'N/A', 
                        quantity: 1, 
                        price: sellPrice,
                        purchasePrice: 0,
                        discount: 0
                    }];

                    const baseData = {
                        items: items.map(item => ({...item, id: `excel-item-${Date.now()}`})),
                        deliveryCost,
                        deliveryStatus: 'Unapproved' as DeliveryStatus,
                    };

                    const derived = calculateDerivedFields(baseData);
                    
                    const newOrder: Omit<Order, 'id'> = {
                        date: orderDate.toISOString().split('T')[0],
                        invoiceId: row['Order ID']?.toString() || 0,
                        customerContact: row['Recipient Phone']?.toString() || '',
                        customerName: row['Recipient Name'] || '',
                        customerAddress: row['Recipient Address'] || '',
                        supplierName: '',
                        orderSource: 'Excel',
                        ...baseData,
                        ...derived,
                        applyCodCharge: true,
                    };
                    
                    const orderRef = doc(collection(db, 'orders'));
                    batch.set(orderRef, newOrder);
                }

                await batch.commit();
                toast({ title: "Success", description: `${filteredRows.length} orders sorted and imported successfully.` });

            } catch (error) {
                console.error("Error parsing Excel file", error);
                toast({ variant: 'destructive', title: 'Error', description: 'Failed to parse the Excel file.' });
            } finally {
                if(fileInputRef.current) {
                    fileInputRef.current.value = '';
                }
            }
        };
        reader.readAsArrayBuffer(file);
    };

    const getFilteredOrdersForExport = () => {
        if (!dateRange?.from || !dateRange?.to) {
            return filteredOrders;
        }
        return filteredOrders.filter(order => {
            const orderDate = new Date(order.date);
            return orderDate >= (dateRange.from as Date) && orderDate <= (dateRange.to as Date);
        });
    };

    const handleExportExcel = () => {
        const ordersToExport = getFilteredOrdersForExport().map(order => {
            return {
                ...order,
                items: order.items.map(item => item.name).join(', '), // Flatten items for Excel
            };
        });
        const worksheet = XLSX.utils.json_to_sheet(ordersToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Orders');
        XLSX.writeFile(workbook, `orders_${format(dateRange?.from || new Date(), 'yyyy-MM-dd')}_to_${format(dateRange?.to || new Date(), 'yyyy-MM-dd')}.xlsx`);
        setIsActionsPopoverOpen(false);
    };

    const handleExportPdf = () => {
        const ordersToExport = getFilteredOrdersForExport();
        const doc = new jsPDF();
        const pdfHeaders = ['Invoice ID', 'Product Name', 'Purchase Price', 'Sell Price', 'Profit'];
        const body = ordersToExport.map(order => [
            order.invoiceId,
            order.items.map(item => item.name).join(', '),
            order.purchasePrice,
            order.sellPrice,
            order.profit,
        ]);

        (doc as any).autoTable({
            head: [pdfHeaders],
            body: body,
        });
        doc.save(`orders_summary_${format(dateRange?.from || new Date(), 'yyyy-MM-dd')}_to_${format(dateRange?.to || new Date(), 'yyyy-MM-dd')}.pdf`);
        setIsActionsPopoverOpen(false);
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
                    discount: 0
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
            case 'Delivered': return { color: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300', hoverColor: 'hover:bg-green-600/90', solidColor: 'bg-green-600', icon: PackageCheck };
            case 'Processing': return { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300', hoverColor: 'hover:bg-blue-600/90', solidColor: 'bg-blue-600', icon: Hourglass };
            case 'Cancelled': return { color: 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300', hoverColor: 'hover:bg-red-600/90', solidColor: 'bg-red-600', icon: PackageX };
            case 'Returned': return { color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300', hoverColor: 'hover:bg-yellow-500/90', solidColor: 'bg-yellow-500', icon: RotateCcw };
            case 'Unapproved': return { color: 'bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300', hoverColor: 'hover:bg-orange-500/90', solidColor: 'bg-orange-500', icon: ShieldQuestion };
            case 'Walk-in Customer': return { color: 'bg-purple-100 text-purple-800 dark:bg-purple-900/20 dark:text-purple-300', hoverColor: 'hover:bg-purple-600/90', solidColor: 'bg-purple-600', icon: UserCheck };
            case 'Sent to Courier': return { color: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-300', hoverColor: 'hover:bg-cyan-600/90', solidColor: 'bg-cyan-600', icon: Send };
            case 'Failed': return { color: 'bg-slate-100 text-slate-800 dark:bg-slate-900/20 dark:text-slate-300', hoverColor: 'hover:bg-slate-600/90', solidColor: 'bg-slate-600', icon: AlertCircle };
            default: return { color: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300', hoverColor: 'hover:bg-gray-600/90', solidColor: 'bg-gray-600', icon: Package };
        }
    };
    
    const getStatusFilterClass = (status: DeliveryStatus | 'all') => {
        if (statusFilter !== status) return 'bg-muted text-muted-foreground hover:bg-muted/80';
        if(status === 'all') return 'bg-primary text-primary-foreground';
        
        const { solidColor, hoverColor } = getStatusInfo(status as DeliveryStatus);
        return `${solidColor} text-white ${hoverColor}`;
    };

    const tableHeaders: { key: keyof Order | "notes" | "courierInfo" | "whatsAppStatus"; label: string, minWidth?: string, icon?: React.ElementType, className?: string }[] = [
        { key: 'date', label: 'Date', icon: Calendar },
        { key: 'invoiceId', label: 'Invoice ID', icon: Hash },
        { key: 'items', label: 'Product', minWidth: '300px', icon: Package },
        { key: 'sellPrice', label: 'Sell Price', icon: TrendingUp },
        { key: 'purchasePrice', label: 'Purchase Price', icon: TrendingDown },
        { key: 'deliveryCost', label: 'Delivery Cost', icon: Truck },
        { key: 'deliveryStatus', label: 'Status', icon: Activity },
        { key: 'courierInfo', label: 'Courier', icon: Truck },
        { key: 'whatsAppStatus', label: 'WhatsApp', icon: MessageSquare, className: 'hidden md:table-cell' },
        { key: 'distributedAdCost', label: 'Ads Cost', icon: Radio, className: 'hidden md:table-cell' },
        { key: 'codCharge', label: 'COD (1%)', icon: Percent },
        { key: 'profit', label: 'Profit', icon: DollarSign },
        { key: 'profitRatio', label: 'Profit %', icon: BadgePercent },
        { key: 'supplierName', label: 'Supplier', icon: Factory },
        { key: 'orderSource', label: 'Source', icon: Share2, className: 'hidden md:table-cell' },
        { key: 'customerName', label: 'Customer', icon: User },
        { key: 'customerContact', label: 'Contact', icon: Phone },
        { key: 'customerEmail', label: 'Email', icon: Mail, className: 'hidden lg:table-cell' },
        { key: 'customerAddress', label: 'Address', icon: MapPin, className: 'hidden lg:table-cell' },
        { key: 'notes', label: 'Notes', icon: MessageSquareQuote, minWidth: '150px' }
    ];
    
    const renderCell = (order: Order, field: keyof Order | "notes" | "courierInfo" | "whatsAppStatus") => {
        
        if (field === 'items') {
            if (order.items.length > 1) {
                return (
                    <div>
                        {order.items.map((item, index) => (
                            <div key={item.id || index}>{item.name} (x{item.quantity})</div>
                        ))}
                    </div>
                );
            }
            return order.items.map(item => `${item.name} (x${item.quantity})`).join(', ');
        }
        if (field === 'deliveryStatus') {
            const {color, icon: Icon} = getStatusInfo(order.deliveryStatus);
            return (
                <span className={cn('px-2 py-1 text-xs font-medium rounded-full flex items-center gap-1.5 whitespace-nowrap', color)}>
                    <Icon className="h-3.5 w-3.5"/> 
                    {order.deliveryStatus}
                </span>
            );
        }
        if (field === 'courierInfo') {
            if (!order.courier) return 'N/A';
            if (order.trackingUrl) {
                return (
                    <a href={order.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                        <Link2 className="h-4 w-4" />
                        {order.trackingId}
                    </a>
                )
            }
            return `${order.courier} - ${order.trackingId || 'N/A'}`;
        }
        if (field === 'whatsAppStatus') {
            if (!order.whatsAppStatus) return 'N/A';
            const color = order.whatsAppStatus === 'Sent' ? 'text-green-600' : order.whatsAppStatus === 'Failed' ? 'text-destructive' : 'text-muted-foreground';
            return <span className={cn('text-xs', color)}>{order.whatsAppStatus}</span>
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'distributedAdCost', 'codCharge', 'profit'].includes(field as string)) {
            const value = order[field as keyof Order] || 0;
            const isNegative = field === 'profit' && Number(value) < 0;

            const currencyPrefix = '৳';
            
            if (field === 'profit') {
                 return (
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <span className={cn("flex items-center gap-1", isNegative ? "text-destructive" : "")}>
                                    {currencyPrefix}{Number(value).toLocaleString('en-IN')}
                                    <HelpCircle className="h-3 w-3 text-muted-foreground cursor-help" />
                                </span>
                            </TooltipTrigger>
                            <TooltipContent className="text-xs">
                                <p>Sell: {order.sellPrice.toLocaleString()}</p>
                                <p> - Purchase: {order.purchasePrice.toLocaleString()}</p>
                                <p> - Delivery: {(order.deliveryCost || 0).toLocaleString()}</p>
                                <p> - Ad Cost: {(order.distributedAdCost || 0).toLocaleString()}</p>
                                <p> - COD: {(order.codCharge || 0).toLocaleString()}</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                 );
            }

            return <span className={isNegative ? "text-destructive" : ""}>{currencyPrefix}{Number(value).toLocaleString('en-IN')}</span>;
        }
        if (field === 'profitRatio') return `${Number(order.profitRatio).toFixed(2)}%`;
        if (field === 'date') return new Date(order.date).toLocaleDateString('en-CA');
        if (field === 'supplierName') return order.supplierName || 'Store Stock';
        return String(order[field as keyof Order] || '');
    };
    
    const handleSendToCourier = async () => {
        if (!selectedCourier) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select a courier partner.' });
            return;
        }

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
        setSelectedCourier('');
    };

    const handleManualCourierSave = async (orderId: string, courier: Courier, trackingId: string) => {
        const batch = writeBatch(db);
        const orderRef = doc(db, 'orders', orderId);
        const dataToUpdate: Partial<Order> = {
            courier,
            trackingId,
            deliveryStatus: 'Sent to Courier',
            whatsAppStatus: 'Pending',
        };
        batch.update(orderRef, dataToUpdate);

        await batch.commit();

        const updatedOrder = orders.find(o => o.id === orderId);
        if (updatedOrder) {
            try {
                await sendWhatsAppMessage({...updatedOrder, ...dataToUpdate});
                await updateDoc(doc(db, 'orders', orderId), { whatsAppStatus: 'Sent' as WhatsAppStatus });
                toast({ title: 'WhatsApp Sent', description: `Status update sent to ${updatedOrder.customerName}.` });
            } catch (e) {
                 await updateDoc(doc(db, 'orders', orderId), { whatsAppStatus: 'Failed' as WhatsAppStatus });
                 toast({ variant: 'destructive', title: 'WhatsApp Failed', description: 'Could not send status update.' });
            }
        }
        
        setIsManualCourierDialogOpen(false);
        setOrderForManualCourier(null);
        toast({ title: "Courier Info Saved", description: "The courier information has been saved." });
    };

    const handleSendWhatsApp = async (order: Order) => {
        toast({ title: 'Sending Message...', description: `Sending status update to ${order.customerName}.` });
        try {
            await sendWhatsAppMessage(order);
            await updateDoc(doc(db, 'orders', order.id), { whatsAppStatus: 'Sent' as WhatsAppStatus });
            toast({ title: 'WhatsApp Sent', description: `Message sent successfully.` });
        } catch (error) {
            console.error("WhatsApp Error:", error);
            await updateDoc(doc(db, 'orders', order.id), { whatsAppStatus: 'Failed' as WhatsAppStatus });
            toast({ variant: 'destructive', title: 'WhatsApp Failed', description: 'Could not send status update.' });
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
                               {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                               <SelectItem value="By Cash Balance">By Cash Balance</SelectItem>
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
            </div>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setBulkEditField('')}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleApplyBulkEdit} disabled={!bulkEditField}>Apply</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    );

    const LocationCombobox = ({ value, onSelect, placeholder, items }: { value?: number, onSelect: (value: string) => void, placeholder: string, items: { id: number, name: string }[] }) => {
        const [open, setOpen] = useState(false);
        return (
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal">
                        {value ? items.find(item => item.id === value)?.name : placeholder}
                        <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0">
                    <Command>
                        <CommandInput placeholder={`Search ${placeholder.toLowerCase()}...`} />
                        <CommandList>
                            <CommandEmpty>No results found.</CommandEmpty>
                            <CommandGroup>
                                {items.map(item => (
                                    <CommandItem key={item.id} value={item.name} onSelect={() => { onSelect(item.id.toString()); setOpen(false); }}>
                                        <Check className={cn("mr-2 h-4 w-4", value === item.id ? "opacity-100" : "opacity-0")} />
                                        {item.name}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
            </Popover>
        );
    };
    
    const renderViewOrderDialog = () => {
        if (!viewOrderData) return null;
        const total = viewOrderData.sellPrice + (viewOrderData.deliveryCost || 0);
        const detailsToCopy = [
            viewOrderData.items.map(i => `${i.name} (x${i.quantity})`).join(', '),
            viewOrderData.customerName,
            viewOrderData.customerContact,
            viewOrderData.customerAddress,
            viewOrderData.customerEmail || '',
            `Total: ৳${total.toLocaleString()}`
        ].join('\n');
        
        return (
            <Dialog open={isViewOrderOpen} onOpenChange={setIsViewOrderOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Order Details: #{viewOrderData.invoiceId}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-2 py-4 text-sm">
                        <p>{viewOrderData.items.map(i => `${i.name} (x${i.quantity})`).join(', ')}</p>
                        <p>{viewOrderData.customerName}</p>
                        <p>{viewOrderData.customerContact}</p>
                        <p>{viewOrderData.customerAddress}</p>
                        {viewOrderData.customerEmail && <p>{viewOrderData.customerEmail}</p>}
                        <p className="font-bold pt-2">Total Price: ৳{total.toLocaleString()}</p>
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

    const renderEditDialog = () => {
        if (!editingRowId) return null;
        
        return (
            <Dialog open={!!editingRowId} onOpenChange={(open) => !open && handleCancel()}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{currentRowData?.id ? 'Edit Order' : 'Add New Order'}</DialogTitle>
                        <DialogDescription>
                            Invoice ID: {currentRowData?.invoiceId}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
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
                                     <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                                        <div className="col-span-12 sm:col-span-4">
                                            {customProductFlags[item.id] ? (
                                                <Input placeholder="Custom Product Name" value={item.name} onChange={e => handleItemChange(item.id, 'name', e.target.value)} className="h-8" />
                                            ) : (
                                                <ProductSearchCombobox 
                                                    inventory={inventory}
                                                    onSelect={(product) => handleProductSelect(item.id, product)}
                                                    value={item.name || ''}
                                                />
                                            )}
                                            <div className="flex items-center space-x-2 mt-1">
                                                <Checkbox id={`custom-product-${item.id}`} checked={!!customProductFlags[item.id]} onCheckedChange={(checked) => setCustomProductFlags(prev => ({ ...prev, [item.id]: !!checked}))}/>
                                                <label htmlFor={`custom-product-${item.id}`} className="text-xs font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                                                    Custom Product
                                                </label>
                                            </div>
                                        </div>
                                        <Input type="number" placeholder="Qty" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-8 col-span-2 sm:col-span-1" />
                                        <Input type="number" placeholder="Sell Price" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-8 col-span-3 sm:col-span-2" />
                                        <Input type="number" placeholder="Purchase Price" value={item.purchasePrice} onChange={e => handleItemChange(item.id, 'purchasePrice', e.target.value)} className="h-8 col-span-3 sm:col-span-2" />
                                        <Input type="number" placeholder="Discount" value={item.discount || 0} onChange={e => handleItemChange(item.id, 'discount', e.target.value)} className="h-8 col-span-3 sm:col-span-2" />
                                        <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} className="col-span-1" disabled={(currentRowData?.items?.length || 0) <= 1}><X className="h-4 w-4" /></Button>
                                    </div>
                                ))}
                                <div className="flex flex-col sm:flex-row gap-2">
                                     <Button variant="outline" size="sm" onClick={() => handleAddItem()}><PlusCircle className="mr-2 h-4 w-4" /> Add Item</Button>
                                     <Button variant="outline" size="sm" onClick={() => setIsScannerOpen(true)}><ScanBarcode className="mr-2 h-4 w-4" /> Scan Product</Button>
                                </div>
                            </div>
                        </div>
                        <Separator />
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                             <div>
                                <Label>Supplier</Label>
                                <Select value={currentRowData?.supplierName || ''} onValueChange={val => handleChange('supplierName', val)}>
                                    <SelectTrigger><SelectValue placeholder="Select Supplier"/></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="By Cash Balance">By Cash Balance</SelectItem>
                                        <Separator/>
                                        {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label>Order Source</Label>
                                <Select value={currentRowData?.orderSource || 'Direct'} onValueChange={val => handleChange('orderSource', val)}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="WooCommerce">WooCommerce</SelectItem>
                                        <SelectItem value="Direct">Direct</SelectItem>
                                        <SelectItem value="Excel">Excel</SelectItem>
                                        <SelectItem value="Facebook">Facebook</SelectItem>
                                        <SelectItem value="Instagram">Instagram</SelectItem>
                                        <SelectItem value="Website">Website</SelectItem>
                                        <SelectItem value="Store">Store</SelectItem>
                                        <SelectItem value="Other">Other</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                             <div className="space-y-2">
                                <Label>Delivery Cost</Label>
                                <Input type="number" value={currentRowData?.deliveryCost || 0} onChange={(e) => handleChange('deliveryCost', e.target.value)} />
                                {currentRowData?.deliveryStatus !== 'Walk-in Customer' && (
                                     <div className="flex items-center space-x-2">
                                        <Checkbox id="deduct-delivery-cost" checked={currentRowData?.deductDeliveryCost} onCheckedChange={checked => handleChange('deductDeliveryCost', checked)} />
                                        <label htmlFor="deduct-delivery-cost" className="text-xs font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                                            Deduct from profit
                                        </label>
                                    </div>
                                )}
                            </div>
                             <div className="md:col-span-2">
                                <Label>Courier</Label>
                                <Select value={currentRowData?.courier || ''} onValueChange={(val: Courier) => handleChange('courier', val)}>
                                    <SelectTrigger><SelectValue placeholder="Select Courier..."/></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Pathao">Pathao</SelectItem>
                                        <SelectItem value="Steadfast">Steadfast</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="md:col-span-2">
                                <Label>Tracking ID</Label>
                                <Input placeholder="Enter consignment/tracking ID" value={currentRowData?.trackingId || ''} onChange={e => handleChange('trackingId', e.target.value)} />
                            </div>
                            <div className="md:col-span-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <Label>City</Label>
                                    <LocationCombobox
                                        placeholder="Select City"
                                        value={currentRowData?.recipientCity}
                                        onSelect={(val) => handleChange('recipientCity', val)}
                                        items={CITIES.map(c => ({ id: c.city_id, name: c.city_name }))}
                                    />
                                </div>
                                 <div>
                                    <Label>Zone / Thana</Label>
                                    <LocationCombobox
                                        placeholder="Select Zone"
                                        value={currentRowData?.recipientZone}
                                        onSelect={(val) => handleChange('recipientZone', val)}
                                        items={ZONES.map(z => ({ id: z.zone_id, name: z.zone_name }))}
                                    />
                                </div>
                                 <div>
                                    <Label>Area</Label>
                                    <LocationCombobox
                                        placeholder="Select Area"
                                        value={currentRowData?.recipientArea}
                                        onSelect={(val) => handleChange('recipientArea', val)}
                                        items={AREAS.map(a => ({ id: a.area_id, name: a.area_name }))}
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                                      <SelectItem value="Delivered">Delivered</SelectItem>
                                      <SelectItem value="Cancelled">Cancelled</SelectItem>
                                      <SelectItem value="Returned">Returned</SelectItem>
                                      <SelectItem value="Failed">Failed</SelectItem>
                                      <SelectItem value="Walk-in Customer">Walk-in Customer</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label>Notes</Label>
                                <Textarea placeholder="e,g : Courier / Customize info" value={currentRowData?.notes || ''} onChange={e => handleChange('notes', e.target.value)} />
                            </div>
                        </div>
                        <div className="flex items-center space-x-2">
                            <Checkbox id="cod-charge" checked={currentRowData?.applyCodCharge} onCheckedChange={checked => handleChange('applyCodCharge', checked)} />
                            <label
                                htmlFor="cod-charge"
                                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                            >
                                Apply 1% COD Charge
                            </label>
                        </div>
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
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                         <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                           <Popover open={isActionsPopoverOpen} onOpenChange={setIsActionsPopoverOpen}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className="whitespace-nowrap w-full">
                                        Actions <ChevronDown className="ml-2 h-4 w-4" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="end">
                                    <div className="p-4 space-y-2">
                                         <h4 className="font-medium leading-none">Export Options</h4>
                                         <p className="text-sm text-muted-foreground">Select a date range for your export.</p>
                                        <AppCalendar
                                            mode="range"
                                            selected={dateRange}
                                            onSelect={setDateRange}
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
                                    <DropdownMenuSeparator />
                                     <Button variant="ghost" className="w-full justify-start" onClick={() => fileInputRef.current?.click()}>
                                        <Upload className="mr-2 h-4 w-4" /> Import from Excel
                                    </Button>
                                </PopoverContent>
                            </Popover>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="mb-4 border-b pb-4 flex flex-col sm:flex-row gap-2">
                        <Button onClick={handleAddNew} className="flex-grow">
                            <PlusCircle className="mr-2 h-4 w-4" /> Add New Order
                        </Button>
                         <Button onClick={() => setIsScannerOpen(true)} variant="outline" title="Scan a product to add to a new order">
                            <ScanBarcode className="mr-2 h-4 w-4" /> Scan Product
                        </Button>
                    </div>
                    <div className="space-y-4 mb-4">
                        <div className="flex flex-col sm:flex-row gap-2">
                            <div className="relative flex-grow">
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
                                        <Calendar className="mr-2 h-4 w-4" />
                                        {dateRange?.from ? ( dateRange.to ? (
                                                <>
                                                {format(dateRange.from, "LLL dd, y")} -{" "}
                                                {format(dateRange.to, "LLL dd, y")}
                                                </>
                                            ) : (
                                                format(dateRange.from, "LLL dd, y")
                                            )
                                        ) : (
                                            <span>Pick a date</span>
                                        )}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="end">
                                    <AppCalendar
                                        initialFocus
                                        mode="range"
                                        defaultMonth={dateRange?.from}
                                        selected={dateRange}
                                        onSelect={setDateRange}
                                        numberOfMonths={2}
                                    />
                                </PopoverContent>
                            </Popover>
                             <Select value={supplierFilter} onValueChange={setSupplierFilter}>
                                <SelectTrigger className="w-full sm:w-[200px]">
                                    <SelectValue placeholder="Filter by Supplier" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Suppliers</SelectItem>
                                    <SelectItem value="none">Store Stock</SelectItem>
                                    {suppliers.map(s => (
                                        <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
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
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Delivered'))} size="sm" onClick={() => setStatusFilter('Delivered')}><PackageCheck className="h-4 w-4" />Delivered</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Cancelled'))} size="sm" onClick={() => setStatusFilter('Cancelled')}><PackageX className="h-4 w-4" />Cancelled</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Returned'))} size="sm" onClick={() => setStatusFilter('Returned')}><RotateCcw className="h-4 w-4" />Returned</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Failed'))} size="sm" onClick={() => setStatusFilter('Failed')}><AlertCircle className="h-4 w-4" />Failed</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", getStatusFilterClass('Walk-in Customer'))} size="sm" onClick={() => setStatusFilter('Walk-in Customer')}><UserCheck className="h-4 w-4" />Walk-in</Button>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 justify-end flex-wrap mb-4">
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

                                <AlertDialog open={isCourierDialogOpen} onOpenChange={setIsCourierDialogOpen}>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="default" size="sm" className="w-full sm:w-auto">
                                            <Send className="mr-2 h-4 w-4" />
                                            Send to Courier ({selectedRows.length})
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                        <AlertDialogTitle>Send Orders to Courier</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            You are about to send {selectedRows.length} order(s) to the selected courier partner. This action cannot be undone.
                                        </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <div className="py-4">
                                        <Label htmlFor="courier-select">Courier Partner</Label>
                                        <Select onValueChange={(value: Courier) => setSelectedCourier(value)}>
                                            <SelectTrigger id="courier-select">
                                            <SelectValue placeholder="Choose Courier Partner" />
                                            </SelectTrigger>
                                            <SelectContent>
                                            <SelectItem value="Pathao">Pathao</SelectItem>
                                            <SelectItem value="Steadfast">Steadfast</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        </div>
                                        <AlertDialogFooter>
                                        <AlertDialogCancel onClick={() => setSelectedCourier('')}>Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={handleSendToCourier} disabled={!selectedCourier}>
                                            Confirm & Send
                                        </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>

                                <Button variant="outline" size="sm" onClick={handleBulkPrint} className="w-full sm:w-auto">
                                    <Printer className="mr-2 h-4 w-4" />
                                    Print Invoices ({selectedRows.length})
                                </Button>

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
                    </div>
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
                                    {tableHeaders.map(h => <TableHead key={h.key} className={cn("whitespace-nowrap", h.className)} style={{ minWidth: h.minWidth }}>
                                        <Tooltip>
                                            <TooltipTrigger className="flex items-center gap-2">
                                                {h.icon && <h.icon className="h-4 w-4" />}
                                                {h.label}
                                            </TooltipTrigger>
                                            <TooltipContent>
                                                <p>{h.label}</p>
                                            </TooltipContent>
                                        </Tooltip>
                                    </TableHead>)}
                                    <TableHead><span className="sr-only">Actions</span></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOrders.map(order => (
                                    <TableRow 
                                        key={order.id} 
                                        data-state={selectedRows.includes(order.id) ? 'selected' : ''}
                                    >
                                        <TableCell className="px-2">
                                            <Checkbox
                                                checked={selectedRows.includes(order.id)}
                                                onCheckedChange={(checked) => handleRowSelect(order.id, Boolean(checked))}
                                                aria-label="Select row"
                                            />
                                        </TableCell>
                                        {tableHeaders.map(h => <TableCell key={h.key} className={cn("whitespace-nowrap py-2 align-top", h.className)}>{renderCell(order, h.key as any)}</TableCell>)}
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
                                                     <DropdownMenuItem onSelect={() => { setViewOrderData(order); setIsViewOrderOpen(true); }}><View className="mr-2 h-4 w-4" />View Order</DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => { setOrderForManualCourier(order); setIsManualCourierDialogOpen(true); }}><Truck className="mr-2 h-4 w-4"/>Add Courier Info</DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => setInvoiceOrder(order)}><FileText className="mr-2 h-4 w-4" />Invoice</DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleSendWhatsApp(order)}>
                                                      <BotMessageSquare className="mr-2 h-4 w-4" /> Send WhatsApp
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem className="text-destructive focus:text-destructive focus:bg-destructive/10" onSelect={() => handleDelete(order.id)}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
            {renderEditDialog()}
            {renderViewOrderDialog()}
            {invoiceOrder && <InvoiceDialog order={invoiceOrder} isOpen={!!invoiceOrder} onOpenChange={(open) => {
                if(!open) setInvoiceOrder(null);
            }} 
            />}
            <BarcodeScannerDialog 
                isOpen={isScannerOpen}
                onOpenChange={setIsScannerOpen}
                onScan={onBarcodeScanned}
            />
            <CourierEntryDialog
                isOpen={isManualCourierDialogOpen}
                onOpenChange={setIsManualCourierDialogOpen}
                order={orderForManualCourier}
                onSave={handleManualCourierSave}
            />
        </TooltipProvider>
    );
}

    

    




