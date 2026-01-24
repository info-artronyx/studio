

'use client';

import React, { FC, useRef, useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order, Reseller } from '@/types';
import { Printer, Download, Share2, Phone, Mail, MapPin, Loader2, Package, FileText, ChevronDown } from 'lucide-react';
import { Separator } from '../ui/separator';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '../ui/scroll-area';
import Image from 'next/image';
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

    return <canvas ref={canvasRef} style={{ display: 'inline-block', height: '40px' }}/>;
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
            const newOrder = JSON.parse(JSON.stringify(initialOrder));
            setOrder(newOrder);
        }
    }, [initialOrder]);
    
    const downloadPdf = async (pageSize: 'a4' | 'a5' | 'pos') => {
        setIsDownloading(true);
        toast({ title: "Generating PDF...", description: "Please wait while the report is being created." });
        
        const invoiceElement = invoiceRef.current;
        if (!invoiceElement || !order) {
            setIsDownloading(false);
            return;
        }

        try {
            let pdf: jsPDF;
            let canvasWidth: number;
            let canvasHeight: number;

            if (pageSize === 'pos') {
                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = getPosReceiptHtml(order);
                const posElement = tempDiv.firstChild as HTMLElement;
                document.body.appendChild(posElement);
                const canvas = await html2canvas(posElement, { scale: 3, backgroundColor: '#ffffff' });
                document.body.removeChild(posElement);
                
                pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: [58, 150] });
                canvasWidth = canvas.width;
                canvasHeight = canvas.height;
                 const pdfWidth = pdf.internal.pageSize.getWidth();
                const pdfHeight = (canvasHeight * pdfWidth) / canvasWidth;
                pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfWidth, pdfHeight);

            } else {
                 const canvas = await html2canvas(invoiceElement, { scale: 3, useCORS: true, backgroundColor: '#ffffff' });
                pdf = new jsPDF('p', 'mm', pageSize);
                const pdfWidth = pdf.internal.pageSize.getWidth();
                const pdfHeight = pdf.internal.pageSize.getHeight();
                canvasWidth = canvas.width;
                canvasHeight = canvas.height;
                const ratio = canvasWidth / canvasHeight;
                let imgHeight = pdfWidth / ratio;
                let heightLeft = imgHeight;
                let position = 0;
                
                pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfWidth, imgHeight);
                heightLeft -= pdfHeight;

                while (heightLeft > 0) {
                    position = heightLeft - imgHeight;
                    pdf.addPage();
                    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, position, pdfWidth, imgHeight);
                    heightLeft -= pdfHeight;
                }
            }

            pdf.save(`Invoice_ARTRONYX_${order.invoiceId}_${pageSize.toUpperCase()}.pdf`);
             toast({ title: "Success!", description: "Your PDF report has been downloaded." });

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

    const getPosReceiptHtml = (order: Order) => {
        const total = order.sellPrice + (order.deliveryCost || 0) - (order.advancePayment || 0);
        const qty = order.items.reduce((sum, i) => sum + i.quantity, 0);

        return `
            <div style="width: 54mm; font-size: 8pt; line-height: 1.4; font-family: 'Poppins', sans-serif; color: black; background: white; padding: 2mm;">
                <h1 style="font-family: 'Gegola', sans-serif; font-size: 14pt; margin: 0 0 4px 0; text-align: center;">artronyx.</h1>
                <p><b>Invoice:</b> #${order.invoiceId}</p>
                <p><b>Customer:</b> ${order.customerName}</p>
                <p><b>Consignment:</b> ${order.trackingId || 'N/A'}</p>
                <hr style="border-style: dashed; margin: 4px 0;"/>
                ${order.items.map(item => `
                    <div style="display: flex; justify-content: space-between;">
                        <span>${item.name.split(' ').slice(0, 3).join(' ')}... (x${item.quantity})</span>
                        <span>৳${(item.price * item.quantity).toLocaleString()}</span>
                    </div>
                `).join('')}
                <div style="display: flex; justify-content: space-between; font-weight: bold; border-top: 1px dashed black; margin-top: 4px; padding-top: 4px;">
                    <span>TOTAL:</span>
                    <span>৳${total.toLocaleString()}</span>
                </div>
            </div>
        `;
    };

    const handlePrint = (type: 'a4' | 'a5' | 'pos') => {
        if (!order) return;
    
        const printWindow = window.open('', '', 'height=1123,width=794');
        if (!printWindow) {
            toast({ variant: 'destructive', title: 'Print Error', description: 'Could not open print dialog. Please disable your pop-up blocker.' });
            return;
        }
    
        let styles = `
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
                background-color: white;
                color: black;
                margin: 0;
            }
            .font-gebola { font-family: 'Gegola', sans-serif; }
        `;
    
        let contentToPrintHtml = '';
    
        if (type === 'pos') {
            styles += `@page { size: 58mm auto; margin: 2mm; }`;
            contentToPrintHtml = getPosReceiptHtml(order);
        } else {
            styles += `@page { size: ${type.toUpperCase()}; margin: 0; }`;
            
            const subtotal = (order.items || []).reduce((sum, item) => sum + (item.quantity * item.price), 0);
            const totalDiscount = (order.items || []).reduce((sum, item) => sum + (item.discount || 0), 0);
            const totalAfterDiscount = subtotal - totalDiscount;
            const deliveryCost = order.deliveryCost || 0;
            const codCharge = order.codCharge || 0;
            const total = totalAfterDiscount + deliveryCost + codCharge - (order.advancePayment || 0);
            const consignmentId = order.trackingId || (order as any).consignment_id;
            const isDropshipOrder = order.type === 'dropship' && reseller;
            
            let barcodeDataUrl = '';
            if (consignmentId) {
                const canvas = document.createElement('canvas');
                try {
                    jsbarcode(canvas, consignmentId, {
                        format: 'CODE128',
                        displayValue: false,
                        height: 40,
                        width: 1.5,
                        margin: 0,
                    });
                    barcodeDataUrl = canvas.toDataURL('image/png');
                } catch (e) {
                    console.error("Barcode generation failed for:", consignmentId, e);
                }
            }
    
            contentToPrintHtml = `
                <div style="page-break-after: always; font-family: 'Poppins', sans-serif; background-color: white; color: black; padding: 32px; width: ${type === 'a4' ? '210mm' : '148mm'}; min-height: ${type === 'a4' ? '297mm' : '210mm'}; box-sizing: border-box; display: flex; flex-direction: column;">
                    <main style="flex: 1;">
                        <header style="display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 1rem; border-bottom: 1px solid #e5e7eb;">
                           <div style="display: flex; flex-direction: column; align-items: flex-start; gap: 0.5rem;">
                                ${isDropshipOrder ? `
                                    <div style="font-family: 'Gegola', sans-serif; font-size: 2.25rem; line-height: 2.5rem;">
                                        <span style="color: black;">${reseller.storeName}</span>
                                    </div>
                                    ${reseller.phone ? `<p style="font-size: 0.875rem; line-height: 1.25rem; color: #4b5563; padding-left: 0.25rem;">${reseller.phone}</p>` : ''}
                                    ${reseller.address ? `<p style="font-size: 0.875rem; line-height: 1.25rem; color: #4b5563; padding-left: 0.25rem;">${reseller.address}</p>` : ''}
                                ` : `
                                    <div style="font-family: 'Gegola', sans-serif; font-size: 2.25rem; line-height: 2.5rem;">
                                        <span style="color: black;">artronyx</span><span style="color: #e11d48; font-weight: bold;">.</span>
                                    </div>
                                    <p style="font-size: 0.875rem; line-height: 1.25rem; color: #4b5563; padding-left: 0.25rem;">+880 1615923340</p>
                                    <p style="font-size: 0.875rem; line-height: 1.25rem; color: #4b5563; padding-left: 0.25rem;">Shop 346/A, Level 3, Khulshi Town Center, South Khulshi, Chittagong.</p>
                                `}
                            </div>
                             <div style="text-align: right; line-height: 1.25;">
                                <div style="font-size: 1.125rem; line-height: 1.75rem; font-weight: 600; color: #1f2937;">INVOICE</div>
                                <div style="font-size: 0.875rem; line-height: 1.25rem;"><span style="font-weight: 500;">Date:</span> ${new Date(order.date).toLocaleDateString('en-CA')}</div>
                                <div style="font-size: 0.875rem; line-height: 1.25rem;"><span style="font-weight: 500;">Invoice No:</span> ${order.invoiceId}</div>
                            </div>
                        </header>
                         <section style="margin-top: 3rem; margin-bottom: 2rem; display: flex; justify-content: space-between; align-items: center; font-size: 0.875rem; line-height: 1.25rem;">
                            <div>
                                <div style="text-transform: uppercase; color: #6b7280; font-weight: 600; margin-bottom: 0.25rem;">BILL TO</div>
                                <div style="font-weight: 700; font-size: 1.125rem; line-height: 1.75rem;">${order.customerName}</div>
                            </div>
                            ${barcodeDataUrl ? `<div style="text-align: center;"><img src="${barcodeDataUrl}" alt="barcode" style="display: inline-block; height: 40px;" /></div>` : '<div></div>'}
                            ${consignmentId ? `<div style="text-align: right;"><div style="text-transform: uppercase; color: #6b7280; font-weight: 600; margin-bottom: 0.25rem;">Consignment ID</div><div style="font-weight: 700; font-size: 1.125rem; line-height: 1.75rem;">${consignmentId}</div></div>` : '<div></div>'}
                        </section>
                        <section style="width: 100%; line-height: 1.25rem; margin-top: 1rem; margin-bottom: 2rem;">
                            <table style="width: 100%; table-layout: fixed;">
                                <thead style="text-align: left;">
                                    <tr style="background-color: #f8d7da; color: black;">
                                        <th style="padding: 0.5rem; height: 2rem; font-weight: 600; font-size: 0.875rem; line-height: 1.25rem; width: 8%;">SL</th>
                                        <th style="padding: 0.5rem; height: 2rem; font-weight: 600; font-size: 0.875rem; line-height: 1.25rem; width: 52%;">Product Name</th>
                                        <th style="padding: 0.5rem; height: 2rem; font-weight: 600; text-align: center; font-size: 0.875rem; line-height: 1.25rem; width: 10%;">Qty</th>
                                        <th style="padding: 0.5rem; height: 2rem; font-weight: 600; text-align: right; font-size: 0.875rem; line-height: 1.25rem; width: 15%;">Rate</th>
                                        <th style="padding: 0.5rem; height: 2rem; font-weight: 600; text-align: right; font-size: 0.875rem; line-height: 1.25rem; width: 15%;">Total</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${order.items.map((item, index) => `
                                        <tr style="border-bottom: 1px solid #e5e7eb;">
                                            <td style="padding: 0.5rem; vertical-align: top; text-align: center; font-size: 0.875rem; line-height: 1.25rem;">${index + 1}</td>
                                            <td style="padding: 0.5rem; vertical-align: top; white-space: normal; word-break: break-word; font-size: 0.875rem; line-height: 1.25rem;">
                                                <div style="display: flex; align-items: center; gap: 8px;">
                                                    ${item.color ? `<span style="height: 10px; width: 10px; border-radius: 9999px; background-color: ${item.color}; border: 1px solid rgba(0,0,0,0.1); display: inline-block;"></span>` : ''}
                                                    <span>${item.name}</span>
                                                </div>
                                            </td>
                                            <td style="padding: 0.5rem; vertical-align: top; text-align: center; font-size: 0.875rem; line-height: 1.25rem;">${item.quantity}</td>
                                            <td style="padding: 0.5rem; vertical-align: top; text-align: right; font-size: 0.875rem; line-height: 1.25rem;">৳${item.price.toLocaleString()}</td>
                                            <td style="padding: 0.5rem; vertical-align: top; text-align: right; font-weight: 500; font-size: 0.875rem; line-height: 1.25rem;">৳${((item.quantity * item.price)).toLocaleString()}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </section>
                    </main>
                    <footer style="padding-top: 1rem; padding-bottom: 1rem; line-height: 1rem;">
                        <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: flex-end;">
                            <div style="color: #4b5563; font-style: italic; text-align: left; display: flex; flex-direction: column; justify-content: flex-end; height: 100%; font-size: 0.75rem; line-height: 1rem;">
                                <p style="margin-bottom: 0.5rem;">Thank you for your purchase.</p>
                                <div style="margin-top: auto;"><div style="border-top: 1px solid #6b7280; width: 8rem; padding-top: 0.25rem; text-align: center; font-weight: 600; font-size: 0.875rem; line-height: 1.25rem;">Signature</div></div>
                            </div>
                            <div style="line-height: 1.25; font-size: 1rem; margin-top: 1rem;">
                                <div style="display: flex; justify-content: space-between;"><span>Subtotal</span><span style="font-weight: 500;">৳ ${subtotal.toLocaleString()}</span></div>
                                ${totalDiscount > 0 ? `<div style="display: flex; justify-content: space-between;"><span>Discount</span><span style="font-weight: 500;">- ৳ ${totalDiscount.toLocaleString()}</span></div>` : ''}
                                ${deliveryCost > 0 ? `<div style="display: flex; justify-content: space-between;"><span>Delivery Charge</span><span style="font-weight: 500;">৳ ${deliveryCost.toLocaleString()}</span></div>` : ''}
                                ${codCharge > 0 ? `<div style="display: flex; justify-content: space-between;"><span>COD Charge</span><span style="font-weight: 500;">৳ ${codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>` : ''}
                                ${(order.advancePayment || 0) > 0 ? `<div style="display: flex; justify-content: space-between; color: #ef4444;"><span>Advance Paid</span><span style="font-weight: 500;">- ৳ ${(order.advancePayment || 0).toLocaleString()}</span></div>` : ''}
                                <hr style="margin-top: 0.25rem; margin-bottom: 0.25rem; border-color: #d1d5db;" />
                                <div style="display: flex; justify-content: space-between; font-weight: 700; font-size: 1.125rem; line-height: 1.75rem;"><span>Grand Total</span><span>৳ ${total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>
                            </div>
                        </div>
                    </footer>
                </div>
            `;
        }
    
        printWindow.document.write(`<html><head><title>Invoice</title><style>${styles}</style></head><body>${contentToPrintHtml}</body></html>`);
        printWindow.document.close();
    
        setTimeout(() => {
            printWindow.print();
            printWindow.close();
        }, 500);
    };
    
    if (!order) return null;

    const subtotal = (order.items || []).reduce((sum, item) => sum + (item.quantity * item.price), 0);
    const totalDiscount = (order.items || []).reduce((sum, item) => sum + (item.discount || 0), 0);
    const totalAfterDiscount = subtotal - totalDiscount;
    const deliveryCost = order.deliveryCost || 0;
    const codCharge = order.codCharge || 0;
    const total = totalAfterDiscount + deliveryCost + codCharge - (order.advancePayment || 0);
    const consignmentId = order.trackingId || (order as any).consignment_id;
    const isDropshipOrder = order.type === 'dropship' && reseller;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl w-full p-0 border-0 flex flex-col h-[95vh] sm:h-[90vh]">
                <DialogHeader className="p-6 pb-2">
                  <DialogTitle>Invoice for Order #{order.invoiceId}</DialogTitle>
                  <DialogDescription>View, print, or download the invoice for order #{order.invoiceId}.</DialogDescription>
                </DialogHeader>

                <ScrollArea className="flex-1 bg-muted/50 p-4 sm:p-8">
                     <div className="flex items-start justify-center">
                         <div ref={invoiceRef} className="a4-container bg-white text-gray-800 shadow-2xl w-[210mm] min-h-[297mm] p-8 font-sans leading-normal tracking-wide flex flex-col">
                            <main className="flex-1">
                                <header className="flex justify-between items-start pb-4 border-b">
                                    <div className="flex flex-col items-start gap-2">
                                        {isDropshipOrder ? (
                                            <>
                                                <div className="font-gebola text-4xl">
                                                   <span className="text-black">{reseller.storeName}</span>
                                                </div>
                                                {reseller.phone && <p className="text-sm text-gray-600 pl-1">{reseller.phone}</p>}
                                                {reseller.address && <p className="text-sm text-gray-600 pl-1">{reseller.address}</p>}
                                            </>
                                        ) : (
                                            <>
                                                <div className="font-gebola text-4xl">
                                                   <span className="text-black">artronyx</span><span className="text-primary font-bold">.</span>
                                                </div>
                                                <p className="text-sm text-gray-600 pl-1">+880 1615923340</p>
                                                <p className="text-sm text-gray-600 pl-1">Shop 346/A, Level 3, Khulshi Town Center, South Khulshi, Chittagong.</p>
                                            </>
                                        )}
                                    </div>
                                    <div className="text-right leading-tight">
                                        <div className="text-xl font-semibold text-gray-800">INVOICE</div>
                                        <div className="text-sm"><span className="font-medium">Date:</span> {new Date(order.date).toLocaleDateString('en-CA')}</div>
                                        <div className="text-sm"><span className="font-medium">Invoice No:</span> {order.invoiceId}</div>
                                    </div>
                                </header>
                                
                                <section className="my-8 flex justify-between items-center text-base">
                                    <div>
                                        <div className="uppercase text-gray-500 font-semibold mb-1 text-sm">BILL TO</div>
                                        <div className="font-bold text-lg">{order.customerName}</div>
                                    </div>
                                    
                                    {consignmentId && 
                                        <div className="text-center">
                                            <Barcode text={consignmentId} />
                                        </div>
                                    }

                                    {consignmentId && 
                                        <div className="text-right">
                                            <div className="uppercase text-gray-500 font-semibold mb-1 text-sm">Consignment ID</div>
                                            <div className="font-bold text-lg">
                                                {consignmentId}
                                            </div>
                                        </div>
                                    }
                                </section>

                                <section className="w-full mt-12 mb-8">
                                     <Table className="w-full table-fixed">
                                        <TableHeader>
                                            <TableRow className="bg-[#f8d7da] text-black hover:bg-[#f8d7da]">
                                                <TableHead className="p-2 h-8 font-semibold text-base" style={{ width: '8%'}}>SL</TableHead>
                                                <TableHead className="p-2 h-8 font-semibold text-base" style={{ width: '52%'}}>Product Name</TableHead>
                                                <TableHead className="p-2 h-8 font-semibold text-center text-base" style={{ width: '10%'}}>Qty</TableHead>
                                                <TableHead className="p-2 h-8 font-semibold text-right text-base" style={{ width: '15%'}}>Rate</TableHead>
                                                <TableHead className="p-2 h-8 font-semibold text-right text-base" style={{ width: '15%'}}>Total</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {(order.items || []).map((item, index) => (
                                                <TableRow key={item.id} className="border-b border-gray-200">
                                                    <TableCell className="p-2 align-top text-center text-base">{index + 1}</TableCell>
                                                    <TableCell className="p-2 align-top whitespace-normal break-words text-base">
                                                        <div className="flex items-center gap-2">
                                                            {item.color && (
                                                                <span className="h-3 w-3 rounded-full border" style={{ backgroundColor: item.color }} />
                                                            )}
                                                            <span>{item.name}</span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="p-2 align-top text-center text-base">{item.quantity}</TableCell>
                                                    <TableCell className="p-2 align-top text-right text-base">৳{item.price.toLocaleString()}</TableCell>
                                                    <TableCell className="p-2 align-top text-right font-medium text-base">৳{((item.quantity * item.price)).toLocaleString()}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </section>
                            </main>

                            <footer className="pt-4 pb-4">
                                <div className="grid grid-cols-2 items-end">
                                    <div className="text-gray-600 italic text-left flex flex-col justify-end h-full text-xs">
                                        <p className="mb-2">Thank you for your purchase.</p>
                                        <div className="mt-auto">
                                            <div className="border-t border-gray-500 w-32 pt-1 text-center font-semibold text-sm">Signature</div>
                                        </div>
                                    </div>
                                    <div className="leading-tight text-lg mt-4">
                                        <div className="flex justify-between"><span>Subtotal</span><span className="font-medium">৳ {subtotal.toLocaleString()}</span></div>
                                        {totalDiscount > 0 && <div className="flex justify-between"><span>Discount</span><span className="font-medium">- ৳ {totalDiscount.toLocaleString()}</span></div>}
                                        {deliveryCost > 0 && <div className="flex justify-between"><span>Delivery Charge</span><span className="font-medium">৳ {deliveryCost.toLocaleString()}</span></div>}
                                        {codCharge > 0 && <div className="flex justify-between"><span>COD Charge</span><span className="font-medium">৳ {codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>}
                                        {(order.advancePayment || 0) > 0 && <div className="flex justify-between text-primary"><span>Advance Paid</span><span className="font-medium">- ৳ {(order.advancePayment || 0).toLocaleString()}</span></div>}
                                        <hr className="my-1 border-gray-300"/>
                                        <div className="flex justify-between font-bold text-xl"><span>Grand Total</span><span>৳ {total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>
                                    </div>
                                </div>
                            </footer>
                         </div>
                    </div>
                </ScrollArea>
                
                 <DialogFooter className="no-print sm:justify-between px-6 py-4 bg-muted/80 border-t w-full flex-col sm:flex-row gap-2 z-10">
                     <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                     <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="default" disabled={isDownloading}>
                                {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ChevronDown className="mr-2 h-4 w-4" />}
                                Export
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                             <DropdownMenuSub>
                                <DropdownMenuSubTrigger><Printer className="mr-2 h-4 w-4" />Print</DropdownMenuSubTrigger>
                                <DropdownMenuPortal>
                                <DropdownMenuSubContent>
                                    <DropdownMenuItem onSelect={() => handlePrint('a4')}>A4 Invoice</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => handlePrint('a5')}>A5 Invoice</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => handlePrint('pos')}>POS Receipt</DropdownMenuItem>
                                </DropdownMenuSubContent>
                                </DropdownMenuPortal>
                            </DropdownMenuSub>
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger><Download className="mr-2 h-4 w-4" />Download</DropdownMenuSubTrigger>
                                <DropdownMenuPortal>
                                <DropdownMenuSubContent>
                                    <DropdownMenuItem onSelect={() => downloadPdf('a4')}>A4 PDF</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => downloadPdf('a5')}>A5 PDF</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => downloadPdf('pos')}>POS PDF</DropdownMenuItem>
                                </DropdownMenuSubContent>
                                </DropdownMenuPortal>
                            </DropdownMenuSub>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
