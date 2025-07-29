'use client';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order, OrderItem } from '@/types';
import { useRef, useState, useEffect } from 'react';
import { Input } from '../ui/input';
import { PlusCircle, Trash2 } from 'lucide-react';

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
            setOrder(JSON.parse(JSON.stringify(initialOrder)));
        }
    }, [initialOrder]);
    
    const handlePrint = () => {
        const printContent = invoiceRef.current;
        if (printContent) {
            const originalContents = document.body.innerHTML;
            const printContents = `<div class="font-body">${printContent.innerHTML}</div>`;
            
            const headContent = document.head.innerHTML;
            
            const printWindow = window.open('', '', 'height=800,width=1000');
            printWindow?.document.write('<html><head><title>Print Invoice</title>');
            printWindow?.document.write(headContent);
            printWindow?.document.write('</head><body>');
            printWindow?.document.write(printContents);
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
        if (!order || order.items.length <= 1) return; // Prevent removing the last item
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
    const total = subtotal + order.deliveryCost;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-3xl font-body">
                <div ref={invoiceRef} className="p-4 print:p-0">
                    <DialogHeader className="mb-6 border-b pb-4">
                        <div className="flex justify-between items-start">
                            <div>
                                <h2 className="text-2xl font-bold font-headline">artronyx.com</h2>
                                <p className="text-muted-foreground text-sm">
                                    Level 2, Concord Town Center,<br/>
                                    Hathazari Bus Stand, Chittagong
                                </p>
                            </div>
                            <div className="text-right">
                                <DialogTitle className="text-4xl font-extrabold mb-2 text-primary">INVOICE</DialogTitle>
                                <div className="flex gap-2 justify-end items-center">
                                    <DialogDescription><strong>Order ID:</strong></DialogDescription>
                                    <Input value={order.orderId} onChange={(e) => handleFieldChange('orderId', e.target.value)} className="h-8 w-32 print:border-none print:p-0 print:h-auto" />
                                </div>
                                <div className="flex gap-2 justify-end items-center mt-1">
                                    <DialogDescription><strong>Date:</strong></DialogDescription>
                                    <Input type="date" value={order.date} onChange={(e) => handleFieldChange('date', e.target.value)} className="h-8 w-32 print:border-none print:p-0 print:h-auto" />
                                </div>
                            </div>
                        </div>
                    </DialogHeader>

                    <div className="mb-8">
                        <h3 className="font-semibold mb-2 text-muted-foreground">BILL TO</h3>
                        <Input placeholder="Customer Name" value={order.customerName} onChange={e => handleFieldChange('customerName', e.target.value)} className="font-medium text-base h-9 mb-1 print:border-none print:p-0 print:h-auto" />
                        <Input placeholder="Customer Contact" value={order.customerContact} onChange={e => handleFieldChange('customerContact', e.target.value)} className="text-sm h-8 print:border-none print:p-0 print:h-auto" />
                    </div>
                    
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-[60%]">DESCRIPTION</TableHead>
                                <TableHead className="text-right w-[15%]">QTY</TableHead>
                                <TableHead className="text-right w-[15%]">PRICE</TableHead>
                                <TableHead className="text-right w-[10%]">TOTAL</TableHead>
                                <TableHead className="print:hidden"><span className="sr-only">Actions</span></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {order.items.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell><Input value={item.name} onChange={e => handleItemChange(item.id, 'name', e.target.value)} className="h-8 print:border-none print:p-0 print:h-auto" /></TableCell>
                                    <TableCell><Input type="number" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-8 text-right print:border-none print:p-0 print:h-auto" /></TableCell>
                                    <TableCell><Input type="number" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-8 text-right print:border-none print:p-0 print:h-auto" /></TableCell>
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
                    <Button onClick={handleAddItem} variant="outline" size="sm" className="mt-4 print:hidden"><PlusCircle className="mr-2 h-4 w-4" />Add Product</Button>
                    
                    <div className="flex justify-end mt-6">
                        <div className="w-full max-w-sm space-y-2">
                             <div className="flex justify-between items-center">
                                <span className="text-muted-foreground">Subtotal</span>
                                <span>BDT {subtotal.toLocaleString('en-IN')}</span>
                            </div>
                             <div className="flex justify-between items-center">
                                <span className="text-muted-foreground">Delivery Cost</span>
                                <Input type="number" value={order.deliveryCost} onChange={(e) => handleFieldChange('deliveryCost', parseFloat(e.target.value) || 0)} className="h-8 w-24 text-right print:border-none print:p-0 print:h-auto" />
                            </div>
                             <div className="flex justify-between font-bold text-lg border-t pt-2 mt-2">
                                <span>Total</span>
                                <span>BDT {total.toLocaleString('en-IN')}</span>
                            </div>
                        </div>
                    </div>

                    <div className="mt-12 text-center text-xs text-muted-foreground">
                        <p className="font-semibold">Thank you for purchasing from ARTRONYX! 🎉</p>
                        <p>Please film your unboxing and share it with our community: [Community Group Link]</p>
                    </div>
                </div>
                <DialogFooter className="mt-6 print:hidden">
                    <Button variant="outline" onClick={handlePrint}>Print Invoice</Button>
                    <Button onClick={handleSave}>Save Changes</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
