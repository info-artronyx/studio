
'use client';
import { useRef } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Expense } from '@/types';
import { Printer, Download } from 'lucide-react';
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
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const canvasWidth = canvas.width;
        const canvasHeight = canvas.height;
        const ratio = canvasWidth / canvasHeight;
        let imgWidth = pdfWidth - 20; 
        let imgHeight = imgWidth / ratio;
      
        if (imgHeight > pdfHeight - 20) {
            imgHeight = pdfHeight - 20;
            imgWidth = imgHeight * ratio;
        }

        const x = (pdfWidth - imgWidth) / 2;
        const y = 10;

        pdf.addImage(imgData, 'PNG', x, y, imgWidth, imgHeight);
        pdf.save(`ExpenseVoucher_ARTRONYX_${new Date().toISOString().split('T')[0]}_${expense.id}.pdf`);
    };

    if (!expense) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl font-body p-0 border-0">
                 <DialogHeader className="sr-only">
                    <DialogTitle>Expense Voucher for {expense.description}</DialogTitle>
                    <DialogDescription>A printable voucher detailing an expense of {expense.amount}.</DialogDescription>
                </DialogHeader>
                 <div ref={voucherRef} className="bg-white text-gray-900 p-8 font-sans">
                    <header className="flex justify-between items-center pb-4 border-b-2 border-gray-200">
                         <div className="font-gebola text-3xl">
                           <span className="text-black">artronyx</span><span className="text-red-600 font-bold">.</span>
                        </div>
                        <div className="text-center">
                            <h1 className="text-xl font-bold text-red-600">EXPENSE VOUCHER</h1>
                            <p className="text-xs">ARTRONYX.COM</p>
                        </div>
                        <div className="w-24"></div>
                    </header>

                    <main className="my-6">
                        <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm mb-6 pb-4 border-b">
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">Voucher ID:</strong> #EXP{new Date(expense.date).getFullYear()}{String(new Date(expense.date).getMonth()+1).padStart(2, '0')}-{expense.id.slice(-4)}</p>
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">Date:</strong> {new Date(expense.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric'})}</p>
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">Issued By:</strong> {expense.user}</p>
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">Payment Method:</strong> {expense.paymentMethod || 'Cash'}</p>
                        </div>

                         <div className="space-y-3 text-sm">
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">Expense Title:</strong> {expense.description}</p>
                            {expense.notes && <p><strong className="font-medium text-gray-600 w-28 inline-block">Description:</strong> {expense.notes}</p>}
                            <p><strong className="font-medium text-gray-600 w-28 inline-block">Amount:</strong> <span className="text-base font-bold">BDT {expense.amount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span></p>
                            {expense.category && <p><strong className="font-medium text-gray-600 w-28 inline-block">Category:</strong> {expense.category}</p>}
                            {expense.reference && <p><strong className="font-medium text-gray-600 w-28 inline-block">Reference:</strong> {expense.reference}</p>}
                        </div>

                    </main>
                    
                    <div className="mt-16 pt-10 grid grid-cols-2 gap-8 text-center text-sm">
                        <div>
                            <p className="border-t border-gray-400 pt-2">Paid By</p>
                        </div>
                        <div>
                             <p className="border-t border-gray-400 pt-2">Approved By</p>
                        </div>
                    </div>
                </div>
                <footer className="mt-auto text-center px-8 py-4 bg-gray-50 border-t">
                    <p className="text-xs text-gray-500">Thank you for managing finances professionally with ARTRONYX.</p>
                    <p className="text-xs text-gray-400">This voucher is generated electronically and does not require physical signature.</p>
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
