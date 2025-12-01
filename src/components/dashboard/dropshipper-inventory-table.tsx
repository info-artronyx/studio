'use client';
import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, Link2 } from 'lucide-react';
import type { InventoryItem } from '@/types';
import Image from 'next/image';

type DropshipperInventoryTableProps = {
  inventory: InventoryItem[];
};

export default function DropshipperInventoryTable({ inventory }: DropshipperInventoryTableProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredInventory = useMemo(() => {
    const dropshipProducts = inventory.filter(item => item.isDropship);
    if (!searchQuery) return dropshipProducts;

    const lowercasedQuery = searchQuery.toLowerCase();
    return dropshipProducts.filter(item =>
        item.name.toLowerCase().includes(lowercasedQuery) ||
        (item.sku && item.sku.toLowerCase().includes(lowercasedQuery))
    );
  }, [inventory, searchQuery]);

  const renderCell = (item: InventoryItem, field: keyof InventoryItem) => {
    const value = item[field];
    if (field === 'imageUrl') return <Image src={value as string || 'https://placehold.co/400x400.png'} alt={item.name} width={40} height={40} className="rounded-md object-cover" />;
    if (['purchasePrice', 'sellPrice', 'priceToReseller'].includes(field as string)) return value ? `BDT ${Number(value).toLocaleString()}` : <span className="text-muted-foreground">N/A</span>;
    if (field === 'websiteUrl') return value ? <a href={value as string} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline"><Link2 className="inline h-4 w-4" /></a> : null;
    if(field === 'quantity') {
        if(Number(value) > 0) return <span className="text-green-600 font-semibold">In Stock</span>
        return <span className="text-red-600 font-semibold">Out of Stock</span>
    }
    return value;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Available Products</CardTitle>
        <CardDescription>Browse all products available for dropshipping.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
            <div className="relative w-full sm:max-w-xs">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                    placeholder="Search products..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8"
                />
            </div>
        </div>
        <div className="relative max-h-[65vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card/80 backdrop-blur-sm">
              <TableRow>
                <TableHead className="w-[60px]">Image</TableHead>
                <TableHead>Product Name</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead className="text-right">Stock Status</TableHead>
                <TableHead className="text-right">Your Price</TableHead>
                <TableHead className="text-right">Sell Price</TableHead>
                <TableHead>Link</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInventory.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{renderCell(item, 'imageUrl')}</TableCell>
                  <TableCell className="font-medium">{renderCell(item, 'name')}</TableCell>
                  <TableCell>{renderCell(item, 'sku')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'quantity')}</TableCell>
                  <TableCell className="text-right font-bold text-primary">{renderCell(item, 'priceToReseller')}</TableCell>
                  <TableCell className="text-right">{renderCell(item, 'sellPrice')}</TableCell>
                  <TableCell>{renderCell(item, 'websiteUrl')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
