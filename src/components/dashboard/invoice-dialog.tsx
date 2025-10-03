
'use client';

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order } from '@/types';
import { useRef, useState, useEffect } from 'react';
import { Printer, Download, Share2, Phone, Mail, MapPin, Loader2 } from 'lucide-react';
import { Separator } from '../ui/separator';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type InvoiceDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    order: Order | null;
};

export default function InvoiceDialog({ isOpen, onOpenChange, order: initialOrder }: InvoiceDialogProps) {
    const invoiceRef = useRef<HTMLDivElement>(null);
    const [order, setOrder] = useState<Order | null>(null);
    const [isDownloading, setIsDownloading] = useState(false);
    const { toast } = useToast();

    useEffect(() => {
        if (initialOrder) {
            const newOrder = JSON.parse(JSON.stringify(initialOrder));
            setOrder(newOrder);
        }
    }, [initialOrder]);
    
    const generatePdf = async (): Promise<jsPDF | null> => {
        const invoiceElement = invoiceRef.current;
        if (!invoiceElement) return null;

        const canvas = await html2canvas(invoiceElement, {
            scale: 2, 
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
        const imgWidth = pdfWidth;
        const imgHeight = imgWidth / ratio;
        
        let heightLeft = imgHeight;
        let position = 0;
        
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight;

        while (heightLeft >= 0) {
            position = heightLeft - imgHeight;
            pdf.addPage();
            pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
            heightLeft -= pdfHeight;
        }
        
        return pdf;
    };
    
    const handleDownload = async () => {
        setIsDownloading(true);
        try {
            const pdf = await generatePdf();
            if (pdf && order) {
                pdf.save(`Invoice_ARTRONYX_${order.invoiceId}.pdf`);
            }
        } catch (error) {
            console.error("PDF Download Error:", error);
            toast({
                variant: "destructive",
                title: "Download Failed",
                description: "There was an error generating the PDF.",
            });
        } finally {
            setIsDownloading(false);
        }
    };
    
    const handleShare = async () => {
        const pdf = await generatePdf();
        if (pdf && order) {
            const pdfBlob = pdf.output('blob');
            const file = new File([pdfBlob], `invoice-${order.invoiceId}.pdf`, { type: 'application/pdf' });
            
            if (navigator.share) {
                try {
                    await navigator.share({
                        title: `Invoice ${order.invoiceId}`,
                        text: `Here is the invoice for order ${order.invoiceId}`,
                        files: [file],
                    });
                } catch (error) {
                    console.error('Share failed:', error);
                    toast({ variant: "destructive", title: "Error", description: "Could not share the invoice." });
                }
            } else {
                toast({ variant: "destructive", title: "Unsupported", description: "Web Share API is not supported in this browser." });
            }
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
                <style>
                    @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap');
                    @font-face {
                      font-family: 'Gegola';
                      src: url('/fonts/Gegola.woff2') format('woff2');
                      font-weight: normal;
                      font-style: normal;
                    }
                    @page { size: A4; margin: 0; }
                    body { 
                        font-family: 'Poppins', sans-serif;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        background-color: white;
                        color: black;
                        margin: 0;
                    }
                    .font-gebola {
                        font-family: 'Gegola', sans-serif;
                    }
                    .no-print { display: none !important; }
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
            
            printWindow.document.write(`<html><head><title>Invoice</title>${styles}</head><body>${contentToPrint.innerHTML}</body></html>`);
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
    const deliveryCost = order.deductDeliveryCost ? 0 : (order.deliveryCost || 0);
    const codCharge = order.codCharge || 0;
    const total = totalAfterDiscount + deliveryCost + codCharge - (order.advancePayment || 0);

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl font-body p-0 border-0 flex flex-col h-full sm:h-auto">
                <DialogHeader className="sr-only">
                  <DialogTitle>Invoice for Order {order.invoiceId}</DialogTitle>
                  <DialogDescription>View, print, or download the invoice for order {order.invoiceId}.</DialogDescription>
                </DialogHeader>

                <div className="flex-1 overflow-auto bg-gray-200 py-4 flex items-start justify-center">
                    <div className="a4-wrapper" style={{ transform: 'scale(0.8)', transformOrigin: 'top center' }}>
                         <div ref={invoiceRef} className="a4-container bg-white text-gray-800 shadow-2xl w-[210mm] min-h-[297mm] font-sans flex flex-col p-6">
                             <div className="flex-grow">
                                {/* HEADER */}
                                <header className="flex justify-between items-start pb-4 border-b-2 border-gray-100">
                                    <div>
                                       <h1 className="text-xl font-bold text-gray-800">INVOICE</h1>
                                       <div className="mt-1 text-xs space-y-0.5">
                                            <div className="text-[9px]"><span className="font-semibold text-gray-700">Invoice ID:</span> {order.invoiceId}</div>
                                            <div className="text-[9px]"><span className="font-semibold text-gray-700">Date:</span> {new Date(order.date).toLocaleDateString('en-CA')}</div>
                                       </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="font-gebola text-3xl">
                                           <span className="text-black">artronyx</span><span className="text-red-600 font-bold">.</span>
                                        </div>
                                        <div className="text-[8px] text-gray-600 mt-1 space-y-0.5">
                                            <div className="flex items-center justify-end gap-1"><Phone size={9} /><span>+880 1615-92 33 40</span></div>
                                            <div className="flex items-center justify-end gap-1"><Mail size={9} /><span>info.artronyx@gmail.com</span></div>
                                            <div className="flex items-center justify-end gap-1"><MapPin size={9} /><span>Zakir Hossen Road, Chittagong.</span></div>
                                        </div>
                                    </div>
                                </header>
                                
                                <section className="my-6">
                                    <div className="grid grid-cols-2 gap-8">
                                        <div>
                                            <h3 className="text-[9px] font-semibold text-gray-500 uppercase tracking-wider mb-1">BILL TO</h3>
                                            <p className="font-bold text-sm">{order.customerName}</p>
                                        </div>
                                        {order.notes && (
                                            <div className="text-right">
                                                <h3 className="text-[9px] font-semibold text-gray-500 uppercase tracking-wider mb-1">Notes</h3>
                                                <p className="text-[9px] text-gray-700">{order.notes}</p>
                                            </div>
                                        )}
                                    </div>
                                </section>

                                {/* TABLE */}
                                <section className="overflow-x-auto">
                                    <table className="w-full">
                                        <thead className="bg-gray-50">
                                            <tr>
                                                <th className="p-2 text-left font-semibold text-gray-600 uppercase tracking-wider text-[8px]">Product Name</th>
                                                <th className="p-2 text-right font-semibold text-gray-600 uppercase tracking-wider text-[8px]">Rate</th>
                                                <th className="p-2 text-right font-semibold text-gray-600 uppercase tracking-wider text-[8px]">Qty</th>
                                                <th className="p-2 text-right font-semibold text-gray-600 uppercase tracking-wider text-[8px]">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {order.items.map((item) => (
                                                <tr key={item.id} className="border-b border-gray-100">
                                                    <td className="p-2 align-top text-[9px] max-w-[50%] truncate">{item.name}</td>
                                                    <td className="p-2 text-right align-top text-[9px]">৳{item.price.toLocaleString()}</td>
                                                    <td className="p-2 text-right align-top text-[9px]">{item.quantity}</td>
                                                    <td className="p-2 text-right align-top font-medium text-[9px]">৳{((item.quantity * item.price) - (item.discount || 0)).toLocaleString()}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </section>
                                
                                <div className="mt-6 flex justify-end">
                                      <div className="w-full max-w-[200px] space-y-1 text-[9px]">
                                            <div className="flex justify-between items-center">
                                                <span className="text-gray-500">Subtotal</span>
                                                <span className="font-medium text-gray-800">৳ {subtotal.toLocaleString()}</span>
                                            </div>
                                            {totalDiscount > 0 && <div className="flex justify-between items-center">
                                                <span className="text-gray-500">Total Discount</span>
                                                <span className="font-medium text-gray-800">- ৳ {totalDiscount.toLocaleString()}</span>
                                            </div>}
                                            <Separator />
                                            <div className="flex justify-between items-center font-medium">
                                                <span className="text-gray-500">Total After Discount</span>
                                                <span className="text-gray-800 text-[10px]">৳ {totalAfterDiscount.toLocaleString()}</span>
                                            </div>
                                            {deliveryCost > 0 && (
                                                <div className="flex justify-between items-center">
                                                    <span className="text-gray-500">Delivery Charge</span>
                                                    <span className="font-medium text-gray-800">৳ {deliveryCost.toLocaleString()}</span>
                                                </div>
                                            )}
                                            {codCharge > 0 && (
                                                <div className="flex justify-between items-center">
                                                    <span className="text-gray-500">COD Charge (1%)</span>
                                                    <span className="font-medium text-gray-800">৳ {codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                                                </div>
                                            )}
                                            {(order.advancePayment || 0) > 0 && (
                                                <div className="flex justify-between items-center text-red-600">
                                                    <span className="font-medium">Advance Paid</span>
                                                    <span className="font-medium">- ৳ {(order.advancePayment || 0).toLocaleString()}</span>
                                                </div>
                                            )}
                                            <Separator className="bg-gray-800 my-1" />
                                            <div className="flex justify-between font-bold text-gray-900 pt-1 text-base">
                                                <span>Grand Total</span>
                                                <span>৳ {total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                                            </div>
                                        </div>
                                </div>
                            </div>
                            
                            <footer className="mt-auto p-8 text-center border-t border-gray-100">
                                <div className="text-xs text-gray-500 leading-tight">
                                    <p>Thank you sincerely for choosing ARTRONYX.</p>
                                </div>
                            </footer>
                        </div>
                    </div>
                </div>
                
                <DialogFooter className="no-print sm:justify-end px-4 sm:px-8 py-4 bg-gray-200/80 backdrop-blur-sm w-full flex-col sm:flex-row gap-2 z-10">
                     <div className="flex w-full flex-col sm:flex-row sm:w-auto sm:justify-end gap-2">
                        <Button onClick={handleDownload} variant="secondary" disabled={isDownloading} className="hover:bg-primary/20">
                           {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                           {isDownloading ? 'Downloading...' : 'Download'}
                        </Button>
                        <Button onClick={handlePrint} className="w-full sm:w-auto">
                            <Printer className="mr-2 h-4 w-4" />
                            Print
                        </Button>
                     </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

