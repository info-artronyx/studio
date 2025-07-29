
'use client';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order, OrderItem } from '@/types';
import { useRef, useState, useEffect } from 'react';
import { Input } from '../ui/input';
import { PlusCircle, Trash2, Facebook, Instagram, Youtube } from 'lucide-react';
import { Textarea } from '../ui/textarea';
import { Label } from '../ui/label';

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
            // Deep copy to avoid mutating the original order object
            const newOrder = JSON.parse(JSON.stringify(initialOrder));
            // Ensure otherExpenses is a number, default to 0 if not present
            if (typeof newOrder.otherExpenses !== 'number') {
                newOrder.otherExpenses = 0;
            }
            setOrder(newOrder);
        }
    }, [initialOrder]);
    
    const handlePrint = () => {
        const printContent = invoiceRef.current;
        if (printContent) {
            const headContent = document.head.innerHTML;
            
            const printWindow = window.open('', '', 'height=800,width=1000');
            printWindow?.document.write('<html><head><title>Print Invoice</title>');
            printWindow?.document.write(headContent);
            // Inject styles for printing
            printWindow?.document.write(`
                <style>
                    body { font-family: 'Poppins', sans-serif; background-color: #fff; color: #1f2937; }
                    .print-invoice { padding: 0; }
                    .print-invoice-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 2rem; padding: 2rem; background-color: #000 !important; color: #fff !important; }
                    .print-invoice-header h2 { font-size: 1.5rem; font-weight: 700; color: #fff !important; }
                    .print-invoice-header p { color: #e5e7eb !important; }
                    .print-invoice-header > div:last-child { text-align: right; }
                    .print-invoice-header > div:last-child h3 { font-size: 2.25rem; font-weight: 800; color: #fff !important; margin-bottom: 0.5rem; }
                    .print-invoice-header .text-muted-foreground { color: #d1d5db !important; }
                    .print-invoice-content { padding: 2rem; }
                    .print-bill-to { margin-bottom: 2rem; }
                    .print-bill-to h4 { font-weight: 600; margin-bottom: 0.5rem; color: #6b7280; }
                    .print-table { width: 100%; border-collapse: collapse; }
                    .print-table th { text-align: left; padding: 0.75rem; border-bottom: 2px solid #dc2626; background-color: #dc2626; color: white; text-transform: uppercase; font-size: 0.75rem; letter-spacing: 0.05em; }
                    .print-table td { text-align: left; padding: 0.75rem; border-bottom: 1px solid #e5e7eb; }
                    .print-totals { display: flex; justify-content: flex-end; margin-top: 1.5rem; }
                    .print-totals-table { width: 100%; max-width: 24rem; }
                    .print-totals-table td { padding: 0.5rem 0; }
                    .print-totals-table .total { font-weight: 700; font-size: 1.25rem; border-top: 2px solid #dc2626; padding-top: 0.75rem; color: #dc2626;}
                    .print-footer { text-align: center; margin-top: 3rem; font-size: 0.75rem; color: #6b7280; }
                    .print-footer p:first-child { font-weight: 600; }
                    .no-print { display: none; }
                </style>
            `);
            printWindow?.document.write('</head><body>');
            
            const printableElement = document.createElement('div');
            printableElement.innerHTML = printContent.innerHTML;
            
            // Remove non-printable elements
            printableElement.querySelectorAll('.print\\:hidden').forEach(el => el.remove());

            // Get rid of input borders for print
            printableElement.querySelectorAll('input, textarea').forEach(input => {
                const value = (input as HTMLInputElement | HTMLTextAreaElement).value;
                const parent = input.parentNode;
                const textNode = document.createTextNode(value);
                 if(input.tagName.toLowerCase() === 'textarea') {
                    const p = document.createElement('p');
                    p.innerHTML = value.replace(/\n/g, '<br>');
                    if(parent) parent.replaceChild(p, input);
                } else {
                     if(parent) parent.replaceChild(textNode, input);
                }
            });

            const printHtml = `<div class="print-invoice">${printableElement.innerHTML}</div>`;
            
            printWindow?.document.write(printHtml);
            printWindow?.document.write('</body></html>');

            printWindow?.document.close();
            
            setTimeout(() => {
                printWindow?.print();
                printWindow?.close();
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
                if (field === 'quantity' || field === 'price') {
                    updatedItem[field as 'quantity' | 'price'] = parseFloat(value) || 0;
                }
                return updatedItem;
            }
            return item;
        });
        const newTotal = newItems.reduce((sum, item) => sum + item.quantity * item.price, 0);
        setOrder(prev => prev ? { ...prev, items: newItems, sellPrice: newTotal } : null);
    };

    const handleAddItem = () => {
        if (!order) return;
        const newItem: OrderItem = {
            id: `item-${Date.now()}`,
            name: 'New Product',
            quantity: 1,
            price: 0,
        };
        setOrder(prev => prev ? { ...prev, items: [...prev.items, newItem] } : null);
    };

    const handleRemoveItem = (itemId: string) => {
        if (!order || order.items.length <= 1) return;
        const newItems = order.items.filter(item => item.id !== itemId);
        const newTotal = newItems.reduce((sum, item) => sum + item.quantity * item.price, 0);
        setOrder(prev => prev ? { ...prev, items: newItems, sellPrice: newTotal } : null);
    };

    const handleSave = () => {
        if(order) {
            onUpdate(order);
        }
        onOpenChange(false);
    }
    
    if (!order) return null;

    const subtotal = order.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
    const isCodApplicable = order.orderSource !== 'Store' && order.orderSource !== 'Other';
    const codCharge = isCodApplicable ? subtotal * 0.01 : 0;
    const total = subtotal + order.deliveryCost + codCharge + (order.otherExpenses || 0);

    const distributeExpense = (item: OrderItem) => {
        if (subtotal === 0 || !order.otherExpenses) return '0.00';
        const itemTotal = item.quantity * item.price;
        const expense = (itemTotal / subtotal) * order.otherExpenses;
        return expense.toFixed(2);
    };

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-4xl font-body p-0">
                <div ref={invoiceRef} className="bg-white text-gray-800">
                    <header className="print-invoice-header flex justify-between items-start mb-8 p-8 bg-black text-white">
                        <div>
                             <h2 className="text-2xl font-bold">artronyx.com</h2>
                            <p className="text-gray-300 text-sm mt-2">
                                Level 2, Concord Town Center,<br/>
                                Khulshi, Chittagong
                            </p>
                        </div>
                        <div className="text-right">
                            <h3 className="text-4xl font-extrabold mb-2">INVOICE</h3>
                            <div className="flex gap-2 justify-end items-center">
                                <span className="font-semibold text-gray-400">Order ID:</span>
                                <Input value={order.orderId} onChange={(e) => handleFieldChange('orderId', e.target.value)} className="h-8 w-32 border-0 border-b border-gray-500 rounded-none px-1 text-right focus-visible:ring-0 bg-transparent text-white" />
                            </div>
                            <div className="flex gap-2 justify-end items-center mt-1">
                                <span className="font-semibold text-gray-400">Date:</span>
                                <Input type="date" value={order.date} onChange={(e) => handleFieldChange('date', e.target.value)} className="h-8 w-32 border-0 border-b border-gray-500 rounded-none px-1 text-right focus-visible:ring-0 bg-transparent text-white" />
                            </div>
                        </div>
                    </header>

                    <div className="print-invoice-content px-8 pb-8">
                        <div className="mb-8 print-bill-to">
                            <h4 className="font-semibold mb-2 text-muted-foreground uppercase tracking-wider text-sm">Bill To</h4>
                            <Input placeholder="Customer Name" value={order.customerName} onChange={e => handleFieldChange('customerName', e.target.value)} className="font-semibold text-lg h-9 mb-1 p-1 border-0 border-b rounded-none focus-visible:ring-0" />
                            <Input placeholder="Customer Contact" value={order.customerContact} onChange={e => handleFieldChange('customerContact', e.target.value)} className="text-sm h-8 p-1 border-0 border-b rounded-none focus-visible:ring-0" />
                             <Textarea placeholder="Customer Address" value={order.customerAddress} onChange={e => handleFieldChange('customerAddress', e.target.value)} className="text-sm h-8 p-1 border-0 border-b rounded-none focus-visible:ring-0 min-h-[auto] resize-none" rows={2}/>
                        </div>
                        
                        <div className="overflow-x-auto print-table">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-red-600 hover:bg-red-600 text-white">
                                        <TableHead className="w-[45%] font-semibold text-white uppercase tracking-wider text-xs">Description</TableHead>
                                        <TableHead className="text-right w-[10%] font-semibold text-white uppercase tracking-wider text-xs">Qty</TableHead>
                                        <TableHead className="text-right w-[15%] font-semibold text-white uppercase tracking-wider text-xs">Price</TableHead>
                                        <TableHead className="text-right w-[15%] font-semibold text-white uppercase tracking-wider text-xs">Added Cost</TableHead>
                                        <TableHead className="text-right w-[15%] font-semibold text-white uppercase tracking-wider text-xs">Total</TableHead>
                                        <TableHead className="print:hidden"><span className="sr-only">Actions</span></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {order.items.map((item) => (
                                        <TableRow key={item.id} className="border-b-gray-200">
                                            <TableCell><Input value={item.name} onChange={e => handleItemChange(item.id, 'name', e.target.value)} className="h-8 p-1 border-0 border-b rounded-none focus-visible:ring-0" /></TableCell>
                                            <TableCell><Input type="number" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-8 p-1 text-right border-0 border-b rounded-none focus-visible:ring-0" /></TableCell>
                                            <TableCell><Input type="number" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-8 p-1 text-right border-0 border-b rounded-none focus-visible:ring-0" /></TableCell>
                                            <TableCell className="text-right text-xs text-muted-foreground">BDT {distributeExpense(item)}</TableCell>
                                            <TableCell className="text-right font-medium">BDT {(item.quantity * item.price).toLocaleString('en-IN')}</TableCell>
                                            <TableCell className="print:hidden">
                                                <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} disabled={order.items.length <= 1}>
                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                        <Button onClick={handleAddItem} variant="outline" size="sm" className="mt-4 print:hidden text-red-600 border-red-600 hover:bg-red-600 hover:text-white"><PlusCircle className="mr-2 h-4 w-4" />Add Product</Button>
                        
                        <div className="flex justify-end mt-6 print-totals">
                            <div className="w-full max-w-sm space-y-2 text-sm print-totals-table">
                                 <div className="flex justify-between items-center">
                                    <span className="text-muted-foreground">Subtotal</span>
                                    <span className="font-medium">BDT {subtotal.toLocaleString('en-IN')}</span>
                                </div>
                                 <div className="flex justify-between items-center">
                                    <span className="text-muted-foreground">Delivery Cost</span>
                                    <div className="flex items-center gap-1">
                                        <span className="text-muted-foreground">BDT</span>
                                        <Input type="number" value={order.deliveryCost} onChange={(e) => handleFieldChange('deliveryCost', parseFloat(e.target.value) || 0)} className="h-8 w-24 text-right p-1 border-0 border-b rounded-none focus-visible:ring-0" />
                                    </div>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-muted-foreground">Other Expenses</span>
                                    <div className="flex items-center gap-1">
                                        <span className="text-muted-foreground">BDT</span>
                                        <Input type="number" value={order.otherExpenses} onChange={(e) => handleFieldChange('otherExpenses', parseFloat(e.target.value) || 0)} className="h-8 w-24 text-right p-1 border-0 border-b rounded-none focus-visible:ring-0" />
                                    </div>
                                </div>
                                {isCodApplicable && (
                                     <div className="flex justify-between items-center">
                                        <span className="text-muted-foreground">COD (1%)</span>
                                        <span className="font-medium">BDT {codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                                    </div>
                                )}
                                 <div className="flex justify-between font-bold text-xl border-t-2 border-red-600 pt-2 mt-2 text-red-600 total">
                                    <span>Total</span>
                                    <span>BDT {total.toLocaleString('en-IN')}</span>
                                </div>
                            </div>
                        </div>

                        <div className="mt-12 pt-6 border-t text-center text-xs text-muted-foreground print-footer">
                            <p className="font-semibold">Thank you for purchasing from ARTRONYX! 🎉</p>
                            <p>Please film your unboxing and share it with our community.</p>
                             <div className="flex justify-center gap-4 mt-4">
                                <Facebook className="h-5 w-5 text-black" />
                                <Instagram className="h-5 w-5 text-black" />
                                <Youtube className="h-5 w-5 text-black" />
                            </div>
                        </div>
                    </div>
                </div>
                <DialogFooter className="mt-0 print:hidden sm:justify-between px-6 pb-6 border-t pt-6">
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

