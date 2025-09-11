
'use client';
import { useRef } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import type { PurchaseReceipt, Supplier } from '@/types';
import { Download, FileText } from 'lucide-react';
import { Separator } from '../ui/separator';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '../ui/scroll-area';

type PurchaseReceiptDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    receipt: PurchaseReceipt | null;
    supplier: Supplier | undefined;
};

export default function PurchaseReceiptDialog({ isOpen, onOpenChange, receipt, supplier }: PurchaseReceiptDialogProps) {
    const voucherRef = useRef<HTMLDivElement>(null);
    const { toast } = useToast();

    const handleDownload = async () => {
        const voucherElement = voucherRef.current;
        if (!voucherElement || !receipt) return;

        const voucherId = receipt.receiptId || `#RCPT-UNKNOWN`;
        const fileName = `PurchaseReceipt_${supplier?.name}_${receipt.date}.pdf`;

        const canvas = await html2canvas(voucherElement, {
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
        let imgWidth = pdfWidth;
        let imgHeight = imgWidth / ratio;

        if (imgHeight > pdfHeight) {
            imgHeight = pdfHeight;
            imgWidth = imgHeight * ratio;
        }

        const x = (pdfWidth - imgWidth) / 2;
        const y = 0;

        pdf.addImage(imgData, 'PNG', x, y, imgWidth, imgHeight);
        pdf.save(fileName);
    };

    if (!receipt) return null;

    const totalAmount = receipt.items.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
    const totalQuantity = receipt.items.reduce((sum, item) => sum + item.quantity, 0);

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl p-0 flex flex-col h-full sm:h-auto">
                <DialogHeader className="p-6 pb-0">
                    <DialogTitle>Purchase Receipt</DialogTitle>
                    <DialogDescription>Details of the stock purchase.</DialogDescription>
                </DialogHeader>
                <ScrollArea className="flex-1 px-6">
                    <div ref={voucherRef} className="bg-white text-gray-800 py-2">
                        <header className="flex justify-between items-start pb-4 border-b-2">
                            <div>
                                 <h1 className="text-2xl font-bold text-gray-900">Purchase Receipt</h1>
                                 <p className="text-xs text-gray-500">{receipt.receiptId}</p>
                            </div>
                            <div className="text-right">
                                <h2 className="text-xl font-bold font-gebola"><span className="text-black">artronyx</span><span className="text-red-600 font-bold">.</span></h2>
                                <p className="text-xs text-gray-500">Date: {new Date(receipt.date).toLocaleDateString('en-CA')}</p>
                            </div>
                        </header>
                        <div className="my-6 grid grid-cols-2 gap-4">
                            <div>
                                <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-2">Supplier</h3>
                                <p className="font-bold">{supplier?.name}</p>
                                <p className="text-sm">{supplier?.contactNumber}</p>
                            </div>
                            {receipt.invoiceNo && (
                                 <div>
                                    <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-2">Reference</h3>
                                    <p className="font-bold">{receipt.invoiceNo}</p>
                                </div>
                            )}
                        </div>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[50%]">Product Name</TableHead>
                                    <TableHead>SKU</TableHead>
                                    <TableHead className="text-right">Quantity</TableHead>
                                    <TableHead className="text-right">Unit Price</TableHead>
                                    <TableHead className="text-right">Total</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {receipt.items.map(item => (
                                    <TableRow key={item.productId}>
                                        <TableCell>{item.name}</TableCell>
                                        <TableCell>{item.sku}</TableCell>
                                        <TableCell className="text-right">{item.quantity}</TableCell>
                                        <TableCell className="text-right">৳{item.purchasePrice.toLocaleString()}</TableCell>
                                        <TableCell className="text-right">৳{(item.purchasePrice * item.quantity).toLocaleString()}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        <Separator className="my-4" />
                        <div className="flex justify-end">
                            <div className="w-full max-w-sm space-y-2">
                                <div className="flex justify-between">
                                    <span className="font-semibold">Total Quantity:</span>
                                    <span>{totalQuantity} units</span>
                                </div>
                                <div className="flex justify-between text-lg font-bold">
                                    <span>Total Purchase Amount:</span>
                                    <span>৳{totalAmount.toLocaleString()}</span>
                                </div>
                            </div>
                        </div>
                         {receipt.notes && (
                            <div className="mt-6 border-t pt-4">
                                 <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-1">Notes</h4>
                                 <p className="text-sm">{receipt.notes}</p>
                            </div>
                        )}
                    </div>
                </ScrollArea>
                <DialogFooter className="p-6 bg-muted border-t mt-auto">
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                    <Button onClick={handleDownload}><Download className="mr-2 h-4 w-4" /> Download PDF</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
