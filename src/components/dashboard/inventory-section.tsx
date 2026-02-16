
'use client';
import { useState, useRef, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, Barcode, Upload, Link2, Search, FileDown, Settings, MoreHorizontal, Printer } from 'lucide-react';
import type { InventoryItem } from '@/types';
import { useToast } from "@/hooks/use-toast";
import Image from 'next/image';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import BarcodePrintDialog from './barcode-print-dialog';
import { Label } from '../ui/label';
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, writeBatch, getDocs, query, where, updateDoc } from 'firebase/firestore';
import { Checkbox } from '../ui/checkbox';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import jsbarcode from 'jsbarcode';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { ScrollArea } from '../ui/scroll-area';
import dynamic from 'next/dynamic';

const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p className="text-[10px] p-2 font-black uppercase tracking-widest animate-pulse">Initializing...</p>,
});

type InventorySectionProps = {
  inventory: InventoryItem[];
  setInventory: React.Dispatch<React.SetStateAction<InventoryItem[]>>;
};

export default function InventorySection({ inventory, setInventory }: InventorySectionProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [newProduct, setNewProduct] = useState({ name: '', sku: '', barcode: '', quantity: '', purchasePrice: '', sellPrice: '', imageUrl: '', websiteUrl: '', priceToReseller: '' });
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<InventoryItem> | null>(null);
  const [productToPrint, setProductToPrint] = useState<InventoryItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'inStock' | 'outOfStock' | 'dropship'>('all');
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get('add-product') === 'true') {
      setIsAddDialogOpen(true);
      const params = new URLSearchParams(searchParams.toString());
      params.delete('add-product');
      router.replace(`?${params.toString()}`);
    }
  }, [searchParams, router]);

  const filteredInventory = useMemo(() => {
    let filtered = inventory;
    if (stockFilter === 'inStock') filtered = filtered.filter(item => item.quantity > 0);
    else if (stockFilter === 'outOfStock') filtered = filtered.filter(item => item.quantity <= 0);
    else if (stockFilter === 'dropship') filtered = filtered.filter(item => item.isDropship);

    if (searchQuery) {
        const q = searchQuery.toLowerCase();
        filtered = filtered.filter(item =>
            item.name.toLowerCase().includes(q) ||
            item.sku.toLowerCase().includes(q) ||
            item.barcode.toLowerCase().includes(q)
        );
    }
    return filtered;
  }, [inventory, searchQuery, stockFilter]);

  const isAllSelected = filteredInventory.length > 0 && selectedRows.length === filteredInventory.length;

  const handleSelectAll = (checked: boolean) => {
    if (checked) setSelectedRows(filteredInventory.map(o => o.id));
    else setSelectedRows([]);
  };

  const handleRowSelect = (id: string, checked: boolean) => {
      if (checked) setSelectedRows(prev => [...prev, id]);
      else setSelectedRows(prev => prev.filter(rowId => rowId !== id));
  };

  const handleAddProduct = async () => {
    const quantity = parseInt(newProduct.quantity, 10);
    const buy = parseFloat(newProduct.purchasePrice);
    const sell = parseFloat(newProduct.sellPrice);
    if (!newProduct.name || !newProduct.sku || isNaN(quantity)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill required fields.' });
      return;
    }
    const productData: Omit<InventoryItem, 'id'> = { 
        name: newProduct.name,
        sku: newProduct.sku,
        barcode: newProduct.barcode || newProduct.sku,
        quantity,
        purchasePrice: buy || 0,
        sellPrice: sell || 0,
        priceToReseller: parseFloat(newProduct.priceToReseller) || undefined,
        isDropship: false,
        imageUrl: newProduct.imageUrl || 'https://placehold.co/400x400.png',
        websiteUrl: newProduct.websiteUrl,
    };
    await addDoc(collection(db, "inventory"), productData);
    setNewProduct({ name: '', sku: '', barcode: '', quantity: '', purchasePrice: '', sellPrice: '', imageUrl: '', websiteUrl: '', priceToReseller: '' });
    setIsAddDialogOpen(false);
    toast({ title: 'Success', description: 'Product added.' });
  };
  
  const handleDelete = async (id: string) => {
    await deleteDoc(doc(db, "inventory", id));
    toast({ variant: 'destructive', title: "Deleted" });
  };
  
  const handleBulkDelete = async () => {
      const batch = writeBatch(db);
      selectedRows.forEach(id => batch.delete(doc(db, "inventory", id)));
      await batch.commit();
      setSelectedRows([]);
      toast({ variant: 'destructive', title: "Deleted", description: `${selectedRows.length} items removed.` });
  };

  const handleSave = async () => {
      if (!currentRowData || !editingRowId) return;
      await setDoc(doc(db, "inventory", editingRowId), currentRowData as InventoryItem);
      setEditingRowId(null);
      setCurrentRowData(null);
      toast({ title: "Success" });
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
            const json: any[] = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
            const batch = writeBatch(db);
            for (const row of json) {
                const sku = row['SKU']?.toString().trim();
                if (!sku) continue;
                const productData: Partial<InventoryItem> = {
                    name: row['Name'] || row['Product Name'] || '',
                    sku: sku,
                    quantity: parseInt(row['Stock'] || row['Quantity'], 10) || 0,
                    purchasePrice: parseFloat(row['Purchase Price']) || 0,
                    sellPrice: parseFloat(row['Sale Price']) || 0,
                    isDropship: !!row['Is Dropship'],
                    imageUrl: row['Images']?.split(',')[0].trim() || 'https://placehold.co/400x400.png',
                    barcode: row['Barcode'] || sku,
                };
                const existing = await getDocs(query(collection(db, "inventory"), where("sku", "==", sku)));
                if (existing.empty) batch.set(doc(collection(db, "inventory")), productData);
                else batch.update(existing.docs[0].ref, productData);
            }
            await batch.commit();
            toast({ title: "Success", description: "Bulk import complete." });
        } catch (error) { toast({ variant: 'destructive', title: 'Import Failed' }); }
    };
    reader.readAsArrayBuffer(file);
  };

  const renderCell = (item: InventoryItem, field: keyof InventoryItem) => {
    const isEditing = editingRowId === item.id;
    const value = isEditing && currentRowData ? currentRowData[field] : item[field];
    if (isEditing) {
        if (['quantity', 'purchasePrice', 'sellPrice', 'priceToReseller'].includes(field)) return <Input type="number" value={value as number || ''} onChange={(e) => handleChange(field, parseFloat(e.target.value))} className="h-8" />;
        if (field === 'isDropship') return <Checkbox checked={!!value} onCheckedChange={(c) => handleChange(field, !!c)} />;
        if (['name', 'sku', 'barcode', 'imageUrl', 'websiteUrl'].includes(field)) return <Input value={value as string} onChange={(e) => handleChange(field as any, e.target.value)} className="h-8" />;
    }
    if (field === 'isDropship') return <Checkbox checked={!!value} onCheckedChange={(c) => updateDoc(doc(db, 'inventory', item.id), { isDropship: !!c })} />;
    if (field === 'imageUrl') return <Image src={value as string || 'https://placehold.co/400x400.png'} alt="" width={40} height={40} className="rounded-md object-cover" />;
    if (['purchasePrice', 'sellPrice', 'priceToReseller'].includes(field)) return value ? `৳${Number(value).toLocaleString()}` : '-';
    if (field === 'barcode') return <div className="flex items-center gap-2"><Barcode className="h-4 w-4 opacity-50" /><span>{value}</span></div>;
    if (field === 'websiteUrl') return value ? <a href={value as string} target="_blank" rel="noopener noreferrer" className="text-primary"><Link2 className="h-4 w-4" /></a> : null;
    return value;
  };

  return (
    <>
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div><CardTitle>Inventory Hub</CardTitle><CardDescription>Stock and asset management.</CardDescription></div>
        <div className="flex gap-2">
            <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".xlsx, .csv" />
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="hidden sm:flex"><Upload className="mr-2 h-4 w-4"/> Import</Button>
            <Button size="sm" onClick={() => setIsAddDialogOpen(true)}><PlusCircle className="mr-2 h-4 w-4" /> Add Product</Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex flex-col sm:flex-row gap-4">
            <div className="relative flex-grow flex gap-2">
                <div className="relative flex-grow"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search hub..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-8" /></div>
                <Button variant="outline" size="icon" onClick={() => setIsScannerOpen(true)}><Barcode className="h-4 w-4" /></Button>
            </div>
            <div className="flex items-center gap-1 rounded-md bg-muted p-1 overflow-x-auto">
                <Button variant={stockFilter === 'all' ? 'secondary' : 'ghost'} size="sm" onClick={() => setStockFilter('all')}>All</Button>
                <Button variant={stockFilter === 'inStock' ? 'secondary' : 'ghost'} size="sm" onClick={() => setStockFilter('inStock')}>In Stock</Button>
                <Button variant={stockFilter === 'dropship' ? 'secondary' : 'ghost'} size="sm" onClick={() => setStockFilter('dropship')}>Drop Products</Button>
            </div>
        </div>
        <div className="relative max-h-[65vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card/80 backdrop-blur-sm">
              <TableRow>
                <TableHead className="w-[40px]"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} /></TableHead>
                <TableHead className="w-[60px]">Img</TableHead><TableHead>Product Name</TableHead><TableHead>SKU</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Buy</TableHead><TableHead className="text-right">Sell</TableHead><TableHead className="text-right pr-4">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInventory.map((item) => (
                <TableRow key={item.id} data-state={selectedRows.includes(item.id) ? 'selected' : ''}>
                  <TableCell><Checkbox checked={selectedRows.includes(item.id)} onCheckedChange={(c) => handleRowSelect(item.id, !!c)} /></TableCell>
                  <TableCell>{renderCell(item, 'imageUrl')}</TableCell>
                  <TableCell className="font-bold">{renderCell(item, 'name')}</TableCell>
                  <TableCell className="text-xs font-mono">{renderCell(item, 'sku')}</TableCell>
                  <TableCell className="text-right font-bold">{renderCell(item, 'quantity')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'purchasePrice')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'sellPrice')}</TableCell>
                  <TableCell className="text-right">
                     {editingRowId === item.id ? (
                        <div className="flex gap-1 justify-end"><Button variant="ghost" size="icon" onClick={handleSave}><Save className="h-4 w-4 text-green-600" /></Button><Button variant="ghost" size="icon" onClick={handleCancel}><XCircle className="h-4 w-4 text-red-600" /></Button></div>
                    ) : (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setProductToPrint(item)}><Printer className="mr-2 h-4 w-4" /> Barcode</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleEdit(item)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleDelete(item.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>

    <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="max-w-2xl">
            <DialogHeader><DialogTitle>Register New Product</DialogTitle><DialogDescription>Entry a new item into inventory.</DialogDescription></DialogHeader>
            <ScrollArea className="max-h-[70vh] pr-4">
                <div className="grid gap-4 py-4">
                    <div className="space-y-2"><Label>Product Name*</Label><Input value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} /></div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2"><Label>SKU*</Label><Input value={newProduct.sku} onChange={e => setNewProduct({...newProduct, sku: e.target.value})} /></div>
                        <div className="space-y-2"><Label>Barcode</Label><Input placeholder="Optional" value={newProduct.barcode} onChange={e => setNewProduct({...newProduct, barcode: e.target.value})} /></div>
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                        <div className="space-y-2"><Label>Initial Stock*</Label><Input type="number" value={newProduct.quantity} onChange={e => setNewProduct({...newProduct, quantity: e.target.value})} /></div>
                        <div className="space-y-2"><Label>Buy Price*</Label><Input type="number" value={newProduct.purchasePrice} onChange={e => setNewProduct({...newProduct, purchasePrice: e.target.value})} /></div>
                        <div className="space-y-2"><Label>Sell Price*</Label><Input type="number" value={newProduct.sellPrice} onChange={e => setNewProduct({...newProduct, sellPrice: e.target.value})} /></div>
                    </div>
                    <div className="space-y-2"><Label>Image URL</Label><Input value={newProduct.imageUrl} onChange={e => setNewProduct({...newProduct, imageUrl: e.target.value})} /></div>
                </div>
            </ScrollArea>
            <DialogFooter>
                <DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose>
                <Button onClick={handleAddProduct}>Create Product</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

    {productToPrint && <BarcodePrintDialog isOpen={!!productToPrint} onOpenChange={() => setProductToPrint(null)} product={productToPrint} />}
    {isScannerOpen && <BarcodeScannerDialog isOpen={isScannerOpen} onOpenChange={setIsScannerOpen} onScan={onBarcodeScanned} />}
    </>
  );
}
