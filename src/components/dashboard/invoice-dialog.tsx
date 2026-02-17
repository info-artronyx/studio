
'use client';

import React, { FC, useRef, useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Order, Reseller } from '@/types';
import { Printer, Download, Loader2, Phone, Globe, MapPin, Receipt, ChevronDown } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '../ui/scroll-area';
import jsbarcode from 'jsbarcode';
import { QRCodeSVG } from 'qrcode.react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuPortal } from "@/components/ui/dropdown-menu"
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';

type InvoiceFormat = 'a4' | 'a5' | 'pos';

const Barcode: FC<{ text: string }> = ({ text }) => {
    const svgRef = useRef<SVGSVGElement>(null);
    useEffect(() => {
        if (svgRef.current && text) {
            try {
                jsbarcode(svgRef.current, text, { format: 'CODE128', displayValue: false, height: 45, width: 1.5, margin: 0, background: "transparent" });
            } catch (e) { console.error(e); }
        }
    }, [text]);
    return <svg ref={svgRef} className="block h-[45px] w-auto mx-auto" />;
};

export default function InvoiceDialog({ isOpen, onOpenChange, order: initialOrder, resellers = [] }: { isOpen: boolean, onOpenChange: (open: boolean) => void, order: Order | null, resellers?: Reseller[] }) {
    const invoiceRef = useRef<HTMLDivElement>(null);
    const [order, setOrder] = useState<Order | null>(null);
    const [format, setFormat] = useState<InvoiceFormat>('a4');
    const [isDownloading, setIsDownloading] = useState(false);
    const { toast } = useToast();

    useEffect(() => {
        if (initialOrder) setOrder(JSON.parse(JSON.stringify(initialOrder)));
    }, [initialOrder]);
    
    const isDropshipOrder = order?.type === 'dropship';
    const reseller = resellers.find(r => r.userId === order?.resellerId);
    const storeName = isDropshipOrder && reseller ? reseller.storeName : 'artronyx';

    const handlePrint = () => {
        const printContent = invoiceRef.current;
        if (!printContent || !order) return;
        const printWindow = window.open('', '_blank', 'width=800,height=1000');
        if (!printWindow) { toast({ variant: "destructive", title: "Error", description: "Pop-up blocked!" }); return; }
        const html = `<html><head><title>Invoice - ${order.invoiceId}</title><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@200;300;400;600&display=swap" rel="stylesheet"><style>@font-face { font-family: 'Gegola'; src: url('/fonts/Gegola.woff2') format('woff2'); font-weight: normal; font-style: normal; } body { margin: 0; padding: 0; font-family: 'Poppins', sans-serif; background: white; } .print-container { width: ${format === 'pos' ? '80mm' : '210mm'}; margin: 0 auto; } @page { size: ${format === 'pos' ? '80mm auto' : 'A4'}; margin: 0; } * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }</style><script src="https://cdn.tailwindcss.com"></script><script>tailwind.config = { theme: { extend: { colors: { primary: { DEFAULT: '#EF4444' } }, fontFamily: { sans: ['Poppins', 'sans-serif'], gebola: ['Gegola', 'sans-serif'], } } } }</script></head><body><div class="print-container">${printContent.innerHTML}</div><script>window.onload = () => { setTimeout(() => { window.print(); window.close(); }, 500); };</script></body></html>`;
        printWindow.document.write(html);
        printWindow.document.close();
    };

    const downloadPdf = async (targetFormat: InvoiceFormat) => {
        setIsDownloading(true);
        const invoiceElement = invoiceRef.current;
        if (!invoiceElement || !order) { setIsDownloading(false); return; }
        try {
            const canvas = await html2canvas(invoiceElement, { scale: 3, useCORS: true, backgroundColor: '#ffffff', logging: false, windowWidth: 794 });
            const pdfSize = targetFormat === 'pos' ? [80, 200] : targetFormat;
            const pdf = new jsPDF('p', 'mm', pdfSize as any);
            const pdfWidth = pdf.internal.pageSize.getWidth();
            pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfWidth, (canvas.height * pdfWidth) / canvas.width, undefined, 'FAST');
            pdf.save(`Invoice_${order.invoiceId}_${targetFormat.toUpperCase()}.pdf`);
            toast({ title: "Success", description: "PDF generated." });
        } catch (error) { toast({ variant: "destructive", title: "Error", description: "Failed." }); } finally { setIsDownloading(false); }
    };

    if (!order) return null;

    const subtotal = order.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
    const totalDiscount = order.items.reduce((sum, item) => sum + (item.discount || 0), 0);
    const netItemsTotal = subtotal - totalDiscount;
    const effectiveDeliveryCost = order.deductDeliveryCost ? 0 : (Number(order.deliveryCost) || 0);
    const codCharge = order.codCharge || 0;
    const grandTotal = netItemsTotal + effectiveDeliveryCost + codCharge - (Number(order.advancePayment) || 0);
    const consignmentId = order.trackingId || order.trackingCode;

    const renderStandardLayout = () => (
        <div className="bg-white w-[210mm] min-h-[297mm] p-[15mm] font-sans relative flex flex-col overflow-hidden" style={{ boxSizing: 'border-box' }}>
            <header className="flex justify-between items-stretch mb-8 relative z-10">
                <div className="space-y-2 flex-1">
                    <div className={cn("text-5xl tracking-tight leading-none", isDropshipOrder ? "font-sans font-normal" : "font-gebola lowercase font-extralight")}>
                        <span className="text-[#0A0A0A]">{isDropshipOrder ? storeName : storeName.toLowerCase()}</span>
                        {!isDropshipOrder && <span className="text-primary font-bold">.</span>}
                    </div>
                    <div className="text-[10pt] text-[#555] space-y-0.5 font-light">
                        <p className="flex items-center gap-2 lowercase"><Phone className="h-3.5 w-3.5 text-primary" /> {isDropshipOrder ? reseller?.phone : '+880 1615923340'}</p>
                        <p className="flex items-center gap-2 lowercase"><MapPin className="h-3.5 w-3.5 text-primary" /> {isDropshipOrder ? reseller?.address : '346/A, Level 2, Khulshi Town Center, Khulshi 2, Chittagong.'}</p>
                    </div>
                </div>

                <div className="mx-8 w-[3px] flex flex-col overflow-hidden rounded-full">
                    <div className="h-[60%] bg-primary" />
                    <div className="h-[40%] bg-[#262626]/10" />
                </div>

                <div className="text-right space-y-1 pt-2 flex-shrink-0">
                    <h1 className="text-5xl font-extralight text-[#0A0A0A] tracking-tighter uppercase leading-none">INVOICE</h1>
                    <p className="text-[9pt] font-bold text-[#888] uppercase tracking-widest">ID: {order.invoiceId}</p>
                    <p className="text-[9pt] font-bold text-[#888] uppercase tracking-widest">Date: {order.date}</p>
                </div>
            </header>

            <div className="w-full border-t-2 border-black mb-8 relative z-10" />

            <section className="mb-12 flex justify-between items-center relative z-10">
                <div className="w-[60%] space-y-1">
                    <h3 className="text-[8pt] font-bold text-[#BBB] uppercase tracking-[0.2em] mb-1">Ship To</h3>
                    <p className="font-semibold text-[#0A0A0A] text-xl uppercase leading-tight">{order.customerName}</p>
                    <p className="text-[#0A0A0A] font-medium text-lg">{order.customerContact}</p>
                    <p className="text-[#666] text-sm font-light leading-relaxed">{order.customerAddress}</p>
                </div>
                {consignmentId && (
                    <div className="text-left flex flex-col items-center gap-2 p-4 bg-red-50 rounded-[5px] border border-red-100 shadow-sm transition-colors duration-300">
                        <p className="text-[8pt] font-bold text-primary/60 uppercase tracking-[0.2em]">Consignment</p>
                        <Barcode text={consignmentId} />
                        <p className="text-[10pt] font-bold text-[#0A0A0A] tracking-tighter uppercase pt-1">SF-ID: {consignmentId}</p>
                    </div>
                )}
            </section>

            <div className="w-full border-t-2 border-black mb-0 relative z-10" />

            <section className="flex-1 relative z-10">
                <table className="w-full text-left border-collapse overflow-hidden">
                    <thead>
                        <tr className="bg-red-100 text-black">
                            <th className="py-4 px-4 text-[9pt] font-bold uppercase tracking-widest text-center w-[10%] border-none">LINE</th>
                            <th className="py-4 px-4 text-[9pt] font-bold uppercase tracking-widest w-[50%] border-none">ITEM DESCRIPTION</th>
                            <th className="py-4 px-4 text-[9pt] font-bold uppercase tracking-widest text-right border-none">RATE</th>
                            <th className="py-4 px-4 text-[9pt] font-bold uppercase tracking-widest text-center border-none">QTY</th>
                            <th className="py-4 px-4 text-[9pt] font-bold uppercase tracking-widest text-right border-none">TOTAL</th>
                        </tr>
                    </thead>
                    <tbody className="text-[#0A0A0A]">
                        {order.items.map((item, idx) => (
                            <tr key={idx} className="border-b border-[#F0F0F0] font-light">
                                <td className="py-5 px-4 text-sm text-muted-foreground text-center">{(idx + 1).toString().padStart(2, '0')}</td>
                                <td className="py-5 px-4"><p className="font-normal text-base leading-tight uppercase">{item.name}</p></td>
                                <td className="py-5 px-4 text-right text-sm">৳{item.price.toLocaleString()}</td>
                                <td className="py-5 px-4 text-center text-sm">{item.quantity}</td>
                                <td className="py-5 px-4 text-right font-light text-base">৳{(item.price * item.quantity).toLocaleString()}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </section>

            <footer className="mt-12 pt-8 flex items-end justify-between border-t-2 border-black relative z-10">
                <div className="flex flex-col items-start gap-4">
                    <div className="p-1.5 bg-white border border-gray-200 rounded-xl shadow-sm"><QRCodeSVG value={`https://wa.me/8801615923340`} size={72} /></div>
                    <div className="flex items-center gap-2 text-sm font-light text-primary lowercase tracking-tighter font-sans"><Globe className="h-4 w-4" /> www.artronyx.com</div>
                </div>
                <div className="w-[320px] space-y-3 font-light">
                    <div className="flex justify-between text-sm text-[#888]"><span>Subtotal</span><span className="text-[#0A0A0A]">৳{subtotal.toLocaleString()}</span></div>
                    {totalDiscount > 0 && <div className="flex justify-between text-sm text-[#888]"><span>Discount</span><span className="text-red-500">- ৳{totalDiscount.toLocaleString()}</span></div>}
                    {!order.deductDeliveryCost && (order.deliveryCost || 0) > 0 && <div className="flex justify-between text-sm text-[#888]"><span>Delivery Charge</span><span className="text-[#0A0A0A]">+ ৳{order.deliveryCost?.toLocaleString()}</span></div>}
                    {codCharge > 0 && <div className="flex justify-between text-sm text-[#888]"><span>COD Fee (1%)</span><span className="text-[#0A0A0A]">+ ৳{codCharge.toLocaleString()}</span></div>}
                    {(order.advancePayment || 0) > 0 && <div className="flex justify-between text-sm text-[#888]"><span>Advance Paid</span><span className="text-green-600">- ৳{order.advancePayment?.toLocaleString()}</span></div>}
                    <div className="pt-4 border-t-2 border-black flex justify-between items-baseline"><span className="text-xs font-bold uppercase tracking-[0.2em] text-[#0A0A0A]">Settlement</span><span className="text-3xl font-medium text-primary tracking-tighter">৳{Math.round(grandTotal).toLocaleString()}</span></div>
                </div>
            </footer>
        </div>
    );

    const renderPOSLayout = () => (
        <div className="bg-white text-black p-4 w-[80mm] mx-auto font-mono text-[10pt] border border-dashed border-gray-300">
            <div className="text-center mb-4">
                <h2 className={cn("text-xl tracking-tight", isDropshipOrder ? "font-sans" : "font-gebola lowercase")}>{isDropshipOrder ? storeName : storeName.toLowerCase()}{!isDropshipOrder && <span className="text-primary font-bold">.</span>}</h2>
                <p className="text-[8pt] border-y border-black py-1 my-2">ID: #{order.invoiceId}</p>
            </div>
            <div className="mb-4"><p><b>DEST:</b> {order.customerName}</p><p><b>PH:</b> {order.customerContact}</p><p className="text-[9pt]">{order.customerAddress}</p></div>
            <div className="bg-red-100 text-black border-b border-black mb-2 flex justify-between font-bold text-[8pt] px-1"><span>ITEM</span><span>QTY</span><span>TOTAL</span></div>
            {order.items.map((item, idx) => (
                <div key={idx} className="flex justify-between text-[9pt] mb-1 px-1">
                    <span className="truncate flex-1 pr-2 uppercase">{item.name}</span>
                    <span className="px-2">x{item.quantity}</span>
                    <span>{(item.price * item.quantity).toLocaleString()}</span>
                </div>
            ))}
            <div className="border-t border-black mt-4 pt-2 space-y-1 text-[9pt] px-1">
                <div className="flex justify-between"><span>SUBTOTAL</span><span>{subtotal.toLocaleString()}</span></div>
                {totalDiscount > 0 && <div className="flex justify-between"><span>DISCOUNT</span><span>- {totalDiscount.toLocaleString()}</span></div>}
                {!order.deductDeliveryCost && (order.deliveryCost || 0) > 0 && <div className="flex justify-between"><span>DELIVERY</span><span>+ {order.deliveryCost?.toLocaleString()}</span></div>}
                {codCharge > 0 && <div className="flex justify-between"><span>COD FEE</span><span>+ {codCharge.toLocaleString()}</span></div>}
                {(order.advancePayment || 0) > 0 && <div className="flex justify-between"><span>PAID</span><span>- {order.advancePayment?.toLocaleString()}</span></div>}
                <div className="flex justify-between font-medium text-[11pt] pt-1 border-t border-black"><span>TOTAL</span><span>৳{Math.round(grandTotal).toLocaleString()}</span></div>
            </div>
            {consignmentId && (
                <div className="mt-6 flex flex-col items-center gap-1">
                    <Barcode text={consignmentId} />
                    <p className="text-[8pt] font-medium tracking-widest">SF-ID: {consignmentId}</p>
                </div>
            )}
        </div>
    );

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-5xl w-full p-0 border-0 flex flex-col h-[95vh] bg-[#1A1A1A] overflow-hidden rounded-[5px]">
                <DialogHeader className="p-4 bg-white border-b flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="text-center sm:text-left"><DialogTitle className="text-xl font-bold uppercase flex items-center justify-center sm:justify-start gap-2"><Receipt className="h-5 w-5 text-primary" />INVOICE</DialogTitle><DialogDescription>Order #{order.invoiceId}</DialogDescription></div>
                  <div className="flex gap-2">
                    <Button variant={format === 'a4' ? 'default' : 'outline'} size="sm" onClick={() => setFormat('a4')} className="h-8 text-[10px] rounded-[5px]">A4</Button>
                    <Button variant={format === 'pos' ? 'default' : 'outline'} size="sm" onClick={() => setFormat('pos')} className="h-8 text-[10px] rounded-[5px]">POS</Button>
                  </div>
                </DialogHeader>
                <ScrollArea className="flex-1 bg-[#121212] p-2 sm:p-12 overflow-x-hidden">
                    <div className="flex justify-center w-full min-h-full items-start">
                        <div ref={invoiceRef} className="shadow-2xl origin-top transition-transform duration-300 transform scale-[0.35] sm:scale-[0.6] md:scale-[0.8] lg:scale-100">
                            {format === 'pos' ? renderPOSLayout() : renderStandardLayout()}
                        </div>
                    </div>
                </ScrollArea>
                <DialogFooter className="p-4 bg-white border-t flex gap-2">
                     <Button variant="outline" onClick={() => onOpenChange(false)} className="flex-1 rounded-[5px]">Dismiss</Button>
                     <Button variant="outline" onClick={handlePrint} className="flex-1 rounded-[5px]"><Printer className="mr-2 h-4 w-4" /> Print</Button>
                     <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="default" disabled={isDownloading} className="flex-1 rounded-[5px]">
                                {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                                Export <ChevronDown className="ml-2 h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuPortal>
                            <DropdownMenuContent align="end" className="rounded-xl">
                                <DropdownMenuItem onClick={() => downloadPdf('a4')}>A4 (Standard)</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => downloadPdf('pos')}>POS (80mm)</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenuPortal>
                     </DropdownMenu>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
