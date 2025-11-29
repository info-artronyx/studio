'use client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MoreHorizontal, PlusCircle, Trash2, Edit, Save, XCircle, Search } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, doc, setDoc, deleteDoc } from 'firebase/firestore';
import type { Reseller } from '@/types';
import { useState, useMemo, useEffect } from 'react';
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

export default function DropWholesalePage() {
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState<Reseller | null>(null);
  const [newReseller, setNewReseller] = useState<Partial<Omit<Reseller, 'id' | 'createdAt'>>>({
    storeName: '', contactName: '', contactInfo: '', address: '', balance: 0, metrics: { totalProfit: 0, delivered: 0, cancelled: 0, pending: 0 }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const { toast } = useToast();

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'resellers'), (snapshot) => {
        setResellers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller)));
        setLoading(false);
    });
    return () => unsub();
  }, []);
  
  const filteredResellers = useMemo(() => {
    if (!searchQuery) return resellers;
    const lowercasedQuery = searchQuery.toLowerCase();
    return resellers.filter(reseller =>
        reseller.storeName.toLowerCase().includes(lowercasedQuery) ||
        reseller.contactName.toLowerCase().includes(lowercasedQuery) ||
        reseller.contactInfo.includes(lowercasedQuery)
    );
  }, [resellers, searchQuery]);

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
    await addDoc(collection(db, 'resellers'), resellerData);
    toast({ title: 'Success', description: 'Reseller added successfully.' });
    setNewReseller({ storeName: '', contactName: '', contactInfo: '', address: '' });
  };
  
  const handleUpdateReseller = async () => {
    if (!isEditing) return;
    const { id, ...dataToSave } = isEditing;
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

    return value as string;
  }


  return (
    <div className="p-4 sm:p-8 pt-6 space-y-6">
      <h2 className="text-2xl font-bold tracking-tight">Dropshipping & Wholesale Hub</h2>
      
      <Tabs defaultValue="dropshipping" className="space-y-4">
        <TabsList>
          <TabsTrigger value="dropshipping">Dropshipping / Reselling</TabsTrigger>
          <TabsTrigger value="wholesale">Wholesale</TabsTrigger>
        </TabsList>
        <TabsContent value="dropshipping" className="space-y-4">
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
