
'use client';
import { useState, useRef, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, Barcode, Upload, Link2, Search, FileDown, Settings, MoreHorizontal, Printer, Box, TrendingUp, AlertTriangle, Sparkles, Image as ImageIcon, Check, Loader2, X, Globe, Pencil } from 'lucide-react';
import type { InventoryItem } from '@/types';
import { useToast } from "@/hooks/use-toast";
import Image from 'next/image';
import * as XLSX from 'xlsx';
import { Label } from '../ui/label';
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, writeBatch, getDocs, query, where, updateDoc } from 'firebase/firestore';
import { Checkbox } from '../ui/checkbox';
import { Switch } from '../ui/switch';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { 
    DropdownMenu, 
    DropdownMenuTrigger, 
    DropdownMenuContent, 
    DropdownMenuItem, 
    DropdownMenuSeparator, 
    DropdownMenuPortal, 
    DropdownMenuLabel 
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { ScrollArea } from '../ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import BarcodePrintDialog from './barcode-print-dialog';
import dynamic from 'next/dynamic';

const BarcodeScannerDialog = dynamic(() => import('@/components/dashboard/barcode-scanner-dialog'), {
    ssr: false,
    loading: () => <p className="text-[10px] p-2 font-black uppercase tracking-widest animate-pulse text-primary text-center">Initializing Hardware...</p>,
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
  const [newProduct, setNewProduct] = useState({ name: '', sku: '', barcode: '', quantity: '', purchasePrice: '', sellPrice: '', imageUrl: '', websiteUrl: '', priceToReseller: '', isDropship: false });
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<InventoryItem> | null>(null);
  const [productToPrint, setProductToPrint] = useState<InventoryItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'inStock' | 'outOfStock' | 'dropship'>('all');
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Double Confirmation States
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [itemToPurgeId, setItemToPurgeId] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('add-product') === 'true') {
      setIsAddDialogOpen(true);
      const params = new URLSearchParams(searchParams.toString());
      params.delete('add-product');
      router.replace(`?${params.toString()}`);
    }
  }, [searchParams, router]);

  const handleCancel = () => {
      setEditingRowId(null);
      setCurrentRowData(null);
  };

  const stats = useMemo(() => {
      const totalItems = inventory.length;
      const totalValuation = inventory.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
      const outOfStock = inventory.filter(item => item.quantity <= 0).length;
      const dropshipItems = inventory.filter(item => item.isDropship).length;
      return { totalItems, totalValuation, outOfStock, dropshipItems };
  }, [inventory]);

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
    return filtered.sort((a, b) => a.name.localeCompare(b.name));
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

  const handleToggleDropship = async (id: string, currentStatus: boolean) => {
      try {
          await updateDoc(doc(db, 'inventory', id), { isDropship: !currentStatus });
          toast({ title: "Protocol Updated", description: `Product ${!currentStatus ? 'added to' : 'removed from'} DROPX.` });
      } catch (e: any) {
          toast({ variant: 'destructive', title: "Update Failed", description: e.message });
      }
  };

  const handleAddProduct = async () => {
    const quantity = parseInt(newProduct.quantity, 10);
    const buy = parseFloat(newProduct.purchasePrice);
    const sell = parseFloat(newProduct.sellPrice);
    const drop = parseFloat(newProduct.priceToReseller);

    if (!newProduct.name || !newProduct.sku || isNaN(quantity)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill required fields.' });
      return;
    }

    setIsSubmitting(true);
    try {
        const productData: Omit<InventoryItem, 'id'> = { 
            name: newProduct.name,
            sku: newProduct.sku,
            barcode: newProduct.barcode || newProduct.sku,
            quantity,
            purchasePrice: buy || 0,
            sellPrice: sell || 0,
            priceToReseller: drop || buy || 0,
            isDropship: newProduct.isDropship,
            imageUrl: newProduct.imageUrl || 'https://placehold.co/400x400.png',
            websiteUrl: newProduct.websiteUrl,
        };
        await addDoc(collection(db, "inventory"), productData);
        setNewProduct({ name: '', sku: '', barcode: '', quantity: '', purchasePrice: '', sellPrice: '', imageUrl: '', websiteUrl: '', priceToReseller: '', isDropship: false });
        setIsAddDialogOpen(false);
        toast({ title: 'Success', description: 'Product registered in hub.' });
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Failure', description: e.message });
    } finally {
        setIsSubmitting(false);
    }
  };
  
  const handleDelete = async (id: string) => {
    await deleteDoc(doc(db, "inventory", id));
    toast({ variant: 'destructive', title: "Purged", description: "Product removed from catalog." });
  };
  
  const handleBulkDelete = async () => {
      const batch = writeBatch(db);
      selectedRows.forEach(id => batch.delete(doc(db, "inventory", id)));
      await batch.commit();
      setSelectedRows([]);
      toast({ variant: 'destructive', title: "Batch Purged", description: `${selectedRows.length} items removed.` });
  };

  const handleEdit = (item: InventoryItem) => {
      setEditingRowId(item.id);
      setCurrentRowData(JSON.parse(JSON.stringify(item)));
  };

  const handleSave = async () => {
      if (!currentRowData || !editingRowId) return;
      setIsSubmitting(true);
      try {
          await setDoc(doc(db, "inventory", editingRowId), currentRowData as InventoryItem);
          setEditingRowId(null);
          setCurrentRowData(null);
          toast({ title: "Updated", description: "Intelligence record refined." });
      } catch (e: any) {
          toast({ variant: 'destructive', title: 'Update Failed', description: e.message });
      } finally {
          setIsSubmitting(false);
      }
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
                    priceToReseller: parseFloat(row['Drop Price']) || parseFloat(row['Purchase Price']) || 0,
                    isDropship: !!row['Is Dropship'],
                    imageUrl: row['Images']?.split(',')[0].trim() || 'https://placehold.co/400x400.png',
                    barcode: row['Barcode'] || sku,
                };
                const existing = await getDocs(query(collection(db, "inventory"), where("sku", "==", sku)));
                if (existing.empty) batch.set(doc(collection(db, "inventory")), productData);
                else batch.update(existing.docs[0].ref, productData);
            }
            await batch.commit();
            toast({ title: "Import Complete", description: "Catalog synchronized with Excel." });
        } catch (error) { toast({ variant: 'destructive', title: 'Sync Error' }); }
    };
    reader.readAsArrayBuffer(file);
  };

  const StatCard = ({ title, value, icon: Icon, color }: any) => (
      <Card className="border-none shadow-xl bg-slate-900 text-white relative overflow-hidden rounded-[5px] group">
          <div className={cn("absolute right-0 top-0 h-full w-1", color)}></div>
          <CardContent className="p-5 flex items-center justify-between relative z-10">
              <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.2em] text-white/40 mb-1">{title}</p>
                  <p className="text-xl font-black tracking-tighter leading-none">{value}</p>
              </div>
              <div className={cn("p-2.5 rounded-lg bg-white/5", color.replace('bg-', 'text-'))}>
                  <Icon className="h-5 w-5" />
              </div>
          </CardContent>
      </Card>
  );

  return (
    <div className="space-y-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Stock Valuation" value={`৳${stats.totalValuation.toLocaleString()}`} icon={TrendingUp} color="bg-emerald-500" />
            <StatCard title="Item Portfolio" value={stats.totalItems} icon={Box} color="bg-blue-500" />
            <StatCard title="Depleted Assets" value={stats.outOfStock} icon={AlertTriangle} color="bg-rose-500" />
            <StatCard title="DROPX Catalog" value={stats.dropshipItems} icon={Sparkles} color="bg-primary" />
        </div>

        <Card className="rounded-[5px] border-none shadow-2xl bg-card/50 backdrop-blur-xl overflow-hidden">
            <CardHeader className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div>
                    <CardTitle className="text-xl font-black uppercase tracking-tight">Inventory Intelligence</CardTitle>
                    <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Manage stock and DROPX distribution.</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".xlsx, .csv" />
                    <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="h-9 rounded-[5px] font-black uppercase text-[10px] bg-background/50 border-border/50"><Upload className="mr-2 h-4 w-4 text-primary"/> Sync Excel</Button>
                    <Button onClick={() => setIsAddDialogOpen(true)} className="h-9 px-6 rounded-[5px] font-black uppercase text-[10px] shadow-xl shadow-primary/20"><PlusCircle className="mr-2 h-4 w-4" /> Add Product</Button>
                </div>
            </CardHeader>
            <CardContent>
                <div className="mb-6 flex flex-col lg:flex-row gap-4">
                    <div className="relative flex-grow flex gap-2">
                        <div className="relative flex-grow">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" />
                            <Input placeholder="Trace products..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-11 h-10 rounded-[5px] bg-muted/30 border-none shadow-inner text-xs font-bold" />
                        </div>
                        <Button variant="outline" size="icon" onClick={() => setIsScannerOpen(true)} className="h-10 w-10 rounded-[5px] border-border/50 bg-background/50 hover:bg-primary/5 hover:text-primary transition-colors"><Barcode className="h-4 w-4" /></Button>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-[5px] bg-muted/30 p-1 border border-border shadow-inner overflow-x-auto scrollbar-hide h-10">
                        {['all', 'inStock', 'outOfStock', 'dropship'].map(f => (
                            <Button 
                                key={f} 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => setStockFilter(f as any)} 
                                className={cn(
                                    "h-7 flex-shrink-0 px-4 rounded-[3px] text-[9px] font-black uppercase transition-all", 
                                    stockFilter === f ? "bg-primary text-white shadow-lg" : "text-muted-foreground hover:bg-background"
                                )}
                            >
                                {f.replace(/([A-Z])/g, ' $1')}
                            </Button>
                        ))}
                    </div>
                </div>

                <div className="relative overflow-hidden border border-border/50 rounded-[5px] bg-background/30 shadow-inner">
                    <div className="overflow-x-auto w-full">
                        <Table className="min-w-[1200px]">
                            <TableHeader>
                                <TableRow className="bg-slate-900 hover:bg-slate-900 border-none">
                                    <TableHead className="w-[50px] pl-6 py-3"><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} className="border-white/30 data-[state=checked]:bg-primary" /></TableHead>
                                    <TableHead className="w-[60px] text-[9px] font-black uppercase text-white/60">Asset</TableHead>
                                    <TableHead className="text-[9px] font-black uppercase text-white/60">Product Detail</TableHead>
                                    <TableHead className="text-[9px] font-black uppercase text-white/60">SKU</TableHead>
                                    <TableHead className="text-right text-[9px] font-black uppercase text-white/60">Stock</TableHead>
                                    <TableHead className="text-right text-[9px] font-black uppercase text-white/60">Buy Rate</TableHead>
                                    <TableHead className="text-right text-[9px] font-black uppercase text-white/60">Retail Rate</TableHead>
                                    <TableHead className="text-right text-[9px] font-black uppercase text-white/60 text-primary">Drop Rate</TableHead>
                                    <TableHead className="text-center text-[9px] font-black uppercase text-white/60">DROPX</TableHead>
                                    <TableHead className="text-right pr-6 text-[9px] font-black uppercase text-white/60">Control</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredInventory.map((item) => (
                                    <TableRow key={item.id} className="hover:bg-muted/30 border-b border-border/20 transition-colors group">
                                        <TableCell className="pl-6"><Checkbox checked={selectedRows.includes(item.id)} onCheckedChange={(c) => handleRowSelect(item.id, !!c)} className="border-primary/20 data-[state=checked]:bg-primary" /></TableCell>
                                        <TableCell>
                                            <div className="relative h-10 w-10 rounded-lg overflow-hidden border border-border/50 shadow-sm group-hover:scale-110 transition-transform">
                                                <Image src={item.imageUrl || 'https://placehold.co/400x400.png'} alt="" fill className="object-cover" />
                                            </div>
                                        </TableCell>
                                        <TableCell className="font-bold text-xs uppercase tracking-tight max-w-[200px] truncate">{item.name}</TableCell>
                                        <TableCell className="text-[10px] font-mono text-muted-foreground opacity-60 font-bold uppercase">{item.sku}</TableCell>
                                        <TableCell className="text-right">
                                            <Badge variant={item.quantity > 0 ? 'outline' : 'destructive'} className={cn("rounded-[3px] text-[9px] font-black px-2 py-0.5 border-none", item.quantity > 5 ? "bg-emerald-500/10 text-emerald-600" : item.quantity > 0 ? "bg-amber-500/10 text-amber-600" : "bg-rose-500 text-white")}>
                                                {item.quantity}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right font-black text-xs tracking-tighter">৳{item.purchasePrice.toLocaleString()}</TableCell>
                                        <TableCell className="text-right font-black text-xs tracking-tighter">৳{item.sellPrice.toLocaleString()}</TableCell>
                                        <TableCell className="text-right font-black text-xs tracking-tighter text-primary">৳{(item.priceToReseller || item.purchasePrice || 0).toLocaleString()}</TableCell>
                                        <TableCell className="text-center">
                                            <div className="flex justify-center">
                                                <Checkbox 
                                                    checked={!!item.isDropship} 
                                                    onCheckedChange={() => handleToggleDropship(item.id, !!item.isDropship)}
                                                    className="border-primary/20 data-[state=checked]:bg-primary"
                                                />
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right pr-6">
                                            <div className="flex items-center justify-end gap-1">
                                                <Button variant="ghost" size="icon" onClick={() => handleEdit(item)} className="h-8 w-8 rounded-full text-blue-600 hover:bg-blue-50">
                                                    <Pencil className="h-4 w-4" />
                                                </Button>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10 transition-colors"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuPortal>
                                                        <DropdownMenuContent align="end" className="w-[180px] rounded-xl bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2 z-[100] animate-in fade-in zoom-in-95">
                                                            <DropdownMenuLabel className="text-[9px] font-black opacity-30 px-3 py-2 uppercase tracking-widest">Controls</DropdownMenuLabel>
                                                            <DropdownMenuItem onSelect={() => setProductToPrint(item)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Barcode className="mr-3 h-4 w-4 opacity-50" /> Print Label</DropdownMenuItem>
                                                            {item.websiteUrl && <DropdownMenuItem onSelect={() => window.open(item.websiteUrl, '_blank')} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Globe className="mr-3 h-4 w-4 opacity-50" /> View Origin</DropdownMenuItem>}
                                                            <DropdownMenuSeparator className="bg-border/30 my-2" />
                                                            <DropdownMenuItem onSelect={() => { setItemToPurgeId(item.id); setDeleteStep(1); }} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-destructive">
                                                                <Trash2 className="mr-3 h-4 w-4 opacity-50" /> Purge Asset
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenuPortal>
                                                </DropdownMenu>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </div>
            </CardContent>
        </Card>

        {/* Double Confirmation Dialog */}
        <AlertDialog open={deleteStep > 0} onOpenChange={(open) => !open && setDeleteStep(0)}>
            <AlertDialogContent className="rounded-[5px] border-none shadow-2xl bg-card/95 backdrop-blur-2xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="font-black uppercase tracking-tight flex items-center gap-2">
                        <AlertTriangle className={cn("h-5 w-5", deleteStep === 2 ? "text-destructive" : "text-amber-500")} />
                        {deleteStep === 1 ? "Confirm Deletion" : "Final Warning: Absolute Purge"}
                    </AlertDialogTitle>
                    <AlertDialogDescription className="text-xs font-medium leading-relaxed">
                        {deleteStep === 1 
                            ? "Are you sure you want to remove this product asset from the inventory? This cannot be undone." 
                            : "CRITICAL: This is the second confirmation. This product and all its history will be permanently wiped. Proceed?"}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="flex flex-row gap-3">
                    <AlertDialogCancel onClick={() => setDeleteStep(0)} className="flex-1 rounded-[3px] text-[10px] font-black uppercase h-12">Abort</AlertDialogCancel>
                    <AlertDialogAction 
                        onClick={() => {
                            if (deleteStep === 1) setDeleteStep(2);
                            else {
                                handleDelete(itemToPurgeId!);
                                setDeleteStep(0);
                                setItemToPurgeId(null);
                            }
                        }} 
                        className={cn("flex-1 rounded-[3px] text-[10px] font-black uppercase h-12", deleteStep === 2 ? "bg-destructive text-white" : "bg-primary text-white")}
                    >
                        {deleteStep === 1 ? "Yes, Proceed" : "Execute Purge"}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogContent className="max-w-3xl p-0 overflow-hidden border-none shadow-2xl rounded-[5px] bg-card/95 backdrop-blur-2xl">
                <div className="bg-primary p-6 text-white flex items-center justify-between">
                    <div><DialogTitle className="text-xl md:text-2xl font-black tracking-tight uppercase">Asset Registration</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Manual Inventory Protocol</DialogDescription></div>
                    <Button variant="ghost" size="icon" onClick={() => setIsAddDialogOpen(false)} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button>
                </div>
                <ScrollArea className="max-h-[75vh]">
                    <div className="p-6 md:p-8 space-y-10">
                        <section className="space-y-4">
                            <div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 01</Badge><h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Identity & Media</h3></div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Product Name*</Label><Input value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold text-xs uppercase" /></div>
                                <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Master SKU*</Label><Input value={newProduct.sku} onChange={e => setNewProduct({...newProduct, sku: e.target.value})} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono font-bold text-primary" /></div>
                                <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Digital Barcode</Label><Input value={newProduct.barcode} onChange={e => setNewProduct({...newProduct, barcode: e.target.value})} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono text-xs" /></div>
                                <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Asset Visual (URL)</Label><Input value={newProduct.imageUrl} onChange={e => setNewProduct({...newProduct, imageUrl: e.target.value})} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner text-xs" /></div>
                            </div>
                        </section>
                        
                        <Separator className="opacity-50" />

                        <section className="space-y-4">
                            <div className="flex items-center gap-2"><Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Section 02</Badge><h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Market Parameters</h3></div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Initial Stock*</Label><Input type="number" value={newProduct.quantity} onChange={e => setNewProduct({...newProduct, quantity: e.target.value})} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black" /></div>
                                <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Buy Rate (BDT)*</Label><Input type="number" value={newProduct.purchasePrice} onChange={e => setNewProduct({...newProduct, purchasePrice: e.target.value})} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black" /></div>
                                <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Retail Rate (BDT)*</Label><Input type="number" value={newProduct.sellPrice} onChange={e => setNewProduct({...newProduct, sellPrice: e.target.value})} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black text-emerald-600" /></div>
                            </div>
                        </section>

                        <section className="p-6 rounded-xl bg-slate-900 text-white shadow-2xl relative overflow-hidden space-y-6">
                            <div className="absolute -right-4 -top-4 h-32 w-32 rounded-full bg-primary/20 blur-3xl"></div>
                            <div className="flex items-center justify-between relative z-10">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-lg bg-white/10"><Sparkles className="h-5 w-5 text-primary" /></div>
                                    <div className="space-y-0.5">
                                        <h4 className="text-sm font-black uppercase tracking-tight">DROPX Protocol</h4>
                                        <p className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Mark for dropshipper distribution</p>
                                    </div>
                                </div>
                                <Switch checked={newProduct.isDropship} onCheckedChange={c => setNewProduct({...newProduct, isDropship: !!c})} />
                            </div>
                            
                            {newProduct.isDropship && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in slide-in-from-top-4 duration-500 relative z-10">
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black text-white/60">Reseller Rate (Drop Price)*</Label><Input type="number" placeholder="Enter cost to dropshipper..." value={newProduct.priceToReseller} onChange={e => setNewProduct({...newProduct, priceToReseller: e.target.value})} className="h-12 rounded-[5px] bg-white/5 border-white/10 text-primary font-black" /></div>
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black text-white/60">Origin Origin (URL)</Label><Input value={newProduct.websiteUrl} onChange={e => setNewProduct({...newProduct, websiteUrl: e.target.value})} className="h-12 rounded-[5px] bg-white/5 border-white/10 font-mono text-[10px]" placeholder="Link to public store" /></div>
                                </div>
                            )}
                        </section>
                    </div>
                </ScrollArea>
                <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                    <Button variant="ghost" onClick={() => setIsAddDialogOpen(false)} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-14">Cancel</Button>
                    <Button onClick={handleAddProduct} disabled={isSubmitting} className="flex-1 rounded-[5px] h-14 shadow-2xl font-black uppercase text-[10px] bg-primary text-white">
                        {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : <Check className="mr-2 h-4 w-4" />} Authorize Record
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        {editingRowId && currentRowData && (
            <Dialog open={!!editingRowId} onOpenChange={(open) => !open && handleCancel()}>
                <DialogContent className="max-w-3xl p-0 overflow-hidden border-none shadow-2xl rounded-[5px] bg-card/95 backdrop-blur-2xl">
                    <div className="bg-blue-600 p-6 text-white flex items-center justify-between">
                        <div><DialogTitle className="text-xl md:text-2xl font-black tracking-tight uppercase">Refine Asset</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Catalog Sync Intelligence</DialogDescription></div>
                        <Button variant="ghost" size="icon" onClick={handleCancel} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button>
                    </div>
                    <ScrollArea className="max-h-[75vh]">
                        <div className="p-6 md:p-8 space-y-10">
                            <section className="space-y-4">
                                <div className="flex items-center gap-2"><Badge className="bg-blue-500/10 text-blue-600 border-none uppercase text-[9px] font-black">Identity</Badge></div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Product Name</Label><Input value={currentRowData.name} onChange={e => handleChange('name', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none font-bold" /></div>
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">SKU</Label><Input value={currentRowData.sku} onChange={e => handleChange('sku', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none font-mono font-bold" /></div>
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Asset Visual (URL)</Label><Input value={currentRowData.imageUrl} onChange={e => handleChange('imageUrl', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none text-xs" /></div>
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Stock Reserve</Label><Input type="number" value={currentRowData.quantity} onChange={e => handleChange('quantity', parseInt(e.target.value) || 0)} className="h-12 rounded-[5px] bg-muted/30 border-none font-black" /></div>
                                </div>
                            </section>
                            
                            <Separator className="opacity-50" />

                            <section className="space-y-4">
                                <div className="flex items-center gap-2"><Badge className="bg-blue-500/10 text-blue-600 border-none uppercase text-[9px] font-black">Economy</Badge></div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Buy Rate</Label><Input type="number" value={currentRowData.purchasePrice} onChange={e => handleChange('purchasePrice', parseFloat(e.target.value) || 0)} className="h-12 rounded-[5px] bg-muted/30 border-none font-black" /></div>
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Retail Rate</Label><Input type="number" value={currentRowData.sellPrice} onChange={e => handleChange('sellPrice', parseFloat(e.target.value) || 0)} className="h-12 rounded-[5px] bg-muted/30 border-none font-black text-emerald-600" /></div>
                                    <div className="space-y-2"><Label className="text-[10px] uppercase font-black opacity-60">Drop Rate</Label><Input type="number" value={currentRowData.priceToReseller || currentRowData.purchasePrice} onChange={e => handleChange('priceToReseller', parseFloat(e.target.value) || 0)} className="h-12 rounded-[5px] bg-muted/30 border-none font-black text-primary" /></div>
                                </div>
                            </section>

                            <Separator className="opacity-50" />

                            <section className="p-6 rounded-xl bg-slate-900 text-white shadow-2xl space-y-6">
                                <div className="flex items-center justify-between relative z-10">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 rounded-lg bg-white/10"><Sparkles className="h-5 w-5 text-primary" /></div>
                                        <h4 className="text-sm font-black uppercase tracking-tight">DROPX Distribution</h4>
                                    </div>
                                    <Switch checked={currentRowData.isDropship} onCheckedChange={c => handleChange('isDropship', !!c)} />
                                </div>
                                {currentRowData.isDropship && (
                                    <div className="space-y-2 animate-in slide-in-from-top-4 duration-500"><Label className="text-[10px] uppercase font-black text-white/60">Origin Origin Link</Label><Input value={currentRowData.websiteUrl} onChange={e => handleChange('websiteUrl', e.target.value)} className="h-12 rounded-[5px] bg-white/5 border-white/10 font-mono text-[10px]" /></div>
                                )}
                            </section>
                        </div>
                    </ScrollArea>
                    <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                        <Button variant="ghost" onClick={handleCancel} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-14">Abort</Button>
                        <Button onClick={handleSave} disabled={isSubmitting} className="flex-1 rounded-[5px] h-14 shadow-2xl font-black uppercase text-[10px] bg-blue-600 text-white">
                            {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />} Update Asset
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        )}

        {productToPrint && <BarcodePrintDialog isOpen={!!productToPrint} onOpenChange={() => setProductToPrint(null)} product={productToPrint} />}
        {isScannerOpen && <BarcodeScannerDialog isOpen={isScannerOpen} onOpenChange={setIsScannerOpen} onScan={(b) => { 
            const q = b.toLowerCase();
            setSearchQuery(q);
            setIsScannerOpen(false);
            toast({ title: "Sensor Linked", description: `Searching SKU: ${b}` });
        }} />}
    </div>
  );
}
