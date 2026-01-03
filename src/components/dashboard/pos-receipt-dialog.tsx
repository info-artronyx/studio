'use client';
import { useRef } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Order } from '@/types';
import { Printer, Download } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '../ui/scroll-area';

type POSReceiptDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    order: Order | null;
};

export default function POSReceiptDialog({ isOpen, onOpenChange, order }: POSReceiptDialogProps) {
    const receiptRef = useRef<HTMLDivElement>(null);
    const { toast } = useToast();

    const getPosReceiptHtml = (order: Order) => {
        const total = order.sellPrice + (order.deliveryCost || 0) - (order.advancePayment || 0);
        const qty = order.items.reduce((sum, i) => sum + i.quantity, 0);

        return `
            <div style="width: 54mm; font-size: 8pt; line-height: 1.4; font-family: 'monospace', sans-serif; color: black; background: white; padding: 2mm;">
                <h1 style="font-size: 14pt; margin: 0 0 4px 0; text-align: center;">artronyx.</h1>
                <p><b>Invoice:</b> #${order.invoiceId}</p>
                <p><b>Customer:</b> ${order.customerName}</p>
                <hr style="border: none; border-top: 1px dashed black; margin: 4px 0;" />
                ${order.items.map(item => `
                    <div style="display: grid; grid-template-columns: 3fr 1fr 1fr; gap: 4px;">
                        <span>${item.name}</span>
                        <span style="text-align: center;">x${item.quantity}</span>
                        <span style="text-align: right;">${(item.price * item.quantity).toLocaleString()}</span>
                    </div>
                `).join('')}
                <hr style="border: none; border-top: 1px dashed black; margin: 4px 0;" />
                <div style="display: flex; justify-content: space-between; font-weight: bold;">
                    <span>TOTAL:</span>
                    <span>৳${total.toLocaleString()}</span>
                </div>
            </div>
        `;
    };


    const handlePrint = () => {
        const printContent = receiptRef.current;
        if (!printContent) return;

        const printWindow = window.open('', '', 'height=600,width=300');
        if (!printWindow) {
            toast({ variant: 'destructive', title: 'Print Error', description: 'Could not open print dialog.' });
            return;
        }

        const styles = `
            @page { size: 58mm auto; margin: 2mm; }
            body { 
                font-family: 'monospace', sans-serif;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
            }
        `;
        printWindow.document.write(`<html><head><title>POS Receipt</title><style>${styles}</style></head><body>${printContent.innerHTML}</body></html>`);
        printWindow.document.close();
        setTimeout(() => {
            printWindow.print();
            printWindow.close();
        }, 250);
    };

    const handleDownload = async () => {
        const element = receiptRef.current;
        if (!element || !order) return;

        const canvas = await html2canvas(element, { scale: 3, backgroundColor: '#ffffff' });
        const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: [58, 150] });
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfWidth, pdfHeight);
        pdf.save(`POS-Receipt_${order.invoiceId}.pdf`);
    };

    if (!order) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>POS Receipt for Order #{order.invoiceId}</DialogTitle>
                </DialogHeader>
                <ScrollArea className="max-h-[60vh]">
                    <div ref={receiptRef} className="p-1">
                        <div dangerouslySetInnerHTML={{ __html: getPosReceiptHtml(order) }} />
                    </div>
                </ScrollArea>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                    <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4"/> Print</Button>
                    <Button onClick={handleDownload}><Download className="mr-2 h-4 w-4"/> Download</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
