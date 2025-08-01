

'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Upload, Download, FileSpreadsheet, FileUp, Edit, ChevronDown, Search, BarChartBig, X, ScanBarcode, MessageSquareQuote, Truck, Printer } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import type { Order, Expense, InventoryItem, OrderItem, Supplier, DeliveryStatus, CashTransaction, Customer } from '@/types';
import { useToast } from "@/hooks/use-toast";
import InvoiceDialog from './invoice-dialog';
import SummaryReportDialog from './summary-report-dialog';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Label } from '../ui/label';
import { ProductSearchCombobox } from './product-search-combobox';
import BarcodeScannerDialog from './barcode-scanner-dialog';
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, writeBatch, onSnapshot, getDocs, query, where } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { Textarea } from '../ui/textarea';
import { Separator } from '../ui/separator';


const RETURN_CHARGE = 20;

const calculateDerivedFields = (order: Partial<Order>): { purchasePrice: number, sellPrice: number, profit: number; profitRatio: number, codCharge: number } => {
    const items = order.items || [];
    const purchasePrice = items.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
    const sellPrice = items.reduce((sum, item) => sum + (item.price * item.quantity) - (item.discount || 0), 0);
    
    const deliveryCost = Number(order.deliveryCost) || 0;
    const adsCost = Number(order.adsCost) || 0;
    
    const isCodApplicable = order.orderSource !== 'Store' && order.orderSource !== 'Other';
    const codCharge = isCodApplicable ? sellPrice * 0.01 : 0;
    
    let profit = 0;
    if (order.deliveryStatus === 'Cancelled' || order.deliveryStatus === 'Returned') {
        profit = -(deliveryCost + RETURN_CHARGE);
    } else { // Covers 'Processing' and 'Delivered'
        profit = sellPrice - purchasePrice - deliveryCost - adsCost - codCharge;
    }
    
    const profitRatio = sellPrice > 0 ? (profit / sellPrice) * 100 : 0;
    
    return { purchasePrice, sellPrice, profit, profitRatio, codCharge };
};


type DataTableProps = {
    orders: Order[];
    setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
    selectedRows: string[];
    setSelectedRows: React.Dispatch<React.SetStateAction<string[]>>;
    expenses: Expense[];
    inventory: InventoryItem[];
    setInventory: React.Dispatch<React.SetStateAction<InventoryItem[]>>;
};

