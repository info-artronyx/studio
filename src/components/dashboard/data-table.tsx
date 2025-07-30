
'use client';

import { useState, useRef, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText, Upload, Download, FileSpreadsheet, FileUp, Edit, ChevronDown, Search, BarChartBig } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import type { Order, Expense, InventoryItem } from '@/types';
import { useToast } from "@/hooks/use-toast";
import InvoiceDialog from './invoice-dialog';
import SummaryReportDialog from './summary-report-dialog';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Label } from '../ui/label';
import { ProductSearchCombobox } from './product-search-combobox';


const calculateDerivedFields = (order: Partial<Order>): { profit: number; profitRatio: number, codCharge: number } => {
    const sellPrice = Number(order.sellPrice) || 0;
    const purchasePrice = Number(order.purchasePrice) || 0;
    const deliveryCost = order.delivered ? (Number(order.deliveryCost) || 0) : 0;
    const adsCost = Number(order.adsCost) || 0;
    
    const isCodApplicable = order.orderSource !== 'Store' && order.orderSource !== 'Other';
    const codCharge = isCodApplicable ? sellPrice * 0.01 : 0;
  
    const profit = sellPrice - purchasePrice - deliveryCost - adsCost - codCharge;
    const profitRatio = sellPrice > 0 ? (profit / sellPrice) * 100 : 0;
    return { profit, profitRatio, codCharge };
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
    const [isSummaryDialogOpen, setIsSummaryDialogOpen] = useState(false);

    const filteredOrders = useMemo(() => {
        if (!searchQuery) {
            return orders;
        }
        const lowercasedQuery = searchQuery.toLowerCase();
        return orders.filter(order =>
            order.orderId.toLowerCase().includes(lowercasedQuery) ||
            order.items.some(item => item.name.toLowerCase().includes(lowercasedQuery)) ||
            order.supplierName.toLowerCase().includes(lowercasedQuery)
        );
    }, [orders, searchQuery]);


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

    const handleSave = () => {
        if (!currentRowData || !editingRowId) return;

        const originalOrder = orders.find(o => o.id === editingRowId);
        
        const finalData = { ...currentRowData, ...calculateDerivedFields(currentRowData) } as Order;
        
        setOrders(prev => prev.map(o => o.id === editingRowId ? finalData : o));

        // Deduct inventory only if it's a new order or being marked delivered
        if (!originalOrder || (finalData.delivered && !originalOrder.delivered)) {
            finalData.items.forEach(item => {
                const quantityToDeduct = item.quantity;
                setInventory(prevInventory => 
                    prevInventory.map(invItem => {
                        if(invItem.name === item.name) {
                            return {...invItem, quantity: invItem.quantity - quantityToDeduct};
                        }
                        return invItem;
                    })
                );
            });
        }
        
        setEditingRowId(null);
        setCurrentRowData(null);
        toast({ title: "Success", description: "Order updated successfully." });
    };

    const handleChange = (field: keyof Order, value: any) => {
        if (!currentRowData) return;
        let updatedData = { ...currentRowData, [field]: value };
        
        const numericFields = ['purchasePrice', 'sellPrice', 'deliveryCost', 'adsCost'];
        if (numericFields.includes(field)) {
             const parsedValue = parseFloat(value);
             updatedData[field as keyof Order] = isNaN(parsedValue) ? 0 : parsedValue;
        }

        const { profit, profitRatio, codCharge } = calculateDerivedFields(updatedData);
        setCurrentRowData({ ...updatedData, profit, profitRatio, codCharge });
    };
    
    const handleProductSelect = (product: InventoryItem) => {
        if (!currentRowData) return;
        
        const newItems = [{
            id: `item-${Date.now()}`,
            name: product.name,
            quantity: 1,
            price: product.sellPrice
        }];
        
        let updatedData = { 
            ...currentRowData, 
            items: newItems,
            purchasePrice: product.purchasePrice,
            sellPrice: product.sellPrice
        };
        
        const { profit, profitRatio, codCharge } = calculateDerivedFields(updatedData);
        setCurrentRowData({ ...updatedData, profit, profitRatio, codCharge });
    };


    const handleDeliveredChange = (orderId: string, checked: boolean) => {
        const originalOrder = orders.find(o => o.id === orderId);

        setOrders(prevOrders => 
            prevOrders.map(order => {
                if (order.id === orderId) {
                    const updatedOrder = { ...order, delivered: checked };
                    const derived = calculateDerivedFields(updatedOrder);
                    return { ...updatedOrder, ...derived };
                }
                return order;
            })
        );
        
        if (checked && originalOrder && !originalOrder.delivered) {
            originalOrder.items.forEach(item => {
                const quantityToDeduct = item.quantity;
                setInventory(prevInventory => 
                    prevInventory.map(invItem => {
                        if(invItem.name === item.name) {
                            toast({ title: "Inventory Updated", description: `Deducted ${quantityToDeduct} from ${item.name} stock.`});
                            return {...invItem, quantity: invItem.quantity - quantityToDeduct};
                        }
                        return invItem;
                    })
                );
            });
        }
    };
    
    const handleAddNew = () => {
        const newId = `order-${Date.now()}`;
        const newOrder: Order = {
            id: newId, date: new Date().toISOString().split('T')[0], items: [{id: `item-${Date.now()}`, name: '', quantity: 1, price: 0}], orderId: '', purchasePrice: 0, sellPrice: 0, deliveryCost: 0, delivered: false, supplierName: '', orderSource: 'Direct', customerContact: '', customerName: '', customerAddress: '', adsCost: 0, codCharge: 0, profit: 0, profitRatio: 0, otherExpenses: 0,
        };
        setOrders(prev => [newOrder, ...prev]);
        handleEdit(newOrder);
    };
    
    const handleDelete = (id: string) => {
        setOrders(prev => prev.filter(o => o.id !== id));
        toast({ variant: 'destructive', title: "Deleted", description: "Order has been removed." });
    };

    const handleBulkDelete = () => {
        setOrders(prev => prev.filter(o => !selectedRows.includes(o.id)));
        setSelectedRows([]);
        toast({ variant: 'destructive', title: "Deleted", description: `${selectedRows.length} orders have been removed.` });
    };

    const handleApplyBulkEdit = () => {
        if (!bulkEditField || selectedRows.length === 0) return;

        setOrders(prev =>
            prev.map(order => {
                if (selectedRows.includes(order.id)) {
                    let valueToApply = bulkEditValue;
                    if(bulkEditField === 'delivered') {
                        valueToApply = bulkEditValue === 'true'
                    } else if (typeof order[bulkEditField] === 'number') {
                        valueToApply = Number(bulkEditValue)
                    }

                    const updatedOrder = { ...order, [bulkEditField]: valueToApply };
                    const derived = calculateDerivedFields(updatedOrder);
                    return { ...updatedOrder, ...derived };
                }
                return order;
            })
        );
        toast({ title: "Success", description: `Updated ${selectedRows.length} orders.` });
        setBulkEditField('');
        setBulkEditValue('');
    };

    const handleImportWooCommerce = () => {
        if (!wooCommerceId.trim()) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please enter a WooCommerce Order ID.' });
            return;
        }
        const newId = `order-${Date.now()}`;
        const baseData = { sellPrice: 2500, purchasePrice: 1500, deliveryCost: 200, adsCost: 100, delivered: true, otherExpenses: 0 };
        const derived = calculateDerivedFields(baseData);
        const newOrder: Order = {
            id: newId, date: new Date().toISOString().split('T')[0], items: [{id: `item-${Date.now()}`, name: 'Imported Product', quantity: 1, price: 2500}], orderId: wooCommerceId, supplierName: 'WooCommerce Supplier', orderSource: 'WooCommerce', customerContact: '555-9999', customerName: 'WooCommerce Customer', customerAddress: 'WooCommerce Address', ...baseData, ...derived
        };
        setOrders(prev => [newOrder, ...prev]);
        setWooCommerceId('');
        toast({ title: "Imported", description: `Order ${wooCommerceId} imported successfully.` });
    };
    
    const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = new Uint8Array(e.target?.result as ArrayBuffer);
                const workbook = XLSX.read(data, { type: 'array', cellDates: true });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const json: any[] = XLSX.utils.sheet_to_json(worksheet, { raw: false });

                const newOrders: Order[] = json
                    .filter(row => row['Delivery Status']?.toLowerCase() !== 'cancelled')
                    .map((row, index) => {
                        const sellPrice = Number(row['COD Amount']) || 0;
                        const deliveryCost = Number(row['Shipping Charge']) || 0;
                        
                        let orderDate = new Date();
                        if (row['Date']) {
                           const parsedDate = new Date(row['Date']);
                           if (!isNaN(parsedDate.getTime())) {
                               orderDate = parsedDate;
                           }
                        }

                        const baseData = {
                            sellPrice,
                            deliveryCost,
                            purchasePrice: 0,
                            adsCost: 0,
                            delivered: !!deliveryCost,
                            otherExpenses: 0,
                        };

                        const derived = calculateDerivedFields(baseData);
                        
                        return {
                            id: `excel-order-${Date.now()}-${index}`,
                            date: orderDate.toISOString().split('T')[0],
                            items: [{ id: `excel-item-${Date.now()}-${index}`, name: row['Invoice'] || 'N/A', quantity: 1, price: sellPrice }],
                            orderId: row['Order ID']?.toString() || '',
                            customerContact: row['Recipient Phone']?.toString() || '',
                            customerName: row['Recipient Name'] || '',
                            customerAddress: row['Recipient Address'] || '',
                            supplierName: '',
                            orderSource: 'Excel',
                            ...baseData,
                            ...derived,
                        };
                    });
                setOrders(prev => [...newOrders, ...prev]);
                toast({ title: "Success", description: `${newOrders.length} orders imported from Excel.` });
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

    const renderCell = (order: Order, field: keyof Order) => {
        const isEditing = editingRowId === order.id;
        const value = isEditing && currentRowData ? currentRowData[field] : order[field];

        if (isEditing && currentRowData) {
            const commonInputClass = "h-8";
            if (field === 'items') {
                return <ProductSearchCombobox 
                    inventory={inventory}
                    onSelect={handleProductSelect}
                    value={(value as any)[0].name || ''}
                />
            }
            if (['orderId', 'supplierName', 'customerContact', 'customerName', 'customerAddress'].includes(field)) {
                return <Input value={value as string || ''} onChange={e => handleChange(field, e.target.value)} className={commonInputClass} />;
            }
            if (['purchasePrice', 'sellPrice', 'deliveryCost', 'adsCost'].includes(field)) {
                return <Input type="number" value={value as number} onChange={e => handleChange(field, e.target.value)} className={commonInputClass} />;
            }
            if (field === 'date') return <Input type="date" value={value as string} onChange={e => handleChange('date', e.target.value)} className={commonInputClass} />;
            if (field === 'delivered') return (
                <Checkbox
                    checked={Boolean(value)}
                    onCheckedChange={(checked) => handleChange('delivered', Boolean(checked))}
                />
            );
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
            return order.items.map(item => item.name).join(', ');
        }
        if (field === 'delivered') {
            return (
                <Checkbox
                    checked={order.delivered}
                    onCheckedChange={(checked) => handleDeliveredChange(order.id, Boolean(checked))}
                />
            );
        }
        if (['purchasePrice', 'sellPrice', 'deliveryCost', 'adsCost', 'codCharge', 'profit'].includes(field)) {
            return `BDT ${Number(value).toLocaleString('en-IN')}`;
        }
        if (field === 'profitRatio') return `${Number(value).toFixed(2)}%`;
        if (field === 'date') return new Date(value as string).toLocaleDateString('en-CA');
        return String(value);
    };

    const tableHeaders: { key: keyof Order; label: string }[] = [
        { key: 'date', label: 'Date' }, { key: 'items', label: 'Product' }, { key: 'orderId', label: 'Order ID' }, { key: 'sellPrice', label: 'Sell Price' }, { key: 'purchasePrice', label: 'Purchase Price' }, { key: 'deliveryCost', label: 'Delivery Cost' }, { key: 'delivered', label: 'Delivered' }, { key: 'adsCost', label: 'Ads Cost' }, { key: 'codCharge', label: 'COD (1%)' }, { key: 'profit', label: 'Profit' }, { key: 'profitRatio', label: 'Profit %' }, { key: 'supplierName', label: 'Supplier' }, { key: 'orderSource', label: 'Source' }, { key: 'customerName', label: 'Customer' }, { key: 'customerContact', label: 'Contact' }, { key: 'customerAddress', label: 'Address' },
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
                             <SelectItem value="delivered">Delivered Status</SelectItem>
                         </SelectContent>
                     </Select>
                </div>
                 <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="bulk-edit-value" className="text-right">Value</Label>
                    { bulkEditField === 'delivered' ? (
                        <Select onValueChange={(value) => setBulkEditValue(value)}>
                            <SelectTrigger id="bulk-edit-value" className="col-span-3">
                                <SelectValue placeholder="Select status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="true">Delivered</SelectItem>
                                <SelectItem value="false">Not Delivered</SelectItem>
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
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                            <div className="flex items-center gap-2 flex-grow">
                                <Input placeholder="WooCommerce Order ID" value={wooCommerceId} onChange={e => setWooCommerceId(e.target.value)} className="w-full sm:w-auto flex-grow" />
                                <Button onClick={handleImportWooCommerce} variant="secondary" className="whitespace-nowrap"><FileUp className="mr-2 h-4 w-4" />Import</Button>
                            </div>

                            <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".xlsx, .csv" />
                            
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="whitespace-nowrap">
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
                    <div className="mb-4 border-b pb-4">
                        <Button onClick={handleAddNew} className="w-full">
                            <PlusCircle className="mr-2 h-4 w-4" /> Add New Order
                        </Button>
                    </div>
                    <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                        <div className="relative w-full max-w-sm">
                             <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                             <Input
                                type="search"
                                placeholder="Search by Order ID, Product, or Supplier..."
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                className="pl-8 w-full"
                            />
                        </div>
                        <div className="flex items-center gap-2">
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

                                    <Button variant="destructive" size="sm" onClick={handleBulkDelete}>
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        Delete ({selectedRows.length})
                                    </Button>
                                </>
                            )}
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <Table className="min-w-[1800px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead padding="checkbox">
                                        <Checkbox
                                            checked={isAllSelected}
                                            onCheckedChange={(checked) => handleSelectAll(Boolean(checked))}
                                            aria-label="Select all"
                                        />
                                    </TableHead>
                                    {tableHeaders.map(h => <TableHead key={h.key} className="whitespace-nowrap">{h.label}</TableHead>)}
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
                                        {tableHeaders.map(h => <TableCell key={h.key} className="whitespace-nowrap py-2">{renderCell(order, h.key as keyof Order)}</TableCell>)}
                                        <TableCell className="py-2">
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
            onUpdate={(updatedOrder) => {
                setOrders(prev => prev.map(o => o.id === updatedOrder.id ? updatedOrder : o))
            }}
            />}
            <SummaryReportDialog 
                isOpen={isSummaryDialogOpen}
                onOpenChange={setIsSummaryDialogOpen}
                orders={orders}
                expenses={expenses}
            />
        </>
    );
}
