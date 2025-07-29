'use client';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order } from '@/types';
import { ArtronyxVisionIcon } from '@/components/icons';
import { useRef } from 'react';

type InvoiceDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    order: Order | null;
};

export default function InvoiceDialog({ isOpen, onOpenChange, order }: InvoiceDialogProps) {
    const invoiceRef = useRef<HTMLDivElement>(null);

    const handlePrint = () => {
        const printContent = invoiceRef.current;
        if (printContent) {
            const originalContents = document.body.innerHTML;
            const printContents = printContent.innerHTML;
            document.body.innerHTML = printContents;
            window.print();
            document.body.innerHTML = originalContents;
            window.location.reload(); // Reload to restore event listeners
        }
    };

    if (!order) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-3xl">
                <div ref={invoiceRef}>
                    <DialogHeader className="mb-6 border-b pb-4">
                        <div className="flex justify-between items-start">
                            <div>
                                <div className="flex items-center gap-3 mb-2">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                                        <ArtronyxVisionIcon className="h-6 w-6" />
                                    </div>
                                    <h2 className="text-2xl font-bold font-headline">Artronyx Vision</h2>
                                </div>
                                <p className="text-muted-foreground">123 Galaxy Road, Cosmos City, 12345</p>
                            </div>
                            <div className="text-right">
                                <DialogTitle className="text-4xl font-extrabold mb-2 text-primary">INVOICE</DialogTitle>
                                <DialogDescription><strong>Order ID:</strong> {order.orderId}</DialogDescription>
                                <DialogDescription><strong>Date:</strong> {new Date(order.date).toLocaleDateString()}</DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>

                    <div className="grid grid-cols-2 gap-4 mb-8">
                        <div>
                            <h3 className="font-semibold mb-2 text-muted-foreground">BILL TO</h3>
                            <p className="font-medium">{order.customerName}</p>
                            <p>{order.customerContact}</p>
                        </div>
                        <div className="text-right">
                             <h3 className="font-semibold mb-2 text-muted-foreground">SUPPLIER</h3>
                            <p className="font-medium">{order.supplierName}</p>
                        </div>
                    </div>
                    
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>DESCRIPTION</TableHead>
                                <TableHead className="text-right">AMOUNT</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            <TableRow>
                                <TableCell className="font-medium">{order.productName}</TableCell>
                                <TableCell className="text-right font-medium">BDT {order.sellPrice.toLocaleString('en-IN')}</TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                    
                    <div className="flex justify-end mt-6">
                        <div className="w-full max-w-sm space-y-2">
                             <div className="flex justify-between">
                                <span className="text-muted-foreground">Subtotal</span>
                                <span>BDT {order.sellPrice.toLocaleString('en-IN')}</span>
                            </div>
                             <div className="flex justify-between">
                                <span className="text-muted-foreground">Delivery Cost</span>
                                <span>BDT {order.deliveryCost.toLocaleString('en-IN')}</span>
                            </div>
                             <div className="flex justify-between font-bold text-lg border-t pt-2 mt-2">
                                <span>Total</span>
                                <span>BDT {(order.sellPrice + order.deliveryCost).toLocaleString('en-IN')}</span>
                            </div>
                        </div>
                    </div>

                    <div className="mt-12 text-center text-xs text-muted-foreground">
                        <p>Thank you for your business!</p>
                        <p>If you have any questions, please contact us at support@artronyx.com</p>
                    </div>
                </div>
                <DialogFooter className="mt-6 print:hidden">
                    <Button variant="outline" onClick={handlePrint}>Print Invoice</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
