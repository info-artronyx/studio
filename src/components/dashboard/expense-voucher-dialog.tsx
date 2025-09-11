
'use client';
import { useRef } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Expense } from '@/types';
import { Printer, Download, Phone, Mail, MapPin, Calendar, CreditCard, User, Tag } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { ScrollArea } from '../ui/scroll-area';

type ExpenseVoucherDialogProps = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    expense: Expense | null;
};

export default function ExpenseVoucherDialog({ isOpen, onOpenChange, expense }: ExpenseVoucherDialogProps) {
    const voucherRef = useRef<HTMLDivElement>(null);

    const handleDownload = async () => {
        const voucherElement = voucherRef.current;
        if (!voucherElement || !expense) return;
        
        const voucherId = `#EXP${parseInt(expense.id.slice(-6), 16).toString().padStart(5, '0')}`;
        const fileName = `${expense.category === 'Supplier Payment' ? "PaymentVoucher" : "ExpenseVoucher"}_${voucherId.replace('#', '')}.pdf`;

        const canvas = await html2canvas(voucherElement, {
            scale: 2,
            useCORS: true,
            backgroundColor: '#ffffff'
        });

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a5');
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

    if (!expense) return null;
    
    const voucherId = `#EXP${parseInt(expense.id.slice(-6), 16).toString().padStart(5, '0')}`;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg p-0 border-0 flex flex-col h-full sm:h-auto">
                <DialogHeader className="p-6 pb-0">
                    <DialogTitle>Expense Voucher for {expense.description}</DialogTitle>
                    <DialogDescription>A printable voucher detailing an expense of {expense.amount}.</DialogDescription>
                </DialogHeader>
                <ScrollArea className="flex-1">
                     <div ref={voucherRef} className="bg-white text-gray-900 p-6 md:p-8 font-sans">
                        <header className="flex justify-between items-center pb-4 border-b-2 border-gray-200">
                             <div className="font-gebola text-3xl">
                               <span className="text-black">artronyx</span><span className="text-red-600 font-bold">.</span>
                            </div>
                            <div className="text-right">
                                <h1 className="text-xl font-bold text-gray-800 uppercase tracking-wider">{expense.category === 'Supplier Payment' ? "Payment Voucher" : "Expense Voucher"}</h1>
                            </div>
                        </header>

                        <main className="my-6">
                            <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm mb-6 pb-4 border-b">
                               <div className="flex items-center gap-2"><Tag className="h-4 w-4 text-gray-500" /> {voucherId}</div>
                               <div className="flex items-center gap-2"><Calendar className="h-4 w-4 text-gray-500" /> {new Date(expense.date).toLocaleDateString('en-CA')}</div>
                               <div className="flex items-center gap-2"><CreditCard className="h-4 w-4 text-gray-500" /> {expense.paymentMethod || 'Cash'}</div>
                               {expense.user && <div className="flex items-center gap-2"><User className="h-4 w-4 text-gray-500" /> {expense.user}</div>}
                            </div>

                             <div className="space-y-3 text-sm mb-8">
                                <h3 className="font-semibold text-gray-500 uppercase tracking-wider mb-2">Details</h3>
                                <div className="flex justify-between py-2 border-b">
                                    <span className="font-medium text-gray-600">{expense.category === 'Supplier Payment' ? "Payment to" : "Expense Title"}:</span>
                                    <span>{expense.description}</span>
                                </div>
                                 {expense.notes && <div className="flex justify-between py-2 border-b"><span className="font-medium text-gray-600">Notes:</span> <span>{expense.notes}</span></div>}
                                 {expense.category && <div className="flex justify-between py-2 border-b"><span className="font-medium text-gray-600">Category:</span> <span>{expense.category}</span></div>}
                                 {expense.transactionId && <div className="flex justify-between py-2 border-b"><span className="font-medium text-gray-600">Transaction ID:</span> <span>{expense.transactionId}</span></div>}
                                 {expense.reference && <div className="flex justify-between py-2 border-b"><span className="font-medium text-gray-600">Reference:</span> <span>{expense.reference}</span></div>}
                                 <div className="flex justify-between py-3 border-b text-base font-bold">
                                    <span className="font-semibold">Total Amount:</span>
                                    <span>BDT {expense.amount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                                </div>
                            </div>

                        </main>
                        
                        <div className="mt-24 pt-10 grid grid-cols-2 gap-8 text-center text-sm">
                            <div>
                                <p className="border-t border-gray-400 pt-2 font-semibold">Issuer's Signature</p>
                            </div>
                            <div>
                                 <p className="border-t border-gray-400 pt-2 font-semibold">Receiver's Signature</p>
                            </div>
                        </div>
                    </div>
                </ScrollArea>
                <DialogFooter className="p-6 bg-muted border-t mt-auto">
                     <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                     <Button onClick={handleDownload}>
                        <Download className="mr-2 h-4 w-4" /> Download PDF
                     </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
