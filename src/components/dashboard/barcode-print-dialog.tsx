
'use client';
import { useRef, useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Printer } from 'lucide-react';
import type { InventoryItem } from '@/types';
import jsbarcode from 'jsbarcode';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { useToast } from '@/hooks/use-toast';

type BarcodePrintDialogProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  product: InventoryItem | null;
};

const Barcode = ({ value }: { value: string }) => {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (ref.current) {
      try {
        jsbarcode(ref.current, value, {
          format: 'CODE128',
          displayValue: true,
          fontSize: 14,
          width: 1.5,
          height: 50,
          margin: 10,
        });
      } catch (e) {
        console.error("JsBarcode error:", e);
      }
    }
  }, [value]);

  return <svg ref={ref} />;
};

export default function BarcodePrintDialog({ isOpen, onOpenChange, product }: BarcodePrintDialogProps) {
  const [quantity, setQuantity] = useState(12);
  const printRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const handlePrint = async () => {
    const sheet = printRef.current;
    if (!sheet) return;

    try {
      const canvas = await html2canvas(sheet, { scale: 3, backgroundColor: '#ffffff', useCORS: true });
      const imgData = canvas.toDataURL('image/png');

      if (!imgData || imgData === 'data:,') {
           toast({ variant: 'destructive', title: 'PDF Generation Error', description: 'Could not capture barcode content as an image.' });
           return;
      }

      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const canvasWidth = canvas.width;
      const canvasHeight = canvas.height;
      const ratio = canvasWidth / canvasHeight;
      let imgWidth = pdfWidth - 20; // with margin
      let imgHeight = imgWidth / ratio;
      
      if (imgHeight > pdfHeight - 20) {
        imgHeight = pdfHeight - 20;
        imgWidth = imgHeight * ratio;
      }

      const x = (pdfWidth - imgWidth) / 2;
      const y = 10;

      pdf.addImage(imgData, 'PNG', x, y, imgWidth, imgHeight, undefined, 'FAST');
      const blob = pdf.output('blob');

      const url = URL.createObjectURL(blob);
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = url;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } catch(e) {
             toast({ variant: 'destructive', title: 'Print Error', description: 'Could not open print dialog.' });
          } finally {
            document.body.removeChild(iframe);
            URL.revokeObjectURL(url);
          }
        }, 100);
      };
    } catch(error) {
      console.error("PDF generation failed", error);
      toast({ variant: 'destructive', title: 'PDF Generation Error', description: 'An unexpected error occurred while creating the PDF.' });
    }
  };
  
  if (!product) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md w-full">
        <DialogHeader>
          <DialogTitle>Print Barcodes for {product.name}</DialogTitle>
          <DialogDescription>
            Specify how many barcode stickers you want to print. Default is 12 per page.
          </DialogDescription>
        </DialogHeader>
        
        <div className="py-4">
            <Label htmlFor="quantity">Number of Stickers</Label>
            <Input
                id="quantity"
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                min="1"
                className="mt-1"
            />
        </div>

        <div className="fixed -left-[9999px] top-0">
             <div ref={printRef} style={{ padding: '20px', backgroundColor: 'white' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
                    {Array.from({ length: quantity }).map((_, i) => (
                        <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '10px', border: '1px dashed #999', pageBreakInside: 'avoid', fontFamily: 'sans-serif', background: 'white' }}>
                            <p style={{ fontSize: '14px', fontWeight: 600, maxWidth: '100%', textAlign: 'center', marginBottom: '4px', wordBreak: 'break-word' }}>{product.name}</p>
                            <Barcode value={product.barcode} />
                            <p style={{ fontSize: '14px', fontWeight: 'bold', marginTop: '0px' }}>BDT {product.sellPrice.toLocaleString()}</p>
                        </div>
                    ))}
                </div>
            </div>
        </div>
        
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handlePrint}>
            <Printer className="mr-2 h-4 w-4" /> Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
