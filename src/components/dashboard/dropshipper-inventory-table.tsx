
'use client';
import { useState, useMemo } from 'react';
import type { InventoryItem } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, View } from 'lucide-react';
import Image from 'next/image';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../ui/dialog';

type DropshipperInventoryTableProps = {
  inventory: InventoryItem[];
};

export default function DropshipperInventoryTable({ inventory }: DropshipperInventoryTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<InventoryItem | null>(null);

  const filteredInventory = useMemo(() => {
    let filtered = inventory.filter(item => item.isDropship);
    if (searchQuery) {
      const lowercasedQuery = searchQuery.toLowerCase();
      filtered = filtered.filter(item =>
        item.name.toLowerCase().includes(lowercasedQuery) ||
        (item.sku && item.sku.toLowerCase().includes(lowercasedQuery))
      );
    }
    return filtered;
  }, [inventory, searchQuery]);

  const handleViewClick = (item: InventoryItem) => {
    if (item.websiteUrl) {
      window.open(item.websiteUrl, '_blank');
    } else {
      setSelectedProduct(item);
    }
  };

  return (
    <>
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
                  <TableHead className="text-right">Actions</TableHead>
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
                    <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => handleViewClick(item)}>
                            <View className="mr-2 h-4 w-4" /> View
                        </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {selectedProduct && (
        <Dialog open={!!selectedProduct} onOpenChange={() => setSelectedProduct(null)}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{selectedProduct.name}</DialogTitle>
                    <DialogDescription>SKU: {selectedProduct.sku}</DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <div className="flex justify-center">
                        <Image src={selectedProduct.imageUrl || 'https://placehold.co/400x400.png'} alt={selectedProduct.name} width={200} height={200} className="rounded-lg object-cover" />
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                        <div className="font-medium text-muted-foreground">Sell Price:</div>
                        <div className="font-semibold text-right">BDT {selectedProduct.sellPrice.toLocaleString()}</div>

                        <div className="font-medium text-muted-foreground">Your Price (Drop):</div>
                        <div className="font-semibold text-right text-primary">BDT {(selectedProduct.priceToReseller || selectedProduct.purchasePrice).toLocaleString()}</div>

                        <div className="font-medium text-muted-foreground">Availability:</div>
                        <div className="text-right">
                             <span className={`px-2 py-1 text-xs font-medium rounded-full ${selectedProduct.quantity > 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                {selectedProduct.quantity > 0 ? `${selectedProduct.quantity} In Stock` : 'Out of Stock'}
                            </span>
                        </div>
                    </div>
                     {selectedProduct.notes && (
                        <div className="pt-4 border-t">
                            <h4 className="font-medium mb-2">Description</h4>
                            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{selectedProduct.notes}</p>
                        </div>
                    )}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setSelectedProduct(null)}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      )}
    </>
  );
}

    