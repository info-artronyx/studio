
'use client';

import React, { FC, useRef, useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Order, Reseller } from '@/types';
import { Printer, Download, Loader2, Phone, Globe, MapPin, User, Hash, Tag, Receipt, ChevronDown } from 'lucide-react';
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

type InvoiceFormat = 'a4' | 'a5' | 'pos';

type InvoiceDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    order: Order | null;
    resellers?: Reseller[];
};

const Barcode: FC<{ text: string }> = ({ text }) => {
    const svgRef = useRef<SVGSVGElement>(null);

    useEffect(() => {
        if (svgRef.current && text) {
            try {
                jsbarcode(svgRef.current, text, {
                    format: 'CODE128',
                    displayValue: false,
                    height: 45,
                    width: 1.5,
                    margin: 0,
                    background: "transparent"
                });
            } catch (e) {
                console.error('Barcode generation failed', e);
            }
        }
    }, [text]);

    return <svg ref={svgRef} className="block h-[45px] w-auto mx-auto" />;
};

export default function InvoiceDialog({ isOpen, onOpenChange, order: initialOrder, resellers = [] }: InvoiceDialogProps) {
    const invoiceRef = useRef<HTMLDivElement>(null);
    const [order, setOrder] = useState<Order | null>(null);
    const [format, setFormat] = useState<InvoiceFormat>('a4');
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
                    <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@200;300;400;600&display=swap" rel="stylesheet">
                    <style>
                        @font-face {
                            font-family: 'Gegola';
                            src: url('/fonts/Gegola.woff2') format('woff2');
                            font-weight: normal;
                            font-style: normal;
                        }
                        body { 
                            margin: 0; 
                            padding: 0; 
                            font-family: 'Poppins', sans-serif; 
                            background: white;
                        }
                        .print-container { 
                            width: ${format === 'pos' ? '80mm' : '210mm'}; 
                            margin: 0 auto; 
                        }
                        @page { 
                            size: ${format === 'pos' ? '80mm auto' : 'A4'}; 
                            margin: 0; 
                        }
                        * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                    </style>
                    <script src="https://cdn.tailwindcss.com"></script>
                    <script>
                        tailwind.config = {
                            theme: {
                                extend: {
                                    colors: {
                                        primary: {
                                            DEFAULT: '#EF4444'
                                        }
                                    },
                                    fontFamily: {
                                        sans: ['Poppins', 'sans-serif'],
                                        gebola: ['Gegola', 'sans-serif'],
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

    const downloadPdf = async (targetFormat: InvoiceFormat) => {
        setIsDownloading(true);
        const invoiceElement = invoiceRef.current;
        if (!invoiceElement || !order) {
            setIsDownloading(false);
            return;
        }

        try {
            const canvas = await html2canvas(invoiceElement, { 
                scale: 3, 
                useCORS: true, 
                backgroundColor: '#ffffff',
                logging: false,
                windowWidth: 794 
            });

            const pdfSize = targetFormat === 'pos' ? [80, 200] : targetFormat;
            const pdf = new jsPDF('p', 'mm', pdfSize as any);
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            const ratio = canvasWidth / canvasHeight;
            let imgHeight = pdfWidth / ratio;
            
            pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfWidth, imgHeight, undefined, 'FAST');
            pdf.save(`Invoice_${order.invoiceId}_${targetFormat.toUpperCase()}.pdf`);
            toast({ title: "Document Saved", description: "High-fidelity PDF generated successfully." });
        } catch (error) {
            console.error(error);
            toast({ variant: "destructive", title: "Export Failed", description: "Generation protocol error." });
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

    const renderPOSLayout = () => (
        <div className="bg-white text-black p-4 w-[80mm] mx-auto font-mono text-[10pt] leading-tight border border-dashed border-gray-300">
            <div className="text-center mb-4">
                <h2 className={cn("text-xl tracking-tight", isDropshipOrder ? "font-sans" : "font-gebola lowercase")}>
                    {isDropshipOrder ? storeName : storeName.toLowerCase()}
                    {!isDropshipOrder && <span className="text-primary font-bold">.</span>}
                </h2>
                <p className="text-[8pt] border-y border-black py-1 my-2">ID: #{order.invoiceId}</p>
            </div>
            <div className="mb-4 font-normal">
                <p><b>DEST:</b> {order.customerName}</p>
                <p><b>PH:</b> {order.customerContact}</p>
                <p className="text-[9pt]">{order.customerAddress}</p>
            </div>
            <div className="bg-primary/25 text-black border-b border-black mb-2 pb-1 flex justify-between font-bold text-[8pt] px-1">
                <span>ITEM</span>
                <span>QTY</span>
                <span>TOTAL</span>
            </div>
            {order.items.map((item, idx) => (
                <div key={idx} className="flex justify-between text-[9pt] mb-1 font-light px-1">
                    <span className="truncate flex-1 pr-2">{item.name}</span>
                    <span className="px-2">x{item.quantity}</span>
                    <span>{(item.price * item.quantity).toLocaleString()}</span>
                </div>
            ))}
            <div className="border-t border-black mt-4 pt-2 space-y-1 text-[9pt] px-1">
                <div className="flex justify-between"><span>SUBTOTAL</span><span>{subtotal.toLocaleString()}</span></div>
                {deliveryCost > 0 && <div className="flex justify-between"><span>TRANSIT</span><span>{deliveryCost.toLocaleString()}</span></div>}
                {advancePaid > 0 && <div className="flex justify-between"><span>ADVANCE</span><span>-{advancePaid.toLocaleString()}</span></div>}
                <div className="flex justify-between font-medium text-[11pt] pt-1 border-t border-black">
                    <span>TOTAL</span>
                    <span>৳{grandTotal.toLocaleString()}</span>
                </div>
            </div>
            {consignmentId && (
                <div className="mt-6 flex flex-col items-center gap-1 opacity-80">
                    <Barcode text={consignmentId} />
                    <p className="text-[8pt] font-medium tracking-widest">SF-ID: {consignmentId}</p>
                </div>
            )}
            <p className="text-center text-[8pt] mt-6 italic opacity-50">--- THANK YOU ---</p>
        </div>
    );

    const renderStandardLayout = () => (
        <div className="bg-white w-[210mm] min-h-[297mm] p-[15mm] font-sans leading-relaxed relative flex flex-col overflow-hidden" style={{ boxSizing: 'border-box' }}>
            <header className="flex justify-between items-start mb-6">
                <div className="space-y-2">
                    <div className={cn("text-5xl tracking-tight leading-none font-extralight", isDropshipOrder ? "font-sans" : "font-gebola lowercase")}>
                        <span className="text-[#0A0A0A]">{isDropshipOrder ? storeName : storeName.toLowerCase()}</span>
                        {!isDropshipOrder && <span className="text-primary font-bold">.</span>}
                    </div>
                    <div className="text-[10pt] text-[#555] space-y-0.5 font-light font-sans">
                        <p className="flex items-center gap-2 font-light font-poppins lowercase"><Phone className="h-3.5 w-3.5 text-primary" /> {isDropshipOrder ? reseller?.phone : '+880 1615923340'}</p>
                        <p className="flex items-center gap-2 font-poppins lowercase"><MapPin className="h-3.5 w-3.5 text-primary" /> {isDropshipOrder ? reseller?.address : '346/A, Khulshi Town Center, Chittagong'}</p>
                    </div>
                </div>
                <div className="text-right space-y-1 pt-2 font-sans">
                    <h1 className="text-5xl font-extralight text-[#0A0A0A] tracking-tighter uppercase leading-none">INVOICE</h1>
                    <p className="text-[9pt] font-bold text-[#888] uppercase tracking-widest flex items-center justify-end gap-1"><Hash className="h-3.5 w-3.5" /> ID: {order.invoiceId}</p>
                    <p className="text-[9pt] font-bold text-[#888] uppercase tracking-widest">Date: {new Date(order.date).toLocaleDateString('en-CA')}</p>
                </div>
            </header>

            <div className="h-[3px] w-full bg-red-800 mb-10" />

            <section className="mb-12 flex justify-between items-start font-sans">
                <div className="w-[60%] space-y-4 text-left">
                    <h3 className="text-[8pt] font-bold text-[#BBB] uppercase tracking-[0.2em] mb-1 font-sans">Ship To Profile</h3>
                    <div className="space-y-1">
                        <p className="font-semibold text-[#0A0A0A] text-xl uppercase font-sans leading-tight flex items-center gap-3">
                            <User className="h-4 w-4 text-muted-foreground shrink-0" />
                            {order.customerName}
                        </p>
                        <p className="text-[#0A0A0A] font-medium text-lg font-sans flex items-center gap-3">
                            <Phone className="h-4 w-4 text-muted-foreground shrink-0" />
                            {order.customerContact}
                        </p>
                        <p className="text-[#666] text-sm font-light truncate max-w-[95%] flex items-center gap-3 font-sans">
                            <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                            {order.customerAddress}
                        </p>
                    </div>
                </div>
                {consignmentId && (
                    <div className="text-left flex flex-col items-start gap-2 p-4 bg-muted/20 rounded-2xl border border-border/50">
                        <p className="text-[8pt] font-bold text-[#BBB] uppercase tracking-[0.2em] flex items-center gap-2"><Tag className="h-3 w-3" /> Consignment</p>
                        <Barcode text={consignmentId} />
                        <p className="text-[10pt] font-bold text-[#0A0A0A] tracking-tighter uppercase mx-auto">SF-ID: {consignmentId}</p>
                    </div>
                )}
            </section>

            <section className="flex-1 font-sans">
                <table className="w-full text-left border-collapse rounded-xl overflow-hidden shadow-sm">
                    <thead>
                        <tr className="bg-primary/25 text-[#0A0A0A] border-y border-primary/20">
                            <th className="py-4 px-4 text-[9pt] font-bold uppercase tracking-widest w-[10%] text-center">LINE</th>
                            <th className="py-4 px-4 text-[9pt] font-bold uppercase tracking-widest w-[50%]">ITEM DESCRIPTION</th>
                            <th className="py-4 px-4 text-[9pt] font-bold uppercase tracking-widest text-right">RATE</th>
                            <th className="py-4 px-4 text-[9pt] font-bold uppercase tracking-widest text-center">QTY</th>
                            <th className="py-4 px-4 text-[9pt] font-bold uppercase tracking-widest text-right">TOTAL</th>
                        </tr>
                    </thead>
                    <tbody className="text-[#0A0A0A]">
                        {order.items.map((item, idx) => (
                            <tr key={idx} className="border-b border-[#F0F0F0] font-light hover:bg-muted/10">
                                <td className="py-5 px-4 text-sm text-muted-foreground text-center">{(idx + 1).toString().padStart(2, '0')}</td>
                                <td className="py-5 px-4">
                                    <p className="font-normal text-base leading-tight">{item.name}</p>
                                    {item.color && <p className="text-[9pt] text-muted-foreground uppercase font-light tracking-widest mt-1">VARIANT: {item.color}</p>}
                                </td>
                                <td className="py-5 px-4 text-right text-sm">৳{item.price.toLocaleString()}</td>
                                <td className="py-5 px-4 text-center text-sm">{item.quantity}</td>
                                <td className="py-5 px-4 text-right font-light text-base">৳{(item.price * item.quantity).toLocaleString()}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </section>

            <footer className="mt-12 pt-8 flex items-end justify-between font-sans border-t border-gray-200">
                <div className="flex flex-col items-start gap-4">
                    <div className="flex flex-col items-start gap-2">
                        <div className="p-1.5 bg-white border border-gray-200 rounded-xl shadow-sm">
                            <QRCodeSVG value={`https://wa.me/8801615923340?text=Help%20with%20Order%20${order.invoiceId}`} size={72} />
                        </div>
                        <p className="text-[8pt] font-bold uppercase tracking-widest text-[#BBB]">Support Protocol</p>
                    </div>
                    <div className="flex items-center gap-2 text-sm font-light text-primary font-sans lowercase tracking-tighter">
                        <Globe className="h-4 w-4" />
                        www.artronyx.com
                    </div>
                </div>

                <div className="w-[320px] space-y-3 font-light">
                    <div className="flex justify-between text-sm text-[#888]">
                        <span>Subtotal</span>
                        <span className="text-[#0A0A0A] font-light">৳{subtotal.toLocaleString()}</span>
                    </div>
                    {deliveryCost > 0 && (
                        <div className="flex justify-between text-sm text-[#888]">
                            <span>Transit Fee</span>
                            <span className="text-[#0A0A0A] font-light">৳{deliveryCost.toLocaleString()}</span>
                        </div>
                    )}
                    {discount > 0 && (
                        <div className="flex justify-between text-sm text-[#D0021B]">
                            <span>Discounts</span>
                            <span>- ৳{discount.toLocaleString()}</span>
                        </div>
                    )}
                    {advancePaid > 0 && (
                        <div className="flex justify-between text-sm text-[#D0021B]">
                            <span>Advance Paid</span>
                            <span>- ৳{advancePaid.toLocaleString()}</span>
                        </div>
                    )}
                    <div className="pt-4 border-t border-gray-200 flex justify-between items-baseline">
                        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#0A0A0A]">Settlement</span>
                        <span className="text-3xl font-medium text-primary tracking-tighter leading-none">৳{grandTotal.toLocaleString()}</span>
                    </div>
                </div>
            </footer>
        </div>
    );

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-5xl w-full p-0 border-0 flex flex-col h-[95vh] sm:h-[90vh] bg-[#1A1A1A] overflow-hidden rounded-2xl">
                <DialogHeader className="p-4 sm:p-6 bg-white border-b flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="text-center sm:text-left">
                    <DialogTitle className="text-xl font-bold tracking-tighter uppercase flex items-center justify-center sm:justify-start gap-2">
                        <Receipt className="h-5 w-5 text-primary" />
                        INVOICE
                    </DialogTitle>
                    <DialogDescription className="font-sans">Order #{order.invoiceId}</DialogDescription>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button variant={format === 'a4' ? 'default' : 'outline'} size="sm" onClick={() => setFormat('a4')} className="h-8 text-[10px] uppercase">A4</Button>
                    <Button variant={format === 'a5' ? 'default' : 'outline'} size="sm" onClick={() => setFormat('a5')} className="h-8 text-[10px] uppercase">A5</Button>
                    <Button variant={format === 'pos' ? 'default' : 'outline'} size="sm" onClick={() => setFormat('pos')} className="h-8 text-[10px] uppercase">POS</Button>
                  </div>
                </DialogHeader>

                <ScrollArea className="flex-1 bg-[#121212] p-2 sm:p-12">
                     <div className="flex items-start justify-center min-w-full">
                         <div ref={invoiceRef} className="shadow-2xl overflow-hidden rounded-sm origin-top scale-[0.4] sm:scale-100 transition-transform duration-300">
                            {format === 'pos' ? renderPOSLayout() : renderStandardLayout()}
                         </div>
                    </div>
                </ScrollArea>
                
                 <DialogFooter className="p-4 sm:p-6 bg-white border-t flex flex-row flex-wrap gap-2 font-sans">
                     <Button variant="outline" onClick={() => onOpenChange(false)} className="flex-1 text-xs h-10">Dismiss</Button>
                     <Button variant="outline" onClick={handlePrint} className="flex-1 text-xs h-10">
                        <Printer className="mr-2 h-4 w-4" /> Print
                     </Button>
                     <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="default" disabled={isDownloading} className="flex-1 text-xs h-10">
                                {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                                Export <ChevronDown className="ml-2 h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-[200px]">
                            <DropdownMenuItem onClick={() => downloadPdf('a4')}>A4 Standard</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => downloadPdf('a5')}>A5 Compact</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => downloadPdf('pos')}>POS Thermal</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
