
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, InventoryItem, User, Reseller, Task } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, setDoc, addDoc, deleteDoc, writeBatch, query, where, getDocs, updateDoc, orderBy, limit } from 'firebase/firestore';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, Loader2, Send, Copy, Link as LinkIcon, MoreHorizontal, MessageSquare, Play, Pause, Eye, Edit, Trash2, Package, PackageCheck, PackageX, ListTodo } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';

type CombinedReseller = Reseller & Partial<Pick<User, 'name' | 'email' | 'phone'>> & {
    totalOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
};

export default function DropshipPage() {
  const [resellers, setResellers] = useState<CombinedReseller[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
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
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [taskTargetReseller, setTaskTargetReseller] = useState<CombinedReseller | null>(null);
  const [newTaskData, setNewTaskData] = useState<Partial<Omit<Task, 'id' | 'createdAt'>>>({
    name: '',
    date: new Date().toISOString().split('T')[0],
    notes: '',
    priority: 'Medium',
    status: 'Pending',
  });


  useEffect(() => {
    setRegistrationLink(`${window.location.origin}/register`);

    const unsubOrders = onSnapshot(collection(db, 'orders'), (snapshot) => {
        setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
    });
    
    const unsubResellers = onSnapshot(query(collection(db, 'dropshippers'), orderBy('userId', 'asc')), async (snapshot) => {
        const fetchedResellers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller));
        
        // --- One-time migration for existing dropshippers ---
        const resellersWithoutId = fetchedResellers.filter(r => !r.dropshipperId);
        if (resellersWithoutId.length > 0) {
            const allResellersWithId = fetchedResellers.filter(r => r.dropshipperId && !isNaN(Number(r.dropshipperId)));
            let maxId = 202109; // Start before the initial value
            if (allResellersWithId.length > 0) {
                 maxId = Math.max(...allResellersWithId.map(r => Number(r.dropshipperId)));
            }
           
            const batch = writeBatch(db);
            resellersWithoutId.forEach((reseller) => {
                maxId++;
                const resellerRef = doc(db, 'dropshippers', reseller.id);
                batch.update(resellerRef, { dropshipperId: String(maxId) });
            });
            await batch.commit();
            console.log(`Migrated ${resellersWithoutId.length} dropshippers with new IDs.`);
            // Data will be refetched by the listener, so no need to update state manually
            return;
        }
        // --- End of one-time migration ---

        const usersRef = collection(db, 'users');
        const usersSnapshot = await getDocs(usersRef);
        const usersMap = new Map(usersSnapshot.docs.map(doc => [doc.id, doc.data() as User]));
        
        const allOrdersSnapshot = await getDocs(collection(db, 'orders'));
        const allOrders = allOrdersSnapshot.docs.map(doc => doc.data() as Order);

        const combinedResellers = fetchedResellers.map(reseller => {
            const userData = usersMap.get(reseller.userId);
            const resellerOrders = allOrders.filter(o => o.resellerId === reseller.userId);
            
            return {
                ...reseller,
                name: userData?.name,
                email: userData?.email,
                phone: userData?.phone,
                totalOrders: resellerOrders.length,
                deliveredOrders: resellerOrders.filter(o => o.deliveryStatus === 'Delivered').length,
                cancelledOrders: resellerOrders.filter(o => ['Cancelled', 'Returned'].includes(o.deliveryStatus)).length
            };
        });

        setResellers(combinedResellers);
        setLoading(false);
    });

    return () => {
        unsubOrders();
        unsubResellers();
    };
}, []);

    const handleAddTask = async () => {
        if (!newTaskData.name || !newTaskData.date || !taskTargetReseller) {
            toast({ variant: 'destructive', title: 'Error', description: 'Task name and date are required.' });
            return;
        }
        const taskData: Omit<Task, 'id'> = {
            name: newTaskData.name,
            userId: taskTargetReseller.userId,
            date: newTaskData.date,
            time: newTaskData.time || '',
            priority: newTaskData.priority || 'Medium',
            notes: newTaskData.notes || '',
            status: 'Pending',
            createdAt: new Date().toISOString(),
        };
        await addDoc(collection(db, 'tasks'), taskData);
        toast({ title: 'Task Added', description: `Task assigned to ${taskTargetReseller.storeName}.` });
        setIsAddTaskOpen(false);
        setNewTaskData({ name: '', date: new Date().toISOString().split('T')[0], notes: '', priority: 'Medium', status: 'Pending' });
    };

    const handleOpenAddTask = (reseller: CombinedReseller) => {
        setTaskTargetReseller(reseller);
        setIsAddTaskOpen(true);
    };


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
                status: 'active',
                notice: ''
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
        });

        const userRef = doc(db, 'users', userId);
        batch.update(userRef, {
            name: name,
            phone: phone,
        });

        await batch.commit();
        toast({ title: 'Success', description: 'Dropshipper profile updated.' });
        setIsEditingProfile(null);
    };

    const handleBulkStatusChange = async (newStatus: 'active' | 'paused') => {
        const batch = writeBatch(db);
        selectedRows.forEach(id => {
            const resellerRef = doc(db, 'dropshippers', id);
            batch.update(resellerRef, { status: newStatus });
        });
        await batch.commit();
        toast({ title: 'Bulk Update Successful', description: `${selectedRows.length} dropshippers set to ${newStatus}.` });
        setSelectedRows([]);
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

            // Delete from dropshippers collection
            const resellerRef = doc(db, 'dropshippers', reseller.id);
            batch.delete(resellerRef);

            // Delete from users collection
            const userRef = doc(db, 'users', reseller.userId);
            batch.delete(userRef);
            
            // Note: This does not delete the user from Firebase Auth, which requires a backend function.
            // This behavior is consistent with other delete operations in the app.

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


  const handleStatusChange = async (reseller: Reseller) => {
    const newStatus = reseller.status === 'active' ? 'paused' : 'active';
    const resellerRef = doc(db, 'dropshippers', reseller.id);
    await updateDoc(resellerRef, { status: newStatus });
    toast({ title: 'Status Updated', description: `${reseller.storeName} is now ${newStatus}.` });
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
                                <DropdownMenuItem onSelect={() => handleBulkStatusChange('active')}>Set Status to Active</DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => handleBulkStatusChange('paused')}>Set Status to Paused</DropdownMenuItem>
                                <DropdownMenuSeparator />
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
                            <TableHead>Delivered</TableHead>
                            <TableHead>Cancelled</TableHead>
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
                                    <Badge variant={ds.status === 'active' ? 'default' : 'secondary'} className={ds.status === 'active' ? 'bg-green-600' : ''}>
                                        {ds.status || 'active'}
                                    </Badge>
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-1.5">
                                        <Package className="h-4 w-4 text-muted-foreground" />
                                        {ds.totalOrders}
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-1.5 text-green-600">
                                        <PackageCheck className="h-4 w-4" />
                                        {ds.deliveredOrders}
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-1.5 text-red-600">
                                        <PackageX className="h-4 w-4" />
                                        {ds.cancelledOrders}
                                    </div>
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
                                                <DropdownMenuItem onClick={() => handleOpenAddTask(ds)}>
                                                    <ListTodo className="mr-2 h-4 w-4" /> Add Task
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => copyAppLink(ds)}>
                                                    <Copy className="mr-2 h-4 w-4"/> Copy App Link
                                                </DropdownMenuItem>
                                                 <DropdownMenuSeparator />
                                                <DropdownMenuItem onClick={() => handleStatusChange(ds)}>
                                                    {ds.status === 'active' ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
                                                    {ds.status === 'active' ? 'Pause' : 'Activate'}
                                                </DropdownMenuItem>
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

        <Dialog open={isAddTaskOpen} onOpenChange={setIsAddTaskOpen}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Add Task for {taskTargetReseller?.storeName}</DialogTitle>
                    <DialogDescription>Assign a new task to this dropshipper.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                    <Input placeholder="Task Name*" value={newTaskData.name} onChange={e => setNewTaskData({...newTaskData, name: e.target.value})} />
                    <Input type="date" value={newTaskData.date} onChange={e => setNewTaskData({...newTaskData, date: e.target.value})} />
                    <Textarea placeholder="Notes (optional)" value={newTaskData.notes} onChange={e => setNewTaskData({...newTaskData, notes: e.target.value})} />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setIsAddTaskOpen(false)}>Cancel</Button>
                    <Button onClick={handleAddTask}>Add Task</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
        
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


    </div>
  );
}

    