'use client';
import { useState, useRef, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, Barcode, Upload, Link2, Printer, Search, FileDown, Briefcase, X, Settings } from 'lucide-react';
import type { InventoryItem } from '@/types';
import { useToast } from "@/hooks/use-toast";
import Image from 'next/image';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import BarcodePrintDialog from './barcode-print-dialog';
import { Label } from '../ui/label';
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, writeBatch, getDocs, query, orderBy, limit, where, updateDoc } from 'firebase/firestore';
import { Checkbox } from '../ui/checkbox';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import jsbarcode from 'jsbarcode';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import dynamic from 'next/dynamic';

const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p className="text-[10px] p-2 font-black uppercase tracking-widest animate-pulse">Initializing Scanner...</p>,
});


type InventorySectionProps = {
  inventory: InventoryItem[];
  setInventory: React.Dispatch<React.SetStateAction<InventoryItem[]>>;
};

export default function InventorySection({ inventory, setInventory }: InventorySectionProps) {
  const [newProduct, setNewProduct] = useState({ name: '', sku: '', barcode: '', quantity: '', purchasePrice: '', sellPrice: '', imageUrl: '', websiteUrl: '', priceToReseller: '' });
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<InventoryItem> | null>(null);
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [productToPrint, setProductToPrint] = useState<InventoryItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'inStock' | 'outOfStock' | 'dropship'>('all');
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const filteredInventory = useMemo(() => {
    let filtered = inventory;

    if (stockFilter === 'inStock') {
        filtered = filtered.filter(item => item.quantity > 0);
    } else if (stockFilter === 'outOfStock') {
        filtered = filtered.filter(item => item.quantity <= 0);
    } else if (stockFilter === 'dropship') {
        filtered = filtered.filter(item => item.isDropship);
    }

    if (searchQuery) {
        const lowercasedQuery = searchQuery.toLowerCase();
        filtered = filtered.filter(item =>
            item.name.toLowerCase().includes(lowercasedQuery) ||
            item.sku.toLowerCase().includes(lowercasedQuery) ||
            item.barcode.toLowerCase().includes(lowercasedQuery)
        );
    }
    return filtered;
  }, [inventory, searchQuery, stockFilter]);

  const isAllSelected = useMemo(() => filteredInventory.length > 0 && selectedRows.length === filteredInventory.length, [filteredInventory, selectedRows]);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
        setSelectedRows(filteredInventory.map(o => o.id));
    } else {
        setSelectedRows([]);
    }
  };

  const handleRowSelect = (id: string, checked: boolean) => {
      if (checked) {
          setSelectedRows(prev => [...prev, id]);
      } else {
          setSelectedRows(prev => prev.filter(rowId => rowId !== id));
      }
  };

  const handleAddProduct = async () => {
    const quantity = parseInt(newProduct.quantity, 10);
    const purchasePrice = parseFloat(newProduct.purchasePrice);
    const sellPrice = parseFloat(newProduct.sellPrice);
    const priceToReseller = parseFloat(newProduct.priceToReseller);

    if (!newProduct.name || !newProduct.sku || isNaN(quantity) || isNaN(purchasePrice) || isNaN(sellPrice)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill all required fields with valid data.' });
      return;
    }
    const barcode = newProduct.barcode || newProduct.sku;

    const newProductData: Omit<InventoryItem, 'id'> = { 
        name: newProduct.name,
        sku: newProduct.sku,
        barcode: barcode,
        quantity,
        purchasePrice,
        sellPrice,
        priceToReseller: isNaN(priceToReseller) ? undefined : priceToReseller,
        isDropship: false,
        imageUrl: newProduct.imageUrl || 'https://placehold.co/400x400.png',
        websiteUrl: newProduct.websiteUrl,
    };
    
    await addDoc(collection(db, "inventory"), newProductData);

    setNewProduct({ name: '', sku: '', barcode: '', quantity: '', purchasePrice: '', sellPrice: '', imageUrl: '', websiteUrl: '', priceToReseller: '' });
    toast({ title: 'Success', description: 'Product added to inventory.' });
  };
  
  const handleDelete = async (id: string) => {
    await deleteDoc(doc(db, "inventory", id));
    toast({ variant: 'destructive', title: "Deleted", description: "Product has been removed from inventory." });
  };
  
  const handleBulkDelete = async () => {
      const batch = writeBatch(db);
      selectedRows.forEach(id => {
          batch.delete(doc(db, "inventory", id));
      });
      await batch.commit();
      setSelectedRows([]);
      toast({ variant: 'destructive', title: "Deleted", description: `${selectedRows.length} products have been removed.` });
  };
  
  const handleBulkMarkDropship = async (isDropship: boolean) => {
      const batch = writeBatch(db);
      selectedRows.forEach(id => {
          const docRef = doc(db, "inventory", id);
          batch.update(docRef, { isDropship });
      });
      await batch.commit();
      setSelectedRows([]);
      toast({ title: "Update Successful", description: `${selectedRows.length} products have been ${isDropship ? 'marked' : 'unmarked'} as drop products.` });
  }

  const handleEdit = (item: InventoryItem) => {
    setEditingRowId(item.id);
    setCurrentRowData(item);
  };

  const handleCancel = () => {
    setEditingRowId(null);
    setCurrentRowData(null);
  };

  const handleSave = async () => {
      if (!currentRowData || !editingRowId) return;
      const { id, ...dataToSave } = currentRowData as InventoryItem;
      await setDoc(doc(db, "inventory", id), dataToSave);
      
      setEditingRowId(null);
      setCurrentRowData(null);
      toast({ title: "Success", description: "Inventory item updated successfully." });
  };

  const handleChange = (field: keyof InventoryItem, value: any) => {
      if (!currentRowData) return;
      setCurrentRowData({ ...currentRowData, [field]: value });
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = new Uint8Array(e.target?.result as ArrayBuffer);
            const workbook = XLSX.read(data, { type: 'array' });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const json: any[] = XLSX.utils.sheet_to_json(worksheet);

            const inventoryCollection = collection(db, "inventory");
            const batch = writeBatch(db);

            for (const row of json) {
                const sku = row['SKU']?.toString().trim();
                if (!sku) continue; 

                const sellPrice = parseFloat(row['Sale Price']) || parseFloat(row['Regular price']) || 0;
                const purchasePrice = parseFloat(row['Purchase Price']) || parseFloat(row['Cost Price']) || 0;
                const priceToReseller = parseFloat(row['Reseller Price']) || parseFloat(row['Drop Price']) || undefined;
                
                const productData: Partial<InventoryItem> = {
                    name: row['Name'] || row['Product Name'] || '',
                    sku: sku,
                    quantity: parseInt(row['Stock'] || row['Quantity'], 10) || 0,
                    purchasePrice: purchasePrice,
                    sellPrice: sellPrice,
                    priceToReseller: priceToReseller,
                    isDropship: row['Is Dropship'] === 'TRUE' || row['Is Dropship'] === true,
                    imageUrl: row['Images']?.split(',')[0].trim() || 'https://placehold.co/400x400.png',
                    barcode: row['Barcode']?.toString().trim() || sku,
                    websiteUrl: row['Website URL'] || '',
                };

                if (productData.name) {
                    const existingProductQuery = query(inventoryCollection, where("sku", "==", sku));
                    const existingDocs = await getDocs(existingProductQuery);

                    if (existingDocs.empty) {
                        const docRef = doc(inventoryCollection);
                        batch.set(docRef, productData);
                    } else {
                        const docRef = existingDocs.docs[0].ref;
                        batch.update(docRef, productData);
                    }
                }
            }

            await batch.commit();
            toast({ title: "Success", description: `${json.length} products processed.` });
        } catch (error) {
            console.error("Error parsing Excel file", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to parse the Excel file.' });
        } finally {
            if(fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };
    reader.readAsArrayBuffer(file);
  };
  
    const handleExportPriceListPdf = () => {
        const selectedProducts = inventory.filter(item => selectedRows.includes(item.id));
        if (selectedProducts.length === 0) {
            toast({ variant: 'destructive', title: 'No Products Selected', description: 'Please select products to export.' });
            return;
        }
        const fileName = `Quotation_List_ARTRONYX_${new Date().toISOString().split('T')[0]}.pdf`;

        const doc = new jsPDF('p', 'mm', 'a4');
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const margin = 15;

        // Header
        doc.setFillColor(245, 245, 245);
        doc.rect(0, 0, pageWidth, 55, 'F');
        doc.setFontSize(20);
        doc.setFont('helvetica', 'bold');
        doc.text("ARTRONYX Product Quotation List", pageWidth / 2, 20, { align: 'center' });
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text("Date: _________________________", margin, 35);
        doc.text("Supplier Name: ________________________________________________", margin, 42);
        doc.text("Contact Number: _______________________________________________", margin, 49);

        // Table
        const tableColumn = ["Product Name", "Barcode", "Rate", "Qty", "Price"];
        const tableRows: any[][] = [];
        const barcodeCanvas = document.createElement('canvas');

        selectedProducts.forEach(product => {
            let barcodeImage = '';
            if (product.barcode) {
                try {
                    jsbarcode(barcodeCanvas, product.barcode, {
                        format: "CODE128",
                        displayValue: false,
                        width: 1,
                        height: 20,
                        margin: 0,
                    });
                    barcodeImage = barcodeCanvas.toDataURL('image/png');
                } catch (e) {
                    console.error("Barcode generation failed for", product.barcode, e);
                }
            }
            
            const productData = [
                product.name,
                { image: barcodeImage, width: 25, height: 8 },
                '', // Rate
                '', // Qty
                ''  // Price
            ];
            tableRows.push(productData);
        });
        
        let finalY = 60;

        (doc as any).autoTable({
            head: [tableColumn],
            body: tableRows,
            startY: finalY,
            theme: 'grid',
            margin: { left: margin, right: margin },
            headStyles: { fillColor: [40, 40, 40], textColor: 255, fontStyle: 'bold', halign: 'center' },
            styles: { cellPadding: 2, fontSize: 9, minCellHeight: 11, valign: 'middle' },
            columnStyles: {
                0: { cellWidth: 'auto' }, 
                1: { cellWidth: 30, halign: 'center' }, 
                2: { cellWidth: 25 }, 
                3: { cellWidth: 15, halign: 'center' },
                4: { cellWidth: 25 }, 
            },
            didDrawCell: (data: any) => {
              if (data.column.index === 1 && data.cell.section === 'body' && data.cell.raw.image) {
                  doc.addImage(data.cell.raw.image, 'PNG', data.cell.x + 2.5, data.cell.y + 1.5, data.cell.raw.width, data.cell.raw.height);
              }
            },
            didDrawPage: (data: any) => {
              finalY = data.cursor.y;
            }
        });

        // Fill remaining page with blank rows
        const rowHeight = 11.4; // Approximate height from minCellHeight + cellPadding
        const remainingSpace = pageHeight - finalY - margin; // Space left at bottom
        const blankRowsCount = Math.floor(remainingSpace / rowHeight);

        if (blankRowsCount > 0) {
            const blankRow = [['', '', '', '', '']];
            const blankRows = Array(blankRowsCount).fill(blankRow).flat();
             (doc as any).autoTable({
                body: blankRows,
                startY: finalY,
                theme: 'grid',
                margin: { left: margin, right: margin },
                styles: { cellPadding: 2, fontSize: 9, minCellHeight: 11 },
                 columnStyles: {
                    0: { cellWidth: 'auto' }, 
                    1: { cellWidth: 30 }, 
                    2: { cellWidth: 25 }, 
                    3: { cellWidth: 15 },
                    4: { cellWidth: 25 }, 
                },
            });
        }


        doc.save(fileName);
        toast({ title: 'PDF Exported', description: `${selectedProducts.length} products have been exported to a price list.` });
    };

    const onBarcodeScanned = (barcode: string) => {
        setSearchQuery(barcode);
        setIsScannerOpen(false);
        toast({ title: "Scanner Success", description: `Filtering by scanned barcode: ${barcode}` });
    };


  const renderCell = (item: InventoryItem, field: keyof InventoryItem) => {
    const isEditing = editingRowId === item.id;
    const value = isEditing && currentRowData ? currentRowData[field] : item[field];

    if (isEditing) {
        if (['quantity', 'purchasePrice', 'sellPrice', 'priceToReseller'].includes(field)) {
            return <Input type="number" value={value as number || ''} onChange={(e) => handleChange(field, parseFloat(e.target.value))} className="h-8" />;
        }
        if (field === 'isDropship') {
             return <Checkbox checked={!!value} onCheckedChange={(checked) => handleChange(field, checked)} />;
        }
        if (['name', 'sku', 'barcode', 'imageUrl', 'websiteUrl'].includes(field)) return <Input value={value as string} onChange={(e) => handleChange(field as keyof InventoryItem, e.target.value)} className="h-8" />;
    }
    
    if (field === 'isDropship') return <Checkbox checked={!!value} onCheckedChange={(checked) => updateDoc(doc(db, 'inventory', item.id), { isDropship: checked })} />;
    if (field === 'imageUrl') return <Image src={value as string || 'https://placehold.co/400x400.png'} alt={item.name} width={40} height={40} className="rounded-md object-cover" data-ai-hint="product image"/>;
    if (['purchasePrice', 'sellPrice', 'priceToReseller'].includes(field)) return value ? `BDT ${Number(value).toLocaleString()}` : <span className="text-muted-foreground">N/A</span>;
    if (field === 'barcode') return <div className="flex items-center gap-2"><Barcode className="h-4 w-4 text-muted-foreground" /><span>{value}</span></div>;
    if (field === 'websiteUrl') return value ? <a href={value as string} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline"><Link2 className="inline h-4 w-4" /></a> : null;
    return value;
  };

  return (
    <>
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle>Inventory Management</CardTitle>
            <CardDescription>Track and manage your product stock. You can import from Excel/CSV.</CardDescription>
          </div>
          <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".xlsx, .csv" />
          <Button variant="outline" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4"/> Import Products</Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4 mb-6 p-4 border rounded-lg">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="lg:col-span-2 space-y-2">
                    <Label htmlFor="productName">Product Name</Label>
                    <Input id="productName" placeholder="e.g., QuantumGlow Lamp" value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="sku">SKU</Label>
                    <Input id="sku" placeholder="e.g., QGL-001" value={newProduct.sku} onChange={e => setNewProduct({...newProduct, sku: e.target.value})} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="barcode">Barcode</Label>
                    <Input id="barcode" placeholder="Auto-generates from SKU" value={newProduct.barcode} onChange={e => setNewProduct({...newProduct, barcode: e.target.value})} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="quantity">Quantity</Label>
                    <Input id="quantity" type="number" placeholder="e.g., 50" value={newProduct.quantity} onChange={e => setNewProduct({...newProduct, quantity: e.target.value})} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="purchasePrice">Purchase Price (BDT)</Label>
                    <Input id="purchasePrice" type="number" placeholder="e.g., 500" value={newProduct.purchasePrice} onChange={e => setNewProduct({...newProduct, purchasePrice: e.target.value})} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="sellPrice">Sell Price (BDT)</Label>
                    <Input id="sellPrice" type="number" placeholder="e.g., 1000" value={newProduct.sellPrice} onChange={e => setNewProduct({...newProduct, sellPrice: e.target.value})} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="priceToReseller">Price to Reseller (BDT)</Label>
                    <Input id="priceToReseller" type="number" placeholder="e.g., 800" value={newProduct.priceToReseller} onChange={e => setNewProduct({...newProduct, priceToReseller: e.target.value})} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="imageUrl">Image URL</Label>
                    <Input id="imageUrl" placeholder="https://example.com/image.png" value={newProduct.imageUrl} onChange={e => setNewProduct({...newProduct, imageUrl: e.target.value})} />
                </div>
                <div className="lg:col-span-3 space-y-2">
                    <Label htmlFor="websiteUrl">Website URL</Label>
                    <Input id="websiteUrl" placeholder="https://artronyx.com/product/..." value={newProduct.websiteUrl} onChange={e => setNewProduct({...newProduct, websiteUrl: e.target.value})} />
                </div>
            </div>
           <Button onClick={handleAddProduct} className="w-full sm:w-auto">
                <PlusCircle className="mr-2 h-4 w-4" /> Add Product to Listing
            </Button>
        </div>
        <div className="mb-4 flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-4 flex-grow w-full">
                <div className="relative flex-grow w-full sm:w-auto flex gap-2">
                    <div className="relative flex-grow">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            type="search"
                            placeholder="Search name, SKU, or barcode..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="pl-8 w-full"
                        />
                    </div>
                    <Button variant="outline" size="icon" onClick={() => setIsScannerOpen(true)} className="shrink-0 bg-background/50">
                        <Barcode className="h-4 w-4" />
                    </Button>
                </div>
                <div className="flex items-center gap-1 rounded-md bg-muted p-1 flex-wrap">
                    <Button variant={stockFilter === 'all' ? 'secondary' : 'ghost'} size="sm" onClick={() => setStockFilter('all')} className="h-8 flex-shrink-0">All</Button>
                    <Button variant={stockFilter === 'inStock' ? 'secondary' : 'ghost'} size="sm" onClick={() => setStockFilter('inStock')} className="h-8 flex-shrink-0">In Stock</Button>
                    <Button variant={stockFilter === 'outOfStock' ? 'secondary' : 'ghost'} size="sm" onClick={() => setStockFilter('outOfStock')} className="h-8 flex-shrink-0">Out of Stock</Button>
                    <Button variant={stockFilter === 'dropship' ? 'secondary' : 'ghost'} size="sm" onClick={() => setStockFilter('dropship')} className="h-8 flex-shrink-0">Drop Products</Button>
                </div>
            </div>

             <div className="flex items-center gap-2">
                 {selectedRows.length > 0 && (
                    <>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm">
                                    <Settings className="mr-2 h-4 w-4" />
                                    Actions ({selectedRows.length})
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                                 <DropdownMenuItem onSelect={() => handleBulkMarkDropship(true)}>Mark as Drop Product</DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => handleBulkMarkDropship(false)}>Unmark as Drop Product</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onSelect={handleExportPriceListPdf}>Export Quotation</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                 <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive focus:text-destructive">Delete Selected</DropdownMenuItem>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                            <AlertDialogDescription>This action will permanently delete {selectedRows.length} product(s).</AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                            <AlertDialogAction onClick={handleBulkDelete} className="bg-destructive hover:bg-destructive/90">Yes, delete</AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </>
                 )}
            </div>
        </div>
        <div className="relative max-h-[65vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card/80 backdrop-blur-sm">
              <TableRow>
                 <TableHead>
                    <Checkbox
                        checked={isAllSelected}
                        onCheckedChange={(checked) => handleSelectAll(Boolean(checked))}
                        aria-label="Select all"
                    />
                </TableHead>
                <TableHead className="w-[60px]">Image</TableHead>
                <TableHead>Product Name</TableHead>
                <TableHead>Dropship?</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Barcode</TableHead>
                <TableHead>Website</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="text-right">Purchase Price</TableHead>
                <TableHead className="text-right">Sell Price</TableHead>
                <TableHead className="text-right">Reseller Price</TableHead>
                <TableHead className="w-[100px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInventory.map((item) => (
                <TableRow key={item.id} data-state={selectedRows.includes(item.id) ? 'selected' : ''}>
                  <TableCell>
                        <Checkbox
                            checked={selectedRows.includes(item.id)}
                            onCheckedChange={(checked) => handleRowSelect(item.id, Boolean(checked))}
                            aria-label="Select row"
                        />
                    </TableCell>
                  <TableCell>{renderCell(item, 'imageUrl')}</TableCell>
                  <TableCell className="font-medium">{renderCell(item, 'name')}</TableCell>
                  <TableCell>{renderCell(item, 'isDropship')}</TableCell>
                  <TableCell>{renderCell(item, 'sku')}</TableCell>
                  <TableCell>{renderCell(item, 'barcode')}</TableCell>
                  <TableCell>{renderCell(item, 'websiteUrl')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'quantity')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'purchasePrice')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'sellPrice')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'priceToReseller')}</TableCell>
                  <TableCell className="text-right">
                     {editingRowId === item.id ? (
                        <div className="flex items-center gap-1 justify-end">
                            <Button variant="ghost" size="icon" onClick={handleSave}><Save className="h-4 w-4 text-green-600" /></Button>
                            <Button variant="ghost" size="icon" onClick={handleCancel}><XCircle className="h-4 w-4 text-red-600" /></Button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-1 justify-end">
                            <Button variant="ghost" size="icon" title="Print Barcode" onClick={() => setProductToPrint(item)}><Printer className="h-4 w-4 text-blue-600" /></Button>
                            <Button variant="ghost" size="icon" title="Edit" onClick={() => handleEdit(item)}><Edit className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" title="Delete" onClick={() => handleDelete(item.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
    {productToPrint && (
        <BarcodePrintDialog
            isOpen={!!productToPrint}
            onOpenChange={(open) => !open && setProductToPrint(null)}
            product={productToPrint}
        />
    )}
    {isScannerOpen && (
        <BarcodeScannerDialog
            isOpen={isScannerOpen}
            onOpenChange={setIsScannerOpen}
            onScan={onBarcodeScanned}
        />
    )}
    </>
  );
}
