
'use client';

import React, { FC, useRef, useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order, Reseller } from '@/types';
import { Printer, Download, Loader2, FileText, ChevronDown, Package } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '../ui/scroll-area';
import jsbarcode from 'jsbarcode';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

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

    const reseller = useMemo(() => {
        if (!initialOrder?.resellerId) return null;
        return resellers.find(r => r.userId === initialOrder.resellerId);
    }, [initialOrder, resellers]);

    useEffect(() => {
        if (initialOrder) {
            setOrder(JSON.parse(JSON.stringify(initialOrder)));
        }
    }, [initialOrder]);
    
    const downloadPdf = async (pageSize: 'a4' | 'a5') => {
        setIsDownloading(true);
        const invoiceElement = invoiceRef.current;
        if (!invoiceElement || !order) return;

        try {
            const canvas = await html2canvas(invoiceElement, { scale: 3, useCORS: true, backgroundColor: '#ffffff' });
            const pdf = new jsPDF('p', 'mm', pageSize);
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            const ratio = canvasWidth / canvasHeight;
            let imgHeight = pdfWidth / ratio;
            
            pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfWidth, imgHeight);
            pdf.save(`Invoice_ARTRONYX_${order.invoiceId}.pdf`);
            toast({ title: "Success!", description: "Invoice downloaded successfully." });
        } catch (error) {
            console.error(error);
            toast({ variant: "destructive", title: "Error", description: "PDF generation failed." });
        } finally {
            setIsDownloading(false);
        }
    };

    if (!order) return null;

    const subtotal = order.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
    const deliveryCost = order.deliveryCost || 0;
    const codCharge = order.codCharge || 0;
    const total = subtotal + deliveryCost + codCharge - (order.advancePayment || 0);
    const consignmentId = order.trackingId || (order as any).consignment_id;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl w-full p-0 border-0 flex flex-col h-[95vh] sm:h-[90vh]">
                <DialogHeader className="p-6 bg-white border-b">
                  <DialogTitle className="text-xl font-bold tracking-tighter">ARTRONYX INVOICE MANIFEST</DialogTitle>
                  <DialogDescription>Technical document for Order #{order.invoiceId}</DialogDescription>
                </DialogHeader>

                <ScrollArea className="flex-1 bg-[#F5F5F5] p-4 sm:p-12">
                     <div className="flex items-start justify-center">
                         <div ref={invoiceRef} className="bg-white shadow-2xl w-[210mm] min-h-[297mm] p-[20mm] font-sans leading-normal relative flex flex-col overflow-hidden" style={{ gridTemplateRows: 'auto 1fr auto' }}>
                            
                            {/* Header Section */}
                            <header className="grid grid-cols-12 gap-8 mb-12 border-b border-[#E5E5E5] pb-8">
                                <div className="col-span-7 space-y-4">
                                    <div className="font-['Inter'] text-4xl font-black tracking-tighter flex items-center">
                                        <span className="text-[#0A0A0A]">ARTRONYX</span>
                                        <span className="text-[#D0021B] ml-1">.</span>
                                    </div>
                                    <div className="text-[10pt] text-[#0A0A0A] space-y-1 font-medium">
                                        <p className="flex items-center gap-2"><Phone className="h-3 w-3 text-[#D0021B]" /> +880 1615923340</p>
                                        <p className="flex items-center gap-2"><FileText className="h-3 w-3 text-[#D0021B]" /> www.artronyx.com</p>
                                        <p className="flex items-center gap-2 opacity-70">Shop 346/A, Khulshi Town Center, Chittagong</p>
                                    </div>
                                </div>
                                <div className="col-span-5 text-right space-y-1 pt-2">
                                    <h1 className="text-3xl font-black text-[#0A0A0A] tracking-tighter uppercase mb-2">Invoice</h1>
                                    <p className="text-[9pt] font-bold text-[#0A0A0A] opacity-60 uppercase tracking-widest">ID: {order.invoiceId}</p>
                                    <p className="text-[9pt] font-bold text-[#0A0A0A] opacity-60 uppercase tracking-widest">Date: {new Date(order.date).toLocaleDateString('en-CA')}</p>
                                </div>
                            </header>

                            {/* Logistics Hub */}
                            {consignmentId && (
                                <div className="absolute top-[140px] right-[20mm] border border-[#D0021B] p-4 w-[220px] bg-white z-10">
                                    <p className="text-[7pt] font-black text-[#D0021B] uppercase tracking-widest text-center mb-2">Fulfillment & Dispatch</p>
                                    <div className="bg-white p-2">
                                        <Barcode text={consignmentId} />
                                    </div>
                                    <p className="text-[9pt] font-black text-[#0A0A0A] text-center mt-2 tracking-tighter">ID: {consignmentId}</p>
                                </div>
                            )}

                            {/* Customer Profile */}
                            <section className="mb-12">
                                <div className="max-w-[300px]">
                                    <h3 className="text-[8pt] font-black text-[#888] uppercase tracking-[0.2em] mb-3">Bill To</h3>
                                    <div className="font-['Courier_New'] text-[11pt] space-y-1">
                                        <p className="font-black text-[#0A0A0A] text-lg uppercase">{order.customerName}</p>
                                        <p className="text-[#0A0A0A] leading-relaxed">{order.customerAddress}</p>
                                        <p className="text-[#0A0A0A] font-bold">{order.customerContact}</p>
                                    </div>
                                </div>
                            </section>

                            {/* Product Table */}
                            <section className="flex-1">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-[#0A0A0A] text-white">
                                            <th className="p-4 text-[9pt] font-black uppercase tracking-widest w-[55%]">Model / Serial No.</th>
                                            <th className="p-4 text-[9pt] font-black uppercase tracking-widest text-right">Unit Price</th>
                                            <th className="p-4 text-[9pt] font-black uppercase tracking-widest text-center">Qty</th>
                                            <th className="p-4 text-[9pt] font-black uppercase tracking-widest text-right">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="text-[#0A0A0A] [&_tr:nth-child(even)]:bg-[#F9F9F9]">
                                        {order.items.map((item, idx) => (
                                            <tr key={idx} className="border-b border-[#E5E5E5]">
                                                <td className="p-4">
                                                    <p className="font-bold text-[10pt]">{item.name}</p>
                                                    {(item as any).serial_number && (
                                                        <p className="font-mono text-[7pt] text-[#D0021B] mt-1 font-bold">SN: {(item as any).serial_number}</p>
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
                            <section className="mt-12 flex justify-end">
                                <div className="w-[280px] space-y-3">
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
                                    {codCharge > 0 && (
                                        <div className="flex justify-between text-[10pt] font-bold text-[#888]">
                                            <span>COD (1%)</span>
                                            <span className="text-[#0A0A0A]">৳{codCharge.toLocaleString()}</span>
                                        </div>
                                    )}
                                    {(order.advancePayment || 0) > 0 && (
                                        <div className="flex justify-between text-[10pt] font-bold text-[#D0021B]">
                                            <span>Advance Paid</span>
                                            <span>- ৳{(order.advancePayment || 0).toLocaleString()}</span>
                                        </div>
                                    )}
                                    <div className="pt-4 border-t-2 border-[#0A0A0A] flex justify-between items-baseline">
                                        <span className="text-[10pt] font-black uppercase tracking-widest text-[#0A0A0A]">Grand Total</span>
                                        <span className="text-[24pt] font-black text-[#D0021B] tracking-tighter leading-none">৳{total.toLocaleString()}</span>
                                    </div>
                                </div>
                            </section>

                            {/* Footer Anchor */}
                            <footer className="mt-auto pt-12">
                                <div className="bg-[#0A0A0A] text-white p-4 text-center">
                                    <p className="text-[8pt] font-bold uppercase tracking-[0.3em]">Visualizing the Future with ARTRONYX — Precision Engineered</p>
                                </div>
                            </footer>
                         </div>
                    </div>
                </ScrollArea>
                
                 <DialogFooter className="p-6 bg-white border-t flex gap-2">
                     <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                     <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="default" disabled={isDownloading}>
                                {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ChevronDown className="mr-2 h-4 w-4" />}
                                Export PDF
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                            <DropdownMenuItem onSelect={() => downloadPdf('a4')}>A4 Technical Print</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => downloadPdf('a5')}>A5 Manifest</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
