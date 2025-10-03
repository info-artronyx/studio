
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
                         <div ref={invoiceRef} className="a4-container bg-white text-gray-800 shadow-2xl w-[210mm] min-h-[297mm] font-sans p-10 leading-normal tracking-wide">
                             <header className="grid grid-cols-2 items-start pb-4 border-b">
                                 <div className="font-gebola text-5xl">
                                    <span className="text-black">artronyx</span><span className="text-red-600 font-bold">.</span>
                                 </div>
                                 <div className="text-right text-xs space-y-2">
                                     <div className="text-lg font-semibold">INVOICE</div>
                                     <div><span className="font-medium">Date:</span> {new Date(order.date).toLocaleDateString('en-CA')}</div>
                                     <div><span className="font-medium">Invoice No:</span> {order.invoiceId}</div>
                                 </div>
                             </header>
                             
                             <section className="my-8 grid grid-cols-2 items-start text-xs">
                                 <div>
                                     <div className="uppercase text-gray-500 font-semibold mb-2">BILL TO</div>
                                     <div className="font-bold text-sm">{order.customerName}</div>
                                     {order.customerAddress && <p className="text-gray-600 mt-1 max-w-[250px]">{order.customerAddress}</p>}
                                 </div>
                                 <div className="text-right text-[10px] space-y-1">
                                     <div className="font-bold text-sm">ARTRONYX.COM</div>
                                     <p>346/A, 2nd Floor, Khulshi Town Center,</p>
                                     <p>Zakir Hossen Road, Chittagong.</p>
                                     <p>info.artronyx@gmail.com | +880 1615923340</p>
                                 </div>
                             </section>

                             <section className="w-full text-xs">
                                 <table className="w-full table-fixed">
                                     <thead>
                                         <tr className="bg-[#f8d7da] text-black text-left">
                                             <th className="p-2 font-semibold" style={{ width: '8%' }}>SL</th>
                                             <th className="p-2 font-semibold" style={{ width: '52%' }}>Product Name</th>
                                             <th className="p-2 font-semibold text-center" style={{ width: '10%' }}>Qty</th>
                                             <th className="p-2 font-semibold text-right" style={{ width: '15%' }}>Rate</th>
                                             <th className="p-2 font-semibold text-right" style={{ width: '15%' }}>Total</th>
                                         </tr>
                                     </thead>
                                     <tbody>
                                         {order.items.map((item, index) => (
                                             <tr key={item.id} className="border-b border-gray-200">
                                                 <td className="p-2 align-top text-center">{index + 1}</td>
                                                 <td className="p-2 align-top whitespace-normal break-words">{item.name}</td>
                                                 <td className="p-2 align-top text-center">{item.quantity}</td>
                                                 <td className="p-2 align-top text-right">৳{item.price.toLocaleString()}</td>
                                                 <td className="p-2 align-top text-right font-medium">৳{((item.quantity * item.price)).toLocaleString()}</td>
                                             </tr>
                                         ))}
                                     </tbody>
                                 </table>
                             </section>
                             
                             <div className="flex-grow"></div>

                             <footer className="mt-8 pt-4 border-t text-xs">
                                 <div className="grid grid-cols-2 items-start">
                                     <div className="text-gray-600 italic">
                                         Thank you for purchasing from ARTRONYX.
                                     </div>
                                     <div className="space-y-1">
                                         <div className="flex justify-between"><span>Subtotal</span><span className="font-medium">৳ {subtotal.toLocaleString()}</span></div>
                                         {totalDiscount > 0 && <div className="flex justify-between"><span>Discount</span><span className="font-medium">- ৳ {totalDiscount.toLocaleString()}</span></div>}
                                         {deliveryCost > 0 && <div className="flex justify-between"><span>Delivery Charge</span><span className="font-medium">৳ {deliveryCost.toLocaleString()}</span></div>}
                                         {codCharge > 0 && <div className="flex justify-between"><span>COD Charge</span><span className="font-medium">৳ {codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>}
                                         {(order.advancePayment || 0) > 0 && <div className="flex justify-between text-red-600"><span>Advance Paid</span><span className="font-medium">- ৳ {(order.advancePayment || 0).toLocaleString()}</span></div>}
                                         <div className="h-px bg-gray-300 my-1"></div>
                                         <div className="flex justify-between font-bold text-sm"><span>Grand Total</span><span>৳ {total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>
                                     </div>
                                 </div>
                             </footer>
                         </div>
                    </div>
                </div>
                
                <DialogFooter className="no-print sm:justify-end px-4 sm:px-8 py-4 bg-gray-200/80 backdrop-blur-sm w-full flex-col sm:flex-row gap-2 z-10">
                     <div className="flex w-full flex-col sm:flex-row sm:w-auto sm:justify-end gap-2">
                        <Button onClick={handleDownload} variant="secondary" disabled={isDownloading} className="hover:bg-primary/20">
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
