'use client';
import { useState, useMemo } from 'react';
import type { InventoryItem } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search } from 'lucide-react';
import Image from 'next/image';

type DropshipperInventoryTableProps = {
  inventory: InventoryItem[];
};

export default function DropshipperInventoryTable({ inventory }: DropshipperInventoryTableProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredInventory = useMemo(() => {
    let filtered = inventory.filter(item => item.isDropship);
    if (searchQuery) {
      const lowercasedQuery = searchQuery.toLowerCase();
      filtered = filtered.filter(item =>
        item.name.toLowerCase().includes(lowercasedQuery) ||
        item.sku.toLowerCase().includes(lowercasedQuery)
      );
    }
    return filtered;
  }, [inventory, searchQuery]);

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
        <div className="relative max-h-[70vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card/80 backdrop-blur-sm">
              <TableRow>
                <TableHead className="w-[80px]">Image</TableHead>
                <TableHead>Product Name</TableHead>
                <TableHead className="text-right">Sell Price</TableHead>
                <TableHead className="text-right">Drop Price</TableHead>
                <TableHead>Availability</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInventory.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Image
                      src={item.imageUrl || 'https://placehold.co/400x400.png'}
                      alt={item.name}
                      width={40}
                      height={40}
                      className="rounded-md object-cover"
                    />
                  </TableCell>
                  <TableCell className="font-medium">{item.name}</TableCell>
                  <TableCell className="text-right font-semibold">BDT {item.sellPrice.toLocaleString()}</TableCell>
                  <TableCell className="text-right font-semibold text-primary">BDT {(item.priceToReseller || item.purchasePrice).toLocaleString()}</TableCell>
                  <TableCell>
                    <span className={`px-2 py-1 text-xs font-medium rounded-full ${item.quantity > 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {item.quantity > 0 ? 'In Stock' : 'Out of Stock'}
                    </span>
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
