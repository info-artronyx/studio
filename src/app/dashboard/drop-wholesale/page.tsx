'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, InventoryItem, User, Reseller, Task, DropshipperWithdrawal } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, setDoc, addDoc, deleteDoc, writeBatch, query, where, getDocs, updateDoc, orderBy, limit } from 'firebase/firestore';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, Loader2, Send, Copy, Link as LinkIcon, MoreHorizontal, MessageSquare, Play, Pause, Eye, Edit, Trash2, Package, PackageCheck, PackageX, ListTodo, HandCoins } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type CombinedReseller = Reseller & Partial<Pick<User, 'name' | 'email' | 'phone'>> & {
    totalOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    totalEarnings: number;
    totalPenalties: number;
    totalWithdrawn: number;
    currentBalance: number;
};

export default function DropshipPage() {
  const [resellers, setResellers] = useState<CombinedReseller[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [withdrawals, setWithdrawals] = useState<DropshipperWithdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [isInviting, setIsInviting] = useState(false);
  const [newReseller, setNewReseller] = useState({
      name: '',
      email: '',
      password: '',
      phone: '',
      storeName: '',
      address: '',
      nidNumber: '',
      nidImageUrl: '',
  });
  const [registrationLink, setRegistrationLink] = useState('');
  const { toast } = useToast();
  const [editingNotice, setEditingNotice] = useState<{reseller: Reseller, notice: string} | null>(null);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [isEditingProfile, setIsEditingProfile] = useState<CombinedReseller | null>(null);
  const [isBulkNoticeOpen, setIsBulkNoticeOpen] = useState(false);
  const [bulkNoticeText, setBulkNoticeText] = useState('');
  const [withdrawalReseller, setWithdrawalReseller] = useState<CombinedReseller | null>(null);
  const [withdrawalAmount, setWithdrawalAmount] = useState<number | ''>('');
  const [withdrawalNotes, setWithdrawalNotes] = useState('');
  const [transactionId, setTransactionId] = useState('');
  

  useEffect(() => {
    setRegistrationLink(`${window.location.origin}/register`);

    const unsubOrders = onSnapshot(collection(db, 'orders'), (snapshot) => {
        setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
    });
    
    const unsubWithdrawals = onSnapshot(collection(db, 'dropshipperWithdrawals'), (snapshot) => {
        setWithdrawals(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DropshipperWithdrawal)));
    });

    const unsubResellers = onSnapshot(query(collection(db, 'dropshippers')), async (snapshot) => {
        const fetchedResellers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller));
        
        let maxId = 202109;
        fetchedResellers.forEach(r => {
            if (r.dropshipperId && !isNaN(Number(r.dropshipperId))) {
                maxId = Math.max(maxId, Number(r.dropshipperId));
            }
        });

        const migrationBatch = writeBatch(db);
        let hasMigrations = false;

        fetchedResellers.forEach(r => {
            if (!r.dropshipperId) {
                maxId++;
                const newId = maxId.toString();
                const resellerRef = doc(db, 'dropshippers', r.id);
                migrationBatch.update(resellerRef, { dropshipperId: newId });
                r.dropshipperId = newId; 
                hasMigrations = true;
            }
        });
        
        if (hasMigrations) {
            await migrationBatch.commit();
            toast({ title: "Migration Complete", description: "Missing Dropshipper IDs have been generated." });
        }


        const usersRef = collection(db, 'users');
        const usersSnapshot = await getDocs(usersRef);
        const usersMap = new Map(usersSnapshot.docs.map(doc => [doc.id, doc.data() as User]));
        
        const allOrdersSnapshot = await getDocs(collection(db, 'orders'));
        const allOrders = allOrdersSnapshot.docs.map(doc => ({id: doc.id, ...doc.data()} as Order));

        const allWithdrawalsSnapshot = await getDocs(collection(db, 'dropshipperWithdrawals'));
        const allWithdrawals = allWithdrawalsSnapshot.docs.map(doc => doc.data() as DropshipperWithdrawal);

        const combinedResellers: CombinedReseller[] = fetchedResellers.map(reseller => {
            const userData = usersMap.get(reseller.userId);
            const resellerOrders = allOrders.filter(o => o.resellerId === reseller.userId);
            const deliveredResellerOrders = resellerOrders.filter(o => o.deliveryStatus === 'Delivered');
            const returnedResellerOrders = resellerOrders.filter(o => o.deliveryStatus === 'Returned');

            const totalEarnings = deliveredResellerOrders.reduce((sum, order) => {
              const sellTotal = (order.items || []).reduce((s, item) => s + ((item.price || 0) * (item.quantity || 0)), 0);
              const resellerPriceTotal = (order.items || []).reduce((s, item) => s + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
              return sum + (sellTotal - resellerPriceTotal);
            }, 0);

             const totalPenalties = returnedResellerOrders.reduce((sum, order) => sum + (order.returnCharge || 200), 0);

            const totalWithdrawn = allWithdrawals
                .filter(w => w.resellerId === reseller.id)
                .reduce((sum, w) => sum + w.amount, 0);

            return {
                ...reseller,
                name: userData?.name,
                email: userData?.email,
                phone: userData?.phone,
                totalOrders: resellerOrders.length,
                deliveredOrders: deliveredResellerOrders.length,
                cancelledOrders: resellerOrders.filter(o => ['Cancelled', 'Returned'].includes(o.deliveryStatus)).length,
                totalEarnings,
                totalPenalties,
                totalWithdrawn,
                currentBalance: totalEarnings - totalPenalties - totalWithdrawn,
            };
        });

        setResellers(combinedResellers.sort((a,b) => (b.dropshipperId || '0').localeCompare(a.dropshipperId || '0')));
        setLoading(false);
    });

    return () => {
        unsubOrders();
        unsubResellers();
        unsubWithdrawals();
    };
}, [toast]);


  const handleInviteUser = async () => {
        const { name, email, password, phone, storeName, address, nidNumber } = newReseller;
        if (!name || !email || !password || !phone || !storeName || !address || !nidNumber) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please fill all required fields.' });
            return;
        }
        setIsInviting(true);

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            const dropshippersRef = collection(db, "dropshippers");
            const q = query(dropshippersRef, orderBy("dropshipperId", "desc"), limit(1));
            const querySnapshot = await getDocs(q);
            let newDropshipperId = "202110";
            if (!querySnapshot.empty) {
                const lastDropshipper = querySnapshot.docs[0].data();
                if (lastDropshipper.dropshipperId && !isNaN(Number(lastDropshipper.dropshipperId))) {
                    newDropshipperId = (Number(lastDropshipper.dropshipperId) + 1).toString();
                }
            }

            const batch = writeBatch(db);

            const userDocRef = doc(db, "users", user.uid);
            batch.set(userDocRef, {
                name: name,
                email: email,
                phone: phone,
                role: "dropshipper",
                createdAt: new Date(),
            });

            const resellerDocRef = doc(db, "dropshippers", user.uid);
            batch.set(resellerDocRef, {
                userId: user.uid,
                dropshipperId: newDropshipperId,
                storeName: storeName,
                address: address,
                nidNumber: nidNumber,
                nidImageUrl: newReseller.nidImageUrl,
                joinedAt: new Date(),
                notice: '',
                status: 'pending'
            });
            
            await batch.commit();
            
            toast({ title: 'User Created', description: `${name} has been successfully added as a dropshipper with ID ${newDropshipperId}.` });
            setNewReseller({ name: '', email: '', password: '', phone: '', storeName: '', address: '', nidNumber: '', nidImageUrl: '' });

        } catch (error: any) {
            console.error("Error creating reseller:", error);
            toast({ variant: 'destructive', title: 'Creation Failed', description: error.message });
        } finally {
            setIsInviting(false);
        }
  };
  
    const handleProfileUpdate = async () => {
        if (!isEditingProfile) return;
        
        const { id, userId, name, phone, email, ...resellerData } = isEditingProfile;

        const batch = writeBatch(db);

        const resellerRef = doc(db, 'dropshippers', id);
        batch.update(resellerRef, {
            storeName: resellerData.storeName,
            address: resellerData.address,
            nidNumber: resellerData.nidNumber,
            status: resellerData.status,
        });

        if (name || phone) {
            const userRef = doc(db, 'users', userId);
            const userUpdateData: Partial<User> = {};
            if (name) userUpdateData.name = name;
            if (phone) userUpdateData.phone = phone;
            batch.update(userRef, userUpdateData);
        }

        await batch.commit();
        toast({ title: 'Success', description: 'Dropshipper profile updated.' });
        setIsEditingProfile(null);
    };

    const handleBulkNoticeSave = async () => {
        const batch = writeBatch(db);
        selectedRows.forEach(id => {
            const resellerRef = doc(db, 'dropshippers', id);
            batch.update(resellerRef, { notice: bulkNoticeText });
        });
        await batch.commit();
        toast({ title: 'Bulk Notice Sent', description: `Notice updated for ${selectedRows.length} dropshippers.` });
        setBulkNoticeText('');
        setIsBulkNoticeOpen(false);
        setSelectedRows([]);
    };

    const handleDeleteReseller = async (reseller: CombinedReseller) => {
        try {
            const batch = writeBatch(db);
            const resellerRef = doc(db, 'dropshippers', reseller.id);
            batch.delete(resellerRef);
            const userRef = doc(db, 'users', reseller.userId);
            batch.delete(userRef);
            await batch.commit();

            toast({
                variant: 'destructive',
                title: 'Dropshipper Deleted',
                description: `${reseller.storeName} has been permanently removed.`,
            });
        } catch (error) {
            console.error("Error deleting reseller:", error);
            toast({
                variant: 'destructive',
                title: 'Deletion Failed',
                description: 'An error occurred while deleting the dropshipper.',
            });
        }
    };

  const handleSaveNotice = async () => {
    if (!editingNotice) return;
    const resellerRef = doc(db, 'dropshippers', editingNotice.reseller.id);
    await updateDoc(resellerRef, { notice: editingNotice.notice });
    toast({ title: 'Notice Updated', description: `Notice for ${editingNotice.reseller.storeName} has been saved.` });
    setEditingNotice(null);
  };
  
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setNewReseller(prev => ({ ...prev, [name]: value }));
  };

  const copyAppLink = async (reseller: Reseller) => {
    const link = `${window.location.origin}/d`;
    try {
        await navigator.clipboard.writeText(link);
        toast({
            title: 'Link Copied!',
            description: `Dashboard link for ${reseller.storeName} has been copied.`,
        });
    } catch (err) {
        console.error('Failed to copy: ', err);
        toast({
            variant: 'destructive',
            title: 'Copy Failed',
            description: 'Could not copy the link to the clipboard.',
        });
    }
  }

  const copyRegistrationLink = async () => {
    try {
        await navigator.clipboard.writeText(registrationLink);
        toast({
            title: 'Link Copied!',
            description: 'Registration link has been copied to your clipboard.',
        });
    } catch (err) {
        console.error('Failed to copy: ', err);
        toast({
            variant: 'destructive',
            title: 'Copy Failed',
            description: 'Could not copy the registration link.',
        });
    }
  }

    const isAllSelected = resellers.length > 0 && selectedRows.length === resellers.length;

    const handleSelectAll = (checked: boolean) => {
        if (checked) {
            setSelectedRows(resellers.map(r => r.id));
        } else {
            setSelectedRows([]);
        }
    };

    const handleRowSelect = (id: string, checked: boolean) => {
        setSelectedRows(prev => checked ? [...prev, id] : prev.filter(rowId => rowId !== id));
    };
    
    const handleRecordWithdrawal = async () => {
        if (!withdrawalReseller || !withdrawalAmount || withdrawalAmount <= 0) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select a reseller and enter a valid amount.' });
            return;
        }

        const withdrawalData: Omit<DropshipperWithdrawal, 'id'> = {
            resellerId: withdrawalReseller.id,
            resellerName: withdrawalReseller.storeName,
            amount: withdrawalAmount,
            date: new Date().toISOString(),
            notes: withdrawalNotes,
            transactionId: transactionId,
        };

        await addDoc(collection(db, 'dropshipperWithdrawals'), withdrawalData);
        
        toast({ title: 'Withdrawal Recorded', description: `BDT ${withdrawalAmount} paid out to ${withdrawalReseller.storeName}.` });
        setWithdrawalReseller(null);
        setWithdrawalAmount('');
        setWithdrawalNotes('');
        setTransactionId('');
    };


  return (
    <div className="p-4 sm:p-8 pt-6 space-y-6">
        <h2 className="text-3xl font-bold tracking-tight">Dropshipping & Wholesale Hub</h2>
        
        <Card>
            <CardHeader>
                <CardTitle>Public Registration Link</CardTitle>
                <CardDescription>Share this link with potential dropshippers to allow them to register themselves.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex w-full max-w-sm items-center space-x-2">
                    <Input value={registrationLink} readOnly />
                    <Button type="button" size="icon" onClick={copyRegistrationLink}>
                        <Copy className="h-4 w-4" />
                    </Button>
                </div>
            </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <CardTitle>Register New Dropshipper</CardTitle>
                <CardDescription>Manually create a new dropshipper account and store.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <Input name="name" placeholder="Full Name" onChange={handleInputChange} value={newReseller.name} />
                    <Input name="email" type="email" placeholder="Email Address" onChange={handleInputChange} value={newReseller.email} />
                    <Input name="password" type="password" placeholder="Set Password" onChange={handleInputChange} value={newReseller.password} />
                    <Input name="phone" placeholder="Phone Number" onChange={handleInputChange} value={newReseller.phone} />
                    <Input name="storeName" placeholder="Store Name" onChange={handleInputChange} value={newReseller.storeName} />
                    <Input name="nidNumber" placeholder="NID Number" onChange={handleInputChange} value={newReseller.nidNumber} />
                </div>
                <Textarea name="address" placeholder="Full Address" onChange={handleInputChange} value={newReseller.address} className="mb-4" />
                <Input name="nidImageUrl" placeholder="NID Image URL (Optional)" onChange={handleInputChange} value={newReseller.nidImageUrl} className="mb-4" />
                <Button onClick={handleInviteUser} disabled={isInviting}>
                    {isInviting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <PlusCircle className="mr-2 h-4 w-4"/>}
                    Register Dropshipper
                </Button>
            </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <CardTitle>Manage Dropshippers</CardTitle>
                <CardDescription>View and manage all registered dropshippers.</CardDescription>
            </CardHeader>
            <CardContent className="relative overflow-x-auto">
                 {selectedRows.length > 0 && (
                    <div className="mb-4 p-2 bg-muted rounded-lg flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{selectedRows.length} selected</p>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm">Bulk Actions</Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                                <DropdownMenuItem onSelect={() => setIsBulkNoticeOpen(true)}>Set Bulk Notice</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button variant="ghost" size="sm" onClick={() => setSelectedRows([])}>Clear selection</Button>
                    </div>
                )}
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-[40px]">
                                <Checkbox
                                    checked={isAllSelected}
                                    onCheckedChange={(checked) => handleSelectAll(Boolean(checked))}
                                    aria-label="Select all"
                                />
                            </TableHead>
                            <TableHead>Store Name</TableHead>
                            <TableHead>Dropshipper ID</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Total Orders</TableHead>
                            <TableHead>Total Earnings</TableHead>
                            <TableHead>Current Balance</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={8} className="text-center">Loading resellers...</TableCell>
                            </TableRow>
                        ) : resellers.map((ds) => (
                            <TableRow key={ds.id} data-state={selectedRows.includes(ds.id) && "selected"}>
                                <TableCell>
                                     <Checkbox
                                        checked={selectedRows.includes(ds.id)}
                                        onCheckedChange={(checked) => handleRowSelect(ds.id, Boolean(checked))}
                                        aria-label="Select row"
                                    />
                                </TableCell>
                                <TableCell className="font-medium whitespace-nowrap">{ds.storeName}</TableCell>
                                <TableCell className="font-mono text-xs">{ds.dropshipperId}</TableCell>
                                <TableCell>
                                    <Badge variant={ds.status === 'approved' ? 'default' : ds.status === 'suspended' ? 'destructive' : 'secondary'}>
                                        {ds.status || 'pending'}
                                    </Badge>
                                </TableCell>
                                <TableCell>{ds.totalOrders}</TableCell>
                                <TableCell className="font-semibold">BDT {ds.totalEarnings.toLocaleString()}</TableCell>
                                <TableCell className={cn("font-bold", ds.currentBalance >= 0 ? 'text-primary' : 'text-destructive')}>
                                    BDT {ds.currentBalance.toLocaleString()}
                                </TableCell>
                                <TableCell className="text-right">
                                     <AlertDialog>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                 <Button variant="ghost" className="h-8 w-8 p-0">
                                                    <span className="sr-only">Open menu</span>
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent>
                                                <DropdownMenuItem asChild>
                                                    <Link href={`/d?impersonate=${ds.userId}`}>
                                                        <Eye className="mr-2 h-4 w-4"/> See Dashboard
                                                    </Link>
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => setIsEditingProfile(ds)}>
                                                    <Edit className="mr-2 h-4 w-4" /> Edit Profile
                                                </DropdownMenuItem>
                                                 <DropdownMenuItem onClick={() => setWithdrawalReseller(ds)}>
                                                    <HandCoins className="mr-2 h-4 w-4" /> Record Withdrawal
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => copyAppLink(ds)}>
                                                    <Copy className="mr-2 h-4 w-4"/> Copy App Link
                                                </DropdownMenuItem>
                                                 <DropdownMenuSeparator />
                                                <DropdownMenuItem onClick={() => setEditingNotice({reseller: ds, notice: ds.notice || ''})}>
                                                    <MessageSquare className="mr-2 h-4 w-4" /> Edit Notice
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                 <AlertDialogTrigger asChild>
                                                    <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={e => e.preventDefault()}>
                                                        <Trash2 className="mr-2 h-4 w-4"/> Delete Dropshipper
                                                    </DropdownMenuItem>
                                                 </AlertDialogTrigger>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                         <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    This will permanently delete {ds.storeName}. This will remove their login and all associated data. This action cannot be undone.
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                <AlertDialogAction onClick={() => handleDeleteReseller(ds)} className="bg-destructive hover:bg-destructive/90">
                                                    Yes, delete
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
        
        {editingNotice && (
            <Dialog open={!!editingNotice} onOpenChange={() => setEditingNotice(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Edit Notice for {editingNotice.reseller.storeName}</DialogTitle>
                        <DialogDescription>
                            This notice will be displayed prominently on the dropshipper's dashboard.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Textarea
                            placeholder="Enter notice text here..."
                            value={editingNotice.notice}
                            onChange={(e) => setEditingNotice({ ...editingNotice, notice: e.target.value })}
                            rows={6}
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="secondary" onClick={() => setEditingNotice(null)}>Cancel</Button>
                        <Button onClick={handleSaveNotice}>Save Notice</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        )}

        
        {isEditingProfile && (
             <Dialog open={!!isEditingProfile} onOpenChange={() => setIsEditingProfile(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Edit Profile for {isEditingProfile.storeName}</DialogTitle>
                    </DialogHeader>
                     <div className="py-4 space-y-4 max-h-[70vh] overflow-y-auto pr-4">
                         <h4 className="text-sm font-medium text-muted-foreground">User Details</h4>
                         <div className="space-y-2">
                             <Label htmlFor="edit-name">Full Name</Label>
                             <Input id="edit-name" value={isEditingProfile.name || ''} onChange={e => setIsEditingProfile({...isEditingProfile, name: e.target.value})} />
                         </div>
                         <div className="space-y-2">
                             <Label htmlFor="edit-phone">Phone</Label>
                             <Input id="edit-phone" value={isEditingProfile.phone || ''} onChange={e => setIsEditingProfile({...isEditingProfile, phone: e.target.value})} />
                         </div>
                          <div className="space-y-2">
                             <Label htmlFor="edit-email">Email</Label>
                             <Input id="edit-email" value={isEditingProfile.email || ''} disabled />
                         </div>

                        <h4 className="text-sm font-medium text-muted-foreground pt-4 border-t">Store Details</h4>
                         <div className="space-y-2">
                             <Label htmlFor="edit-storeName">Store Name</Label>
                             <Input id="edit-storeName" value={isEditingProfile.storeName} onChange={e => setIsEditingProfile({...isEditingProfile, storeName: e.target.value})} />
                         </div>
                          <div className="space-y-2">
                             <Label htmlFor="edit-nid">NID Number</Label>
                             <Input id="edit-nid" value={isEditingProfile.nidNumber} onChange={e => setIsEditingProfile({...isEditingProfile, nidNumber: e.target.value})} />
                         </div>
                         <div className="space-y-2">
                             <Label htmlFor="edit-address">Address</Label>
                             <Textarea id="edit-address" value={isEditingProfile.address} onChange={e => setIsEditingProfile({...isEditingProfile, address: e.target.value})} />
                         </div>
                         <div className="space-y-2">
                            <Label htmlFor="edit-status">Account Status</Label>
                            <Select value={isEditingProfile.status || 'pending'} onValueChange={(value) => setIsEditingProfile({...isEditingProfile, status: value as 'pending' | 'approved' | 'suspended'})}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="pending">Pending</SelectItem>
                                    <SelectItem value="approved">Approved</SelectItem>
                                    <SelectItem value="suspended">Suspended</SelectItem>
                                </SelectContent>
                            </Select>
                         </div>
                     </div>
                    <DialogFooter>
                        <Button variant="secondary" onClick={() => setIsEditingProfile(null)}>Cancel</Button>
                        <Button onClick={handleProfileUpdate}>Save Changes</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        )}
        
        <Dialog open={isBulkNoticeOpen} onOpenChange={setIsBulkNoticeOpen}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Set Bulk Notice</DialogTitle>
                    <DialogDescription>
                        This notice will be applied to all {selectedRows.length} selected dropshippers.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4">
                    <Textarea
                        placeholder="Enter notice text here..."
                        value={bulkNoticeText}
                        onChange={(e) => setBulkNoticeText(e.target.value)}
                        rows={6}
                    />
                </div>
                <DialogFooter>
                    <Button variant="secondary" onClick={() => setIsBulkNoticeOpen(false)}>Cancel</Button>
                    <Button onClick={handleBulkNoticeSave}>Apply to All</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
        
        <Dialog open={!!withdrawalReseller} onOpenChange={() => setWithdrawalReseller(null)}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Record Withdrawal for {withdrawalReseller?.storeName}</DialogTitle>
                    <DialogDescription>
                        Current Balance: BDT {withdrawalReseller?.currentBalance.toLocaleString()}
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="withdrawal-amount">Amount Paid</Label>
                        <Input
                            id="withdrawal-amount"
                            type="number"
                            placeholder="e.g., 5000"
                            value={withdrawalAmount}
                            onChange={(e) => setWithdrawalAmount(Number(e.target.value))}
                        />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="withdrawal-notes">Notes (Optional)</Label>
                        <Textarea
                            id="withdrawal-notes"
                            placeholder="e.g., Paid via bKash"
                            value={withdrawalNotes}
                            onChange={(e) => setWithdrawalNotes(e.target.value)}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="transaction-id">Transaction ID (Optional)</Label>
                        <Input
                            id="transaction-id"
                            placeholder="e.g., TrxID12345"
                            value={transactionId}
                            onChange={(e) => setTransactionId(e.target.value)}
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="secondary" onClick={() => setWithdrawalReseller(null)}>Cancel</Button>
                    <Button onClick={handleRecordWithdrawal}>Record Payment</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

    </div>
  );
}
