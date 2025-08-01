
'use client';
import { useRef } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Expense } from '@/types';
import { Printer, Download } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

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
        const imgWidth = pdfWidth;
        const imgHeight = imgWidth / ratio;
        
        pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
        pdf.save(`expense-voucher-${expense.id}.pdf`);
    };

    if (!expense) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl font-body p-0 border-0">
                 <div ref={voucherRef} className="bg-white text-gray-900 p-8">
                    <div className="text-center mb-8">
                        <h1 className="text-2xl font-bold font-headline">ARTRONYX Expense Voucher</h1>
                        <p className="text-sm">Level 2 (By Lift), Concord Town Center, Khulshi, Chittagong</p>
                        <p className="text-sm">info.artronyx@gmail.com | +880 1615923340</p>
                    </div>

                    <div className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm mb-8">
                        <div><strong className="font-medium text-gray-600">Expense Purpose:</strong> {expense.description}</div>
                        <div><strong className="font-medium text-gray-600">Category:</strong> Manual Expense</div>
                        <div><strong className="font-medium text-gray-600">Expense Date:</strong> {new Date(expense.date).toLocaleDateString('en-CA')}</div>
                        <div><strong className="font-medium text-gray-600">Added By:</strong> {expense.user}</div>
                        <div className="col-span-2"><strong className="font-medium text-gray-600">Amount:</strong> <span className="font-bold text-lg">BDT {expense.amount.toLocaleString()}</span></div>
                    </div>

                    <div className="mt-20 pt-10 grid grid-cols-2 gap-8 text-center text-sm">
                        <div>
                            <p className="border-t border-gray-400 pt-2">Paid By</p>
                        </div>
                        <div>
                             <p className="border-t border-gray-400 pt-2">Approved By</p>
                        </div>
                    </div>
                     <p className="text-xs text-gray-500 text-center mt-8">
                        Voucher generated on: {new Date().toLocaleString()}
                    </p>
                </div>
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
