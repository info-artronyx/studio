
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, User, Reseller, DropshipperWithdrawal, CombinedReseller } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, setDoc, addDoc, deleteDoc, writeBatch, query, where, getDocs, updateDoc, orderBy, limit } from 'firebase/firestore';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, Loader2, Send, Copy, Link as LinkIcon, MoreHorizontal, MessageSquare, Play, Pause, Eye, Edit, Trash2, Package, PackageCheck, PackageX, ListTodo, HandCoins, History, Save, XCircle, Check, Search } from 'lucide-react';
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
import { format } from 'date-fns';

export default function DropshipPage() {
  const [resellers, setResellers] = useState<CombinedReseller[]>([]);
  const [allWithdrawals, setAllWithdrawals] = useState<DropshipperWithdrawal[]>([]);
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
  
  // Withdrawal States
  const [withdrawalReseller, setWithdrawalReseller] = useState<CombinedReseller | null>(null);
  const [withdrawalAmount, setWithdrawalAmount] = useState<number | ''>('');
  const [withdrawalNotes, setWithdrawalNotes] = useState('');
  const [transactionId, setTransactionId] = useState('');
  
  // Edit Withdrawal States
  const [editingWithdrawal, setEditingWithdrawal] = useState<DropshipperWithdrawal | null>(null);
  const [isUpdatingWithdrawal, setIsUpdatingWithdrawal] = useState(false);

  const loadData = async () => {
      const [ordersSnapshot, withdrawalsSnapshot, resellersSnapshot, usersSnapshot] = await Promise.all([
          getDocs(collection(db, 'orders')),
          getDocs(collection(db, 'dropshipperWithdrawals')),
          getDocs(query(collection(db, 'dropshippers'))),
          getDocs(collection(db, 'users'))
      ]);

      const allOrders = ordersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      const fetchedWithdrawals = withdrawalsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DropshipperWithdrawal));
      setAllWithdrawals(fetchedWithdrawals.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()));

      let fetchedResellers = resellersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller));
      const usersMap = new Map(usersSnapshot.docs.map(doc => [doc.id, doc.data() as User]));

      let maxId = 202109;
      fetchedResellers.forEach(r => {
          if (r.dropshipperId && !isNaN(Number(r.dropshipperId))) {
              maxId = Math.max(maxId, Number(r.dropshipperId));
          }
      });

      const combinedResellers: CombinedReseller[] = fetchedResellers.map(reseller => {
          const userData = usersMap.get(reseller.userId);
          const resellerOrders = allOrders.filter(o => o.resellerId === reseller.userId);
          const deliveredResellerOrders = resellerOrders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
          const returnedResellerOrders = resellerOrders.filter(o => o.deliveryStatus === 'Returned');

          const totalEarnings = deliveredResellerOrders.reduce((sum, order) => {
              const sellTotal = (order.items || []).reduce((s, item) => s + ((item.price || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
              const resellerPriceTotal = (order.items || []).reduce((s, item) => s + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
              return sum + (sellTotal - resellerPriceTotal);
          }, 0);

          const totalPenalties = returnedResellerOrders.reduce((sum, order) => sum + (order.returnCharge || 200), 0);

          const totalWithdrawn = fetchedWithdrawals
              .filter(w => w.resellerId === reseller.userId)
              .reduce((sum, w) => sum + w.amount, 0);

          return {
              ...reseller,
              name: userData?.name,
              email: userData?.email,
              phone: userData?.phone,
              totalOrders: resellerOrders.length,
              deliveredOrders: deliveredResellerOrders.length,
              cancelledOrders: resellerOrders.filter(o => ['Cancelled', 'Returned', 'Failed'].includes(o.deliveryStatus)).length,
              totalEarnings,
              totalPenalties,
              totalWithdrawn,
              currentBalance: totalEarnings - totalPenalties - totalWithdrawn,
          };
      });
      
      setResellers(combinedResellers.sort((a, b) => (b.dropshipperId || '0').localeCompare(a.dropshipperId || '0')));
      setLoading(false);
  };

  useEffect(() => {
      setRegistrationLink(`${window.location.origin}/register`);
      loadData();
      
      const unsubs = [
          onSnapshot(collection(db, 'dropshippers'), () => loadData()),
          onSnapshot(collection(db, 'dropshipperWithdrawals'), () => loadData())
      ];

      return () => unsubs.forEach(unsub => unsub());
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
                createdAt: new Date().toISOString(),
            });

            const resellerDocRef = doc(db, "dropshippers", user.uid);
            batch.set(resellerDocRef, {
                userId: user.uid,
                dropshipperId: newDropshipperId,
                storeName: storeName,
                address: address,
                nidNumber: nidNumber,
                nidImageUrl: newReseller.nidImageUrl,
                joinedAt: new Date().toISOString(),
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

        const resellerRef = doc(db, 'dropshippers', userId);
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
            const resellerRef = doc(db, 'dropshippers', reseller.userId);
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
    const resellerRef = doc(db, 'dropshippers', editingNotice.reseller.userId);
    await updateDoc(resellerRef, { notice: editingNotice.notice });
    toast({ title: 'Notice Updated', description: `Notice for ${editingNotice.reseller.storeName} has been saved.` });
    setEditingNotice(null);
  };
  
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setNewReseller(prev => ({ ...prev, [name]: value }));
  };

  const handleRecordWithdrawal = async () => {
        if (!withdrawalReseller || !withdrawalAmount || withdrawalAmount <= 0) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select a reseller and enter a valid amount.' });
            return;
        }

        const withdrawalData: Omit<DropshipperWithdrawal, 'id'> = {
            resellerId: withdrawalReseller.userId,
            resellerName: withdrawalReseller.storeName,
            amount: Number(withdrawalAmount),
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

    const handleUpdateWithdrawal = async () => {
        if (!editingWithdrawal) return;
        setIsUpdatingWithdrawal(true);
        try {
            const ref = doc(db, 'dropshipperWithdrawals', editingWithdrawal.id);
            const { id, ...dataToSave } = editingWithdrawal;
            await updateDoc(ref, {
                ...dataToSave,
                amount: Number(dataToSave.amount)
            });
            toast({ title: "Settlement Updated", description: "Record has been successfully modified." });
            setEditingWithdrawal(null);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Update Failed", description: error.message });
        } finally {
            setIsUpdatingWithdrawal(false);
        }
    };

    const handleDeleteWithdrawal = async (id: string) => {
        try {
            await deleteDoc(doc(db, 'dropshipperWithdrawals', id));
            toast({ variant: 'destructive', title: "Settlement Deleted", description: "Record has been removed from logs." });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Deletion Failed", description: error.message });
        }
    };

    const isAllSelected = resellers.length > 0 && selectedRows.length === resellers.length;

    const handleSelectAll = (checked: boolean) => {
        if (checked) {
            setSelectedRows(resellers.map(r => r.userId));
        } else {
            setSelectedRows([]);
        }
    };

    const handleRowSelect = (id: string, checked: boolean) => {
        setSelectedRows(prev => checked ? [...prev, id] : prev.filter(rowId => rowId !== id));
    };

  return (
    <div className="p-4 sm:p-8 pt-6 space-y-8 bg-background/50">
        <h2 className="text-4xl font-black tracking-tighter uppercase text-primary">Dropshipping Hub</h2>
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-1 rounded-[5px] border-none shadow-xl bg-card/50 backdrop-blur-xl">
                <CardHeader>
                    <CardTitle className="text-lg font-black uppercase tracking-tight">Onboarding Hub</CardTitle>
                    <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Manual registration or link sharing</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="space-y-2">
                        <Label className="text-[10px] font-black uppercase opacity-40">Public Registration Link</Label>
                        <div className="flex items-center space-x-2">
                            <Input value={registrationLink} readOnly className="h-10 rounded-[5px] bg-muted/30 border-none font-mono text-[10px]" />
                            <Button type="button" size="icon" variant="outline" onClick={() => { navigator.clipboard.writeText(registrationLink); toast({title: 'Copied'}); }} className="rounded-[5px] h-10 w-10">
                                <Copy className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                    <Separator className="opacity-50" />
                    <div className="space-y-4">
                        <p className="text-[10px] font-black uppercase text-primary tracking-widest">Manual Entry Profile</p>
                        <div className="grid grid-cols-1 gap-3">
                            <Input name="name" placeholder="Full Name*" onChange={handleInputChange} value={newReseller.name} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Input name="email" type="email" placeholder="Email Address*" onChange={handleInputChange} value={newReseller.email} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Input name="password" type="password" placeholder="Set Password*" onChange={handleInputChange} value={newReseller.password} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Input name="phone" placeholder="Phone Number*" onChange={handleInputChange} value={newReseller.phone} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Input name="storeName" placeholder="Store Name*" onChange={handleInputChange} value={newReseller.storeName} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Input name="nidNumber" placeholder="NID Number*" onChange={handleInputChange} value={newReseller.nidNumber} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Textarea name="address" placeholder="Full Address*" onChange={handleInputChange} value={newReseller.address} className="rounded-[5px] text-xs font-medium min-h-[80px]" />
                        </div>
                        <Button onClick={handleInviteUser} disabled={isInviting} className="w-full h-11 rounded-[5px] font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                            {isInviting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <PlusCircle className="mr-2 h-4 w-4"/>}
                            Authorize Dropshipper
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <div className="lg:col-span-2 space-y-8">
                <Card className="rounded-[5px] border-none shadow-2xl bg-card/50 backdrop-blur-xl overflow-hidden">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Active Dropshippers</CardTitle>
                            <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Market partner portfolio</CardDescription>
                        </div>
                        {selectedRows.length > 0 && (
                            <Button variant="default" size="sm" onClick={() => setIsBulkNoticeOpen(true)} className="h-8 rounded-[5px] font-black uppercase text-[9px] tracking-widest">
                                Bulk Notice ({selectedRows.length})
                            </Button>
                        )}
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="relative overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-slate-900 hover:bg-slate-900 border-none">
                                        <TableHead className="w-[40px] pl-6"><Checkbox checked={isAllSelected} onCheckedChange={(checked) => handleSelectAll(Boolean(checked))} className="border-white/30 data-[state=checked]:bg-primary" /></TableHead>
                                        <TableHead className="text-[9px] font-black uppercase text-white/60 py-4">Store Identity</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase text-white/60">Status</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase text-white/60">Orders</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase text-white/60">Earnings</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase text-white/60">Balance</TableHead>
                                        <TableHead className="text-right pr-6 text-[9px] font-black uppercase text-white/60">Control</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {loading ? (
                                        <TableRow><TableCell colSpan={7} className="text-center py-20 uppercase font-black text-[10px] opacity-20 tracking-widest">Gathering intelligence...</TableCell></TableRow>
                                    ) : resellers.map((ds) => (
                                        <TableRow key={ds.userId} className="group border-b border-border/20 hover:bg-muted/40 transition-colors">
                                            <TableCell className="pl-6"><Checkbox checked={selectedRows.includes(ds.userId)} onCheckedChange={(checked) => handleRowSelect(ds.userId, Boolean(checked))} className="border-primary/20 data-[state=checked]:bg-primary" /></TableCell>
                                            <TableCell className="py-4">
                                                <div className="flex flex-col"><span className="font-black text-sm tracking-tighter uppercase">{ds.storeName}</span><span className="text-[9px] font-mono text-primary font-bold">{ds.dropshipperId}</span></div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge className={cn("rounded-lg border-none text-[8px] font-black uppercase tracking-widest px-2 py-0.5", ds.status === 'approved' ? 'bg-emerald-500/10 text-emerald-600' : ds.status === 'suspended' ? 'bg-rose-500/10 text-rose-600' : 'bg-amber-500/10 text-amber-600')}>
                                                    {ds.status || 'pending'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="font-black text-xs">{ds.totalOrders}</TableCell>
                                            <TableCell className="font-black text-xs">৳{ds.totalEarnings.toLocaleString()}</TableCell>
                                            <TableCell className={cn("font-black text-sm tracking-tighter", ds.currentBalance >= 0 ? 'text-primary' : 'text-rose-600')}>
                                                ৳{ds.currentBalance.toLocaleString()}
                                            </TableCell>
                                            <TableCell className="text-right pr-6">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10 transition-colors"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuPortal>
                                                        <DropdownMenuContent align="end" className="w-[220px] rounded-xl bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2 z-[100]">
                                                            <DropdownMenuItem asChild className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Link href={`/d?impersonate=${ds.userId}`}><Eye className="mr-3 h-4 w-4 opacity-50" /> See Dashboard</Link></DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => setIsEditingProfile(ds)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Edit className="mr-3 h-4 w-4 opacity-50" /> Edit Profile</DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => setWithdrawalReseller(ds)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-primary"><HandCoins className="mr-3 h-4 w-4 opacity-50" /> Record Settlement</DropdownMenuItem>
                                                            <DropdownMenuSeparator className="bg-border/30" />
                                                            <DropdownMenuItem onClick={() => setEditingNotice({reseller: ds, notice: ds.notice || ''})} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><MessageSquare className="mr-3 h-4 w-4 opacity-50" /> Update Notice</DropdownMenuItem>
                                                            <DropdownMenuSeparator className="bg-border/30" />
                                                            <AlertDialog>
                                                                <AlertDialogTrigger asChild><DropdownMenuItem onSelect={e => e.preventDefault()} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-rose-600"><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Purge Account</DropdownMenuItem></AlertDialogTrigger>
                                                                <AlertDialogContent className="rounded-[5px]">
                                                                    <AlertDialogHeader><AlertDialogTitle className="font-black uppercase">Final Authorization</AlertDialogTitle><AlertDialogDescription className="text-xs font-bold uppercase opacity-60">This will permanently delete {ds.storeName} and all associated access. Irreversible.</AlertDialogDescription></AlertDialogHeader>
                                                                    <AlertDialogFooter><AlertDialogCancel className="rounded-[5px]">Abort</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteReseller(ds)} className="bg-destructive hover:bg-destructive/90 rounded-[5px]">Authorize Delete</AlertDialogAction></AlertDialogFooter>
                                                                </AlertDialogContent>
                                                            </AlertDialog>
                                                        </DropdownMenuContent>
                                                    </DropdownMenuPortal>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-[5px] border-none shadow-2xl bg-card/50 backdrop-blur-xl overflow-hidden">
                    <CardHeader>
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-primary/10"><History className="h-5 w-5 text-primary" /></div>
                            <div><CardTitle className="text-lg font-black uppercase tracking-tight">Settlement Logs</CardTitle><CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-50">Recent financial outflows to partners</CardDescription></div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="relative overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-muted/30 border-none">
                                        <TableHead className="text-[9px] font-black uppercase py-3 pl-6">Date</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase">Recipient</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase">Transaction ID</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase">Amount</TableHead>
                                        <TableHead className="text-right pr-6 text-[9px] font-black uppercase">Control</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {allWithdrawals.slice(0, 15).map((w) => (
                                        <TableRow key={w.id} className="border-b border-border/20 hover:bg-muted/20 transition-colors">
                                            <TableCell className="py-3 pl-6 font-black text-[10px] opacity-40 uppercase">{format(new Date(w.date), 'dd MMM yy')}</TableCell>
                                            <TableCell className="font-bold text-xs uppercase tracking-tighter">{w.resellerName}</TableCell>
                                            <TableCell className="font-mono text-[10px] text-primary">{w.transactionId || '---'}</TableCell>
                                            <TableCell className="font-black text-sm tracking-tighter">৳{w.amount.toLocaleString()}</TableCell>
                                            <TableCell className="text-right pr-6">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7 rounded-full"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuPortal>
                                                        <DropdownMenuContent align="end" className="w-[180px] rounded-xl bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2 z-[100]">
                                                            <DropdownMenuItem onClick={() => setEditingWithdrawal(w)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Edit className="mr-3 h-4 w-4 opacity-50" /> Modify Record</DropdownMenuItem>
                                                            <DropdownMenuSeparator className="bg-border/30" />
                                                            <AlertDialog>
                                                                <AlertDialogTrigger asChild><DropdownMenuItem onSelect={e => e.preventDefault()} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-rose-600"><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Purge Entry</DropdownMenuItem></AlertDialogTrigger>
                                                                <AlertDialogContent className="rounded-[5px]">
                                                                    <AlertDialogHeader><AlertDialogTitle className="font-black uppercase">Delete Settlement?</AlertDialogTitle><AlertDialogDescription className="text-xs font-bold uppercase opacity-60">This will remove the payment log and the amount will be added back to the dropshipper's balance.</AlertDialogDescription></AlertDialogHeader>
                                                                    <AlertDialogFooter><AlertDialogCancel className="rounded-[5px]">Abort</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteWithdrawal(w.id)} className="bg-destructive hover:bg-destructive/90 rounded-[5px]">Confirm Delete</AlertDialogAction></AlertDialogFooter>
                                                                </AlertDialogContent>
                                                            </AlertDialog>
                                                        </DropdownMenuContent>
                                                    </DropdownMenuPortal>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {allWithdrawals.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-12 italic opacity-20 uppercase text-[10px] font-black">No settlement history found.</TableCell></TableRow>}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
        
        {/* Settlement Dialog */}
        <Dialog open={!!withdrawalReseller} onOpenChange={() => setWithdrawalReseller(null)}>
            <DialogContent className="rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl max-w-md">
                <div className="bg-primary p-6 text-white"><DialogTitle className="text-2xl font-black tracking-tight uppercase">Record Settlement</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Payout Authorization for {withdrawalReseller?.storeName}</DialogDescription></div>
                <div className="p-8 space-y-6">
                    <div className="p-4 rounded-xl bg-muted/30 border border-border/50 text-center"><p className="text-[10px] font-black uppercase opacity-40 mb-1">Current Liability</p><p className="text-3xl font-black tracking-tighter text-primary">৳{withdrawalReseller?.currentBalance.toLocaleString()}</p></div>
                    <div className="space-y-4">
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Settlement Sum (BDT)*</Label><Input type="number" placeholder="e.g., 5000" value={withdrawalAmount} onChange={(e) => setWithdrawalAmount(Number(e.target.value))} className="h-12 rounded-[5px] bg-background border-none shadow-inner font-black" /></div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Transaction Link / ID</Label><Input placeholder="Bank / bKash Reference" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} className="h-12 rounded-[5px] bg-background border-none shadow-inner font-mono text-xs" /></div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Memo</Label><Textarea placeholder="Payment context..." value={withdrawalNotes} onChange={(e) => setWithdrawalNotes(e.target.value)} className="rounded-[5px] bg-background border-none shadow-inner min-h-[80px] text-xs" /></div>
                    </div>
                </div>
                <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                    <Button variant="ghost" onClick={() => setWithdrawalReseller(null)} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-12">Cancel</Button>
                    <Button onClick={handleRecordWithdrawal} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20">Authorize Payment</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        {/* Edit Settlement Dialog */}
        <Dialog open={!!editingWithdrawal} onOpenChange={(open) => !open && setEditingWithdrawal(null)}>
            <DialogContent className="rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl max-w-md">
                <div className="bg-primary p-6 text-white"><DialogTitle className="text-2xl font-black tracking-tight uppercase">Modify Settlement</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Refining payout record for {editingWithdrawal?.resellerName}</DialogDescription></div>
                <div className="p-8 space-y-6">
                    <div className="space-y-4">
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Amount (BDT)*</Label><Input type="number" value={editingWithdrawal?.amount || ''} onChange={(e) => setEditingWithdrawal(prev => prev ? {...prev, amount: Number(e.target.value)} : null)} className="h-12 rounded-[5px] bg-background border-none shadow-inner font-black" /></div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Transaction ID</Label><Input value={editingWithdrawal?.transactionId || ''} onChange={(e) => setEditingWithdrawal(prev => prev ? {...prev, transactionId: e.target.value} : null)} className="h-12 rounded-[5px] bg-background border-none shadow-inner font-mono text-xs" /></div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Memo</Label><Textarea value={editingWithdrawal?.notes || ''} onChange={(e) => setEditingWithdrawal(prev => prev ? {...prev, notes: e.target.value} : null)} className="rounded-[5px] bg-background border-none shadow-inner min-h-[80px] text-xs" /></div>
                    </div>
                </div>
                <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                    <Button variant="ghost" onClick={() => setEditingWithdrawal(null)} disabled={isUpdatingWithdrawal} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-12">Cancel</Button>
                    <Button onClick={handleUpdateWithdrawal} disabled={isUpdatingWithdrawal} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20">
                        {isUpdatingWithdrawal ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Update Record
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        {/* Notice Dialog */}
        {editingNotice && (
            <Dialog open={!!editingNotice} onOpenChange={() => setEditingNotice(null)}>
                <DialogContent className="rounded-[5px] border-none shadow-2xl bg-card/95 backdrop-blur-2xl">
                    <DialogHeader><DialogTitle className="text-xl font-black uppercase tracking-tight">System Notice</DialogTitle><DialogDescription className="text-xs font-bold uppercase opacity-50 tracking-widest">Broadcast message for {editingNotice.reseller.storeName}</DialogDescription></DialogHeader>
                    <div className="py-6"><Textarea placeholder="Enter notice text here..." value={editingNotice.notice} onChange={(e) => setEditingNotice({ ...editingNotice, notice: e.target.value })} rows={6} className="rounded-[5px] bg-muted/30 border-none p-4 font-medium" /></div>
                    <DialogFooter className="gap-3"><Button variant="ghost" onClick={() => setEditingNotice(null)} className="rounded-[5px] font-black uppercase text-[10px]">Cancel</Button><Button onClick={handleSaveNotice} className="rounded-[5px] font-black uppercase text-[10px] shadow-lg shadow-primary/20">Authorize Notice</Button></DialogFooter>
                </DialogContent>
            </Dialog>
        )}

        {/* Bulk Notice Dialog */}
        <Dialog open={isBulkNoticeOpen} onOpenChange={setIsBulkNoticeOpen}>
            <DialogContent className="rounded-[5px] border-none shadow-2xl bg-card/95 backdrop-blur-2xl">
                <DialogHeader><DialogTitle className="text-xl font-black uppercase tracking-tight">Central Notification</DialogTitle><DialogDescription className="text-xs font-bold uppercase opacity-50 tracking-widest">Broadcast to {selectedRows.length} selected partners</DialogDescription></DialogHeader>
                <div className="py-6"><Textarea placeholder="Enter global notice text..." value={bulkNoticeText} onChange={(e) => setBulkNoticeText(e.target.value)} rows={6} className="rounded-[5px] bg-muted/30 border-none p-4 font-medium" /></div>
                <DialogFooter className="gap-3"><Button variant="ghost" onClick={() => setIsBulkNoticeOpen(false)} className="rounded-[5px] font-black uppercase text-[10px]">Cancel</Button><Button onClick={handleBulkNoticeSave} className="rounded-[5px] font-black uppercase text-[10px] shadow-lg shadow-primary/20">Deploy Broadcast</Button></DialogFooter>
            </DialogContent>
        </Dialog>
        
        {/* Profile Edit Dialog */}
        {isEditingProfile && (
             <Dialog open={!!isEditingProfile} onOpenChange={() => setIsEditingProfile(null)}>
                <DialogContent className="max-w-2xl rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl">
                    <div className="bg-primary p-6 text-white"><DialogTitle className="text-2xl font-black tracking-tight uppercase">Partner Profile</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Modifying records for {isEditingProfile.storeName}</DialogDescription></div>
                     <div className="p-8 space-y-8 max-h-[70vh] overflow-y-auto pr-4">
                         <section className="space-y-4">
                            <p className="text-[10px] font-black uppercase text-primary tracking-widest">User Identity</p>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Full Name</Label><Input value={isEditingProfile.name || ''} onChange={e => setIsEditingProfile({...isEditingProfile, name: e.target.value})} className="h-10 rounded-[5px] bg-muted/30 border-none font-bold" /></div>
                                <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Phone</Label><Input value={isEditingProfile.phone || ''} onChange={e => setIsEditingProfile({...isEditingProfile, phone: e.target.value})} className="h-10 rounded-[5px] bg-muted/30 border-none font-mono" /></div>
                            </div>
                         </section>
                         <Separator className="opacity-50" />
                         <section className="space-y-4">
                            <p className="text-[10px] font-black uppercase text-primary tracking-widest">Store Configuration</p>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Store Name</Label><Input value={isEditingProfile.storeName} onChange={e => setIsEditingProfile({...isEditingProfile, storeName: e.target.value})} className="h-10 rounded-[5px] bg-muted/30 border-none font-bold uppercase" /></div>
                                <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">NID Reference</Label><Input value={isEditingProfile.nidNumber} onChange={e => setIsEditingProfile({...isEditingProfile, nidNumber: e.target.value})} className="h-10 rounded-[5px] bg-muted/30 border-none font-mono" /></div>
                                <div className="col-span-2 space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Full Address</Label><Textarea value={isEditingProfile.address} onChange={e => setIsEditingProfile({...isEditingProfile, address: e.target.value})} className="rounded-[5px] bg-muted/30 border-none min-h-[80px]" /></div>
                                <div className="col-span-2 space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Account Lifecycle</Label>
                                    <Select value={isEditingProfile.status || 'pending'} onValueChange={(value) => setIsEditingProfile({...isEditingProfile, status: value as 'pending' | 'approved' | 'suspended'})}>
                                        <SelectTrigger className="h-10 rounded-[5px] bg-muted/30 border-none font-black text-[10px] uppercase"><SelectValue /></SelectTrigger>
                                        <SelectContent className="rounded-[5px]"><SelectItem value="pending">PENDING APPROVAL</SelectItem><SelectItem value="approved">ACTIVE / APPROVED</SelectItem><SelectItem value="suspended">SUSPENDED / BLOCKED</SelectItem></SelectContent>
                                    </Select>
                                </div>
                            </div>
                         </section>
                     </div>
                    <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                        <Button variant="ghost" onClick={() => setIsEditingProfile(null)} className="flex-1 rounded-[5px] font-black uppercase text-[10px] h-12">Abort</Button>
                        <Button onClick={handleProfileUpdate} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20">Commit Changes</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        )}
    </div>
  );
}
