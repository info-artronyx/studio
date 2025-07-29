'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Trash2, Save, XCircle, FileText } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import type { Order } from '@/types';
import { useToast } from "@/hooks/use-toast";
import InvoiceDialog from './invoice-dialog';

const calculateDerivedFields = (order: Partial<Order>): { profit: number; profitRatio: number } => {
    const sellPrice = Number(order.sellPrice) || 0;
    const purchasePrice = Number(order.purchasePrice) || 0;
    const deliveryCost = Number(order.deliveryCost) || 0;
    const adsCost = Number(order.adsCost) || 0;
    const codCharge = Number(order.codCharge) || 0;
  
    const profit = sellPrice - purchasePrice - deliveryCost - adsCost - codCharge;
    const profitRatio = sellPrice > 0 ? (profit / sellPrice) * 100 : 0;
    return { profit, profitRatio };
};

export function DataTable({ orders, setOrders }: { orders: Order[]; setOrders: React.Dispatch<React.SetStateAction<Order[]>> }) {
    const [editingRowId, setEditingRowId] = useState<string | null>(null);
    const [currentRowData, setCurrentRowData] = useState<Partial<Order> | null>(null);
    const [wooCommerceId, setWooCommerceId] = useState('');
    const { toast } = useToast();
    const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

    const handleEdit = (order: Order) => {
        setEditingRowId(order.id);
        setCurrentRowData(order);
    };

    const handleCancel = () => {
        setEditingRowId(null);
        setCurrentRowData(null);
    };

    const handleSave = () => {
        if (!currentRowData || !editingRowId) return;
        
        const finalData = { ...currentRowData, ...calculateDerivedFields(currentRowData) } as Order;
        
        setOrders(prev => prev.map(o => o.id === editingRowId ? finalData : o));
        setEditingRowId(null);
        setCurrentRowData(null);
        toast({ title: "Success", description: "Order updated successfully." });
    };

    const handleChange = (field: keyof Order, value: any) => {
        if (!currentRowData) return;
        const updatedData = { ...currentRowData, [field]: value };
        
        const numericFields = ['sellPrice', 'purchasePrice', 'deliveryCost', 'adsCost', 'codCharge'];
        if (numericFields.includes(field)) {
             const parsedValue = parseFloat(value);
             updatedData[field as keyof Order] = isNaN(parsedValue) ? 0 : parsedValue;
        }

        const { profit, profitRatio } = calculateDerivedFields(updatedData);
        setCurrentRowData({ ...updatedData, profit, profitRatio });
    };
    
    const handleAddNew = () => {
        const newId = `order-${Date.now()}`;
        const newOrder: Order = {
            id: newId, date: new Date().toISOString().split('T')[0], productName: '', orderId: '', purchasePrice: 0, sellPrice: 0, deliveryCost: 0, supplierName: '', orderSource: 'Direct', customerContact: '', customerName: '', adsCost: 0, codCharge: 0, profit: 0, profitRatio: 0
        };
        setOrders(prev => [newOrder, ...prev]);
        handleEdit(newOrder);
    };
    
    const handleDelete = (id: string) => {
        setOrders(prev => prev.filter(o => o.id !== id));
        toast({ variant: 'destructive', title: "Deleted", description: "Order has been removed." });
    };

    const handleImportWooCommerce = () => {
        if (!wooCommerceId.trim()) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please enter a WooCommerce Order ID.' });
            return;
        }
        const newId = `order-${Date.now()}`;
        const baseData = { sellPrice: 2500, purchasePrice: 1500, deliveryCost: 200, adsCost: 100, codCharge: 50 };
        const newOrder: Order = {
            id: newId, date: new Date().toISOString().split('T')[0], productName: 'Imported Product', orderId: wooCommerceId, supplierName: 'WooCommerce Supplier', orderSource: 'WooCommerce', customerContact: '555-9999', customerName: 'WooCommerce Customer', ...baseData, ...calculateDerivedFields(baseData)
        };
        setOrders(prev => [newOrder, ...prev]);
        setWooCommerceId('');
        toast({ title: "Imported", description: `Order ${wooCommerceId} imported successfully.` });
    };

    const renderCell = (order: Order, field: keyof Order) => {
        const isEditing = editingRowId === order.id;
        const value = isEditing && currentRowData ? currentRowData[field] : order[field];

        if (isEditing && currentRowData) {
            const commonInputClass = "h-8";
            if (['productName', 'orderId', 'supplierName', 'customerContact', 'customerName'].includes(field)) {
                return <Input value={value as string || ''} onChange={e => handleChange(field, e.target.value)} className={commonInputClass} />;
            }
            if (['purchasePrice', 'sellPrice', 'deliveryCost', 'adsCost', 'codCharge'].includes(field)) {
                return <Input type="number" value={value as number} onChange={e => handleChange(field, e.target.value)} className={commonInputClass} />;
            }
            if (field === 'date') return <Input type="date" value={value as string} onChange={e => handleChange('date', e.target.value)} className={commonInputClass} />;
            if (field === 'orderSource') return (
                <Select value={value as 'WooCommerce' | 'Direct' | 'Other'} onValueChange={val => handleChange('orderSource', val)}>
                    <SelectTrigger className={commonInputClass}><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="WooCommerce">WooCommerce</SelectItem><SelectItem value="Direct">Direct</SelectItem><SelectItem value="Other">Other</SelectItem></SelectContent>
                </Select>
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
        { key: 'date', label: 'Date' }, { key: 'productName', label: 'Product' }, { key: 'orderId', label: 'Order ID' }, { key: 'sellPrice', label: 'Sell Price' }, { key: 'purchasePrice', label: 'Purchase Price' }, { key: 'deliveryCost', label: 'Delivery' }, { key: 'adsCost', label: 'Ads Cost' }, { key: 'codCharge', label: 'COD' }, { key: 'profit', label: 'Profit' }, { key: 'profitRatio', label: 'Profit %' }, { key: 'supplierName', label: 'Supplier' }, { key: 'orderSource', label: 'Source' }, { key: 'customerName', label: 'Customer' }, { key: 'customerContact', label: 'Contact' },
    ];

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
                            <Input placeholder="WooCommerce ID" value={wooCommerceId} onChange={e => setWooCommerceId(e.target.value)} className="w-full sm:w-auto flex-grow" />
                            <Button onClick={handleImportWooCommerce} variant="secondary">Import</Button>
                            <Button onClick={handleAddNew} className="whitespace-nowrap"><PlusCircle className="mr-2 h-4 w-4" />New</Button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <Table className="min-w-max">
                            <TableHeader>
                                <TableRow>
                                    {tableHeaders.map(h => <TableHead key={h.key} className="whitespace-nowrap">{h.label}</TableHead>)}
                                    <TableHead><span className="sr-only">Actions</span></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {orders.map(order => (
                                    <TableRow key={order.id} className={editingRowId === order.id ? 'bg-muted/50' : ''}>
                                        {tableHeaders.map(h => <TableCell key={h.key} className="whitespace-nowrap py-2">{renderCell(order, h.key)}</TableCell>)}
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
            {invoiceOrder && <InvoiceDialog order={invoiceOrder} isOpen={!!invoiceOrder} onOpenChange={() => setInvoiceOrder(null)} />}
        </>
    );
}
