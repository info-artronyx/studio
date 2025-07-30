
'use client';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, Barcode, Upload, Link2 } from 'lucide-react';
import type { InventoryItem } from '@/types';
import { useToast } from "@/hooks/use-toast";
import Image from 'next/image';

type InventorySectionProps = {
  inventory: InventoryItem[];
  setInventory: React.Dispatch<React.SetStateAction<InventoryItem[]>>;
};

export default function InventorySection({ inventory, setInventory }: InventorySectionProps) {
  const [newProduct, setNewProduct] = useState({ name: '', sku: '', barcode: '', quantity: '', purchasePrice: '', sellPrice: '', imageUrl: '', websiteUrl: '' });
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<InventoryItem> | null>(null);
  const { toast } = useToast();

  const handleAddProduct = () => {
    const quantity = parseInt(newProduct.quantity, 10);
    const purchasePrice = parseFloat(newProduct.purchasePrice);
    const sellPrice = parseFloat(newProduct.sellPrice);

    if (!newProduct.name || !newProduct.sku || isNaN(quantity) || isNaN(purchasePrice) || isNaN(sellPrice)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill all required fields with valid data.' });
      return;
    }
    const newId = `inv-${Date.now()}`;
    setInventory(prev => [...prev, { 
        id: newId, 
        name: newProduct.name,
        sku: newProduct.sku,
        barcode: newProduct.barcode,
        quantity,
        purchasePrice,
        sellPrice,
        imageUrl: newProduct.imageUrl || 'https://placehold.co/400x400.png',
        websiteUrl: newProduct.websiteUrl,
    }]);
    setNewProduct({ name: '', sku: '', barcode: '', quantity: '', purchasePrice: '', sellPrice: '', imageUrl: '', websiteUrl: '' });
    toast({ title: 'Success', description: 'Product added to inventory.' });
  };
  
  const handleDelete = (id: string) => {
    setInventory(prev => prev.filter(e => e.id !== id));
    toast({ variant: 'destructive', title: "Deleted", description: "Product has been removed from inventory." });
  };

  const handleEdit = (item: InventoryItem) => {
    setEditingRowId(item.id);
    setCurrentRowData(item);
  };

  const handleCancel = () => {
    setEditingRowId(null);
    setCurrentRowData(null);
  };

  const handleSave = () => {
      if (!currentRowData || !editingRowId) return;
      setInventory(prev => prev.map(e => e.id === editingRowId ? (currentRowData as InventoryItem) : e));
      setEditingRowId(null);
      setCurrentRowData(null);
      toast({ title: "Success", description: "Inventory item updated successfully." });
  };

  const handleChange = (field: keyof InventoryItem, value: any) => {
      if (!currentRowData) return;
      setCurrentRowData({ ...currentRowData, [field]: value });
  };
  
  const renderCell = (item: InventoryItem, field: keyof InventoryItem) => {
    const isEditing = editingRowId === item.id;
    const value = isEditing && currentRowData ? currentRowData[field] : item[field];

    if (isEditing) {
        if (field === 'quantity') return <Input type="number" value={value as number} onChange={(e) => handleChange('quantity', parseInt(e.target.value, 10) || 0)} className="h-8" />;
        if (field === 'purchasePrice' || field === 'sellPrice') return <Input type="number" value={value as number} onChange={(e) => handleChange(field, parseFloat(e.target.value) || 0)} className="h-8" />;
        if (['name', 'sku', 'barcode', 'imageUrl', 'websiteUrl'].includes(field)) return <Input value={value as string} onChange={(e) => handleChange(field as keyof InventoryItem, e.target.value)} className="h-8" />;
    }
    
    if (field === 'imageUrl') return <Image src={value as string || 'https://placehold.co/400x400.png'} alt={item.name} width={40} height={40} className="rounded-md object-cover" data-ai-hint="product image" />;
    if (field === 'purchasePrice' || field === 'sellPrice') return `BDT ${Number(value).toLocaleString()}`;
    if (field === 'barcode') return <div className="flex items-center gap-2"><Barcode className="h-4 w-4 text-muted-foreground" /><span>{value}</span></div>
    if (field === 'websiteUrl') return value ? <a href={value as string} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline"><Link2 className="inline h-4 w-4" /></a> : null;
    return value;
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <div>
            <CardTitle>Inventory Management</CardTitle>
            <CardDescription>Track and manage your product stock. You can import from WooCommerce.</CardDescription>
          </div>
          <Button variant="outline"><Upload className="mr-2 h-4 w-4"/> Import from WooCommerce</Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6 p-4 border rounded-lg">
           <Input placeholder="Product Name" value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} />
           <Input placeholder="SKU" value={newProduct.sku} onChange={e => setNewProduct({...newProduct, sku: e.target.value})} />
           <Input type="number" placeholder="Quantity" value={newProduct.quantity} onChange={e => setNewProduct({...newProduct, quantity: e.target.value})} />
           <Input type="number" placeholder="Purchase Price" value={newProduct.purchasePrice} onChange={e => setNewProduct({...newProduct, purchasePrice: e.target.value})} />
           <Input type="number" placeholder="Sell Price" value={newProduct.sellPrice} onChange={e => setNewProduct({...newProduct, sellPrice: e.target.value})} />
           <Input placeholder="Barcode (Optional)" value={newProduct.barcode} onChange={e => setNewProduct({...newProduct, barcode: e.target.value})} />
           <Input placeholder="Image URL (Optional)" value={newProduct.imageUrl} onChange={e => setNewProduct({...newProduct, imageUrl: e.target.value})} />
           <Input placeholder="Website URL (Optional)" value={newProduct.websiteUrl} onChange={e => setNewProduct({...newProduct, websiteUrl: e.target.value})} />
           <Button onClick={handleAddProduct} className="col-span-1 sm:col-span-2 lg:col-span-3">
            <PlusCircle className="mr-2 h-4 w-4" /> Add Product to Listing
          </Button>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[60px]">Image</TableHead>
                <TableHead>Product Name</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Barcode</TableHead>
                <TableHead>Website</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="text-right">Purchase Price</TableHead>
                <TableHead className="text-right">Sell Price</TableHead>
                <TableHead className="w-[100px] text-right"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {inventory.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{renderCell(item, 'imageUrl')}</TableCell>
                  <TableCell className="font-medium">{renderCell(item, 'name')}</TableCell>
                  <TableCell>{renderCell(item, 'sku')}</TableCell>
                  <TableCell>{renderCell(item, 'barcode')}</TableCell>
                  <TableCell>{renderCell(item, 'websiteUrl')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'quantity')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'purchasePrice')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'sellPrice')}</TableCell>
                  <TableCell className="text-right">
                     {editingRowId === item.id ? (
                        <div className="flex items-center gap-1 justify-end">
                            <Button variant="ghost" size="icon" onClick={handleSave}><Save className="h-4 w-4 text-green-600" /></Button>
                            <Button variant="ghost" size="icon" onClick={handleCancel}><XCircle className="h-4 w-4 text-red-600" /></Button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-1 justify-end">
                            <Button variant="ghost" size="icon" onClick={() => handleEdit(item)}><Edit className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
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
  );
}
