
'use client';
import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Printer } from 'lucide-react';
import type { InventoryItem } from '@/types';
import jsbarcode from 'jsbarcode';
import { useToast } from '@/hooks/use-toast';

type BarcodePrintDialogProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  product: InventoryItem | null;
};

export default function BarcodePrintDialog({ isOpen, onOpenChange, product }: BarcodePrintDialogProps) {
  const [quantity, setQuantity] = useState(12);
  const printContainerRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const handlePrint = () => {
    const sheet = printContainerRef.current;
    if (!sheet || !product) return;

    // Temporarily create barcodes for printing
    const barcodesToPrint = Array.from({ length: quantity });
    const barcodeElements = barcodesToPrint.map((_, i) => {
        const container = document.createElement('div');
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        container.style.alignItems = 'center';
        container.style.justifyContent = 'center';
        container.style.padding = '10px';
        container.style.border = '1px dashed #999';
        container.style.pageBreakInside = 'avoid';
        container.style.fontFamily = 'Poppins, sans-serif';
        container.style.background = 'white';

        const nameEl = document.createElement('p');
        nameEl.style.fontSize = '16px';
        nameEl.style.fontWeight = '600';
        nameEl.style.maxWidth = '100%';
        nameEl.style.textAlign = 'center';
        nameEl.style.marginBottom = '8px';
        nameEl.style.wordBreak = 'break-word';
        nameEl.innerText = product.name;

        const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        try {
            jsbarcode(svgEl, product.barcode, {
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
        
        const priceEl = document.createElement('p');
        priceEl.style.fontSize = '16px';
        priceEl.style.fontWeight = 'bold';
        priceEl.style.marginTop = '4px';
        priceEl.innerText = `BDT ${product.sellPrice.toLocaleString()}`;

        container.appendChild(nameEl);
        container.appendChild(svgEl);
        container.appendChild(priceEl);
        return container;
    });

    const printWindow = window.open('', '', 'height=1123,width=794');
    if (!printWindow) {
        toast({ variant: 'destructive', title: 'Print Error', description: 'Could not open print dialog. Please disable pop-up blocker.' });
        return;
    }

    printWindow.document.write('<html><head><title>Print Barcodes</title>');
    printWindow.document.write('<style>@page { size: A4; margin: 20mm; } body { margin: 0; }</style>');
    printWindow.document.write('</head><body>');
    
    const printContent = document.createElement('div');
    printContent.style.display = 'grid';
    printContent.style.gridTemplateColumns = 'repeat(3, 1fr)';
    printContent.style.gap = '20px';
    barcodeElements.forEach(el => printContent.appendChild(el));
    
    printWindow.document.body.appendChild(printContent);
    printWindow.document.write('</body></html>');
    
    printWindow.document.close();
    setTimeout(() => {
        printWindow.print();
        printWindow.close();
    }, 500);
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

        {/* This div is just for reference and not directly used for printing to avoid performance issues */}
        <div ref={printContainerRef} className="hidden"></div>
        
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
