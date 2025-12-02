
'use client';

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { Order, Reseller } from '@/types';
import { useRef, useState, useEffect, useMemo } from 'react';
import { Printer, Download, Share2, Phone, Mail, MapPin, Loader2, Package } from 'lucide-react';
import { Separator } from '../ui/separator';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '../ui/scroll-area';
import Image from 'next/image';

type InvoiceDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    order: Order | null;
    resellers?: Reseller[];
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
    
    const handleDownload = async () => {
        setIsDownloading(true);
        const invoiceElement = invoiceRef.current;
        if (!invoiceElement || !order) {
            setIsDownloading(false);
            return;
        }

        try {
            const canvas = await html2canvas(invoiceElement, {
                scale: 3, // Increase scale for better resolution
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
            const imgHeight = pdfWidth / ratio;

            let heightLeft = imgHeight;
            let position = 0;
            
            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, imgHeight);
            heightLeft -= pdfHeight;

            while (heightLeft > 0) {
                position = heightLeft - imgHeight;
                pdf.addPage();
                pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
                heightLeft -= pdfHeight;
            }

            pdf.save(`Invoice_ARTRONYX_${order.invoiceId}.pdf`);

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


    const handlePrint = () => {
        const printContent = invoiceRef.current;
        if (printContent) {
            const printWindow = window.open('', '', 'height=1123,width=794'); 
            if(!printWindow) {
                toast({ variant: 'destructive', title: 'Print Error', description: 'Could not open print dialog. Please disable your pop-up blocker.' });
                return;
            };

            const styles = `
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

    const subtotal = (order.items || []).reduce((sum, item) => sum + (item.quantity * item.price), 0);
    const totalDiscount = (order.items || []).reduce((sum, item) => sum + (item.discount || 0), 0);
    const totalAfterDiscount = subtotal - totalDiscount;
    const deliveryCost = order.deliveryCost || 0;
    const codCharge = order.codCharge || 0;
    const total = totalAfterDiscount + deliveryCost + codCharge - (order.advancePayment || 0);
    const consignmentId = order.trackingId || (order as any).consignment_id;


    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl w-full p-0 border-0 flex flex-col h-[95vh] sm:h-[90vh]">
                <DialogHeader className="p-6 pb-2">
                  <DialogTitle>Invoice for Order #{order.invoiceId}</DialogTitle>
                  <DialogDescription>View, print, or download the invoice for order #{order.invoiceId}.</DialogDescription>
                </DialogHeader>

                <ScrollArea className="flex-1 bg-muted/50 p-4 sm:p-8">
                     <div className="flex items-start justify-center">
                         <div ref={invoiceRef} className="bg-white text-gray-800 shadow-2xl w-[210mm] min-h-[297mm] p-8 leading-normal tracking-wide flex flex-col">
                            <div style={{ flexGrow: 1 }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <tbody>
                                        {/* Header Row */}
                                        <tr>
                                            <td colSpan={2} style={{ paddingBottom: '1rem', borderBottom: '1px solid #e5e7eb' }}>
                                                <table style={{ width: '100%'}}>
                                                    <tbody>
                                                        <tr>
                                                            <td style={{ verticalAlign: 'top' }}>
                                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}>
                                                                    {reseller ? (
                                                                        <>
                                                                            <div style={{ fontFamily: "Poppins, sans-serif", fontSize: '1.8rem', fontWeight: 600, color: 'black' }}>
                                                                                {reseller.storeName}
                                                                            </div>
                                                                            <p style={{ fontSize: '0.7rem', lineHeight: '1rem', color: '#4b5563', paddingLeft: '0.25rem', maxWidth: '250px', margin: '0 0 4px 0' }}>
                                                                               {reseller.address}
                                                                            </p>
                                                                            {/* You might want to add phone to reseller object */}
                                                                            {/* <p style={{ fontSize: '0.75rem', lineHeight: '1rem', color: '#4b5563', paddingLeft: '0.25rem', margin: '0' }}>
                                                                                {reseller.phone}
                                                                            </p> */}
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <div style={{ fontFamily: "'Gegola', sans-serif", fontSize: '2.25rem', lineHeight: '2.5rem', marginBottom: '4px' }}>
                                                                                <span style={{ color: 'black' }}>artronyx</span><span style={{ color: '#ef4444', fontWeight: 'bold' }}>.</span>
                                                                            </div>
                                                                            <p style={{ fontSize: '0.7rem', lineHeight: '1rem', color: '#4b5563', paddingLeft: '0.25rem', maxWidth: '250px', margin: '0 0 4px 0' }}>
                                                                               346/A, 3rd Floor, Khulshi Town Center, Zakir Hossen Road, Chittagong.
                                                                            </p>
                                                                            <p style={{ fontSize: '0.75rem', lineHeight: '1rem', color: '#4b5563', paddingLeft: '0.25rem', margin: '0' }}>
                                                                                +880 1615923340
                                                                            </p>
                                                                        </>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td style={{ textAlign: 'right', verticalAlign: 'top', lineHeight: '1.25' }}>
                                                                <div style={{ fontSize: '1.125rem', lineHeight: '1.75rem', fontWeight: 600, color: '#1f2937' }}>INVOICE</div>
                                                                <div style={{ fontSize: '0.75rem', lineHeight: '1rem' }}><span style={{ fontWeight: 500 }}>Date:</span> {new Date(order.date).toLocaleDateString('en-CA')}</div>
                                                                <div style={{ fontSize: '0.75rem', lineHeight: '1rem' }}><span style={{ fontWeight: 500 }}>Invoice No:</span> {order.invoiceId}</div>
                                                            </td>
                                                        </tr>
                                                    </tbody>
                                                </table>
                                            </td>
                                        </tr>

                                        {/* Customer Info Row */}
                                        <tr>
                                            <td colSpan={2} style={{ paddingTop: '3rem', paddingBottom: '3rem' }}>
                                                <table style={{ width: '100%', fontSize: '0.75rem', lineHeight: '1rem' }}>
                                                    <tbody>
                                                        <tr>
                                                            <td style={{ verticalAlign: 'top' }}>
                                                                <div style={{ textTransform: 'uppercase', color: '#6b7280', fontWeight: 600, marginBottom: '0.25rem' }}>BILL TO</div>
                                                                <div style={{ fontWeight: 700, fontSize: '0.875rem', lineHeight: '1.25rem' }}>
                                                                    {order.customerName}
                                                                </div>
                                                                <div style={{ fontSize: '0.75rem', lineHeight: '1rem', color: '#4b5563' }}>
                                                                    {order.customerContact}
                                                                </div>
                                                            </td>
                                                            {consignmentId && (
                                                                <td style={{ textAlign: 'right', verticalAlign: 'top' }}>
                                                                    <div style={{ textTransform: 'uppercase', color: '#6b7280', fontWeight: 600, marginBottom: '0.25rem' }}>Consignment ID</div>
                                                                    <div style={{ fontWeight: 700, fontSize: '0.875rem', lineHeight: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.25rem' }}>
                                                                        <svg xmlns="http://www.w3.org/2000/svg" width="12px" height="12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16v-2"/><line x1="3.27" y1="6.8" x2="10" y2="10.53"/><line x1="10" y1="22.79" x2="10" y2="10.53"/><line x1="10" y1="10.53" x2="20.73" y2="6.8"/><line x1="14" y1="19.5" x2="20" y2="19.5"/><line x1="17" y1="16" x2="17" y2="23"/></svg>
                                                                        {consignmentId}
                                                                    </div>
                                                                </td>
                                                            )}
                                                        </tr>
                                                    </tbody>
                                                </table>
                                            </td>
                                        </tr>

                                        {/* Items Table Row */}
                                        <tr>
                                            <td colSpan={2} style={{ paddingBottom: '2rem' }}>
                                                <Table className="w-full table-fixed">
                                                    <TableHeader>
                                                        <TableRow className="bg-[#f8d7da] text-black hover:bg-[#f8d7da]">
                                                            <TableHead className="p-2 h-8 font-semibold text-xs" style={{ width: '8%', verticalAlign: 'middle' }}>SL</TableHead>
                                                            <TableHead className="p-2 h-8 font-semibold text-xs" style={{ width: '52%', verticalAlign: 'middle' }}>Product Name</TableHead>
                                                            <TableHead className="p-2 h-8 font-semibold text-center text-xs" style={{ width: '10%', verticalAlign: 'middle' }}>Qty</TableHead>
                                                            <TableHead className="p-2 h-8 font-semibold text-right text-xs" style={{ width: '15%', verticalAlign: 'middle' }}>Rate</TableHead>
                                                            <TableHead className="p-2 h-8 font-semibold text-right text-xs" style={{ width: '15%', verticalAlign: 'middle' }}>Total</TableHead>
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
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                            
                            {/* Footer */}
                            <div style={{ paddingTop: '1rem', paddingBottom: '1rem', fontSize: '0.75rem', lineHeight: '1rem' }}>
                                <table style={{ width: '100%' }}>
                                    <tbody>
                                         <tr>
                                            <td style={{ verticalAlign: 'bottom' }}>
                                                <div style={{ color: '#4b5563', fontStyle: 'italic', fontSize: '0.625rem', lineHeight: '0.75rem' }}>
                                                    <p style={{ marginBottom: '0.5rem' }}>Thank you for your purchase.</p>
                                                    <div style={{ marginTop: 'auto', paddingTop: '50px' }}>
                                                        <div style={{ borderTop: '1px solid #6b7280', width: '8rem', paddingTop: '0.25rem', textAlign: 'center', fontWeight: 600, fontSize: '0.75rem', lineHeight: '1rem' }}>Signature</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td style={{ verticalAlign: 'bottom', width: '40%' }}>
                                                <div style={{ lineHeight: '1.25', fontSize: '0.875rem', marginTop: '1rem' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Subtotal</span><span style={{ fontWeight: 500 }}>৳ {subtotal.toLocaleString()}</span></div>
                                                    {totalDiscount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Discount</span><span style={{ fontWeight: 500 }}>- ৳ {totalDiscount.toLocaleString()}</span></div>}
                                                    {deliveryCost > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Delivery Charge</span><span style={{ fontWeight: 500 }}>৳ {deliveryCost.toLocaleString()}</span></div>}
                                                    {codCharge > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>COD Charge</span><span style={{ fontWeight: 500 }}>৳ {codCharge.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>}
                                                    {(order.advancePayment || 0) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ef4444' }}><span>Advance Paid</span><span style={{ fontWeight: 500 }}>- ৳ {(order.advancePayment || 0).toLocaleString()}</span></div>}
                                                    <hr style={{ marginTop: '0.25rem', marginBottom: '0.25rem', borderColor: '#d1d5db' }} />
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '1rem', lineHeight: '1.5rem' }}><span>Grand Total</span><span>৳ {total.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></div>
                                                </div>
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                         </div>
                    </div>
                </ScrollArea>
                
                <DialogFooter className="no-print sm:justify-end px-6 py-4 bg-muted/80 border-t w-full flex-col sm:flex-row gap-2 z-10">
                     <div className="flex w-full flex-col sm:flex-row sm:w-auto sm:justify-end gap-2">
                        <Button onClick={handleDownload} variant="secondary" disabled={isDownloading}>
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
