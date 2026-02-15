
'use client';

import React, { FC, useRef, useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Order, Reseller } from '@/types';
import { Printer, Download, Loader2, Phone, FileText, MapPin, Globe, ChevronDown } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '../ui/scroll-area';
import jsbarcode from 'jsbarcode';
import { QRCodeSVG } from 'qrcode.react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from '@/lib/utils';

type InvoiceDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    order: Order | null;
    resellers?: Reseller[];
};

const Barcode: FC<{ text: string }> = ({ text }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        if (canvasRef.current && text) {
            try {
                jsbarcode(canvasRef.current, text, {
                    format: 'CODE128',
                    displayValue: false,
                    height: 40,
                    width: 1.5,
                    margin: 0
                });
            } catch (e) {
                console.error('Barcode generation failed', e);
            }
        }
    }, [text]);

    return <canvas ref={canvasRef} className="mx-auto" style={{ display: 'block', height: '40px' }}/>;
};

export default function InvoiceDialog({ isOpen, onOpenChange, order: initialOrder, resellers = [] }: InvoiceDialogProps) {
    const invoiceRef = useRef<HTMLDivElement>(null);
    const [order, setOrder] = useState<Order | null>(null);
    const [isDownloading, setIsDownloading] = useState(false);
    const { toast } = useToast();

    useEffect(() => {
        if (initialOrder) {
            setOrder(JSON.parse(JSON.stringify(initialOrder)));
        }
    }, [initialOrder]);
    
    const handlePrint = () => {
        const printContent = invoiceRef.current;
        if (!printContent || !order) return;

        const printWindow = window.open('', '_blank', 'width=800,height=1000');
        if (!printWindow) {
            toast({ variant: "destructive", title: "Error", description: "Pop-up blocked! Please allow pop-ups to print." });
            return;
        }

        // Clone the invoice and apply specific print styles
        const html = `
            <html>
                <head>
                    <title>Invoice - ${order.invoiceId}</title>
                    <link href="https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@400;700&family=Poppins:wght@400;700&display=swap" rel="stylesheet">
                    <style>
                        @font-face {
                            font-family: 'Gegola';
                            src: url('/fonts/Gegola.woff2') format('woff2');
                        }
                        body { margin: 0; padding: 0; font-family: 'Poppins', 'Anek Bangla', sans-serif; }
                        .print-container { width: 210mm; min-height: 297mm; margin: 0 auto; background: white; }
                        @page { size: A4; margin: 0; }
                        * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                    </style>
                    <script src="https://cdn.tailwindcss.com"></script>
                    <script>
                        tailwind.config = {
                            theme: {
                                extend: {
                                    fontFamily: {
                                        sans: ['Poppins', 'Anek Bangla', 'sans-serif'],
                                        gebola: ['Gegola', 'sans-serif'],
                                        headline: ['Anek Bangla', 'sans-serif'],
                                    }
                                }
                            }
                        }
                    </script>
                </head>
                <body>
                    <div class="print-container">
                        ${printContent.innerHTML}
                    </div>
                    <script>
                        window.onload = () => {
                            setTimeout(() => {
                                window.print();
                                window.close();
                            }, 500);
                        };
                    </script>
                </body>
            </html>
        `;

        printWindow.document.write(html);
        printWindow.document.close();
    };

    const downloadPdf = async (pageSize: 'a4' | 'a5') => {
        setIsDownloading(true);
        const invoiceElement = invoiceRef.current;
        if (!invoiceElement || !order) {
            setIsDownloading(false);
            return;
        }

        try {
            const canvas = await html2canvas(invoiceElement, { 
                scale: 2, 
                useCORS: true, 
                backgroundColor: '#ffffff',
                logging: false,
                allowTaint: true
            });
            const pdf = new jsPDF('p', 'mm', pageSize);
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            const ratio = canvasWidth / canvasHeight;
            let imgHeight = pdfWidth / ratio;
            
            pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfWidth, imgHeight);
            pdf.save(`Invoice_artronyx_${order.invoiceId}.pdf`);
            toast({ title: "Success!", description: "Invoice downloaded successfully." });
        } catch (error) {
            console.error(error);
            toast({ variant: "destructive", title: "Error", description: "PDF generation failed. Try the Print option." });
        } finally {
            setIsDownloading(false);
        }
    };

    if (!order) return null;

    const subtotal = order.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
    const deliveryCost = order.deliveryCost || 0;
    const codCharge = order.codCharge || 0;
    const advancePaid = order.advancePayment || 0;
    const discount = order.items.reduce((sum, item) => sum + (item.discount || 0), 0);
    const grandTotal = subtotal + deliveryCost + codCharge - advancePaid - discount;
    const consignmentId = order.trackingId || order.trackingCode;

    // WhatsApp Support Link
    const whatsAppLink = "https://wa.me/8801615923340";

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl w-full p-0 border-0 flex flex-col h-[95vh] sm:h-[90vh]">
                <DialogHeader className="p-6 bg-white border-b">
                  <DialogTitle className="text-xl font-bold tracking-tighter font-sans uppercase">Artronyx Invoice Manifest</DialogTitle>
                  <DialogDescription className="font-sans">2026 Visual Tech Standard - Order #{order.invoiceId}</DialogDescription>
                </DialogHeader>

                <ScrollArea className="flex-1 bg-[#F5F5F5] p-4 sm:p-12">
                     <div className="flex items-start justify-center">
                         <div ref={invoiceRef} className="bg-white shadow-2xl w-[210mm] min-h-[297mm] p-[20mm] font-sans leading-normal relative flex flex-col overflow-hidden" style={{ boxSizing: 'border-box' }}>
                            
                            {/* Header Section (60/40 Grid) */}
                            <header className="grid grid-cols-12 gap-8 mb-12 border-b border-[#E5E5E5] pb-8">
                                <div className="col-span-7 space-y-4 text-left">
                                    <div className="font-gebola text-4xl font-black tracking-tighter flex items-center lowercase">
                                        <span className="text-[#0A0A0A]">artronyx</span>
                                        <span className="text-[#D0021B] ml-1">.</span>
                                    </div>
                                    <div className="text-[10pt] text-[#0A0A0A] space-y-1 font-medium font-sans">
                                        <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-[#D0021B]" /> +880 1615923340</p>
                                        <p className="flex items-center gap-2"><Globe className="h-3.5 w-3.5 text-[#D0021B]" /> www.artronyx.com</p>
                                        <p className="flex items-center gap-2 text-[#888]"><MapPin className="h-3.5 w-3.5" /> Shop 346/A, Khulshi Town Center, Chittagong</p>
                                    </div>
                                </div>
                                <div className="col-span-5 text-right space-y-1 pt-2 font-sans">
                                    <h1 className="text-3xl font-black text-[#0A0A0A] tracking-tighter uppercase mb-2">Invoice</h1>
                                    <p className="text-[9pt] font-bold text-[#0A0A0A] opacity-60 uppercase tracking-widest">ID: {order.invoiceId}</p>
                                    <p className="text-[9pt] font-bold text-[#0A0A0A] opacity-60 uppercase tracking-widest">Date: {new Date(order.date).toLocaleDateString('en-CA')}</p>
                                </div>
                            </header>

                            {/* Logistics Hub */}
                            {consignmentId && (
                                <div className="absolute top-[160px] right-[20mm] border border-[#D0021B] p-4 w-[220px] bg-white z-10 shadow-sm font-sans">
                                    <p className="text-[7pt] font-black text-[#D0021B] uppercase tracking-widest text-center mb-2">Fulfillment & Dispatch</p>
                                    <div className="bg-white p-2 flex items-center justify-center">
                                        <Barcode text={consignmentId} />
                                    </div>
                                    <p className="text-[9pt] font-black text-[#0A0A0A] text-center mt-2 tracking-tighter">ID: {consignmentId}</p>
                                </div>
                            )}

                            {/* Customer Profile */}
                            <section className="mb-12 text-left font-sans">
                                <div className="max-w-[400px]">
                                    <h3 className="text-[8pt] font-black text-[#888] uppercase tracking-[0.2em] mb-3">Bill To</h3>
                                    <div className="text-[11pt] space-y-1">
                                        <p className="font-black text-[#0A0A0A] text-lg uppercase font-headline">{order.customerName}</p>
                                        <p className="text-[#0A0A0A] leading-relaxed font-headline">{order.customerAddress}</p>
                                        <p className="text-[#0A0A0A] font-bold font-sans">{order.customerContact}</p>
                                    </div>
                                </div>
                            </section>

                            {/* Cinematic Product Table */}
                            <section className="flex-1 font-sans">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-[#0A0A0A] text-white">
                                            <th className="p-4 text-[9pt] font-black uppercase tracking-widest w-[55%]">Item Description</th>
                                            <th className="p-4 text-[9pt] font-black uppercase tracking-widest text-right">Unit Price</th>
                                            <th className="p-4 text-[9pt] font-black uppercase tracking-widest text-center">Qty</th>
                                            <th className="p-4 text-[9pt] font-black uppercase tracking-widest text-right">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="text-[#0A0A0A]">
                                        {order.items.map((item, idx) => (
                                            <tr key={idx} className={cn("border-b border-[#E5E5E5]", idx % 2 === 1 ? "bg-[#F9F9F9]" : "bg-white")}>
                                                <td className="p-4">
                                                    <p className="font-bold text-[10pt] font-headline">{item.name}</p>
                                                    {(item as any).serial_number && (
                                                        <p className="font-mono text-[7pt] text-[#D0021B] mt-1 font-bold uppercase tracking-tight">SN: {(item as any).serial_number}</p>
                                                    )}
                                                </td>
                                                <td className="p-4 text-right font-medium text-[10pt]">৳{item.price.toLocaleString()}</td>
                                                <td className="p-4 text-center font-medium text-[10pt]">{item.quantity}</td>
                                                <td className="p-4 text-right font-bold text-[10pt]">৳{(item.price * item.quantity).toLocaleString()}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </section>

                            {/* Financial Summary */}
                            <section className="mt-12 flex justify-end font-sans">
                                <div className="w-[320px] space-y-3">
                                    <div className="flex justify-between text-[10pt] font-bold text-[#888]">
                                        <span>Subtotal</span>
                                        <span className="text-[#0A0A0A]">৳{subtotal.toLocaleString()}</span>
                                    </div>
                                    {deliveryCost > 0 && (
                                        <div className="flex justify-between text-[10pt] font-bold text-[#888]">
                                            <span>Delivery Charge</span>
                                            <span className="text-[#0A0A0A]">৳{deliveryCost.toLocaleString()}</span>
                                        </div>
                                    )}
                                    {discount > 0 && (
                                        <div className="flex justify-between text-[10pt] font-bold text-[#D0021B]">
                                            <span>Discount</span>
                                            <span>- ৳{discount.toLocaleString()}</span>
                                        </div>
                                    )}
                                    {advancePaid > 0 && (
                                        <div className="flex justify-between text-[10pt] font-bold text-[#D0021B]">
                                            <span>Advance Paid</span>
                                            <span>- ৳{advancePaid.toLocaleString()}</span>
                                        </div>
                                    )}
                                    <div className="pt-4 border-t-2 border-[#0A0A0A] flex justify-between items-baseline">
                                        <span className="text-[10pt] font-black uppercase tracking-widest text-[#0A0A0A]">Grand Total</span>
                                        <span className="text-[28pt] font-black text-[#D0021B] tracking-tighter leading-none">৳{grandTotal.toLocaleString()}</span>
                                    </div>
                                </div>
                            </section>

                            {/* Visual Anchor Footer with Support QR */}
                            <footer className="mt-auto pt-12 flex items-center justify-between font-sans">
                                <div className="text-center">
                                    <div className="w-[100px] h-[100px] mx-auto mb-2 bg-white p-1 border border-[#EEE]">
                                        <QRCodeSVG value={whatsAppLink} size={92} fgColor="#0A0A0A" />
                                    </div>
                                    <p className="text-[6pt] font-black uppercase tracking-widest text-[#D0021B]">Direct Support Access</p>
                                </div>
                                <div className="bg-[#0A0A0A] text-white p-4 text-center flex-1 ml-8">
                                    <p className="text-[8pt] font-bold uppercase tracking-[0.3em] opacity-90 font-headline">Visualizing the Future with ARTRONYX — Precision Engineered</p>
                                </div>
                            </footer>
                         </div>
                    </div>
                </ScrollArea>
                
                 <DialogFooter className="p-6 bg-white border-t flex gap-2 font-sans">
                     <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                     <Button variant="outline" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Print Invoice
                     </Button>
                     <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="default" disabled={isDownloading}>
                                {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                                Export PDF <ChevronDown className="ml-2 h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="font-sans">
                            <DropdownMenuItem onClick={() => downloadPdf('a4')}>A4 Technical Print</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => downloadPdf('a5')}>A5 Manifest</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
