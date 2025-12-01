
'use client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MoreHorizontal, PlusCircle, Trash2, Edit, Save, XCircle, Search, TrendingUp, PackageCheck, Hourglass, PackageX, Users, DollarSign, BarChart, Upload, Loader2 } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { db, storage } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, doc, setDoc, deleteDoc, runTransaction } from 'firebase/firestore';
import type { Dropshipper, Order, Expense, InventoryItem, Store } from '@/types';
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
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';


async function registerDropshipper(data: any) {
  // In a real app, this would be a call to a secure backend endpoint (Cloud Function)
  // For this demo, we're simulating the function's logic on the client.
  // This is NOT secure for production.
  console.log("Simulating Cloud Function call with data:", data);

  // Here you would typically call your Cloud Function
  // const response = await fetch('YOUR_CLOUD_FUNCTION_URL', {
  //   method: 'POST',
  //   headers: { 'Content-Type': 'application/json' },
  //   body: JSON.stringify(data)
  // });
  // if (!response.ok) {
  //   const error = await response.json();
  //   throw new Error(error.error || 'Registration failed');
  // }
  // return response.json();

  // --- SIMULATION ---
  // We'll just return a success message with dummy data
  await new Promise(resolve => setTimeout(resolve, 1500)); // Simulate network delay
  return {
    success: true,
    message: 'Dropshipper registered (SIMULATED)',
    data: {
      uid: `sim_${Date.now()}`,
      email: `${data.phone}@dropship.artronyx.local`,
      tempPassword: 'password123',
      storeId: `sim_${Date.now()}`
    }
  }
}


