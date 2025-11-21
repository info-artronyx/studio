
'use client';

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { PreOrder } from '@/types';
import { useRef } from 'react';
import { Printer, Download } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '../ui/scroll-area';

type PreOrderInvoiceDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    preOrder: PreOrder | null;
};

export default function PreOrderInvoiceDialog({ isOpen, onOpenChange, preOrder }: PreOrderInvoiceDialogProps) {
    const invoiceRef = useRef<HTMLDivElement>(null);
    const { toast } = useToast();

    const handleDownload = async () => {
        const invoiceElement = invoiceRef.current;
        if (!invoiceElement || !preOrder) return;

        try {
            const canvas = await html2canvas(invoiceElement, {
                scale: 3,
                useCORS: true,
                backgroundColor: '#ffffff'
            });
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            const ratio = canvasWidth / canvasHeight;
            const imgHeight = pdfWidth / ratio;
            
            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, imgHeight);
            pdf.save(`PreOrder_Invoice_${preOrder.submissionId}.pdf`);

        } catch (error) {
            console.error("PDF Download Error:", error);
            toast({
                variant: "destructive",
                title: "Download Failed",
                description: "There was an error generating the PDF.",
            });
        }
    };


    const handlePrint = () => {
        const printContent = invoiceRef.current;
        if (printContent) {
            const printWindow = window.open('', '', 'height=1123,width=794'); 
            if(!printWindow) {
                toast({ variant: 'destructive', title: 'Print Error', description: 'Could not open print dialog. Please disable your pop-up blocker.' });
                return;
            };

            const styles = `
                @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap');
                @font-face {
                    font-family: 'Gegola';
                    src: url('/fonts/Gegola.woff2') format('woff2');
                    font-weight: normal;
                    font-style: normal;
                }
                body { 
                    font-family: 'Poppins', sans-serif;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                .font-gebola { font-family: 'Gegola', sans-serif; }
            `;
            
            printWindow.document.write(`<html><head><title>Invoice</title><style>${styles}</style></head><body>${printContent.innerHTML}</body></html>`);
            printWindow.document.close();

            setTimeout(() => {
                printWindow.print();
                printWindow.close();
            }, 500);
        }
    };
    
    if (!preOrder) return null;

    const total = preOrder.price * preOrder.qty;
    const advance = preOrder.advancePayment || 0;
    const due = total - advance;
    
    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl p-0">
                <DialogHeader className="sr-only">
                    <DialogTitle>Pre-Order Invoice for {preOrder.submissionId}</DialogTitle>
                    <DialogDescription>A printable invoice for the pre-order.</DialogDescription>
                </DialogHeader>
                <ScrollArea className="max-h-[90vh]">
                     <div ref={invoiceRef} className="bg-white text-gray-800 p-8">
                        <header className="flex justify-between items-start pb-4 border-b-2">
                             <div className="font-gebola text-4xl">
                               <span className="text-black">artronyx</span><span className="text-red-600 font-bold">.</span>
                            </div>
                            <div className="text-right">
                                <h1 className="text-2xl font-bold text-gray-800">PRE-ORDER INVOICE</h1>
                                <p className="text-sm text-gray-500">Invoice ID: {preOrder.submissionId}</p>
                                <p className="text-sm text-gray-500">Date: {new Date(preOrder.receivedAt).toLocaleDateString('en-CA')}</p>
                            </div>
                        </header>
                        
                        <div className="my-8">
                            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-2">Bill To</h3>
                            <p className="font-bold">{preOrder.customer.name}</p>
                            <p className="text-sm text-gray-600">{preOrder.customer.phone}</p>
                            <p className="text-sm text-gray-600">{preOrder.customer.address}</p>
                        </div>

                        <table className="w-full text-left">
                            <thead className="bg-gray-100">
                                <tr>
                                    <th className="p-3 font-semibold text-sm">Product Name</th>
                                    <th className="p-3 font-semibold text-sm text-center">Quantity</th>
                                    <th className="p-3 font-semibold text-sm text-right">Unit Price</th>
                                    <th className="p-3 font-semibold text-sm text-right">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr className="border-b">
                                    <td className="p-3">{preOrder.productName}</td>
                                    <td className="p-3 text-center">{preOrder.qty}</td>
                                    <td className="p-3 text-right">BDT {preOrder.price.toLocaleString()}</td>
                                    <td className="p-3 text-right">BDT {total.toLocaleString()}</td>
                                </tr>
                            </tbody>
                        </table>

                        <div className="flex justify-end mt-8">
                            <div className="w-full max-w-xs space-y-2 text-sm">
                                <div className="flex justify-between">
                                    <span className="font-semibold text-gray-600">Subtotal:</span>
                                    <span>BDT {total.toLocaleString()}</span>
                                </div>
                                <div className="flex justify-between text-green-600">
                                    <span className="font-semibold">Advance Paid:</span>
                                    <span>- BDT {advance.toLocaleString()}</span>
                                </div>
                                <div className="flex justify-between text-lg font-bold border-t pt-2">
                                    <span>Due Amount:</span>
                                    <span>BDT {due.toLocaleString()}</span>
                                </div>
                            </div>
                        </div>

                        <div className="mt-8 text-center p-4 bg-yellow-100/70 border border-yellow-300 rounded-lg">
                            <p className="font-semibold text-yellow-800">This is a Pre-Order. Approximate delivery time is 10-15 working days.</p>
                        </div>
                    </div>
                </ScrollArea>
                <DialogFooter className="p-6 bg-muted border-t">
                     <Button variant="secondary" onClick={handleDownload}>
                        <Download className="mr-2 h-4 w-4" /> Download PDF
                     </Button>
                     <Button onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Print
                    </Button>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
