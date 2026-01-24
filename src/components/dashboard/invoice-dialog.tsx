

'use client';

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order, Reseller } from '@/types';
import { useRef, useState, useEffect, useMemo } from 'react';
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

const Barcode: React.FC<{ text: string }> = ({ text }) => {
    const canvasRef = React.useRef<HTMLCanvasElement>(null);

    React.useEffect(() => {
        if (canvasRef.current && text) {
            try {
                jsbarcode(canvasRef.current, text, {
                    format: 'CODE128',
                    displayValue: true,
                    height: 50,
                    width: 1.5,
                    fontSize: 14,
                    textMargin: 4,
                });
            } catch (e) {
                console.error('Barcode generation failed', e);
            }
        }
    }, [text]);

    return <canvas ref={canvasRef} style={{ display: 'inline-block', height: '60px' }}/>;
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
        const firstTwoWords = order.items.map(item => item.name).join(' ').split(' ').slice(0, 2).join(' ');
        const qty = order.items.reduce((sum, i) => sum + i.quantity, 0);

        return `
            <div style="width: 54mm; font-size: 8pt; line-height: 1.4; font-family: 'Poppins', sans-serif; color: black; background: white; padding: 2mm;">
                <h1 style="font-family: 'Gegola', sans-serif; font-size: 14pt; margin: 0 0 4px 0; text-align: center;">artronyx.</h1>
                <p><b>Invoice:</b> #${order.invoiceId}</p>
                <p><b>Customer:</b> ${order.customerName}</p>
                <p><b>Consignment:</b> ${order.trackingId || 'N/A'}</p>
                <hr style="border-style: dashed; margin: 4px 0;"/>
                <div style="display: flex; justify-content: space-between;">
                    <span>${firstTwoWords}... (x${qty})</span>
                    <span>৳${order.sellPrice.toLocaleString()}</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-weight: bold; border-top: 1px dashed black; margin-top: 4px; padding-top: 4px;">
                    <span>TOTAL:</span>
                    <span>৳${total.toLocaleString()}</span>
                </div>
            </div>
        `;
    };


    const handlePrint = (type: 'a4' | 'a5' | 'pos') => {
        const printWindow = window.open('', '', 'height=1123,width=794'); 
        if(!printWindow) {
            toast({ variant: 'destructive', title: 'Print Error', description: 'Could not open print dialog. Please disable your pop-up blocker.' });
            return;
        };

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
            .no-print { display: none !important; }
        `;
        
        let contentToPrintHtml = '';

        if (type === 'pos' && order) {
             styles += `@page { size: 58mm auto; margin: 2mm; }`;
             contentToPrintHtml = getPosReceiptHtml(order);

        } else { // A4 or A5
            const printContent = invoiceRef.current;
            if (!printContent) return;
            styles += `@page { size: ${type.toUpperCase()}; margin: 0; }`;
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = printContent.outerHTML;
            tempDiv.querySelectorAll('.no-print').forEach(el => el.remove());
            contentToPrintHtml = tempDiv.innerHTML;
        }

        printWindow.document.write(`<html><head><title>Invoice</title><style>${styles}</style><script src="https://cdn.tailwindcss.com"></script></head><body>${contentToPrintHtml}</body></html>`);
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
                                                {reseller.phone && <p className="text-xs text-gray-600 pl-1">{reseller.phone}</p>}
                                                {reseller.address && <p className="text-xs text-gray-600 pl-1">{reseller.address}</p>}
                                            </>
                                        ) : (
                                            <>
                                                <div className="font-gebola text-4xl">
                                                   <span className="text-black">artronyx</span><span className="text-primary font-bold">.</span>
                                                </div>
                                                <p className="text-xs text-gray-600 pl-1">+880 1615923340</p>
                                                <p className="text-xs text-gray-600 pl-1">Shop 346/A, Level 3, Khulshi Town Center, South Khulshi, Chittagong.</p>
                                            </>
                                        )}
                                    </div>
                                    <div className="text-right leading-tight">
                                        <div className="text-lg font-semibold text-gray-800">INVOICE</div>
                                        <div className="text-xs"><span className="font-medium">Date:</span> {new Date(order.date).toLocaleDateString('en-CA')}</div>
                                        <div className="text-xs"><span className="font-medium">Invoice No:</span> {order.invoiceId}</div>
                                    </div>
                                </header>
                                
                                <section className="my-12 text-xs grid grid-cols-2 gap-4">
                                    <div>
                                        <div className="uppercase text-gray-500 font-semibold mb-1">BILL TO</div>
                                        <div className="font-bold text-sm" style={{ fontSize: isDownloading ? '1.05em' : '1em' }}>{order.customerName}</div>
                                    </div>
                                     {consignmentId && 
                                        <div className="text-right">
                                            <div className="uppercase text-gray-500 font-semibold mb-1">Consignment ID</div>
                                            <div className="font-bold text-sm flex items-center justify-end gap-1" style={{ fontSize: isDownloading ? '1.05em' : '1em' }}>
                                                <Package className="w-3 h-3"/>
                                                {consignmentId}
                                            </div>
                                        </div>
                                    }
                                </section>

                                {consignmentId &&
                                    <section className="my-8 text-center">
                                        <Barcode text={consignmentId} />
                                    </section>
                                }


                                <section className="w-full text-sm mt-12 mb-8">
                                     <Table className="w-full table-fixed">
                                        <TableHeader>
                                            <TableRow className="bg-[#f8d7da] text-black hover:bg-[#f8d7da]">
                                                <TableHead className="p-2 h-8 font-semibold text-xs" style={{ width: '8%'}}>SL</TableHead>
                                                <TableHead className="p-2 h-8 font-semibold text-xs" style={{ width: '52%'}}>Product Name</TableHead>
                                                <TableHead className="p-2 h-8 font-semibold text-center text-xs" style={{ width: '10%'}}>Qty</TableHead>
                                                <TableHead className="p-2 h-8 font-semibold text-right text-xs" style={{ width: '15%'}}>Rate</TableHead>
                                                <TableHead className="p-2 h-8 font-semibold text-right text-xs" style={{ width: '15%'}}>Total</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {(order.items || []).map((item, index) => (
                                                <TableRow key={item.id} className="border-b border-gray-200">
                                                    <TableCell className="p-2 align-top text-center text-xs">{index + 1}</TableCell>
                                                    <TableCell className="p-2 align-top whitespace-normal break-words text-xs">{item.name}</TableCell>
                                                    <TableCell className="p-2 align-top text-center text-xs">{item.quantity}</TableCell>
                                                    <TableCell className="p-2 align-top text-right text-xs">৳{item.price.toLocaleString()}</TableCell>
                                                    <TableCell className="p-2 align-top text-right font-medium text-xs">৳{((item.quantity * item.price)).toLocaleString()}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </section>
                            </main>

                            <footer className="pt-4 pb-4 text-xs">
                                <div className="grid grid-cols-2 items-end">
                                    <div className="text-gray-600 italic text-left flex flex-col justify-end h-full text-[10px]">
                                        <p className="mb-2">Thank you for your purchase.</p>
                                        <div className="mt-auto">
                                            <div className="border-t border-gray-500 w-32 pt-1 text-center font-semibold text-xs">Signature</div>
                                        </div>
                                    </div>
                                    <div className="leading-tight text-sm mt-4">
                                        <div className="flex justify-between"><span>Subtotal</span><span className="font-medium">৳ {subtotal.toLocaleString()}</span></div>
                                        {totalDiscount > 0 && <div className="flex justify-between"><span>Discount</span><span className="font-medium">- ৳ {totalDiscount.toLocaleString()}</span></div>}
                                        {deliveryCost > 0 && <div className="flex justify-between"><span>Delivery Charge</span><span className="font-medium">৳ {deliveryCost.toLocaleString()}</span></div>}
                                        {codCharge > 0 && <div className="flex justify-between"><span>COD Charge</span><span className="font-medium">৳ {codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>}
                                        {(order.advancePayment || 0) > 0 && <div className="flex justify-between text-primary"><span>Advance Paid</span><span className="font-medium">- ৳ {(order.advancePayment || 0).toLocaleString()}</span></div>}
                                        <hr className="my-1 border-gray-300"/>
                                        <div className="flex justify-between font-bold text-base"><span>Grand Total</span><span>৳ {total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>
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
