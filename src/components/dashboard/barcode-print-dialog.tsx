
'use client';
import { useRef, useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Printer } from 'lucide-react';
import type { InventoryItem } from '@/types';
import jsbarcode from 'jsbarcode';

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
            @page {
                size: A4;
                margin: 10mm;
            }
            body {
                margin: 0;
                font-family: sans-serif;
            }
            .print-grid {
                display: grid;
                grid-template-columns: repeat(3, 1fr);
                gap: 16px;
                padding: 4px;
            }
            .barcode-item {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                padding: 8px;
                border: 1px dashed #999;
                page-break-inside: avoid;
            }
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

    // Use a timeout to ensure all content and styles are loaded
    setTimeout(() => {
        printWindow.print();
        printWindow.close();
    }, 500);
  };


  if (!product) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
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
            <div ref={printRef}>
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
