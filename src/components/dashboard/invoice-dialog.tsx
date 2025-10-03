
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
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { ScrollArea } from '../ui/scroll-area';

type InvoiceDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    order: Order | null;
};

export default function InvoiceDialog({ isOpen, onOpenChange, order: initialOrder }: InvoiceDialogProps) {
    const invoiceRef = useRef<HTMLDivElement>(null);
    const posInvoiceRef = useRef<HTMLDivElement>(null);
    const [order, setOrder] = useState<Order | null>(null);
    const [printFormat, setPrintFormat] = useState<'a4' | 'pos'>('a4');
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
        const printContent = printFormat === 'a4' ? invoiceRef.current : posInvoiceRef.current;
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
                    @page { 
                        size: ${printFormat === 'a4' ? 'A4' : '80mm auto'};
                        margin: 0; 
                    }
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

    const PosReceipt = () => (
         <div ref={posInvoiceRef} className="fixed -left-[9999px] top-0 text-black bg-white w-[80mm] p-2 font-mono text-xs">
            <div className="text-center mb-2">
                 <div className="font-gebola text-3xl">
                    <span className="text-black">artronyx</span><span className="text-red-600 font-bold">.</span>
                </div>
                <div className="text-[9px] leading-tight mt-1">
                    <p>+880 1615-92 33 40</p>
                    <p>346/A, 2nd Floor, Khulshi Town Center, Zakir Hossen Road, Chittagong.</p>
                </div>
            </div>
            <hr className="border-dashed border-black my-2"/>
            <div className="text-left text-[10px]">
                <p>Invoice #: {order.invoiceId}</p>
                <p>Date: {new Date(order.date).toLocaleString('en-GB')}</p>
                <p>Customer: {order.customerName}</p>
                <p>Contact: {order.customerContact}</p>
                {order.trackingId && <p>Courier ID: {order.trackingId}</p>}
                {order.notes && <p>CN#: {order.notes}</p>}
            </div>
            <hr className="border-dashed border-black my-2"/>
            <table className="w-full text-[10px]">
                <thead>
                    <tr>
                        <th className="text-left pr-1">Item</th>
                        <th className="text-right pl-1 border-l border-black">Qty</th>
                        <th className="text-right pl-1 border-l border-black">Rate</th>
                        <th className="text-right pl-1 border-l border-black">Total</th>
                    </tr>
                </thead>
                <tbody>
                    {order.items.map(item => (
                        <tr key={item.id}>
                            <td className="text-left pr-1" style={{ wordBreak: 'break-all', overflowWrap: 'break-word', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{item.name}</td>
                            <td className="text-right align-top pl-1 border-l border-black">{item.quantity}</td>
                            <td className="text-right align-top pl-1 border-l border-black">{item.price.toLocaleString()}</td>
                            <td className="text-right align-top pl-1 border-l border-black">{((item.quantity * item.price) - (item.discount || 0)).toLocaleString()}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <hr className="border-dashed border-black my-2"/>
            <div className="space-y-1 text-right text-[10px]">
                <p>Subtotal: <span>৳{subtotal.toLocaleString()}</span></p>
                {totalDiscount > 0 && <p>Discount: <span>- ৳{totalDiscount.toLocaleString()}</span></p>}
                {deliveryCost > 0 && <p>Delivery: <span>৳{deliveryCost.toLocaleString()}</span></p>}
                {codCharge > 0 && <p>COD Charge: <span>৳{codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></p>}
                {(order.advancePayment || 0) > 0 && <p>Advance Paid: <span>- ৳{(order.advancePayment || 0).toLocaleString()}</span></p>}
                <p className="font-bold text-sm">Grand Total: <span className="font-bold">৳{total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></p>
            </div>
            <hr className="border-dashed border-black my-2"/>
            <p className="text-center text-[10px] mt-2">Thank you for being with artronyx. 🖤</p>
            <p className="text-center text-[10px] mt-1 font-sans">www.artronyx.com</p>
        </div>
    );

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl font-body p-0 border-0 flex flex-col h-full sm:h-auto">
                <DialogHeader className="sr-only">
                  <DialogTitle>Invoice for Order {order.invoiceId}</DialogTitle>
                  <DialogDescription>View, print, or download the invoice for order {order.invoiceId}.</DialogDescription>
                </DialogHeader>

                <div className="flex-1 overflow-auto bg-gray-200 py-4 flex items-start justify-center">
                    <div className="a4-wrapper">
                         <div ref={invoiceRef} className={cn("a4-container bg-white text-gray-800 shadow-2xl w-[210mm] min-h-[297mm] font-sans flex flex-col", { 'hidden': printFormat === 'pos' })}>
                            <div className="p-4">
                                {/* HEADER */}
                                <div className="flex justify-between items-start">
                                    <div className="font-gebola text-xl">
                                    <span className="text-black">artronyx</span><span className="text-red-600 font-bold">.</span>
                                    </div>
                                    <div className="text-right">
                                    <h1 className="text-base font-bold text-gray-900">Invoice</h1>
                                    <div className="mt-0.5 text-gray-500 space-y-0.5" style={{ fontSize: '8px' }}>
                                            <div><span className="font-semibold text-gray-700">Invoice ID:</span> {order.invoiceId}</div>
                                            {order.trackingId && <div><span className="font-semibold text-gray-700">Courier ID:</span> {order.trackingId}</div>}
                                    </div>
                                    </div>
                                </div>
                                
                                <div className="flex flex-col text-gray-600" style={{ fontSize: '8px' }}>
                                    <div className="flex items-center gap-1"><Phone size={8} /><span>+880 1615-92 33 40</span></div>
                                    <div className="flex items-center gap-1"><Mail size={8} /><span>info.artronyx@gmail.com</span></div>
                                    <div className="flex items-center gap-1"><MapPin size={8} /><span>346/A, 2nd Floor, Khulshi Town Center, Zakir Hossen Road, Chittagong.</span></div>
                                </div>

                                <Separator className="my-2" />
                                
                                <div className="flex justify-between items-center" style={{ fontSize: '7.5px' }}>
                                    <div className="text-left">
                                        <p className="font-bold text-gray-800">{order.customerName}</p>
                                    </div>
                                    <div className="text-center">
                                        <p className="font-bold text-gray-800">{new Date(order.date).toLocaleDateString('en-CA')}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-bold text-gray-800">{order.customerContact}</p>
                                    </div>
                                </div>
                                
                                {order.notes && (
                                    <div className="mt-1">
                                        <h3 className="font-semibold text-gray-500 uppercase tracking-wider" style={{ fontSize: '8px' }}>Notes</h3>
                                        <p className="text-gray-800" style={{ fontSize: '9px' }}>{order.notes}</p>
                                    </div>
                                )}

                                {/* TABLE */}
                                <div className="overflow-x-auto print-table mt-2">
                                    <table className="w-full">
                                        <thead>
                                            <tr style={{'--tw-bg-opacity': '1', backgroundColor: 'rgb(254 226 226 / var(--tw-bg-opacity))' }}>
                                                <th className="p-1 text-left font-semibold text-black uppercase tracking-wider" style={{ fontSize: '8px' }}>Product Name</th>
                                                <th className="p-1 text-right font-semibold text-black uppercase tracking-wider" style={{ fontSize: '8px' }}>Unit Price</th>
                                                <th className="p-1 text-right font-semibold text-black uppercase tracking-wider" style={{ fontSize: '8px' }}>Qty</th>
                                                <th className="p-1 text-right font-semibold text-black uppercase tracking-wider" style={{ fontSize: '8px' }}>Discount</th>
                                                <th className="p-1 text-right font-semibold text-black uppercase tracking-wider" style={{ fontSize: '8px' }}>Total</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {order.items.map((item, index) => (
                                                <tr key={item.id} className="border-b" style={index % 2 !== 0 ? {'--tw-bg-opacity': '1', backgroundColor: 'rgb(249 250 251 / var(--tw-bg-opacity))'} : {}}>
                                                    <td className="p-1 align-top w-[50%]" style={{ fontSize: '6.5px' }}>{item.name}</td>
                                                    <td className="p-1 text-right align-top" style={{ fontSize: '6.5px' }}>৳{item.price.toLocaleString()}</td>
                                                    <td className="p-1 text-right align-top" style={{ fontSize: '6.5px' }}>{item.quantity}</td>
                                                    <td className="p-1 text-right align-top" style={{ fontSize: '6.5px' }}>৳{(item.discount || 0).toLocaleString()}</td>
                                                    <td className="p-1 text-right align-top font-medium" style={{ fontSize: '6.5px' }}>৳{((item.quantity * item.price) - (item.discount || 0)).toLocaleString()}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                
                                <div>
                                    {/* SIGNATURES */}
                                     <div className="pt-2">
                                        <div className="border-t border-gray-400 w-28 pt-1" style={{ fontSize: '7px' }}>Customer Signature</div>
                                    </div>
                                    <div className="flex justify-between items-end">
                                         <div className="pt-4">
                                            <div className="border-t border-gray-400 w-28 pt-1" style={{ fontSize: '7px' }}>Issuer Signature</div>
                                        </div>
                                        <div className="w-full max-w-[180px] space-y-0.5" style={{ fontSize: '8px' }}>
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
                                                <span className="text-gray-800" style={{ fontSize: '9px' }}>৳ {totalAfterDiscount.toLocaleString()}</span>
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
                                            <Separator className="bg-gray-800 my-0.5" />
                                            <div className="flex justify-between font-bold text-gray-900 pt-0.5" style={{ fontSize: '9px' }}>
                                                <span>Grand Total</span>
                                                <span>৳ {total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="mt-auto p-4 pt-2">
                                {/* FINAL NOTES */}
                                <div className="pb-0 pt-2">
                                    <div className="text-center text-gray-500 leading-tight" style={{ fontSize: '8px' }}>
                                        <p>Thank you sincerely for choosing ARTRONYX.</p>
                                        <p>We’d be honored if you capture your unboxing experience and kindly share it in our Facebook community group. Your support means a lot to us.</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                     <div className={cn("a4-container bg-white text-gray-800 shadow-2xl w-[80mm] min-h-[120mm]", { 'hidden': printFormat === 'a4' })}>
                        <div className="p-2 font-mono text-xs">
                            <div className="text-center mb-2">
                                 <div className="font-gebola text-3xl">
                                    <span className="text-black">artronyx</span><span className="text-red-600 font-bold">.</span>
                                </div>
                                <div className="text-[9px] leading-tight mt-1">
                                    <p>+880 1615-92 33 40</p>
                                    <p>346/A, 2nd Floor, Khulshi Town Center, Zakir Hossen Road, Chittagong.</p>
                                </div>
                            </div>
                            <hr className="border-dashed border-black my-2"/>
                            <div className="text-left text-[10px]">
                                <p>Invoice #: {order.invoiceId}</p>
                                <p>Date: {new Date(order.date).toLocaleString('en-GB')}</p>
                                <p>Customer: {order.customerName}</p>
                                <p>Contact: {order.customerContact}</p>
                                {order.notes && <p>CN#: {order.notes}</p>}
                            </div>
                            <hr className="border-dashed border-black my-2"/>
                            <table className="w-full text-[10px]">
                                <thead>
                                    <tr>
                                        <th className="text-left pr-1">Item</th>
                                        <th className="text-right pl-1 border-l border-black">Qty</th>
                                        <th className="text-right pl-1 border-l border-black">Rate</th>
                                        <th className="text-right pl-1 border-l border-black">Total</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {order.items.map(item => (
                                        <tr key={item.id}>
                                            <td className="text-left pr-1" style={{ wordBreak: 'break-all', overflowWrap: 'break-word', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{item.name}</td>
                                            <td className="text-right align-top pl-1 border-l border-black">{item.quantity}</td>
                                            <td className="text-right align-top pl-1 border-l border-black">{item.price.toLocaleString()}</td>
                                            <td className="text-right align-top pl-1 border-l border-black">{((item.quantity * item.price) - (item.discount || 0)).toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <hr className="border-dashed border-black my-2"/>
                            <div className="space-y-1 text-right text-[10px]">
                                <p>Subtotal: <span>৳{subtotal.toLocaleString()}</span></p>
                                {totalDiscount > 0 && <p>Discount: <span>- ৳{totalDiscount.toLocaleString()}</span></p>}
                                {deliveryCost > 0 && <p>Delivery: <span>৳{deliveryCost.toLocaleString()}</span></p>}
                                {codCharge > 0 && <p>COD Charge: <span>৳{codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></p>}
                                {(order.advancePayment || 0) > 0 && <p>Advance Paid: <span>- ৳{(order.advancePayment || 0).toLocaleString()}</span></p>}
                                <p className="font-bold text-sm">Grand Total: <span className="font-bold">৳{total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></p>
                            </div>
                            <hr className="border-dashed border-black my-2"/>
                            <p className="text-center text-[10px] mt-2">Thank you for being with artronyx. 🖤</p>
                             <p className="text-center text-[10px] mt-1 font-sans">www.artronyx.com</p>
                        </div>
                    </div>
                    <PosReceipt />
                </div>
                
                <DialogFooter className="no-print sm:justify-between px-4 sm:px-8 py-4 bg-gray-200/80 backdrop-blur-sm w-full flex-col sm:flex-row gap-2 z-10">
                     <div className="flex gap-2">
                        <Button variant={printFormat === 'a4' ? 'default' : 'secondary'} onClick={() => setPrintFormat('a4')}>A4 Invoice</Button>
                        <Button variant={printFormat === 'pos' ? 'default' : 'secondary'} onClick={() => setPrintFormat('pos')}>POS Receipt</Button>
                     </div>
                     <div className="flex w-full flex-col sm:flex-row sm:w-auto sm:justify-end gap-2">
                        <Button onClick={handleDownload} variant="secondary" disabled={printFormat === 'pos' || isDownloading} className="hover:bg-primary/20">
                           {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                           {isDownloading ? 'Downloading...' : 'Download A4'}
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
