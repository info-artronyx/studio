
'use client';

import React, { FC, useRef, useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Order, Reseller } from '@/types';
import { Printer, Download, Loader2, Phone, Globe, MapPin, User, Hash, Package, CreditCard, ChevronDown, Tag } from 'lucide-react';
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
                    height: 35,
                    width: 1.2,
                    margin: 0
                });
            } catch (e) {
                console.error('Barcode generation failed', e);
            }
        }
    }, [text]);

    return <canvas ref={canvasRef} className="block" style={{ display: 'block', height: '35px' }}/>;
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
                        body { 
                            margin: 0; 
                            padding: 0; 
                            font-family: 'Poppins', 'Anek Bangla', sans-serif; 
                            letter-spacing: 0.02em;
                            word-spacing: 0.15em;
                        }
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
                    <div class="print-container" style="word-spacing: 0.15em; letter-spacing: 0.02em;">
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
            const originalWidth = invoiceElement.style.width;
            invoiceElement.style.width = '210mm'; 

            const canvas = await html2canvas(invoiceElement, { 
                scale: 3, 
                useCORS: true, 
                backgroundColor: '#ffffff',
                logging: false,
                allowTaint: true,
                windowWidth: 794
            });

            invoiceElement.style.width = originalWidth;

            const pdf = new jsPDF('p', 'mm', pageSize);
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            const ratio = canvasWidth / canvasHeight;
            let imgHeight = pdfWidth / ratio;
            
            pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfWidth, imgHeight, undefined, 'FAST');
            pdf.save(`Invoice_Manifest_${order.invoiceId}_${pageSize.toUpperCase()}.pdf`);
            toast({ title: "Success!", description: `Invoice (${pageSize.toUpperCase()}) downloaded successfully.` });
        } catch (error) {
            console.error(error);
            toast({ variant: "destructive", title: "Error", description: "PDF generation failed. Try the Print option." });
        } finally {
            setIsDownloading(false);
        }
    };

    if (!order) return null;

    const isDropshipOrder = order.type === 'dropship';
    const reseller = resellers.find(r => r.userId === order.resellerId);
    const storeName = isDropshipOrder && reseller ? reseller.storeName : 'artronyx';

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
                         <div ref={invoiceRef} className="bg-white shadow-2xl w-[210mm] min-h-[297mm] p-[10mm] font-sans leading-relaxed relative flex flex-col overflow-hidden" style={{ boxSizing: 'border-box', letterSpacing: '0.02em', wordSpacing: '0.15em' }}>
                            
                            <header className="flex justify-between items-start mb-2">
                                <div className="space-y-2">
                                    <div className={cn(
                                        "text-4xl font-black flex items-center leading-none",
                                        isDropshipOrder ? "font-sans tracking-normal" : "font-gebola tracking-[0.15em] lowercase"
                                    )}>
                                        <span className="text-[#0A0A0A]">{storeName}</span>
                                        {!isDropshipOrder && <span className="text-[#D0021B] ml-1">.</span>}
                                    </div>
                                    {!isDropshipOrder ? (
                                        <div className="text-[9pt] text-[#555] space-y-0.5 font-medium font-sans tracking-normal" style={{ wordSpacing: '0.15em' }}>
                                            <p className="flex items-center gap-2 text-primary font-bold"><Phone className="h-3 w-3" /> +880 1615923340</p>
                                            <p className="flex items-center gap-2"><MapPin className="h-3 w-3 text-primary" /> 346/A, Level 2, Khulshi Town Center, Khulshi 2, Chittagong</p>
                                        </div>
                                    ) : reseller && (
                                        <div className="text-[9pt] text-[#555] space-y-0.5 font-medium font-sans tracking-normal" style={{ wordSpacing: '0.15em' }}>
                                            <p className="flex items-center gap-2 text-primary font-bold"><Phone className="h-3 w-3" /> {reseller.phone}</p>
                                            <p className="flex items-center gap-2"><MapPin className="h-3 w-3 text-primary" /> {reseller.address}</p>
                                        </div>
                                    )}
                                </div>
                                <div className="text-right space-y-1 pt-1 font-sans" style={{ wordSpacing: '0.15em' }}>
                                    <h1 className="text-2xl font-black text-[#0A0A0A] tracking-tighter uppercase leading-none">Invoice</h1>
                                    <p className="text-[8pt] font-bold text-[#888] uppercase tracking-widest flex items-center justify-end gap-1"><Hash className="h-3 w-3" /> ID: {order.invoiceId}</p>
                                    <p className="text-[8pt] font-bold text-[#888] uppercase tracking-widest">Date: {new Date(order.date).toLocaleDateString('en-CA')}</p>
                                </div>
                            </header>

                            <div className="h-[3px] w-full bg-[#D0021B] mb-4" />

                            <section className="mb-6 flex justify-between items-start font-sans" style={{ wordSpacing: '0.15em' }}>
                                <div className="w-[60%] space-y-1.5 text-left">
                                    <h3 className="text-[7pt] font-black text-[#BBB] uppercase tracking-[0.2em] mb-1">Ship To</h3>
                                    <div className="space-y-1">
                                        <p className="font-black text-[#0A0A0A] text-base uppercase font-headline tracking-normal leading-tight flex items-center gap-2">
                                            <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                            {order.customerName}
                                        </p>
                                        <p className="text-[#0A0A0A] font-bold text-[10pt] font-sans tracking-normal flex items-center gap-2">
                                            <Phone className="h-3 w-3 text-muted-foreground shrink-0" />
                                            {order.customerContact}
                                        </p>
                                        <p className="text-[#666] text-[9pt] font-headline tracking-normal truncate max-w-[90%] flex items-center gap-2">
                                            <MapPin className="h-3 w-3 text-muted-foreground shrink-0" />
                                            {order.customerAddress}
                                        </p>
                                    </div>
                                </div>
                                {consignmentId && (
                                    <div className="text-left flex flex-col items-start gap-1">
                                        <p className="text-[7pt] font-black text-[#BBB] uppercase tracking-[0.2em] flex items-center gap-1"><Tag className="h-2.5 w-2.5" /> Consignment</p>
                                        <div className="inline-block">
                                            <Barcode text={consignmentId} />
                                        </div>
                                        <p className="text-[8pt] font-black text-[#0A0A0A] tracking-tighter uppercase">SF-ID: {consignmentId}</p>
                                    </div>
                                )}
                            </section>

                            <section className="flex-1 font-sans">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-[#F8D7DA] text-[#0A0A0A]">
                                            <th className="py-2.5 px-3 text-[8pt] font-black uppercase tracking-widest w-[8%] text-center"><Hash className="h-3 w-3 mx-auto" /></th>
                                            <th className="py-2.5 px-3 text-[8pt] font-black uppercase tracking-widest w-[52%]"><div className="flex items-center gap-2"><Package className="h-3 w-3" /> Description</div></th>
                                            <th className="py-2.5 px-3 text-[8pt] font-black uppercase tracking-widest text-right">Price</th>
                                            <th className="py-2.5 px-3 text-[8pt] font-black uppercase tracking-widest text-center">Qty</th>
                                            <th className="py-2.5 px-3 text-[8pt] font-black uppercase tracking-widest text-right">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="text-[#0A0A0A]">
                                        {order.items.map((item, idx) => (
                                            <tr key={idx} className="border-b border-[#F0F0F0]">
                                                <td className="py-3 px-3 text-[9pt] font-medium text-muted-foreground text-center">{idx + 1}</td>
                                                <td className="py-3 px-3">
                                                    <p className="font-bold text-[10pt] font-headline tracking-normal leading-tight" style={{ wordSpacing: '0.15em' }}>{item.name}</p>
                                                    {item.color && <p className="text-[8pt] text-muted-foreground uppercase font-bold tracking-wider">Color: {item.color}</p>}
                                                </td>
                                                <td className="py-3 px-3 text-right font-medium text-[9pt] tracking-normal">৳{item.price.toLocaleString()}</td>
                                                <td className="py-3 px-3 text-center font-medium text-[9pt] tracking-normal">{item.quantity}</td>
                                                <td className="py-3 px-3 text-right font-bold text-[10pt] tracking-normal">৳{(item.price * item.quantity).toLocaleString()}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </section>

                            <footer className="mt-auto pt-6 flex items-end justify-between font-sans border-t border-[#F0F0F0]">
                                {!isDropshipOrder ? (
                                    <div className="text-center space-y-2 pb-2">
                                        <div className="w-[85px] h-[85px] mx-auto p-1.5 border-2 border-[#F0F0F0] rounded-lg bg-white">
                                            <QRCodeSVG value={whatsAppLink} size={73} fgColor="#0A0A0A" />
                                        </div>
                                        <p className="text-[6pt] font-black uppercase tracking-[0.2em] text-[#BBB]">Support Protocol</p>
                                    </div>
                                ) : <div className="w-[85px]" />}

                                {!isDropshipOrder && (
                                    <div className="text-center pb-6">
                                        <div className="flex items-center gap-2 text-[10pt] font-black text-primary tracking-tighter uppercase tracking-normal">
                                            <Globe className="h-4 w-4" />
                                            www.artronyx.com
                                        </div>
                                    </div>
                                )}

                                <div className="w-[280px] space-y-1.5" style={{ wordSpacing: '0.15em' }}>
                                    <div className="flex justify-between text-[9pt] font-bold text-[#888] tracking-normal">
                                        <span className="flex items-center gap-1"><CreditCard className="h-3 w-3" /> Subtotal</span>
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
                                            <span className="flex items-center gap-1"><CreditCard className="h-3 w-3" /> Advance Credit</span>
                                            <span>- ৳{advancePaid.toLocaleString()}</span>
                                        </div>
                                    )}
                                    <div className="pt-2 border-t border-[#0A0A0A] flex justify-between items-baseline">
                                        <span className="text-[9pt] font-black uppercase tracking-widest text-[#0A0A0A]">Payable</span>
                                        <span className="text-[11pt] font-black text-[#D0021B] tracking-tighter leading-none">৳{grandTotal.toLocaleString()}</span>
                                    </div>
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