export function DataTable({ orders, setOrders, selectedRows, setSelectedRows, expenses, inventory, setInventory }: DataTableProps) {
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
    const [isSummaryDialogOpen, setIsSummaryDialogOpen] = useState(false);
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [customers, setCustomers] = useState<Customer[]>([]);
    
    useEffect(() => {
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            const fetchedSuppliers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier));
            setSuppliers(fetchedSuppliers);
        });
        const unsubCustomers = onSnapshot(collection(db, 'customers'), (snapshot) => {
            const fetchedCustomers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));
            setCustomers(fetchedCustomers);
        });
        return () => {
            unsubSuppliers();
            unsubCustomers();
        };
    }, []);

    const filteredOrders = useMemo(() => {
        let filtered = orders;

        if (statusFilter !== 'all') {
            filtered = filtered.filter(order => order.deliveryStatus === statusFilter);
        }

        if (searchQuery) {
            const lowercasedQuery = searchQuery.toLowerCase();
            filtered = filtered.filter(order =>
                order.orderId.toLowerCase().includes(lowercasedQuery) ||
                order.items.some(item => item.name.toLowerCase().includes(lowercasedQuery)) ||
                (order.supplierName && order.supplierName.toLowerCase().includes(lowercasedQuery))
            );
        }
        
        return filtered.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [orders, searchQuery, statusFilter]);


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
        setEditingRowId(order.id);
        setCurrentRowData(JSON.parse(JSON.stringify(order)));
    };

    const handleCancel = () => {
        setEditingRowId(null);
        setCurrentRowData(null);
    };
    
    const updateInventoryForStatusChange = async (oldOrder: Order, newOrder: Order, batch: any) => {
        const oldStatus = oldOrder.deliveryStatus;
        const newStatus = newOrder.deliveryStatus;

        if (oldStatus === newStatus || newOrder.supplierName) {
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
        const oldStatus = oldOrder.deliveryStatus;
        const newStatus = newOrder.deliveryStatus;
    
        if (newStatus === 'Delivered' && oldStatus !== 'Delivered') {
            const cashTransactionData: Omit<CashTransaction, 'id'> = {
                date: new Date().toISOString().split('T')[0],
                amount: newOrder.sellPrice,
                type: 'reserve',
                memo: `Revenue from Order ID: ${newOrder.orderId}`,
                orderId: newOrder.id,
            };
            const cashRef = doc(collection(db, 'cashTransactions'));
            batch.set(cashRef, cashTransactionData);
        } else if (oldStatus === 'Delivered' && newStatus !== 'Delivered') {
            const q = query(collection(db, "cashTransactions"), where("orderId", "==", newOrder.id), where("type", "==", "reserve"));
            const querySnapshot = await getDocs(q);
            querySnapshot.forEach(doc => {
                batch.delete(doc.ref);
            });
        }
    };
    
    const autoCreateOrUpdateCustomer = async (order: Order, batch: any) => {
        if (!order.customerName || !order.customerContact) {
            return;
        }

        const customersRef = collection(db, 'customers');
        const q = query(customersRef, where("phone", "==", order.customerContact));
        
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            // Customer doesn't exist, create them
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
            // Customer exists, update their order history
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
        if (!currentRowData || !editingRowId) return;

        const originalOrder = orders.find(o => o.id === editingRowId);
        if (!originalOrder) return;
        
        const finalData = { ...currentRowData, ...calculateDerivedFields(currentRowData) } as Order;
        
        const batch = writeBatch(db);

        const inventoryUpdated = await updateInventoryForStatusChange(originalOrder, finalData, batch);
        if(inventoryUpdated) {
            toast({ title: "Inventory Updated", description: "Stock levels adjusted based on new delivery status." });
        }
        
        await updateCashFlowForStatusChange(originalOrder, finalData, batch);
        
        await autoCreateOrUpdateCustomer(finalData, batch);

        const { id, ...dataToSave } = finalData;
        batch.set(doc(db, "orders", id), dataToSave);
        
        await batch.commit();

        setEditingRowId(null);
        setCurrentRowData(null);
        toast({ title: "Success", description: "Order updated successfully." });
    };

    const handleChange = (field: keyof Order, value: any) => {
        if (!currentRowData) return;
        let updatedData = { ...currentRowData, [field]: value };
        
        const numericFields = ['deliveryCost', 'adsCost'];
        if (numericFields.includes(field)) {
             const parsedValue = parseFloat(value);
             updatedData[field as 'deliveryCost' | 'adsCost'] = isNaN(parsedValue) ? 0 : parsedValue;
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
        const newOrderData: Omit<Order, 'id'> = {
            date: new Date().toISOString().split('T')[0], items: [{id: `item-${Date.now()}`, name: '', quantity: 1, price: 0, purchasePrice: 0, discount: 0}], orderId: '', purchasePrice: 0, sellPrice: 0, deliveryCost: 0, deliveryStatus: 'Processing', supplierName: '', orderSource: 'Direct', customerContact: '', customerName: '', customerAddress: '', adsCost: 0, codCharge: 0, profit: 0, profitRatio: 0, otherExpenses: 0,
        };
        const docRef = await addDoc(collection(db, "orders"), newOrderData);
        handleEdit({ id: docRef.id, ...newOrderData });
    };
    
    const handleDelete = async (id: string) => {
        await deleteDoc(doc(db, "orders", id));
        toast({ variant: 'destructive', title: "Deleted", description: "Order has been removed." });
    };

    const handleBulkDelete = async () => {
        const batch = writeBatch(db);
        selectedRows.forEach(id => {
            batch.delete(doc(db, "orders", id));
        });
        await batch.commit();
        setSelectedRows([]);
        toast({ variant: 'destructive', title: "Deleted", description: `${selectedRows.length} orders have been removed.` });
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
                    const updatedOrderForStatus = { ...order, deliveryStatus: valueToApply };
                    await updateInventoryForStatusChange(order, updatedOrderForStatus, batch);
                    await updateCashFlowForStatusChange(order, updatedOrderForStatus, batch);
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


    const handleImportWooCommerce = async () => {
        if (!wooCommerceId.trim()) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please enter a WooCommerce Order ID.' });
            return;
        }
        const itemData = { name: 'Imported Product', quantity: 1, price: 2500, purchasePrice: 1500, discount: 0, id: `item-${Date.now()}`};
        const orderData = { items: [itemData], deliveryCost: 200, adsCost: 100, deliveryStatus: 'Delivered' as DeliveryStatus, otherExpenses: 0 };
        const derived = calculateDerivedFields(orderData);
        const newOrder: Omit<Order, 'id'> = {
            date: new Date().toISOString().split('T')[0], orderId: wooCommerceId, supplierName: 'WooCommerce Supplier', orderSource: 'WooCommerce', customerContact: '555-9999', customerName: 'WooCommerce Customer', customerAddress: 'WooCommerce Address', ...orderData, ...derived
        };
        
        await addDoc(collection(db, "orders"), newOrder);
        setWooCommerceId('');
        toast({ title: "Imported", description: `Order ${wooCommerceId} imported successfully.` });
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
                const json: any[] = XLSX.utils.sheet_to_json(worksheet, { raw: false });

                const batch = writeBatch(db);
                json.filter(row => row['Delivery Status']?.toLowerCase() !== 'cancelled').forEach((row) => {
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
                        purchasePrice: 0, // Not in sheet
                        discount: 0
                    }];

                    const baseData = {
                        items: items.map(item => ({...item, id: `excel-item-${Date.now()}`})),
                        deliveryCost,
                        adsCost: 0,
                        deliveryStatus: 'Delivered' as DeliveryStatus,
                        otherExpenses: 0,
                    };

                    const derived = calculateDerivedFields(baseData);
                    
                    const newOrder: Omit<Order, 'id'> = {
                        date: orderDate.toISOString().split('T')[0],
                        orderId: row['Order ID']?.toString() || '',
                        customerContact: row['Recipient Phone']?.toString() || '',
                        customerName: row['Recipient Name'] || '',
                        customerAddress: row['Recipient Address'] || '',
                        supplierName: '',
                        orderSource: 'Excel',
                        ...baseData,
                        ...derived,
                    };
                    
                    const orderRef = doc(collection(db, 'orders'));
                    batch.set(orderRef, newOrder);
                });

                await batch.commit();
                toast({ title: "Success", description: `Orders imported successfully.` });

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

    const handleExportExcel = () => {
        const worksheet = XLSX.utils.json_to_sheet(orders);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Orders');
        XLSX.writeFile(workbook, 'orders.xlsx');
    };

    const handleExportPdf = () => {
        const doc = new jsPDF();
        const pdfHeaders = ['Order ID', 'Product Name', 'Purchase Price', 'Sell Price', 'Profit'];
        const body = orders.map(order => [
            order.orderId,
            order.items.map(item => item.name).join(', '),
            `BDT ${order.purchasePrice.toLocaleString()}`,
            `BDT ${order.sellPrice.toLocaleString()}`,
            `BDT ${order.profit.toLocaleString()}`,
        ]);

        (doc as any).autoTable({
            head: [pdfHeaders],
            body: body,
        });
        doc.save('orders_summary.pdf');
    };

    const onBarcodeScanned = (barcode: string) => {
        const product = inventory.find(item => item.barcode === barcode);
        if (product) {
            if (editingRowId) {
                handleAddItem(product);
                toast({ title: "Product Added", description: `${product.name} added to the current order.` });
            } else {
                toast({ variant: 'destructive', title: "No Order Selected", description: "Please add a new order or edit an existing one first." });
            }
        } else {
            toast({ variant: 'destructive', title: "Product Not Found", description: `No product with barcode ${barcode} found.` });
        }
        setIsScannerOpen(false);
    };

    const getInvoiceHTML = (order: Order) => {
        const subtotal = order.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
        const totalDiscount = order.items.reduce((sum, item) => sum + (item.discount || 0), 0);
        const totalAfterDiscount = subtotal - totalDiscount;
        const total = totalAfterDiscount + order.deliveryCost;

        const itemsHtml = order.items.map(item => `
            <tr class="border-b-gray-200 text-sm">
                <td class="font-medium py-2 px-4">${item.name}</td>
                <td class="text-right py-2 px-4">৳${item.price.toLocaleString()}</td>
                <td class="text-right py-2 px-4">${item.quantity}</td>
                <td class="text-right py-2 px-4">৳${(item.discount || 0).toLocaleString()}</td>
                <td class="text-right font-medium py-2 px-4">৳${((item.quantity * item.price) - (item.discount || 0)).toLocaleString()}</td>
            </tr>
        `).join('');

        return `
            <div class="invoice-page bg-white text-gray-800 p-8 w-[210mm] min-h-[297mm]">
                <div class="flex justify-between items-start mb-8">
                    <div>
                        <h1 class="text-4xl font-bold text-gray-900">INVOICE</h1>
                        <div class="mt-2 text-gray-500 text-sm">
                            <div><span class="font-semibold text-gray-700">Invoice #:</span> ${order.orderId}</div>
                            <div><span class="font-semibold text-gray-700">Date:</span> ${new Date(order.date).toLocaleDateString('en-CA')}</div>
                        </div>
                    </div>
                    <div class="text-right">
                        <h2 class="text-2xl font-bold text-primary">ARTRONYX.COM</h2>
                        <div class="text-xs text-gray-600 mt-1 space-y-0.5">
                            <p>Level 2 (By Lift), Concord Town Center, Khulshi, Chittagong</p>
                            <p>info.artronyx@gmail.com</p>
                            <p>+880 1615923340</p>
                        </div>
                    </div>
                </div>

                <hr class="my-8" />
                
                <div class="grid grid-cols-2 gap-8 mb-8">
                    <div>
                        <h3 class="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-2">BILL TO</h3>
                        <div class="space-y-1 text-sm text-gray-800">
                            <p class="font-bold text-base">${order.customerName}</p>
                            <p>${order.customerAddress}</p>
                            <p>${order.customerContact}</p>
                        </div>
                    </div>
                    ${order.notes ? `
                    <div>
                        <h3 class="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-2">Notes</h3>
                        <p class="text-sm text-gray-800">${order.notes}</p>
                    </div>
                    ` : ''}
                </div>

                <table class="w-full text-left">
                    <thead>
                        <tr class="bg-gray-50">
                            <th class="w-[45%] font-semibold text-gray-600 uppercase tracking-wider text-xs py-2 px-4">Item</th>
                            <th class="text-right w-[15%] font-semibold text-gray-600 uppercase tracking-wider text-xs py-2 px-4">Rate</th>
                            <th class="text-right w-[10%] font-semibold text-gray-600 uppercase tracking-wider text-xs py-2 px-4">Qty</th>
                            <th class="text-right w-[15%] font-semibold text-gray-600 uppercase tracking-wider text-xs py-2 px-4">Discount</th>
                            <th class="text-right w-[15%] font-semibold text-gray-600 uppercase tracking-wider text-xs py-2 px-4">Subtotal</th>
                        </tr>
                    </thead>
                    <tbody>${itemsHtml}</tbody>
                </table>
                
                <div class="flex justify-end mt-8">
                    <div class="w-full max-w-xs space-y-2 text-sm">
                        <div class="flex justify-between items-center"><span class="text-gray-500">Subtotal</span><span class="font-medium text-gray-800">৳ ${subtotal.toLocaleString()}</span></div>
                        <div class="flex justify-between items-center"><span class="text-gray-500">Total Discount</span><span class="font-medium text-gray-800">- ৳ ${totalDiscount.toLocaleString()}</span></div>
                        <hr />
                        <div class="flex justify-between items-center font-medium"><span class="text-gray-500">Total After Discount</span><span class="text-gray-800">৳ ${totalAfterDiscount.toLocaleString()}</span></div>
                        <div class="flex justify-between items-center"><span class="text-gray-500">Delivery Charge</span><span class="font-medium text-gray-800">৳ ${order.deliveryCost.toLocaleString()}</span></div>
                        <hr class="bg-gray-800 my-2" />
                        <div class="flex justify-between font-bold text-lg text-gray-900 pt-1"><span>Grand Total</span><span>৳ ${total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>
                    </div>
                </div>

                <div class="absolute bottom-8 left-8 right-8 mt-12 pt-6 border-t text-center text-xs text-gray-500">
                    <h4 class="font-semibold text-sm text-gray-700 mb-2">Thank you for your business!</h4>
                    <p>Please film the unboxing to keep evidence. If the parcel has been damaged you can get replacement easily. Also share the unboxing video on our community group. Thanks for being with us! ❤️</p>
                </div>
            </div>
        `;
    };
    
    const handleBulkPrint = () => {
        const ordersToPrint = orders.filter(o => selectedRows.includes(o.id));
        if (ordersToPrint.length === 0) {
            toast({ variant: "destructive", title: "No orders selected", description: "Please select orders to print." });
            return;
        }

        const printWindow = window.open('', '', 'height=1123,width=794');
        if (!printWindow) {
            toast({ variant: "destructive", title: "Popup Blocked", description: "Please allow popups to print invoices." });
            return;
        }

        const allInvoicesHtml = ordersToPrint.map(order => getInvoiceHTML(order)).join('');

        const styles = `
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap');
                @page { size: A4; margin: 0; }
                body { 
                    font-family: 'Poppins', sans-serif;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                    background-color: white;
                    color: black;
                    margin: 0;
                }
                .invoice-page {
                    page-break-after: always;
                    position: relative;
                }
                .text-primary { color: #059669; }
                hr { border-color: #e5e7eb; }
                table { border-collapse: collapse; width: 100%; }
                th, td { padding: 8px; text-align: left; }
                thead th { background-color: #f9fafb; }
            </style>
        `;

        printWindow.document.write(`
            <html>
                <head>
                    <title>Invoices</title>
                    <script src="https://cdn.tailwindcss.com"></script>
                    ${styles}
                </head>
                <body>
                    ${allInvoicesHtml}
                </body>
            </html>
        `);
        printWindow.document.close();
        
        setTimeout(() => {
            printWindow.print();
            printWindow.close();
        }, 500);

    };
    
    const getStatusColor = (status: DeliveryStatus) => {
        switch (status) {
            case 'Delivered': return 'bg-green-100 text-green-800';
            case 'Processing': return 'bg-blue-100 text-blue-800';
            case 'Cancelled': return 'bg-red-100 text-red-800';
            case 'Returned': return 'bg-yellow-100 text-yellow-800';
            default: return 'bg-gray-100 text-gray-800';
        }
    };
    
    const getStatusFilterClass = (status: DeliveryStatus | 'all') => {
        if (statusFilter !== status) return 'bg-muted text-muted-foreground hover:bg-muted/80';
        switch (status) {
            case 'Delivered': return 'bg-green-600 text-white hover:bg-green-700';
            case 'Processing': return 'bg-blue-600 text-white hover:bg-blue-700';
            case 'Cancelled': return 'bg-red-600 text-white hover:bg-red-700';
            case 'Returned': return 'bg-yellow-500 text-white hover:bg-yellow-600';
            default: return 'bg-primary text-primary-foreground';
        }
    };


    const renderCell = (order: Order, field: keyof Order) => {
        const isEditing = editingRowId === order.id;
        const value = isEditing && currentRowData ? currentRowData[field] : order[field];

        if (isEditing && currentRowData) {
            const commonInputClass = "h-8";
            if (field === 'items') {
                return (
                    <div className="space-y-2 w-full min-w-[600px] sm:min-w-[800px]">
                        {currentRowData.items?.map((item, index) => (
                             <div key={item.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <div className="sm:col-span-4 col-span-1">
                                    <ProductSearchCombobox 
                                        inventory={inventory}
                                        onSelect={(product) => handleProductSelect(item.id, product)}
                                        value={item.name || ''}
                                    />
                                </div>
                                <Input type="number" placeholder="Qty" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className={commonInputClass + " sm:col-span-1"} />
                                <Input type="number" placeholder="Sell Price" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className={commonInputClass + " sm:col-span-2"} />
                                <Input type="number" placeholder="Purchase Price" value={item.purchasePrice} onChange={e => handleItemChange(item.id, 'purchasePrice', e.target.value)} className={commonInputClass + " sm:col-span-2"} />
                                <Input type="number" placeholder="Discount" value={item.discount || 0} onChange={e => handleItemChange(item.id, 'discount', e.target.value)} className={commonInputClass + " sm:col-span-2"} />
                                <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} className="sm:col-span-1" disabled={(currentRowData.items?.length || 0) <= 1}><X className="h-4 w-4" /></Button>
                            </div>
                        ))}
                        <div className="flex flex-col sm:flex-row gap-2">
                             <Button variant="outline" size="sm" onClick={() => handleAddItem()}><PlusCircle className="mr-2 h-4 w-4" /> Add Item</Button>
                             <Button variant="outline" size="sm" onClick={() => setIsScannerOpen(true)}><ScanBarcode className="mr-2 h-4 w-4" /> Scan Product</Button>
                        </div>
                    </div>
                )
            }
            if (['orderId', 'customerContact', 'customerName', 'customerAddress', 'customerEmail'].includes(field)) {
                return <Input value={value as string || ''} onChange={e => handleChange(field as any, e.target.value)} className={commonInputClass} />;
            }
             if (field === 'supplierName') {
                return (
                    <Select value={value as string} onValueChange={val => handleChange('supplierName', val)}>
                        <SelectTrigger className={commonInputClass}><SelectValue placeholder="Select Supplier"/></SelectTrigger>
                        <SelectContent>
                            {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                );
            }
            if (['deliveryCost', 'adsCost'].includes(field)) {
                return <Input type="number" value={value as number} onChange={e => handleChange(field as any, e.target.value)} className={commonInputClass} />;
            }
             if (field === 'notes' || field === 'courierInfo') {
                return (
                    <div className="space-y-2">
                        <Textarea placeholder="Notes / Facebook Caption" value={currentRowData.notes || ''} onChange={e => handleChange('notes', e.target.value)} className={cn(commonInputClass, "min-h-[40px]")} />
                        <Input placeholder="Courier Info & Tracking Code" value={currentRowData.courierInfo || ''} onChange={e => handleChange('courierInfo', e.target.value)} className={commonInputClass} />
                    </div>
                );
             }
            if (field === 'date') return <Input type="date" value={value as string} onChange={e => handleChange('date', e.target.value)} className={commonInputClass} />;
            if (field === 'deliveryStatus') {
                return (
                  <Select value={value as DeliveryStatus} onValueChange={(val: DeliveryStatus) => handleChange('deliveryStatus', val)}>
                    <SelectTrigger className={cn(commonInputClass, getStatusColor(value as DeliveryStatus))}>
                      <SelectValue placeholder="Select Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Processing">Processing</SelectItem>
                      <SelectItem value="Delivered">Delivered</SelectItem>
                      <SelectItem value="Cancelled">Cancelled</SelectItem>
                      <SelectItem value="Returned">Returned</SelectItem>
                    </SelectContent>
                  </Select>
                );
            }
            if (field === 'orderSource') return (
                <Select value={value as any} onValueChange={val => handleChange('orderSource', val)}>
                    <SelectTrigger className={commonInputClass}><SelectValue /></SelectTrigger>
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
            );
        }

        if (field === 'items') {
            return order.items.map(item => `${item.name} (x${item.quantity})`).join(', ');
        }
        if (field === 'notes' || field === 'courierInfo') { // Combined field rendering
            return (
                <div className="space-y-1 max-w-[250px] whitespace-pre-wrap">
                    {order.notes && (
                        <div className="flex items-start gap-1.5">
                            <MessageSquareQuote className="h-3.5 w-3.5 mt-0.5 text-muted-foreground flex-shrink-0" />
                            <span className="text-xs">{order.notes}</span>
                        </div>
                    )}
                    {order.courierInfo && (
                        <div className="flex items-start gap-1.5">
                            <Truck className="h-3.5 w-3.5 mt-0.5 text-muted-foreground flex-shrink-0" />
                             <span className="text-xs">{order.courierInfo}</span>
                        </div>
                    )}
                </div>
            );
        }
        if (field === 'deliveryStatus') {
            return (
                <span className={cn('px-2 py-1 text-xs font-medium rounded-full', getStatusColor(order.deliveryStatus))}>
                    {order.deliveryStatus}
                </span>
            );
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'adsCost', 'codCharge', 'profit'].includes(field)) {
            const isNegative = field === 'profit' && Number(value) < 0;
            return <span className={isNegative ? "text-destructive" : ""}>BDT {Number(value).toLocaleString('en-IN')}</span>;
        }
        if (field === 'profitRatio') return `${Number(value).toFixed(2)}%`;
        if (field === 'date') return new Date(value as string).toLocaleDateString('en-CA');
        return String(value);
    };

    const tableHeaders: { key: keyof Order | "notes_courier"; label: string, minWidth?: string, icon?: React.ElementType }[] = [
        { key: 'date', label: 'Date' }, { key: 'items', label: 'Product', minWidth: '300px' }, { key: 'orderId', label: 'Order ID' }, { key: 'sellPrice', label: 'Sell Price' }, { key: 'purchasePrice', label: 'Purchase Price' }, { key: 'deliveryCost', label: 'Delivery Cost' }, { key: 'deliveryStatus', label: 'Status' }, { key: 'adsCost', label: 'Ads Cost' }, { key: 'codCharge', label: 'COD (1%)' }, { key: 'profit', label: 'Profit' }, { key: 'profitRatio', label: 'Profit %' }, { key: 'supplierName', label: 'Supplier' }, { key: 'orderSource', label: 'Source' }, { key: 'customerName', label: 'Customer' }, { key: 'customerContact', label: 'Contact' }, { key: 'customerEmail', label: 'Email'}, { key: 'customerAddress', label: 'Address' }, { key: 'notes_courier', label: 'Info' }
    ];
    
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
                             <SelectItem value="adsCost">Ads Cost</SelectItem>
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
                                <SelectItem value="Processing">Processing</SelectItem>
                                <SelectItem value="Delivered">Delivered</SelectItem>
                                <SelectItem value="Cancelled">Cancelled</SelectItem>
                                <SelectItem value="Returned">Returned</SelectItem>
                            </SelectContent>
                        </Select>
                    ) : bulkEditField === 'supplierName' ? (
                         <Select onValueChange={(value) => setBulkEditValue(value)}>
                            <SelectTrigger id="bulk-edit-value" className="col-span-3">
                                <SelectValue placeholder="Select a supplier" />
                            </SelectTrigger>
                            <SelectContent>
                               {suppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    ) : (
                        <Input
                            id="bulk-edit-value"
                            value={bulkEditValue as string}
                            onChange={(e) => setBulkEditValue(e.target.value)}
                            className="col-span-3"
                            type={bulkEditField === 'purchasePrice' || bulkEditField === 'adsCost' ? 'number' : 'text'}
                        />
                    )}
                </div>
            </div>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setBulkEditField('')}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleApplyBulkEdit} disabled={!bulkEditField}>Apply</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    )


    return (
        <>
            <Card>
                <CardHeader>
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div>
                            <CardTitle>Unified Dashboard</CardTitle>
                            <CardDescription>Manage all your sales and customer data in one place.</CardDescription>
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                            <div className="flex items-center gap-2 flex-grow">
                                <Input placeholder="WooCommerce Order ID" value={wooCommerceId} onChange={e => setWooCommerceId(e.target.value)} className="w-full sm:w-auto flex-grow" />
                                <Button onClick={handleImportWooCommerce} variant="secondary" className="whitespace-nowrap flex-shrink-0"><FileUp className="mr-2 h-4 w-4" />Import</Button>
                            </div>

                            <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".xlsx, .csv" />
                            
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="whitespace-nowrap w-full">
                                        Actions <ChevronDown className="ml-2 h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onSelect={() => fileInputRef.current?.click()}>
                                        <Upload className="mr-2 h-4 w-4" /> Import from Excel
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onSelect={handleExportExcel}>
                                        <FileSpreadsheet className="mr-2 h-4 w-4"/> Export to Excel
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onSelect={handleExportPdf}>
                                        <Download className="mr-2 h-4 w-4"/> Export to PDF
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setIsSummaryDialogOpen(true)}>
                                        <BarChartBig className="mr-2 h-4 w-4"/> Summarized Data
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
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
                    <div className="flex flex-col sm:flex-row items-center justify-between mb-4 gap-4">
                        <div className="flex w-full sm:w-auto flex-col sm:flex-row items-center gap-2 flex-wrap">
                            <div className="relative w-full sm:w-auto sm:min-w-[300px]">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    type="search"
                                    placeholder="Search by Order ID, Product, or Supplier..."
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    className="pl-8 w-full"
                                />
                            </div>
                            <div className="flex items-center gap-1 rounded-md bg-muted p-1 overflow-x-auto w-full sm:w-auto">
                                <Button className={cn("h-8 flex-shrink-0", getStatusFilterClass('all'))} size="sm" onClick={() => setStatusFilter('all')}>All</Button>
                                <Button className={cn("h-8 flex-shrink-0", getStatusFilterClass('Processing'))} size="sm" onClick={() => setStatusFilter('Processing')}>Processing</Button>
                                <Button className={cn("h-8 flex-shrink-0", getStatusFilterClass('Delivered'))} size="sm" onClick={() => setStatusFilter('Delivered')}>Delivered</Button>
                                <Button className={cn("h-8 flex-shrink-0", getStatusFilterClass('Returned'))} size="sm" onClick={() => setStatusFilter('Returned')}>Returned</Button>
                                <Button className={cn("h-8 flex-shrink-0", getStatusFilterClass('Cancelled'))} size="sm" onClick={() => setStatusFilter('Cancelled')}>Cancelled</Button>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center">
                             {selectedRows.length > 0 && (
                                <>
                                 <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <Button variant="outline" size="sm" >
                                                <Edit className="mr-2 h-4 w-4" />
                                                Bulk Edit ({selectedRows.length})
                                            </Button>
                                        </AlertDialogTrigger>
                                        {renderBulkEditModal()}
                                    </AlertDialog>

                                    <Button variant="outline" size="sm" onClick={handleBulkPrint}>
                                        <Printer className="mr-2 h-4 w-4" />
                                        Print Invoices ({selectedRows.length})
                                    </Button>

                                    <Button variant="destructive" size="sm" onClick={handleBulkDelete}>
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        Delete ({selectedRows.length})
                                    </Button>
                                </>
                            )}
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <Table className="min-w-max">
                            <TableHeader>
                                <TableRow>
                                    <TableHead padding="checkbox">
                                        <Checkbox
                                            checked={isAllSelected}
                                            onCheckedChange={(checked) => handleSelectAll(Boolean(checked))}
                                            aria-label="Select all"
                                        />
                                    </TableHead>
                                    {tableHeaders.map(h => <TableHead key={h.key} className="whitespace-nowrap" style={{ minWidth: h.minWidth }}>
                                        <div className="flex items-center gap-2">
                                            {h.icon && <h.icon className="h-4 w-4" />}
                                            {h.label}
                                        </div>
                                    </TableHead>)}
                                    <TableHead><span className="sr-only">Actions</span></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOrders.map(order => (
                                    <TableRow key={order.id} className={editingRowId === order.id ? 'bg-muted/50' : ''} data-state={selectedRows.includes(order.id) ? 'selected' : ''}>
                                        <TableCell padding="checkbox">
                                            <Checkbox
                                                checked={selectedRows.includes(order.id)}
                                                onCheckedChange={(checked) => handleRowSelect(order.id, Boolean(checked))}
                                                aria-label="Select row"
                                            />
                                        </TableCell>
                                        {tableHeaders.map(h => <TableCell key={h.key} className="whitespace-nowrap py-2 align-top">{renderCell(order, h.key as keyof Order)}</TableCell>)}
                                        <TableCell className="py-2 align-top">
                                            {editingRowId === order.id ? (
                                                <div className="flex items-center gap-1">
                                                    <Button variant="ghost" size="icon" onClick={handleSave}><Save className="h-4 w-4 text-green-600" /></Button>
                                                    <Button variant="ghost" size="icon" onClick={handleCancel}><XCircle className="h-4 w-4 text-red-600" /></Button>
                                                </div>
                                            ) : (
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem onSelect={() => handleEdit(order)}>Edit</DropdownMenuItem>
                                                        <DropdownMenuItem onSelect={() => setInvoiceOrder(order)}><FileText className="mr-2 h-4 w-4" />Invoice</DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem className="text-destructive focus:text-destructive focus:bg-destructive/10" onSelect={() => handleDelete(order.id)}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
            {invoiceOrder && <InvoiceDialog order={invoiceOrder} isOpen={!!invoiceOrder} onOpenChange={(open) => {
                if(!open) setInvoiceOrder(null);
            }} 
            />}
            <SummaryReportDialog 
                isOpen={isSummaryDialogOpen}
                onOpenChange={setIsSummaryDialogOpen}
                orders={orders}
                expenses={expenses}
            />
            <BarcodeScannerDialog 
                isOpen={isScannerOpen}
                onOpenChange={setIsScannerOpen}
                onScan={onBarcodeScanned}
            />
        </>
    );
}

