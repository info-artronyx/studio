
'use client';

import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order, OrderItem } from '@/types';
import { useRef, useState, useEffect } from 'react';
import { Input } from '../ui/input';
import { PlusCircle, Trash2, Mail, Phone, MapPin } from 'lucide-react';
import { Textarea } from '../ui/textarea';
import { ArtronyxLogo } from '../icons';
import Image from 'next/image';
import { cn } from '@/lib/utils';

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
                newOrder.orderId = `ART: ${Date.now()}`;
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
                    }
                    .invoice-container { background-color: white; }
                    .invoice-header { background-color: black !important; color: white !important; }
                    .invoice-title-v-bar { background-color: #ED1C24 !important; }
                    .invoice-footer { background-color: black !important; color: white !important; }
                    .no-print { display: none; }
                    input, textarea { border: none !important; background: transparent !important; box-shadow: none !important; outline: none !important; padding: 2px !important; width: 100%; }
                    input[type="date"]::-webkit-calendar-picker-indicator { display: none; }
                    .print-table th, .print-table td { padding: 8px; }
                    .print-table th { background-color: #f9fafb !important; }
                </style>
            `;
            
            const contentToPrint = document.createElement('div');
            contentToPrint.innerHTML = printContent.innerHTML;

            // Replace inputs/textareas with their values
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

            // remove action buttons
            contentToPrint.querySelectorAll('.actions-cell').forEach(el => el.remove());
            
            printWindow.document.write(`<html><head><title>Invoice</title>${styles}</head><body>${contentToPrint.innerHTML}</body></html>`);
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
            <DialogContent className="sm:max-w-4xl font-body p-0 border-0">
                <div ref={invoiceRef} className="bg-white text-gray-800 invoice-container">
                    <header className="invoice-header flex justify-between items-start p-6 bg-black text-white relative">
                        <div className="flex items-center gap-4">
                            <div className="bg-white p-1 w-20 h-20 flex items-center justify-center">
                                <ArtronyxLogo className="w-full h-auto" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold -mb-1">ARTRONYX.COM</h2>
                                <p className="text-gray-300 text-xs mt-1 leading-snug">
                                    Level 2 (By Lift), Concord Town Center,<br/>
                                    Khulshi, Chittagong
                                </p>
                            </div>
                        </div>
                        <div className="text-right text-sm w-1/3">
                            <div className="flex items-center">
                                <span className="font-semibold text-yellow-400 w-20">Name :</span>
                                {renderInput(order.customerName, e => handleFieldChange('customerName', e.target.value), 'Customer Name', 'text', 'text-white')}
                            </div>
                            <div className="flex items-start mt-1">
                                <span className="font-semibold text-yellow-400 w-20 pt-1">Address :</span>
                                {renderTextarea(order.customerAddress, e => handleFieldChange('customerAddress', e.target.value), 'Customer Address', 'text-white')}
                            </div>
                            <div className="flex items-center mt-1">
                                <span className="font-semibold text-yellow-400 w-20">Phone :</span>
                                {renderInput(order.customerContact, e => handleFieldChange('customerContact', e.target.value), 'Customer Phone', 'text', 'text-white')}
                            </div>
                        </div>
                    </header>

                    <main className="flex">
                        <div className="invoice-title-v-bar w-20 bg-red-600 flex items-center justify-center -rotate-180 p-4">
                            <h3 className="text-5xl font-extrabold text-white tracking-widest" style={{ writingMode: 'vertical-rl' }}>INVOICE</h3>
                        </div>
                        <div className="flex-grow p-6">
                            <div className="overflow-x-auto print-table">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="hover:bg-gray-50 border-b-2 border-gray-300">
                                            <TableHead className="w-[40%] font-semibold text-gray-500 uppercase tracking-wider text-xs">Item</TableHead>
                                            <TableHead className="text-right w-[10%] font-semibold text-gray-500 uppercase tracking-wider text-xs">Rate</TableHead>
                                            <TableHead className="text-right w-[10%] font-semibold text-gray-500 uppercase tracking-wider text-xs">Qty</TableHead>
                                            <TableHead className="text-right w-[15%] font-semibold text-gray-500 uppercase tracking-wider text-xs">Subtotal</TableHead>
                                            <TableHead className="text-right w-[15%] font-semibold text-gray-500 uppercase tracking-wider text-xs">Discount</TableHead>
                                            <TableHead className="actions-cell no-print"><span className="sr-only">Actions</span></TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {order.items.map((item) => (
                                            <TableRow key={item.id} className="border-b-gray-200">
                                                <TableCell>{renderInput(item.name, e => handleItemChange(item.id, 'name', e.target.value), 'Item Name')}</TableCell>
                                                <TableCell>{renderInput(item.price, e => handleItemChange(item.id, 'price', e.target.value), '0', 'number', 'text-right')}</TableCell>
                                                <TableCell>{renderInput(item.quantity, e => handleItemChange(item.id, 'quantity', e.target.value), '0', 'number', 'text-right')}</TableCell>
                                                <TableCell className="text-right font-medium">৳{(item.quantity * item.price).toLocaleString('en-IN')}</TableCell>
                                                <TableCell>{renderInput(item.discount || 0, e => handleItemChange(item.id, 'discount', e.target.value), '0', 'number', 'text-right')}</TableCell>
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
                            
                            <div className="grid grid-cols-2 gap-8 mt-6">
                                <div>
                                    <div className="flex items-center gap-4">
                                        <div className="border p-2">
                                            <p className="text-xs text-gray-500">Invoice Date:</p>
                                            {renderInput(order.date, (e) => handleFieldChange('date', e.target.value), 'Date', 'date')}
                                        </div>
                                         <div className="border p-2">
                                            <p className="text-xs text-gray-500">Invoice No:</p>
                                            {renderInput(order.orderId, (e) => handleFieldChange('orderId', e.target.value), 'Invoice No')}
                                        </div>
                                    </div>
                                </div>
                                <div className="w-full space-y-1 text-sm">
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
                                    <div className="flex justify-between font-bold text-xl border-t-2 border-dashed border-red-500 pt-2 mt-2">
                                        <span>Total</span>
                                        <span>৳ {total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                                    </div>
                                </div>
                            </div>
                             <div className="mt-8 pt-4 border-t text-center text-xs text-muted-foreground flex items-center gap-4">
                               <Image src="https://placehold.co/80x80.png" alt="Unboxing icon" width={60} height={60} data-ai-hint="package delivery" />
                                <div className="text-left">
                                    <p className="font-semibold text-gray-600">Please film the unboxing to keep evidence. If the parcel has been damaged you can get replacement easily. Also share the unboxing video on our community group. Thanks for being with us! ❤️</p>
                                </div>
                                <Image src="https://placehold.co/120x40.png" alt="Artronyx Bengali Logo" width={100} height={30} data-ai-hint="logo signature" className="ml-auto"/>
                            </div>
                        </div>
                    </main>

                     <footer className="invoice-footer bg-black text-white text-xs p-4 flex justify-around items-center">
                        <div className="flex items-center gap-2">
                            <Phone className="h-4 w-4 text-red-500" />
                            <span>+880 1615923340</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Mail className="h-4 w-4 text-red-500" />
                            <span>info.artronyx@gmail.com</span>
                        </div>
                         <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-red-500" />
                            <span>Level 2(By lift) Concord Khulshi, Chittagong</span>
                        </div>
                    </footer>
                </div>
                <DialogFooter className="mt-0 no-print sm:justify-between px-6 pb-6 border-t pt-6">
                    <div></div>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={handlePrint}>Print Invoice</Button>
                        <Button onClick={handleSave}>Save Changes</Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