export default function DropWholesalePage() {
  const [dropshippers, setDropshippers] = useState<Dropshipper[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState<Dropshipper | null>(null);
  const [newDropshipper, setNewDropshipper] = useState({
      name: '',
      phone: '',
      storeName: '',
      address: '',
      nidNumber: '',
      nidImageUrl: '',
      deliveryArea: '',
      codPreference: true
  });
  const [isRegistering, setIsRegistering] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const { toast } = useToast();
  const [selectedOrderRows, setSelectedOrderRows] = useState<string[]>([]);
  
  useEffect(() => {
    const unsubDropshippers = onSnapshot(collection(db, 'dropshippers'), (snapshot) => {
        setDropshippers(snapshot.docs.map(doc => ({ ...doc.data() } as Dropshipper)));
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
      unsubDropshippers();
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


  const filteredDropshippers = useMemo(() => {
    if (!searchQuery) return dropshippers;
    const lowercasedQuery = searchQuery.toLowerCase();
    return dropshippers.filter(d =>
        d.storeName.toLowerCase().includes(lowercasedQuery) ||
        d.phone.includes(lowercasedQuery)
    );
  }, [dropshippers, searchQuery]);


  const handleRegisterDropshipper = async () => {
      const requiredFields = ['name', 'phone', 'storeName', 'address', 'nidNumber', 'nidImageUrl'];
      for (const field of requiredFields) {
          if (!newDropshipper[field as keyof typeof newDropshipper]) {
              toast({ variant: 'destructive', title: 'Error', description: `Field "${field}" is required.` });
              return;
          }
      }
      setIsRegistering(true);
      try {
        const result = await registerDropshipper(newDropshipper);
        if (result.success) {
            toast({ 
                title: 'Registration Successful (Simulated)', 
                description: (
                    <pre className="mt-2 w-[340px] rounded-md bg-slate-950 p-4">
                        <code className="text-white">{JSON.stringify(result.data, null, 2)}</code>
                    </pre>
                )
            });
            setNewDropshipper({ name: '', phone: '', storeName: '', address: '', nidNumber: '', nidImageUrl: '', deliveryArea: '', codPreference: true });
        }
      } catch (error: any) {
          toast({ variant: 'destructive', title: 'Registration Failed', description: error.message });
      } finally {
          setIsRegistering(false);
      }
  };
  
  const handleUpdateDropshipper = async () => {
    if (!isEditing) return;
    // In a real app, this would call a cloud function to update securely
    await setDoc(doc(db, 'dropshippers', isEditing.uid), isEditing, { merge: true });
    toast({ title: 'Success', description: 'Dropshipper updated successfully.' });
    setIsEditing(null);
  };
  
  const handleRemoveDropshipper = async (uid: string) => {
    // This should also trigger a cloud function to delete the auth user and associated store data
    await deleteDoc(doc(db, 'dropshippers', uid));
    await deleteDoc(doc(db, 'stores', uid));
    toast({ variant: 'destructive', title: 'Dropshipper Removed' });
  };

  const renderCell = (dropshipper: Dropshipper, field: keyof Dropshipper) => {
    const isCurrentEditing = isEditing?.uid === dropshipper.uid;
    const value = isCurrentEditing && isEditing ? isEditing[field as keyof Dropshipper] : dropshipper[field as keyof Dropshipper];

    if (isCurrentEditing) {
        return <Input value={value as string || ''} onChange={(e) => setIsEditing({...isEditing, [field]: e.target.value})} className="h-8" />;
    }
    
    return value as string;
  }

  const StatCard = ({ title, value, icon: Icon, isCurrency = true, count }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean; count?: number }) => (
    <div className="p-6">
        <div className="flex items-center justify-between pb-1">
            <h3 className="font-medium tracking-tight text-muted-foreground text-base">{title}</h3>
            <Icon className="h-4 w-4 text-muted-foreground text-primary" />
        </div>
        <div className="text-3xl font-bold">
            {isCurrency ? `৳${value.toLocaleString()}` : value}
        </div>
        {count !== undefined && <p className="text-xs text-muted-foreground mt-1">{count} orders</p>}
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
          <div className="rounded-2xl border-border/30 bg-card/10 text-card-foreground transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm">
            <Carousel
                opts={{ align: "start", loop: true }}
                plugins={[Autoplay({ delay: 4000, stopOnInteraction: true })]}
                className="w-full"
            >
                <CarouselContent className="md:-ml-2">
                    <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Total Orders (This Month)" value={dropshipSummary.totalValue} icon={TrendingUp} count={dropshipSummary.totalOrders} /></CarouselItem>
                    <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Delivered" value={dropshipSummary.deliveredCount} icon={PackageCheck} isCurrency={false} /></CarouselItem>
                    <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Pending" value={dropshipSummary.pendingCount} icon={Hourglass} isCurrency={false} /></CarouselItem>
                    <CarouselItem className="md:basis-1/2 lg:basis-1/4 md:pl-2"><StatCard title="Cancelled/Returned" value={dropshipSummary.cancelledCount} icon={PackageX} isCurrency={false} /></CarouselItem>
                </CarouselContent>
            </Carousel>
          </div>
          
            <DataTable
                orders={dropshipOrders}
                selectedRows={selectedOrderRows}
                setSelectedRows={setSelectedOrderRows}
                expenses={expenses}
                inventory={inventory}
                orderTypeFilter="dropship"
            />
          
          <Card>
            <CardHeader>
              <CardTitle>Register New Dropshipper</CardTitle>
              <CardDescription>Register a new partner via an automated system.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input placeholder="Full Name*" value={newDropshipper.name} onChange={e => setNewDropshipper({ ...newDropshipper, name: e.target.value })} />
                    <Input placeholder="Phone (01...)*" value={newDropshipper.phone} onChange={e => setNewDropshipper({ ...newDropshipper, phone: e.target.value })} />
                    <Input placeholder="Store Name*" value={newDropshipper.storeName} onChange={e => setNewDropshipper({ ...newDropshipper, storeName: e.target.value })} />
                    <Input placeholder="NID Number*" value={newDropshipper.nidNumber} onChange={e => setNewDropshipper({ ...newDropshipper, nidNumber: e.target.value })} />
                    <Textarea placeholder="Full Address*" className="sm:col-span-2" value={newDropshipper.address} onChange={e => setNewDropshipper({ ...newDropshipper, address: e.target.value })} rows={2}/>
                    <Input placeholder="NID Image URL*" className="sm:col-span-2" value={newDropshipper.nidImageUrl} onChange={e => setNewDropshipper({ ...newDropshipper, nidImageUrl: e.target.value })} />
                    <Input placeholder="Delivery Area" value={newDropshipper.deliveryArea} onChange={e => setNewDropshipper({ ...newDropshipper, deliveryArea: e.target.value })} />
                     <div className="flex items-center space-x-2">
                        <Switch id="cod-preference" checked={newDropshipper.codPreference} onCheckedChange={(checked) => setNewDropshipper({...newDropshipper, codPreference: checked})} />
                        <Label htmlFor="cod-preference">COD Preference Enabled</Label>
                    </div>
                </div>
                <Button onClick={handleRegisterDropshipper} disabled={isRegistering} className="w-full sm:w-auto">
                    {isRegistering ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
                     {isRegistering ? 'Registering...' : 'Register Dropshipper'}
                </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Manage Dropshippers</CardTitle>
              <CardDescription>View, edit, or remove existing dropshippers.</CardDescription>
            </CardHeader>
            <CardContent>
               <div className="mb-4">
                    <div className="relative w-full sm:max-w-xs">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Search by store name or phone..."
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
                                <TableHead>Store Name</TableHead>
                                <TableHead>Phone</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>UID</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredDropshippers.map((d) => (
                                <TableRow key={d.uid}>
                                    <TableCell className="font-medium">{renderCell(d, 'storeName')}</TableCell>
                                    <TableCell>{renderCell(d, 'phone')}</TableCell>
                                    <TableCell>{renderCell(d, 'status')}</TableCell>
                                    <TableCell className="font-mono text-xs">{d.uid}</TableCell>
                                    <TableCell className="text-right">
                                        {isEditing?.uid === d.uid ? (
                                            <div className="flex items-center gap-1 justify-end">
                                                <Button variant="ghost" size="icon" onClick={handleUpdateDropshipper}><Save className="h-4 w-4 text-green-600" /></Button>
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
                                                    <DropdownMenuItem onClick={() => setIsEditing(d)}>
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
                                                        This will permanently remove the dropshipper and their associated data. This action cannot be undone.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => handleRemoveDropshipper(d.uid)} className="bg-destructive hover:bg-destructive/90">
                                                        Yes, remove dropshipper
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
