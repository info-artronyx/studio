
'use client';
import { useRef } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Expense } from '@/types';
import { Printer, Download, Phone, Mail, MapPin } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import Image from 'next/image';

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
        pdf.save(`ExpenseVoucher_ARTRONYX_${new Date().toISOString().split('T')[0]}_${expense.id.slice(-4)}.pdf`);
    };

    if (!expense) return null;
    
    const isSupplierPayment = expense.category === 'Supplier Payment';

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-xl font-body p-0 border-0">
                <DialogHeader className="sr-only">
                    <DialogTitle>Expense Voucher for {expense.description}</DialogTitle>
                    <DialogDescription>A printable voucher detailing an expense of {expense.amount}.</DialogDescription>
                </DialogHeader>
                 <div ref={voucherRef} className="bg-white text-gray-900 p-6 md:p-8 font-sans">
                    <header className="flex justify-between items-start pb-4 border-b-2 border-gray-200">
                         <div>
                            <div className="font-gebola text-3xl">
                               <span className="text-black">artronyx</span><span className="text-red-600 font-bold">.</span>
                            </div>
                            <div className="flex flex-col text-xs text-gray-600 mt-2 space-y-1">
                               <div className="flex items-center gap-2"><Phone size={12} /><span>+880 1615-92 33 40</span></div>
                               
                               <div className="flex items-center gap-2"><MapPin size={12} /><span>346/A, 2nd Floor, Khulshi Town Center, Zakir Hossen Road, Chittagong.</span></div>
                            </div>
                        </div>
                        <div className="text-right">
                            <h1 className="text-lg font-bold text-gray-800 uppercase">{isSupplierPayment ? "Payment Voucher" : "Expense Voucher"}</h1>
                        </div>
                    </header>

                    <main className="my-6">
                        <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm mb-6 pb-4 border-b">
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">Voucher ID:</strong> #EXP{new Date(expense.date).getFullYear()}{String(new Date(expense.date).getMonth()+1).padStart(2, '0')}-{expense.id.slice(-4)}</p>
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">Date:</strong> {new Date(expense.date).toLocaleDateString('en-CA')}</p>
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">Method:</strong> {expense.paymentMethod || 'Cash'}</p>
                        </div>

                         <div className="space-y-3 text-sm">
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">{isSupplierPayment ? "Payment to" : "Expense Title"}:</strong> {expense.description}</p>
                            {expense.notes && <p><strong className="font-medium text-gray-600 w-28 inline-block">Description:</strong> {expense.notes}</p>}
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">Amount:</strong> <span className="text-base font-bold">BDT {expense.amount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></p>
                            {expense.category && <p><strong className="font-medium text-gray-600 w-28 inline-block">Category:</strong> {expense.category}</p>}
                            {expense.transactionId && <p><strong className="font-medium text-gray-600 w-28 inline-block">Transaction ID:</strong> {expense.transactionId}</p>}
                            {expense.reference && <p><strong className="font-medium text-gray-600 w-28 inline-block">Reference:</strong> {expense.reference}</p>}
                        </div>

                    </main>
                    
                    <div className="mt-16 pt-10 grid grid-cols-2 gap-8 text-center text-sm">
                        <div>
                            <p className="border-t border-gray-400 pt-2 font-semibold">{expense.user}</p>
                            <p className="text-xs text-gray-500">(Paid By)</p>
                        </div>
                        <div>
                             <p className="border-t border-gray-400 pt-2">{isSupplierPayment ? "Receiver's Signature" : "Paid To"}</p>
                        </div>
                    </div>
                </div>
                <footer className="mt-auto text-center px-8 py-4 bg-gray-50 border-t">
                    <p className="text-xs text-gray-500">We sincerely appreciate your support and cooperation in signing this document, contributing to our financial clarity and growth. Looking forward to more successful business together, In Sha Allah.</p>
                </footer>
                <DialogFooter className="sm:justify-end px-6 py-4 bg-muted border-t">
                     <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                     <Button onClick={handleDownload}>
                        <Download className="mr-2 h-4 w-4" /> Download PDF
                     </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
