

'use client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MoreHorizontal, PlusCircle, Trash2, Edit, Save, XCircle, Search, TrendingUp, PackageCheck, Hourglass, PackageX, Users, DollarSign, BarChart, Upload } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { db, storage } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, doc, setDoc, deleteDoc, runTransaction } from 'firebase/firestore';
import type { Reseller, Order, Expense, InventoryItem } from '@/types';
import { useState, useMemo, useEffect, useRef } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { startOfMonth, endOfMonth } from 'date-fns';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import Autoplay from "embla-carousel-autoplay";
import { cn } from '@/lib/utils';
import { DataTable } from '@/app/dashboard/data-table';
import { getDownloadURL, ref, uploadString } from 'firebase/storage';
import Image from 'next/image';


export default function DropWholesalePage() {
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState<Reseller | null>(null);
  const [newReseller, setNewReseller] = useState<Partial<Omit<Reseller, 'id' | 'createdAt'>>>({
    storeName: '', contactName: '', contactInfo: '', address: '', balance: 0, metrics: { totalProfit: 0, delivered: 0, cancelled: 0, pending: 0 }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const { toast } = useToast();
  const [selectedOrderRows, setSelectedOrderRows] = useState<string[]>([]);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubResellers = onSnapshot(collection(db, 'resellers'), (snapshot) => {
        setResellers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller)));
        setLoading(false);
    });
    const unsubOrders = onSnapshot(collection(db, 'orders'), (snapshot) => {
        setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
    });
    const unsubExpenses = onSnapshot(collection(db, 'expenses'), (snapshot) => {
        setExpenses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Expense)));
      });
    const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
        setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
    });

    return () => {
      unsubResellers();
      unsubOrders();
      unsubExpenses();
      unsubInventory();
    }
  }, []);
  
  const dropshipOrders = useMemo(() => orders.filter(o => o.type === 'dropship'), [orders]);
  
  const currentMonthDropshipOrders = useMemo(() => {
    const now = new Date();
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);
    return dropshipOrders.filter(order => {
        const orderDate = new Date(order.date);
        return orderDate >= monthStart && orderDate <= monthEnd;
    });
  }, [dropshipOrders]);
  
  const dropshipSummary = useMemo(() => {
    const totalOrders = currentMonthDropshipOrders.length;
    const totalValue = currentMonthDropshipOrders.reduce((sum, o) => sum + o.sellPrice, 0);
    const deliveredCount = currentMonthDropshipOrders.filter(o => o.deliveryStatus === 'Delivered').length;
    const pendingCount = currentMonthDropshipOrders.filter(o => o.deliveryStatus === 'Processing' || o.deliveryStatus === 'Sent to Courier').length;
    const cancelledCount = currentMonthDropshipOrders.filter(o => o.deliveryStatus === 'Cancelled' || o.deliveryStatus === 'Returned').length;
    return { totalOrders, totalValue, deliveredCount, pendingCount, cancelledCount };
  }, [currentMonthDropshipOrders]);

    const resellersWithMetrics = useMemo(() => {
        return resellers.map(reseller => {
            const resellerOrders = dropshipOrders.filter(o => o.resellerId === reseller.id);
            const deliveredOrders = resellerOrders.filter(o => o.deliveryStatus === 'Delivered');

            const totalProfit = deliveredOrders.reduce((sum, order) => sum + (order.resellerProfit || 0), 0);
            
            return {
                ...reseller,
                metrics: {
                    totalProfit,
                    delivered: deliveredOrders.length,
                    cancelled: resellerOrders.filter(o => o.deliveryStatus === 'Cancelled' || o.deliveryStatus === 'Returned').length,
                    pending: resellerOrders.filter(o => o.deliveryStatus === 'Processing' || o.deliveryStatus === 'Sent to Courier').length
                }
            };
        });
    }, [resellers, dropshipOrders]);


  const topResellers = useMemo(() => {
      const resellerStats: {[key: string]: { name: string, deliveredCount: number, totalRevenue: number, totalProfit: number }} = {};
      
      resellers.forEach(r => {
        resellerStats[r.id] = { name: r.storeName, deliveredCount: 0, totalRevenue: 0, totalProfit: 0 };
      });

      currentMonthDropshipOrders.forEach(order => {
          if (order.resellerId && resellerStats[order.resellerId]) {
              if(order.deliveryStatus === 'Delivered'){
                resellerStats[order.resellerId].deliveredCount += 1;
                resellerStats[order.resellerId].totalRevenue += order.sellPrice;
                resellerStats[order.resellerId].totalProfit += (order.resellerProfit || 0);
              }
          }
      });
      
      return Object.values(resellerStats).sort((a,b) => b.totalRevenue - a.totalRevenue).slice(0, 5);
  }, [currentMonthDropshipOrders, resellers]);

  const filteredResellers = useMemo(() => {
    let resellersToFilter = resellersWithMetrics;
    if (!searchQuery) return resellersToFilter;
    const lowercasedQuery = searchQuery.toLowerCase();
    return resellersToFilter.filter(reseller =>
        reseller.storeName.toLowerCase().includes(lowercasedQuery) ||
        reseller.contactName.toLowerCase().includes(lowercasedQuery) ||
        reseller.contactInfo.includes(lowercasedQuery)
    );
  }, [resellersWithMetrics, searchQuery]);

    const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>, isNew: boolean) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.onloadend = () => {
                if (isNew) {
                    setNewReseller(prev => ({ ...prev, storeLogoFile: reader.result as string }));
                } else if (isEditing) {
                    setIsEditing(prev => prev ? { ...prev, storeLogoFile: reader.result as string } : null);
                }
            };
            reader.readAsDataURL(file);
        }
    };
    
    const uploadLogo = async (fileDataUrl: string, resellerId: string): Promise<string> => {
        const storageRef = ref(storage, `reseller-logos/${resellerId}`);
        const snapshot = await uploadString(storageRef, fileDataUrl, 'data_url');
        return getDownloadURL(snapshot.ref);
    };

  const handleAddReseller = async () => {
    if (!newReseller.storeName || !newReseller.contactName || !newReseller.contactInfo) {
        toast({ variant: 'destructive', title: 'Error', description: 'Store name, contact name, and contact info are required.' });
        return;
    }
    const resellerData: Omit<Reseller, 'id'> = {
        storeName: newReseller.storeName,
        contactName: newReseller.contactName,
        contactInfo: newReseller.contactInfo,
        address: newReseller.address || '',
        balance: 0,
        metrics: { totalProfit: 0, delivered: 0, cancelled: 0, pending: 0 },
        createdAt: new Date().toISOString(),
    };
    
    const docRef = await addDoc(collection(db, 'resellers'), resellerData);
    
    if (newReseller.storeLogoFile) {
        const logoUrl = await uploadLogo(newReseller.storeLogoFile, docRef.id);
        await setDoc(docRef, { storeLogoFile: logoUrl }, { merge: true });
    }

    toast({ title: 'Success', description: 'Reseller added successfully.' });
    setNewReseller({ storeName: '', contactName: '', contactInfo: '', address: '' });
  };
  
  const handleUpdateReseller = async () => {
    if (!isEditing) return;
    const { id, ...dataToSave } = isEditing;
    
    if (isEditing.storeLogoFile && isEditing.storeLogoFile.startsWith('data:image')) {
        dataToSave.storeLogoFile = await uploadLogo(isEditing.storeLogoFile, id);
    }

    await setDoc(doc(db, 'resellers', id), dataToSave);
    toast({ title: 'Success', description: 'Reseller updated successfully.' });
    setIsEditing(null);
  };
  
  const handleRemoveReseller = async (resellerId: string) => {
    await deleteDoc(doc(db, 'resellers', resellerId));
    toast({ variant: 'destructive', title: 'Reseller Removed' });
  };

  const renderCell = (reseller: Reseller, field: keyof Reseller) => {
    const isCurrentEditing = isEditing?.id === reseller.id;
    const value = isCurrentEditing && isEditing ? isEditing[field as keyof Reseller] : reseller[field as keyof Reseller];

    if (isCurrentEditing) {
        if(field === 'storeLogoFile') {
            return (
                <div className="flex flex-col items-center gap-2">
                    {isEditing.storeLogoFile && <Image src={isEditing.storeLogoFile} alt="logo" width={40} height={40} className="rounded-md" />}
                    <Button size="sm" variant="outline" onClick={() => logoInputRef.current?.click()}>
                        <Upload className="mr-2 h-4 w-4" /> Change
                    </Button>
                    <input ref={logoInputRef} type="file" className="hidden" accept="image/*" onChange={(e) => handleLogoChange(e, false)} />
                </div>
            )
        }
        if (field === 'balance') {
             return <Input type="number" value={value as number} onChange={(e) => setIsEditing({...isEditing, [field]: parseFloat(e.target.value) || 0})} className="h-8" />;
        }
        return <Input value={value as string || ''} onChange={(e) => setIsEditing({...isEditing, [field]: e.target.value})} className="h-8" />;
    }
    
    if (field === 'balance' || field === 'metrics') {
       if (field === 'balance') return `BDT ${Number(value).toLocaleString()}`;
       if (field === 'metrics' && typeof value === 'object' && value !== null) {
          const { totalProfit, delivered, cancelled, pending } = value;
          return (
            <div className="flex flex-col text-xs">
              <span>Profit: <strong>৳{totalProfit.toLocaleString()}</strong></span>
              <span>Delivered: <strong>{delivered}</strong></span>
              <span>Pending: <strong>{pending}</strong></span>
               <span>Cancelled: <strong>{cancelled}</strong></span>
            </div>
          );
       }
    }
    
    if(field === 'storeLogoFile' && value) {
        return <Image src={value as string} alt="logo" width={40} height={40} className="rounded-md" />
    }

    return value as string;
  }

  const StatCard = ({ title, value, icon: Icon, isCurrency = true, count }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean, count?: number }) => (
    <div className="p-4">
        <div className="flex items-center justify-between pb-1">
            <h3 className="text-xs font-medium tracking-tight text-muted-foreground">{title}</h3>
            <Icon className="h-4 w-4 text-muted-foreground text-primary" />
        </div>
        <div className="text-xl font-bold">
            {isCurrency ? `৳${value.toLocaleString()}` : value}
        </div>
        {count !== undefined && <p className="text-xs text-muted-foreground mt-1">{count} orders</p>}
    </div>
  );
  
  const TopResellerCard = ({ name, deliveredCount, totalRevenue, totalProfit }: { name: string; deliveredCount: number; totalRevenue: number; totalProfit: number; }) => (
    <div className="p-2">
        <h3 className="text-sm font-semibold text-primary mb-1">{name}</h3>
        <Carousel
            opts={{ align: "start", loop: true }}
            plugins={[Autoplay({ delay: 3000, stopOnInteraction: true })]}
            className="w-full"
        >
            <CarouselContent>
                <CarouselItem><StatCard title="Delivered Orders" value={deliveredCount} icon={PackageCheck} isCurrency={false} /></CarouselItem>
                <CarouselItem><StatCard title="Total Revenue" value={totalRevenue} icon={TrendingUp} /></CarouselItem>
                <CarouselItem><StatCard title="Total Profit" value={totalProfit} icon={DollarSign} /></CarouselItem>
            </CarouselContent>
        </Carousel>
    </div>
  );


  return (
    <div className="p-4 sm:p-8 pt-6 space-y-6">
      <h2 className="text-2xl font-bold tracking-tight">Dropshipping & Wholesale Hub</h2>
      
      <Tabs defaultValue="dropshipping" className="space-y-4">
        <TabsList>
          <TabsTrigger value="dropshipping">Dropshipping / Reselling</TabsTrigger>
          <TabsTrigger value="wholesale">Wholesale</TabsTrigger>
        </TabsList>
        <TabsContent value="dropshipping" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-1 lg:grid-cols-3">
              <Card className="rounded-xl border-border/30 bg-card/10 text-card-foreground transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm">
                <Carousel
                    opts={{ align: "start", loop: true }}
                    plugins={[Autoplay({ delay: 4000, stopOnInteraction: true })]}
                    className="w-full"
                >
                    <CarouselContent>
                        <CarouselItem><StatCard title="Total Orders (This Month)" value={dropshipSummary.totalValue} icon={TrendingUp} count={dropshipSummary.totalOrders} /></CarouselItem>
                        <CarouselItem><StatCard title="Delivered" value={dropshipSummary.deliveredCount} icon={PackageCheck} isCurrency={false} /></CarouselItem>
                        <CarouselItem><StatCard title="Pending" value={dropshipSummary.pendingCount} icon={Hourglass} isCurrency={false} /></CarouselItem>
                        <CarouselItem><StatCard title="Cancelled/Returned" value={dropshipSummary.cancelledCount} icon={PackageX} isCurrency={false} /></CarouselItem>
                    </CarouselContent>
                </Carousel>
              </Card>

               <Card className="lg:col-span-2 rounded-xl border-border/30 bg-card/10 text-card-foreground transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm">
                 <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="flex items-center gap-2 text-sm"><Users className="h-4 w-4 text-primary" /> Top Resellers (This Month)</CardTitle>
                 </CardHeader>
                 <CardContent className="p-2">
                    <Carousel
                        opts={{ align: "start" }}
                        className="w-full"
                    >
                        <CarouselContent>
                            {topResellers.map(reseller => (
                                <CarouselItem key={reseller.name} className="basis-full sm:basis-1/2 lg:basis-1/3">
                                  <TopResellerCard {...reseller} />
                                </CarouselItem>
                            ))}
                        </CarouselContent>
                         {topResellers.length > 2 && <CarouselPrevious className="hidden sm:flex -left-4" />}
                         {topResellers.length > 2 && <CarouselNext className="hidden sm:flex -right-4" />}
                    </Carousel>
                 </CardContent>
              </Card>
          </div>
          
            <DataTable
                orders={dropshipOrders}
                selectedRows={selectedOrderRows}
                setSelectedRows={setSelectedOrderRows}
                expenses={expenses}
                inventory={inventory}
                resellers={resellers}
                orderTypeFilter="dropship"
            />
          
          <Card>
            <CardHeader>
              <CardTitle>Add New Reseller</CardTitle>
              <CardDescription>Enter the details for a new dropshipping partner.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input placeholder="Store Name*" value={newReseller.storeName || ''} onChange={e => setNewReseller({ ...newReseller, storeName: e.target.value })} />
                    <Input placeholder="Contact Person Name*" value={newReseller.contactName || ''} onChange={e => setNewReseller({ ...newReseller, contactName: e.target.value })} />
                    <Input placeholder="Contact Info (Phone/Email)*" value={newReseller.contactInfo || ''} onChange={e => setNewReseller({ ...newReseller, contactInfo: e.target.value })} />
                    <Textarea placeholder="Address" className="sm:col-span-2" value={newReseller.address || ''} onChange={e => setNewReseller({ ...newReseller, address: e.target.value })} rows={2}/>
                    <div className="sm:col-span-2">
                        <label className="text-sm font-medium">Store Logo</label>
                        <Input type="file" accept="image/*" className="mt-2" onChange={(e) => handleLogoChange(e, true)} />
                    </div>
                </div>
                <Button onClick={handleAddReseller} className="w-full sm:w-auto">
                    <PlusCircle className="mr-2 h-4 w-4" /> Add Reseller
                </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Manage Resellers</CardTitle>
              <CardDescription>View, edit, or remove existing resellers.</CardDescription>
            </CardHeader>
            <CardContent>
               <div className="mb-4">
                    <div className="relative w-full sm:max-w-xs">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Search resellers..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-8"
                        />
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Logo</TableHead>
                                <TableHead>Store Name</TableHead>
                                <TableHead>Contact Person</TableHead>
                                <TableHead>Contact Info</TableHead>
                                <TableHead>Metrics</TableHead>
                                <TableHead>Balance</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredResellers.map((reseller) => (
                                <TableRow key={reseller.id}>
                                    <TableCell>{renderCell(reseller, 'storeLogoFile')}</TableCell>
                                    <TableCell className="font-medium">{renderCell(reseller, 'storeName')}</TableCell>
                                    <TableCell>{renderCell(reseller, 'contactName')}</TableCell>
                                    <TableCell>{renderCell(reseller, 'contactInfo')}</TableCell>
                                    <TableCell>{renderCell(reseller, 'metrics')}</TableCell>
                                    <TableCell>{renderCell(reseller, 'balance')}</TableCell>
                                    <TableCell className="text-right">
                                        {isEditing?.id === reseller.id ? (
                                            <div className="flex items-center gap-1 justify-end">
                                                <Button variant="ghost" size="icon" onClick={handleUpdateReseller}><Save className="h-4 w-4 text-green-600" /></Button>
                                                <Button variant="ghost" size="icon" onClick={() => setIsEditing(null)}><XCircle className="h-4 w-4 text-red-600" /></Button>
                                            </div>
                                        ) : (
                                        <AlertDialog>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" className="h-8 w-8 p-0">
                                                        <span className="sr-only">Open menu</span>
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem onClick={() => setIsEditing(reseller)}>
                                                        <Edit className="mr-2 h-4 w-4" /> Edit
                                                    </DropdownMenuItem>
                                                    <AlertDialogTrigger asChild>
                                                        <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={(e) => e.preventDefault()}>
                                                            <Trash2 className="mr-2 h-4 w-4" /> Remove
                                                        </DropdownMenuItem>
                                                    </AlertDialogTrigger>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        This will permanently remove the reseller. This action cannot be undone.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => handleRemoveReseller(reseller.id)} className="bg-destructive hover:bg-destructive/90">
                                                        Yes, remove reseller
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="wholesale" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Wholesale Hub</CardTitle>
              <CardDescription>
                Manage wholesale clients, bulk orders, and pricing tiers.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-center text-muted-foreground p-8">Coming Soon: Wholesale client management and dashboard.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
