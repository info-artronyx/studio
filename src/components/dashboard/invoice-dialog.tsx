
'use client';

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order } from '@/types';
import { useRef, useState, useEffect } from 'react';
import { Printer } from 'lucide-react';
import { Separator } from '../ui/separator';

type InvoiceDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    order: Order | null;
};

export default function InvoiceDialog({ isOpen, onOpenChange, order: initialOrder }: InvoiceDialogProps) {
    const invoiceRef = useRef<HTMLDivElement>(null);
    const [order, setOrder] = useState<Order | null>(null);

    useEffect(() => {
        if (initialOrder) {
            const newOrder = JSON.parse(JSON.stringify(initialOrder));
            setOrder(newOrder);
        }
    }, [initialOrder]);
    
    const handlePrint = () => {
        const printContent = invoiceRef.current;
        if (printContent) {
            const printWindow = window.open('', '', 'height=1123,width=794'); // A4 dimensions in pixels (approx)
            if(!printWindow) return;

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
                    .no-print { display: none !important; }
                    .print-table th, .print-table td {
                      font-size: 10px;
                    }
                    .a4-container {
                      box-shadow: none !important;
                      border: none !important;
                      transform: scale(1) !important;
                    }
                </style>
            `;
            
            const contentToPrint = document.createElement('div');
            contentToPrint.innerHTML = printContent.outerHTML;
            
            contentToPrint.querySelectorAll('.no-print').forEach(el => el.remove());
            
            printWindow.document.write(\`<html><head><title>Invoice</title><link rel="stylesheet" href="https://unpkg.com/tailwindcss@^2/dist/tailwind.min.css">\${styles}</head><body>\${contentToPrint.innerHTML}</body></html>\`);
            printWindow.document.close();

            setTimeout(() => {
                printWindow.print();
                printWindow.close();
            }, 500);
        }
    };
    
    if (!order) return null;

    const subtotal = order.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
    const totalDiscount = order.items.reduce((sum, item) => sum + (item.discount || 0), 0);
    const totalAfterDiscount = subtotal - totalDiscount;
    const isCodApplicable = order.orderSource !== 'Store' && order.orderSource !== 'Other';
    const codCharge = isCodApplicable ? totalAfterDiscount * 0.01 : 0;
    const total = totalAfterDiscount + order.deliveryCost + codCharge;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl font-body p-0 border-0 w-screen sm:w-auto h-screen sm:h-auto flex flex-col items-center justify-start sm:justify-center bg-gray-200 overflow-y-auto">
                <div ref={invoiceRef} className="a4-container bg-white text-gray-800 p-8 shadow-2xl my-4 sm:my-8 w-[210mm] min-h-[297mm] origin-top sm:origin-center scale-[0.4] sm:scale-75 md:scale-90 lg:scale-100">
                    <div className="flex justify-between items-start mb-8">
                        <div>
                           <h1 className="text-4xl font-bold text-gray-900">INVOICE</h1>
                           <div className="mt-2 text-gray-500 text-sm">
                                <div><span className="font-semibold text-gray-700">Invoice #:</span> {order.orderId}</div>
                                <div><span className="font-semibold text-gray-700">Date:</span> {new Date(order.date).toLocaleDateString('en-CA')}</div>
                           </div>
                        </div>
                        <div className="text-right">
                            <h2 className="text-2xl font-bold text-primary">ARTRONYX.COM</h2>
                            <div className="text-xs text-gray-600 mt-1 space-y-0.5">
                                <p>Level 2 (By Lift), Concord Town Center, Khulshi, Chittagong</p>
                                <p>info.artronyx@gmail.com</p>
                                <p>+880 1615923340</p>
                            </div>
                        </div>
                    </div>

                    <Separator className="my-8" />
                    
                    <div className="grid grid-cols-2 gap-8 mb-8">
                        <div>
                            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-2">BILL TO</h3>
                            <div className="space-y-1 text-sm text-gray-800">
                                <p className="font-bold text-base">{order.customerName}</p>
                                <p>{order.customerAddress}</p>
                                <p>{order.customerContact}</p>
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto print-table">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-gray-50 hover:bg-gray-50">
                                    <TableHead className="w-[45%] font-semibold text-gray-600 uppercase tracking-wider text-xs">Item</TableHead>
                                    <TableHead className="text-right w-[15%] font-semibold text-gray-600 uppercase tracking-wider text-xs">Rate</TableHead>
                                    <TableHead className="text-right w-[10%] font-semibold text-gray-600 uppercase tracking-wider text-xs">Qty</TableHead>
                                    <TableHead className="text-right w-[15%] font-semibold text-gray-600 uppercase tracking-wider text-xs">Discount</TableHead>
                                    <TableHead className="text-right w-[15%] font-semibold text-gray-600 uppercase tracking-wider text-xs">Subtotal</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {order.items.map((item) => (
                                    <TableRow key={item.id} className="border-b-gray-200 text-sm">
                                        <TableCell className="font-medium">{item.name}</TableCell>
                                        <TableCell className="text-right">৳{item.price.toLocaleString()}</TableCell>
                                        <TableCell className="text-right">{item.quantity}</TableCell>
                                        <TableCell className="text-right">৳{(item.discount || 0).toLocaleString()}</TableCell>
                                        <TableCell className="text-right font-medium">৳{((item.quantity * item.price) - (item.discount || 0)).toLocaleString()}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    
                    <div className="flex justify-end mt-8">
                        <div className="w-full max-w-xs space-y-2 text-sm">
                            <div className="flex justify-between items-center">
                                <span className="text-gray-500">Subtotal</span>
                                <span className="font-medium text-gray-800">৳ {subtotal.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-gray-500">Total Discount</span>
                                <span className="font-medium text-gray-800">- ৳ {totalDiscount.toLocaleString()}</span>
                            </div>
                            <Separator />
                             <div className="flex justify-between items-center font-medium">
                                <span className="text-gray-500">Total After Discount</span>
                                <span className="text-gray-800">৳ {totalAfterDiscount.toLocaleString()}</span>
                            </div>
                             <div className="flex justify-between items-center">
                                <span className="text-gray-500">Delivery & COD Charge</span>
                                <span className="font-medium text-gray-800">৳ {order.deliveryCost.toLocaleString()}</span>
                            </div>
                            <Separator className="bg-gray-800 my-2" />
                            <div className="flex justify-between font-bold text-lg text-gray-900 pt-1">
                                <span>Grand Total</span>
                                <span>৳ {total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                            </div>
                        </div>
                    </div>

                    <div className="absolute bottom-8 left-8 right-8 mt-12 pt-6 border-t text-center text-xs text-gray-500">
                        <h4 className="font-semibold text-sm text-gray-700 mb-2">Thank you for your business!</h4>
                        <p>Please film the unboxing to keep evidence. If the parcel has been damaged you can get replacement easily. Also share the unboxing video on our community group. Thanks for being with us! ❤️</p>
                    </div>
                </div>
                <DialogFooter className="no-print sm:justify-end px-8 py-4 bg-gray-200 w-full sticky bottom-0">
                     <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                    <Button onClick={handlePrint} className="w-full sm:w-auto">
                        <Printer className="mr-2 h-4 w-4" />
                        Print Invoice
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
