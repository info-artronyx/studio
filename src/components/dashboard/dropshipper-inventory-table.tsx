
'use client';
import { useState, useMemo } from 'react';
import type { InventoryItem } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, ArrowUpRight, TrendingUp } from 'lucide-react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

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
      <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[2.5rem] overflow-hidden">
        <CardHeader className="p-8 pb-0">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="space-y-1">
                <CardTitle className="text-xl font-black uppercase tracking-tighter">Market Catalog</CardTitle>
                <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Select high-margin items for your store</CardDescription>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-50" />
                <Input
                    placeholder="Search intelligence..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 h-11 rounded-2xl bg-background/50 border-none shadow-inner"
                />
              </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 sm:p-8">
          <div className="relative max-h-[70vh] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/20 hover:bg-muted/20 border-none">
                  <TableHead className="w-[100px] pl-8 text-[10px] font-black uppercase tracking-[0.2em] opacity-40">Preview</TableHead>
                  <TableHead className="text-[10px] font-black uppercase tracking-[0.2em] opacity-40">Asset Name</TableHead>
                  <TableHead className="text-right text-[10px] font-black uppercase tracking-[0.2em] opacity-40">Retail Sum</TableHead>
                  <TableHead className="text-right text-[10px] font-black uppercase tracking-[0.2em] opacity-40 text-primary">Drop Cost</TableHead>
                  <TableHead className="text-right text-[10px] font-black uppercase tracking-[0.2em] opacity-40 text-emerald-600">Your Profit</TableHead>
                  <TableHead className="text-[10px] font-black uppercase tracking-[0.2em] opacity-40 text-center">Status</TableHead>
                  <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-[0.2em] opacity-40">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInventory.map((item) => {
                  const dropPrice = item.priceToReseller || item.purchasePrice;
                  const profit = item.sellPrice - dropPrice;
                  return (
                    <TableRow key={item.id} className="border-b border-border/30 group transition-colors hover:bg-muted/30">
                      <TableCell className="pl-8 py-4">
                        <div className="relative h-12 w-12 rounded-xl overflow-hidden shadow-md group-hover:scale-110 transition-transform">
                          <Image
                              src={item.imageUrl || 'https://placehold.co/400x400.png'}
                              alt={item.name}
                              fill
                              className="object-cover"
                          />
                        </div>
                      </TableCell>
                      <TableCell className="py-4">
                          <div className="flex flex-col">
                              <span className="font-black text-sm tracking-tight uppercase truncate max-w-[200px]">{item.name}</span>
                              <span className="text-[9px] uppercase font-bold opacity-40 tracking-widest">SKU: {item.sku}</span>
                          </div>
                      </TableCell>
                      <TableCell className="text-right font-black tracking-tighter text-sm">৳{item.sellPrice.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-black tracking-tighter text-primary text-sm">৳{dropPrice.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-black tracking-tighter text-emerald-600 text-lg">৳{profit.toLocaleString()}</TableCell>
                      <TableCell className="py-4 text-center">
                        <Badge className={cn("rounded-lg border-none text-[9px] font-black uppercase tracking-widest", item.quantity > 0 ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600')}>
                          {item.quantity > 0 ? 'Ready' : 'Depleted'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right pr-8 py-4">
                          <Button variant="ghost" size="sm" onClick={() => handleViewClick(item)} className="h-9 rounded-xl font-black uppercase tracking-widest text-[9px] group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                              Intelligence <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                          </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {selectedProduct && (
        <Dialog open={!!selectedProduct} onOpenChange={() => setSelectedProduct(null)}>
            <DialogContent className="sm:max-w-xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                <div className="relative h-64 w-full">
                    <Image src={selectedProduct.imageUrl || 'https://placehold.co/600x400.png'} alt={selectedProduct.name} fill className="object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-8">
                        <div>
                            <Badge className="bg-primary text-white font-black px-3 py-1 rounded-lg text-[10px] tracking-widest mb-3">DROPX EXCLUSIVE</Badge>
                            <h2 className="text-3xl font-black text-white tracking-tighter uppercase leading-none">{selectedProduct.name}</h2>
                        </div>
                    </div>
                </div>
                <div className="p-8 space-y-6">
                    <div className="grid grid-cols-3 gap-4">
                        <div className="p-4 rounded-3xl bg-muted/30 border border-border/50 text-center shadow-inner">
                            <p className="text-[9px] font-black uppercase opacity-40 tracking-widest mb-1">Retail Sum</p>
                            <p className="text-xl font-black tracking-tighter">৳{selectedProduct.sellPrice.toLocaleString()}</p>
                        </div>
                        <div className="p-4 rounded-3xl bg-primary/5 border border-primary/20 text-center shadow-inner">
                            <p className="text-[9px] font-black uppercase text-primary tracking-widest mb-1">Drop Cost</p>
                            <p className="text-xl font-black tracking-tighter text-primary">৳{(selectedProduct.priceToReseller || selectedProduct.purchasePrice).toLocaleString()}</p>
                        </div>
                        <div className="p-4 rounded-3xl bg-emerald-500/5 border border-emerald-500/20 text-center shadow-inner">
                            <p className="text-[9px] font-black uppercase text-emerald-600 tracking-widest mb-1">Net Gain</p>
                            <p className="text-xl font-black tracking-tighter text-emerald-600">৳{(selectedProduct.sellPrice - (selectedProduct.priceToReseller || selectedProduct.purchasePrice)).toLocaleString()}</p>
                        </div>
                    </div>
                    
                    <div className="space-y-2">
                        <p className="text-[10px] font-black uppercase opacity-40 tracking-widest">Inventory Intelligence</p>
                        <div className="flex items-center justify-between p-4 bg-muted/20 rounded-2xl border border-border/50">
                            <span className="font-bold text-sm">Units in Reserve:</span>
                            <Badge variant={selectedProduct.quantity > 0 ? 'default' : 'destructive'} className="font-black h-7 px-4 rounded-lg shadow-md">
                                {selectedProduct.quantity} UNITS
                            </Badge>
                        </div>
                    </div>

                     {selectedProduct.notes && (
                        <div className="space-y-2">
                            <p className="text-[10px] font-black uppercase opacity-40 tracking-widest">Asset Brief</p>
                            <p className="text-sm text-muted-foreground leading-relaxed font-medium bg-muted/10 p-4 rounded-2xl italic border border-border/30">
                                "{selectedProduct.notes}"
                            </p>
                        </div>
                    )}
                </div>
                <DialogFooter className="p-6 bg-muted/30 border-t">
                    <Button variant="outline" onClick={() => setSelectedProduct(null)} className="w-full rounded-2xl font-black uppercase tracking-widest h-12 shadow-sm">Exit Catalog</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      )}
    </>
  );
}
