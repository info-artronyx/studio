
'use client';

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order, OrderItem } from '@/types';
import { useRef, useState, useEffect } from 'react';
import { Input } from '../ui/input';
import { PlusCircle, Trash2, Mail, Phone, MapPin, Printer, Save } from 'lucide-react';
import { Textarea } from '../ui/textarea';
import { cn } from '@/lib/utils';
import { Separator } from '../ui/separator';

type InvoiceDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    order: Order | null;
    onUpdate: (order: Order) => void;
};

export default function InvoiceDialog({ isOpen, onOpenChange, order: initialOrder, onUpdate }: InvoiceDialogProps) {
    const invoiceRef = useRef<HTMLDivElement>(null);
    const [order, setOrder] = useState<Order | null>(null);

    useEffect(() => {
        if (initialOrder) {
            const newOrder = JSON.parse(JSON.stringify(initialOrder));
            if (!newOrder.orderId.startsWith('ART:')) {
                newOrder.orderId = `ART:${Date.now()}`;
            }
            if(!newOrder.items.every(item => 'discount' in item)) {
                newOrder.items.forEach((item: OrderItem) => item.discount = 0);
            }
            setOrder(newOrder);
        }
    }, [initialOrder]);
    
    const handlePrint = () => {
        const printContent = invoiceRef.current;
        if (printContent) {
            const printWindow = window.open('', '', 'height=800,width=1100');
            if(!printWindow) return;

            const styles = `
                <style>
                    @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap');
                    body { 
                        font-family: 'Poppins', sans-serif;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        background-color: white;
                        color: black;
                    }
                    .no-print { display: none !important; }
                    .print-table th { background-color: #f9fafb !important; }
                    input, textarea { 
                        border: none !important; 
                        background: transparent !important; 
                        box-shadow: none !important; 
                        outline: none !important; 
                        padding: 2px 0 !important; 
                        width: 100%; 
                        font-family: 'Poppins', sans-serif;
                        font-size: inherit;
                        color: inherit;
                    }
                    input[type="date"]::-webkit-calendar-picker-indicator { display: none; }
                </style>
            `;
            
            const contentToPrint = document.createElement('div');
            contentToPrint.innerHTML = printContent.innerHTML;

            contentToPrint.querySelectorAll('input, textarea').forEach(el => {
                const input = el as HTMLInputElement | HTMLTextAreaElement;
                const parent = input.parentNode as HTMLElement;
                if(parent) {
                    const valueDiv = document.createElement('div');
                    valueDiv.textContent = input.value;
                    valueDiv.style.cssText = window.getComputedStyle(input).cssText;
                    if(input.classList.contains('text-right')) {
                        valueDiv.style.textAlign = 'right';
                    }
                    if(input.tagName === 'TEXTAREA') {
                        valueDiv.innerHTML = input.value.replace(/\n/g, '<br>');
                    }
                    parent.replaceChild(valueDiv, input);
                }
            });

            contentToPrint.querySelectorAll('.actions-cell, .no-print').forEach(el => el.remove());
            
            printWindow.document.write(`<html><head><title>Invoice</title><link rel="stylesheet" href="https://unpkg.com/tailwindcss@^2/dist/tailwind.min.css">${styles}</head><body class="p-8">${contentToPrint.innerHTML}</body></html>`);
            printWindow.document.close();

            setTimeout(() => {
                printWindow.print();
                printWindow.close();
            }, 500);
        }
    };
    
    const handleFieldChange = (field: keyof Order, value: any) => {
        if (!order) return;
        setOrder(prev => prev ? { ...prev, [field]: value } : null);
    };

    const handleItemChange = (itemId: string, field: keyof OrderItem, value: any) => {
        if (!order) return;
        const newItems = order.items.map(item => {
            if (item.id === itemId) {
                const updatedItem = { ...item, [field]: value };
                if (['quantity', 'price', 'discount'].includes(field)) {
                    updatedItem[field as 'quantity' | 'price' | 'discount'] = parseFloat(value) || 0;
                }
                return updatedItem;
            }
            return item;
        });
        setOrder(prev => prev ? { ...prev, items: newItems } : null);
    };

    const handleAddItem = () => {
        if (!order) return;
        const newItem: OrderItem = {
            id: `item-${Date.now()}`,
            name: 'New Product',
            quantity: 1,
            price: 0,
            discount: 0
        };
        setOrder(prev => prev ? { ...prev, items: [...prev.items, newItem] } : null);
    };

    const handleRemoveItem = (itemId: string) => {
        if (!order || order.items.length < 1) return;
        const newItems = order.items.filter(item => item.id !== itemId);
        setOrder(prev => prev ? { ...prev, items: newItems } : null);
    };

    const handleSave = () => {
        if(order) {
            onUpdate(order);
        }
        onOpenChange(false);
    }
    
    if (!order) return null;

    const subtotal = order.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
    const totalDiscount = order.items.reduce((sum, item) => sum + (item.discount || 0), 0);
    const totalAfterDiscount = subtotal - totalDiscount;
    const isCodApplicable = order.orderSource !== 'Store' && order.orderSource !== 'Other';
    const codCharge = isCodApplicable ? totalAfterDiscount * 0.01 : 0;
    const total = totalAfterDiscount + order.deliveryCost + codCharge;

    const renderInput = (value: string | number, onChange: (e: React.ChangeEvent<HTMLInputElement>) => void, placeholder: string, type = 'text', className = '') => (
        <Input 
            type={type}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            className={cn("h-8 p-1 border-0 border-b rounded-none focus-visible:ring-0 bg-transparent", className)}
        />
    )
    
    const renderTextarea = (value: string, onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void, placeholder: string, className = '') => (
        <Textarea 
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            className={cn("h-auto p-1 border-0 border-b rounded-none focus-visible:ring-0 bg-transparent min-h-[32px] resize-none", className)}
            rows={1}
        />
    )

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl font-body p-0 border-0 w-[95vw] max-h-[90vh] flex flex-col">
                <div ref={invoiceRef} className="bg-white text-gray-800 p-4 sm:p-8 overflow-y-auto">
                    <div className="flex justify-between items-start mb-8 flex-col sm:flex-row gap-4">
                        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800">INVOICE</h1>
                        <div className="text-left sm:text-right w-full sm:w-auto">
                             <div className="flex items-center justify-start sm:justify-end gap-2">
                                <span className="font-semibold text-muted-foreground">#</span>
                                {renderInput(order.orderId, e => handleFieldChange('orderId', e.target.value), 'Invoice No', 'text', 'text-left sm:text-right')}
                            </div>
                            <div className="flex items-center justify-start sm:justify-end gap-2 mt-1">
                                 <span className="font-semibold text-muted-foreground">Date:</span>
                                {renderInput(order.date, e => handleFieldChange('date', e.target.value), 'Date', 'date', 'text-left sm:text-right')}
                            </div>
                        </div>
                    </div>

                    <Separator className="my-8" />
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 mb-8">
                        <div>
                            <h3 className="font-semibold text-muted-foreground mb-2">BILL TO</h3>
                            <div className="space-y-1">
                                {renderInput(order.customerName, e => handleFieldChange('customerName', e.target.value), 'Customer Name', 'text', 'text-lg font-semibold')}
                                {renderTextarea(order.customerAddress, e => handleFieldChange('customerAddress', e.target.value), 'Customer Address', '')}
                                {renderInput(order.customerContact, e => handleFieldChange('customerContact', e.target.value), 'Customer Phone', 'text')}
                            </div>
                        </div>
                        <div className="text-left sm:text-right">
                             <h3 className="font-semibold text-muted-foreground mb-2">FROM</h3>
                             <div className="space-y-1 flex flex-col items-start sm:items-end">
                                <p className="text-lg font-semibold">ARTRONYX.COM</p>
                                <p>Level 2 (By Lift), Concord Town Center, Khulshi, Chittagong</p>
                                <p>info.artronyx@gmail.com</p>
                                <p>+880 1615923340</p>
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto print-table">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-gray-50 hover:bg-gray-100">
                                    <TableHead className="w-[40%] font-semibold text-gray-600 uppercase tracking-wider text-xs">Item</TableHead>
                                    <TableHead className="text-right w-[15%] font-semibold text-gray-600 uppercase tracking-wider text-xs">Rate</TableHead>
                                    <TableHead className="text-right w-[10%] font-semibold text-gray-600 uppercase tracking-wider text-xs">Qty</TableHead>
                                    <TableHead className="text-right w-[15%] font-semibold text-gray-600 uppercase tracking-wider text-xs">Discount</TableHead>
                                    <TableHead className="text-right w-[15%] font-semibold text-gray-600 uppercase tracking-wider text-xs">Total</TableHead>
                                    <TableHead className="actions-cell no-print w-[5%]"><span className="sr-only">Actions</span></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {order.items.map((item) => (
                                    <TableRow key={item.id} className="border-b-gray-200">
                                        <TableCell>{renderInput(item.name, e => handleItemChange(item.id, 'name', e.target.value), 'Item Name')}</TableCell>
                                        <TableCell>{renderInput(item.price, e => handleItemChange(item.id, 'price', e.target.value), '0', 'number', 'text-right')}</TableCell>
                                        <TableCell>{renderInput(item.quantity, e => handleItemChange(item.id, 'quantity', e.target.value), '0', 'number', 'text-right')}</TableCell>
                                        <TableCell>{renderInput(item.discount || 0, e => handleItemChange(item.id, 'discount', e.target.value), '0', 'number', 'text-right')}</TableCell>
                                        <TableCell className="text-right font-medium">৳{((item.quantity * item.price) - (item.discount || 0)).toLocaleString('en-IN')}</TableCell>
                                        <TableCell className="actions-cell no-print">
                                            <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <Button onClick={handleAddItem} variant="outline" size="sm" className="mt-4 no-print"><PlusCircle className="mr-2 h-4 w-4" />Add Product</Button>
                    
                    <div className="flex justify-end mt-8">
                        <div className="w-full max-w-sm space-y-2 text-sm">
                            <div className="flex justify-between items-center">
                                <span className="text-muted-foreground">Subtotal</span>
                                <span className="font-medium">৳ {subtotal.toLocaleString('en-IN')}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-muted-foreground">Total Discount</span>
                                <span className="font-medium">- ৳ {totalDiscount.toLocaleString('en-IN')}</span>
                            </div>
                            <Separator />
                             <div className="flex justify-between items-center">
                                <span className="text-muted-foreground">Total After Discount</span>
                                <span className="font-medium">৳ {totalAfterDiscount.toLocaleString('en-IN')}</span>
                            </div>
                             <div className="flex justify-between items-center">
                                <span className="text-muted-foreground">Delivery & COD Charge</span>
                                <div className="flex items-center gap-1">
                                    <span className="text-muted-foreground text-xs">৳</span>
                                    {renderInput(order.deliveryCost, (e) => handleFieldChange('deliveryCost', parseFloat(e.target.value) || 0), '0', 'number', 'w-24 text-right')}
                                </div>
                            </div>
                            <Separator className="bg-gray-800" />
                            <div className="flex justify-between font-bold text-xl text-gray-800 pt-2">
                                <span>Grand Total</span>
                                <span>৳ {total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                            </div>
                        </div>
                    </div>
                     <div className="mt-12 pt-6 border-t text-center text-xs text-muted-foreground">
                        <h4 className="font-semibold text-sm text-gray-700 mb-2">Thank you for your business!</h4>
                        <p>Please film the unboxing to keep evidence. If the parcel has been damaged you can get replacement easily. Also share the unboxing video on our community group. Thanks for being with us! ❤️</p>
                    </div>
                </div>
                <DialogFooter className="no-print sm:justify-end px-4 sm:px-8 pb-4 sm:pb-6 bg-gray-50 border-t mt-auto">
                    <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                        <Button variant="outline" onClick={handlePrint} className="w-full">
                            <Printer className="mr-2 h-4 w-4" />
                            Print Invoice
                        </Button>
                        <Button onClick={handleSave} className="w-full">
                            <Save className="mr-2 h-4 w-4" />
                            Save Changes
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
