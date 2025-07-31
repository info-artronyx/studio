
'use client';
import { useRef, useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Printer, Download, Share2 } from 'lucide-react';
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
      jsbarcode(ref.current, value, {
        format: 'CODE128',
        displayValue: true,
        fontSize: 14,
        width: 1.5,
        height: 50,
        margin: 10,
      });
    }
  }, [value]);

  return <svg ref={ref} />;
};

export default function BarcodePrintDialog({ isOpen, onOpenChange, product }: BarcodePrintDialogProps) {
  const [quantity, setQuantity] = useState(1);
  const printRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const getPdfBlob = async (): Promise<Blob | null> => {
      const sheet = printRef.current;
      if (!sheet) return null;

      const canvas = await html2canvas(sheet, { scale: 2, backgroundColor: '#ffffff' });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const canvasWidth = canvas.width;
      const canvasHeight = canvas.height;
      const ratio = canvasWidth / canvasHeight;
      const imgWidth = pdfWidth - 20; // with margin
      const imgHeight = imgWidth / ratio;

      pdf.addImage(imgData, 'PNG', 10, 10, imgWidth, imgHeight);
      return pdf.output('blob');
  };

  const handlePrint = () => {
    const printContent = printRef.current;
    if (!printContent) return;

    const printWindow = window.open('', '', 'height=800,width=800');
    if (!printWindow) {
        alert("Please allow popups to print barcodes.");
        return;
    }

    printWindow.document.write('<html><head><title>Print Barcodes</title>');
    printWindow.document.write(`
        <style>
            @page { size: A4; margin: 10mm; }
            body { margin: 0; font-family: sans-serif; }
            .print-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; padding: 4px; }
            .barcode-item { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 8px; border: 1px dashed #999; page-break-inside: avoid; }
            .product-name { font-size: 10px; font-weight: 600; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 4px; }
            .product-sku { font-size: 10px; font-family: monospace; color: #555; margin-bottom: 4px; }
            .product-price { font-size: 12px; font-weight: bold; margin-top: 4px; }
            svg { max-width: 100%; height: auto; }
        </style>
    `);
    printWindow.document.write('</head><body>');
    printWindow.document.write('<div class="print-grid">');
    printWindow.document.write(printContent.innerHTML);
    printWindow.document.write('</div>');
    printWindow.document.write('</body></html>');
    printWindow.document.close();

    setTimeout(() => {
        printWindow.print();
        printWindow.close();
    }, 500);
  };
  
  const handleDownload = async () => {
    const blob = await getPdfBlob();
    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `barcodes-${product?.sku}.pdf`;
      document.body.appendChild(a);
      a.click();
      URL.revokeObjectURL(url);
      document.body.removeChild(a);
    }
  };

  const handleShare = async () => {
      const blob = await getPdfBlob();
      if (blob && product) {
          const file = new File([blob], `barcodes-${product.sku}.pdf`, { type: 'application/pdf' });
          if (navigator.share) {
              try {
                  await navigator.share({
                      title: `Barcodes for ${product.name}`,
                      files: [file],
                  });
              } catch (error) {
                  console.error('Error sharing:', error);
                  toast({ variant: 'destructive', title: 'Share Error', description: 'Could not share the file.' });
              }
          } else {
              toast({ variant: 'destructive', title: 'Not Supported', description: 'Web Share API is not supported in your browser.' });
          }
      }
  };


  if (!product) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md w-full">
        <DialogHeader>
          <DialogTitle>Print Barcodes for {product.name}</DialogTitle>
          <DialogDescription>
            Specify how many barcode stickers you want to print.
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

        <div className="hidden">
            <div ref={printRef} className="print-grid">
                {Array.from({ length: quantity }).map((_, i) => (
                    <div key={i} className="barcode-item">
                        <p className="product-name">{product.name}</p>
                        <p className="product-sku">SKU: {product.sku}</p>
                        <Barcode value={product.barcode} />
                        <p className="product-price">BDT {product.sellPrice.toLocaleString()}</p>
                    </div>
                ))}
            </div>
        </div>
        
        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <div className="flex w-full flex-col sm:flex-row sm:w-auto sm:justify-end gap-2">
            <Button onClick={handleDownload} variant="secondary">
              <Download className="mr-2 h-4 w-4" /> Download
            </Button>
            {navigator.share && (
            <Button onClick={handleShare} variant="secondary">
              <Share2 className="mr-2 h-4 w-4" /> Share
            </Button>
            )}
            <Button onClick={handlePrint}>
              <Printer className="mr-2 h-4 w-4" /> Print
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
