'use client';

import React, { FC, useRef, useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Order, Reseller } from '@/types';
import { Printer, Download, Loader2, Phone, Globe } from 'lucide-react';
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
import { ChevronDown } from 'lucide-react';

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
                    height: 35,
                    width: 1.2,
                    margin: 0
                });
            } catch (e) {
                console.error('Barcode generation failed', e);
            }
        }
    }, [text]);

    return <canvas ref={canvasRef} className="mx-auto" style={{ display: 'block', height: '35px' }}/>;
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
                        body { margin: 0; padding: 0; font-family: 'Poppins', 'Anek Bangla', sans-serif; letter-spacing: 0.01em; }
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

    const whatsAppLink = "https://wa.me/8801615923340";

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl w-full p-0 border-0 flex flex-col h-[95vh] sm:h-[90vh]">
                <DialogHeader className="p-6 bg-white border-b">
                  <DialogTitle className="text-xl font-bold tracking-tighter font-sans uppercase">Invoice Manifest</DialogTitle>
                  <DialogDescription className="font-sans">Order #{order.invoiceId}</DialogDescription>
                </DialogHeader>

                <ScrollArea className="flex-1 bg-[#F5F5F5] p-4 sm:p-12">
                     <div className="flex items-start justify-center">
                         <div ref={invoiceRef} className="bg-white shadow-2xl w-[210mm] min-h-[297mm] p-[10mm] font-sans leading-relaxed relative flex flex-col overflow-hidden" style={{ boxSizing: 'border-box' }}>
                            
                            {/* Header Section */}
                            <header className="flex justify-between items-start mb-6">
                                <div className="space-y-2">
                                    <div className="font-gebola text-4xl font-black tracking-[0.15em] flex items-center lowercase leading-none">
                                        <span className="text-[#0A0A0A]">artronyx</span>
                                        <span className="text-[#D0021B] ml-1">.</span>
                                    </div>
                                    <div className="text-[9pt] text-[#555] space-y-0.5 font-medium font-sans tracking-normal">
                                        <p className="flex items-center gap-2"><Phone className="h-3 w-3" /> +880 1615923340</p>
                                        <p className="flex items-center gap-2"><Globe className="h-3 w-3" /> www.artronyx.com</p>
                                    </div>
                                </div>
                                <div className="text-right space-y-1 pt-1 font-sans">
                                    <h1 className="text-2xl font-black text-[#0A0A0A] tracking-tighter uppercase leading-none">Invoice</h1>
                                    <p className="text-[8pt] font-bold text-[#888] uppercase tracking-widest">ID: {order.invoiceId}</p>
                                    <p className="text-[8pt] font-bold text-[#888] uppercase tracking-widest">Date: {new Date(order.date).toLocaleDateString('en-CA')}</p>
                                </div>
                            </header>

                            {/* Separator */}
                            <div className="h-[2px] w-full bg-[#D0021B] mb-8" />

                            {/* Logistics & Customer Dual Row */}
                            <section className="mb-10 flex justify-between items-center font-sans">
                                <div className="w-[60%] space-y-1 text-left">
                                    <h3 className="text-[7pt] font-black text-[#BBB] uppercase tracking-[0.2em] mb-1">Ship To</h3>
                                    <div className="space-y-0.5">
                                        <p className="font-black text-[#0A0A0A] text-base uppercase font-headline tracking-normal">{order.customerName}</p>
                                        <p className="text-[#0A0A0A] font-bold text-[10pt] font-sans tracking-normal">{order.customerContact}</p>
                                        <p className="text-[#666] text-[9pt] font-headline tracking-normal truncate max-w-full">
                                            {order.customerAddress}
                                        </p>
                                    </div>
                                </div>
                                {consignmentId && (
                                    <div className="text-right flex flex-col items-end gap-1">
                                        <p className="text-[7pt] font-black text-[#BBB] uppercase tracking-[0.2em]">Consignment</p>
                                        <div className="bg-white p-1 border border-[#EEE] inline-block">
                                            <Barcode text={consignmentId} />
                                        </div>
                                        <p className="text-[8pt] font-black text-[#0A0A0A] tracking-tighter uppercase">SF-ID: {consignmentId}</p>
                                    </div>
                                )}
                            </section>

                            {/* Product Table */}
                            <section className="flex-1 font-sans">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b-2 border-[#0A0A0A] text-[#0A0A0A]">
                                            <th className="py-3 text-[8pt] font-black uppercase tracking-widest w-[60%]">Technical Description</th>
                                            <th className="py-3 text-[8pt] font-black uppercase tracking-widest text-right">Price</th>
                                            <th className="py-3 text-[8pt] font-black uppercase tracking-widest text-center">Qty</th>
                                            <th className="py-3 text-[8pt] font-black uppercase tracking-widest text-right">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="text-[#0A0A0A]">
                                        {order.items.map((item, idx) => (
                                            <tr key={idx} className="border-b border-[#F0F0F0]">
                                                <td className="py-4 pr-4">
                                                    <p className="font-bold text-[10pt] font-headline tracking-normal">{item.name}</p>
                                                </td>
                                                <td className="py-4 text-right font-medium text-[9pt] tracking-normal">৳{item.price.toLocaleString()}</td>
                                                <td className="py-4 text-center font-medium text-[9pt] tracking-normal">{item.quantity}</td>
                                                <td className="py-4 text-right font-bold text-[10pt] tracking-normal">৳{(item.price * item.quantity).toLocaleString()}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </section>

                            {/* Financial Summary */}
                            <section className="mt-10 flex justify-end font-sans">
                                <div className="w-[280px] space-y-2">
                                    <div className="flex justify-between text-[9pt] font-bold text-[#888] tracking-normal">
                                        <span>Subtotal</span>
                                        <span className="text-[#0A0A0A]">৳{subtotal.toLocaleString()}</span>
                                    </div>
                                    {deliveryCost > 0 && (
                                        <div className="flex justify-between text-[9pt] font-bold text-[#888] tracking-normal">
                                            <span>Transit Fee</span>
                                            <span className="text-[#0A0A0A]">৳{deliveryCost.toLocaleString()}</span>
                                        </div>
                                    )}
                                    {discount > 0 && (
                                        <div className="flex justify-between text-[9pt] font-bold text-[#D0021B] tracking-normal">
                                            <span>Adjustment</span>
                                            <span>- ৳{discount.toLocaleString()}</span>
                                        </div>
                                    )}
                                    {advancePaid > 0 && (
                                        <div className="flex justify-between text-[9pt] font-bold text-[#D0021B] tracking-normal">
                                            <span>Advance Credit</span>
                                            <span>- ৳{advancePaid.toLocaleString()}</span>
                                        </div>
                                    )}
                                    <div className="pt-3 border-t border-[#0A0A0A] flex justify-between items-baseline">
                                        <span className="text-[9pt] font-black uppercase tracking-widest text-[#0A0A0A]">Payable</span>
                                        <span className="text-[24pt] font-black text-[#D0021B] tracking-tighter leading-none">৳{grandTotal.toLocaleString()}</span>
                                    </div>
                                </div>
                            </section>

                            {/* Minimal Footer */}
                            <footer className="mt-auto pt-10 flex items-end justify-between font-sans">
                                <div className="text-center space-y-2">
                                    <div className="w-[80px] h-[80px] mx-auto p-1 border border-[#EEE]">
                                        <QRCodeSVG value={whatsAppLink} size={72} fgColor="#0A0A0A" />
                                    </div>
                                    <p className="text-[5pt] font-black uppercase tracking-widest text-[#BBB]">Support Protocol</p>
                                </div>
                                <div className="text-right pb-2">
                                    <p className="text-[8pt] font-medium text-[#888]">Verified Manifest. Professional Document.</p>
                                </div>
                            </footer>
                         </div>
                    </div>
                </ScrollArea>
                
                 <DialogFooter className="p-6 bg-white border-t flex gap-2 font-sans">
                     <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                     <Button variant="outline" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Print
                     </Button>
                     <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="default" disabled={isDownloading}>
                                {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                                Export PDF <ChevronDown className="ml-2 h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="font-sans">
                            <DropdownMenuItem onClick={() => downloadPdf('a4')}>A4 Vertical</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => downloadPdf('a5')}>A5 Manual</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
