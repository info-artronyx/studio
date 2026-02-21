
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, User, Reseller, DropshipperWithdrawal, CombinedReseller, CashTransaction } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, setDoc, addDoc, deleteDoc, writeBatch, query, where, getDocs, updateDoc, orderBy, limit } from 'firebase/firestore';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, Loader2, Send, Copy, Link as LinkIcon, MoreHorizontal, MessageSquare, Eye, Edit, Trash2, HandCoins, History, Save, X } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';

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
  
  const [withdrawalReseller, setWithdrawalReseller] = useState<CombinedReseller | null>(null);
  const [withdrawalAmount, setWithdrawalAmount] = useState<number | ''>('');
  const [withdrawalNotes, setWithdrawalNotes] = useState('');
  const [transactionId, setTransactionId] = useState('');
  
  const [editingWithdrawal, setEditingWithdrawal] = useState<DropshipperWithdrawal | null>(null);
  const [isUpdatingWithdrawal, setIsUpdatingWithdrawal] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState<CombinedReseller | null>(null);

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
          onSnapshot(collection(db, 'dropshipperWithdrawals'), () => loadData()),
          onSnapshot(collection(db, 'orders'), () => loadData())
      ];

      return () => unsubs.forEach(unsub => unsub());
  }, []);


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
            
            toast({ title: 'User Created', description: `${name} has been successfully added.` });
            setNewReseller({ name: '', email: '', password: '', phone: '', storeName: '', address: '', nidNumber: '', nidImageUrl: '' });

        } catch (error: any) {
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

    const handleRecordWithdrawal = async () => {
        if (!withdrawalReseller || !withdrawalAmount || withdrawalAmount <= 0) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select a reseller and enter a valid amount.' });
            return;
        }

        const batch = writeBatch(db);
        const withdrawalRef = doc(collection(db, 'dropshipperWithdrawals'));
        const today = new Date().toISOString();

        const withdrawalData: Omit<DropshipperWithdrawal, 'id'> = {
            resellerId: withdrawalReseller.userId,
            resellerName: withdrawalReseller.storeName,
            amount: Number(withdrawalAmount),
            date: today,
            notes: withdrawalNotes,
            transactionId: transactionId,
        };
        batch.set(withdrawalRef, withdrawalData);

        // DETERMINISTIC ID TO PREVENT DOUBLE ENTRY IN CASH FLOW
        const cashRef = doc(db, 'cashTransactions', `wd_${withdrawalRef.id}`);
        batch.set(cashRef, {
            date: today.split('T')[0],
            amount: Number(withdrawalAmount),
            type: 'withdraw',
            memo: `Payout to Dropshipper: ${withdrawalReseller.storeName}`,
            expenseId: withdrawalRef.id,
        });

        await batch.commit();
        
        toast({ title: 'Settlement Recorded', description: `BDT ${withdrawalAmount} paid to ${withdrawalReseller.storeName}.` });
        setWithdrawalReseller(null);
        setWithdrawalAmount('');
        setWithdrawalNotes('');
        setTransactionId('');
    };

    const handleUpdateWithdrawal = async () => {
        if (!editingWithdrawal) return;
        setIsUpdatingWithdrawal(true);
        try {
            const batch = writeBatch(db);
            const ref = doc(db, 'dropshipperWithdrawals', editingWithdrawal.id);
            const { id, ...dataToSave } = editingWithdrawal;
            
            batch.update(ref, { ...dataToSave, amount: Number(dataToSave.amount) });

            // Update Cash Flow Record with same deterministic ID
            const cashRef = doc(db, 'cashTransactions', `wd_${id}`);
            batch.set(cashRef, {
                date: dataToSave.date.split('T')[0],
                amount: Number(dataToSave.amount),
                type: 'withdraw',
                memo: `Payout to Dropshipper: ${dataToSave.resellerName}`,
                expenseId: id
            });

            await batch.commit();
            toast({ title: "Settlement Updated", description: "Records adjusted successfully." });
            setEditingWithdrawal(null);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Update Failed", description: error.message });
        } finally {
            setIsUpdatingWithdrawal(false);
        }
    };

    const handleDeleteWithdrawal = async (id: string) => {
        try {
            const batch = writeBatch(db);
            batch.delete(doc(db, 'dropshipperWithdrawals', id));
            batch.delete(doc(db, 'cashTransactions', `wd_${id}`));

            await batch.commit();
            toast({ variant: 'destructive', title: "Settlement Deleted", description: "Record removed from all ledgers." });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Deletion Failed", description: error.message });
        }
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
                            <Input name="name" placeholder="Full Name*" onChange={e => setNewReseller(p => ({...p, name: e.target.value}))} value={newReseller.name} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Input name="email" type="email" placeholder="Email Address*" onChange={e => setNewReseller(p => ({...p, email: e.target.value}))} value={newReseller.email} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Input name="password" type="password" placeholder="Set Password*" onChange={e => setNewReseller(p => ({...p, password: e.target.value}))} value={newReseller.password} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Input name="phone" placeholder="Phone Number*" onChange={e => setNewReseller(p => ({...p, phone: e.target.value}))} value={newReseller.phone} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Input name="storeName" placeholder="Store Name*" onChange={e => setNewReseller(p => ({...p, storeName: e.target.value}))} value={newReseller.storeName} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Input name="nidNumber" placeholder="NID Number*" onChange={e => setNewReseller(p => ({...p, nidNumber: e.target.value}))} value={newReseller.nidNumber} className="h-10 rounded-[5px] text-xs font-bold" />
                            <Textarea name="address" placeholder="Full Address*" onChange={e => setNewReseller(p => ({...p, address: e.target.value}))} value={newReseller.address} className="rounded-[5px] text-xs font-medium min-h-[80px]" />
                        </div>
                        <Button onClick={handleInviteUser} disabled={isInviting} className="w-full h-11 rounded-[5px] font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                            {isInviting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <PlusCircle className="mr-2 h-4 w-4"/>} Authorize Dropshipper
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
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="relative overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-slate-900 hover:bg-slate-900 border-none">
                                        <TableHead className="text-[9px] font-black uppercase text-white/60 py-4 pl-6">Store Identity</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase text-white/60">Status</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase text-white/60">Orders</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase text-white/60 text-right">Balance</TableHead>
                                        <TableHead className="text-right pr-6 text-[9px] font-black uppercase text-white/60">Control</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {loading ? (
                                        <TableRow><TableCell colSpan={5} className="text-center py-20 uppercase font-black text-[10px] opacity-20 tracking-widest">Gathering intelligence...</TableCell></TableRow>
                                    ) : resellers.map((ds) => (
                                        <TableRow key={ds.userId} className="group border-b border-border/20 hover:bg-muted/40 transition-colors">
                                            <TableCell className="py-4 pl-6"><div className="flex flex-col"><span className="font-black text-sm tracking-tighter uppercase">{ds.storeName}</span><span className="text-[9px] font-mono text-primary font-bold">{ds.dropshipperId}</span></div></TableCell>
                                            <TableCell><Badge className={cn("rounded-lg border-none text-[8px] font-black uppercase tracking-widest px-2 py-0.5", ds.status === 'approved' ? 'bg-emerald-500/10 text-emerald-600' : ds.status === 'suspended' ? 'bg-rose-500/10 text-rose-600' : 'bg-amber-500/10 text-amber-600')}>{ds.status || 'pending'}</Badge></TableCell>
                                            <TableCell className="font-black text-xs">{ds.totalOrders}</TableCell>
                                            <TableCell className={cn("font-black text-sm tracking-tighter text-right", ds.currentBalance >= 0 ? 'text-primary' : 'text-rose-600')}>৳{ds.currentBalance.toLocaleString()}</TableCell>
                                            <TableCell className="text-right pr-6">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuPortal>
                                                        <DropdownMenuContent align="end" className="w-[220px] rounded-xl bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2 z-[100]">
                                                            <DropdownMenuItem asChild className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Link href={`/d?impersonate=${ds.userId}`}><Eye className="mr-3 h-4 w-4 opacity-50" /> See Dashboard</Link></DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => setIsEditingProfile(ds)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Edit className="mr-3 h-4 w-4 opacity-50" /> Edit Profile</DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => setWithdrawalReseller(ds)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-primary"><HandCoins className="mr-3 h-4 w-4 opacity-50" /> Record Settlement</DropdownMenuItem>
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
                    <CardHeader><div className="flex items-center gap-3"><div className="p-2.5 rounded-xl bg-primary/10"><History className="h-5 w-5 text-primary" /></div><div><CardTitle className="text-lg font-black uppercase tracking-tight">Settlement Logs</CardTitle><CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-50">Payout records synced with Cash Flow</CardDescription></div></div></CardHeader>
                    <CardContent className="p-0">
                        <div className="relative overflow-x-auto">
                            <Table>
                                <TableHeader><TableRow className="bg-muted/30 border-none"><TableHead className="text-[9px] font-black uppercase py-3 pl-6">Date</TableHead><TableHead className="text-[9px] font-black uppercase">Recipient</TableHead><TableHead className="text-[9px] font-black uppercase">Transaction ID</TableHead><TableHead className="text-[9px] font-black uppercase">Amount</TableHead><TableHead className="text-right pr-6 text-[9px] font-black uppercase">Control</TableHead></TableRow></TableHeader>
                                <TableBody>
                                    {allWithdrawals.map((w) => (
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
                                                                <AlertDialogTrigger asChild><DropdownMenuItem onSelect={e => e.preventDefault()} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-rose-600"><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Delete</DropdownMenuItem></AlertDialogTrigger>
                                                                <AlertDialogContent className="rounded-[5px]"><AlertDialogHeader><AlertDialogTitle>Purge Settlement?</AlertDialogTitle><AlertDialogDescription className="text-xs font-medium">This will reverse the payout and adjust the Cash Flow ledger. Irreversible.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Abort</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteWithdrawal(w.id)} className="bg-destructive hover:bg-destructive/90 rounded-[5px]">Confirm Purge</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
                                                            </AlertDialog>
                                                        </DropdownMenuContent>
                                                    </DropdownMenuPortal>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {allWithdrawals.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-12 italic opacity-20 uppercase text-[10px] font-black tracking-widest">No payout history found</TableCell></TableRow>}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
        
        {/* Record Settlement Dialog */}
        <Dialog open={!!withdrawalReseller} onOpenChange={() => setWithdrawalReseller(null)}>
            <DialogContent className="rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl max-w-md">
                <div className="bg-primary p-6 text-white"><DialogTitle className="text-2xl font-black tracking-tight uppercase">Record Settlement</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Authorized Payout for {withdrawalReseller?.storeName}</DialogDescription></div>
                <div className="p-8 space-y-6">
                    <div className="p-4 rounded-xl bg-muted/30 border border-border/50 text-center"><p className="text-[10px] font-black uppercase opacity-40 mb-1">Current Liability</p><p className="text-3xl font-black tracking-tighter text-primary">৳{withdrawalReseller?.currentBalance.toLocaleString()}</p></div>
                    <div className="space-y-4">
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Settlement Sum (BDT)*</Label><Input type="number" placeholder="5000" value={withdrawalAmount} onChange={(e) => setWithdrawalAmount(Number(e.target.value))} className="h-12 rounded-[5px] bg-background border-none shadow-inner font-black" /></div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Reference / TXID</Label><Input placeholder="bKash/Bank Ref" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} className="h-12 rounded-[5px] bg-background border-none shadow-inner font-mono text-xs" /></div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Notes</Label><Textarea placeholder="Payment context..." value={withdrawalNotes} onChange={(e) => setWithdrawalNotes(e.target.value)} className="rounded-[5px] bg-background border-none shadow-inner min-h-[80px] text-xs" /></div>
                    </div>
                </div>
                <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3"><Button variant="ghost" onClick={() => setWithdrawalReseller(null)} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-12">Cancel</Button><Button onClick={handleRecordWithdrawal} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20">Authorize Payout</Button></DialogFooter>
            </DialogContent>
        </Dialog>

        {/* Edit Settlement Dialog */}
        <Dialog open={!!editingWithdrawal} onOpenChange={(open) => !open && setEditingWithdrawal(null)}>
            <DialogContent className="rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl max-w-md">
                <div className="bg-blue-600 p-6 text-white"><DialogTitle className="text-2xl font-black tracking-tight uppercase">Modify Settlement</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Updating payout for {editingWithdrawal?.resellerName}</DialogDescription></div>
                <div className="p-8 space-y-6">
                    <div className="space-y-4">
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Sum (BDT)*</Label><Input type="number" value={editingWithdrawal?.amount || ''} onChange={(e) => setEditingWithdrawal(prev => prev ? {...prev, amount: Number(e.target.value)} : null)} className="h-12 rounded-[5px] bg-background border-none shadow-inner font-black" /></div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Reference ID</Label><Input value={editingWithdrawal?.transactionId || ''} onChange={(e) => setEditingWithdrawal(prev => prev ? {...prev, transactionId: e.target.value} : null)} className="h-12 rounded-[5px] bg-background border-none shadow-inner font-mono text-xs" /></div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Memo</Label><Textarea value={editingWithdrawal?.notes || ''} onChange={(e) => setEditingWithdrawal(prev => prev ? {...prev, notes: e.target.value} : null)} className="rounded-[5px] bg-background border-none shadow-inner min-h-[80px] text-xs" /></div>
                    </div>
                </div>
                <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                    <Button variant="ghost" onClick={() => setEditingWithdrawal(null)} disabled={isUpdatingWithdrawal} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-12">Cancel</Button>
                    <Button onClick={handleUpdateWithdrawal} disabled={isUpdatingWithdrawal} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] bg-blue-600 text-white shadow-xl shadow-blue-500/20">
                        {isUpdatingWithdrawal ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Update
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        {/* Edit Profile Dialog */}
        <Dialog open={!!isEditingProfile} onOpenChange={(open) => !open && setIsEditingProfile(null)}>
            <DialogContent className="rounded-[5px] max-w-lg">
                <DialogHeader><DialogTitle>Edit Dropshipper Profile</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2"><Label>Store Name</Label><Input value={isEditingProfile?.storeName || ''} onChange={e => setIsEditingProfile({...isEditingProfile!, storeName: e.target.value})} /></div>
                        <div className="space-y-2"><Label>Status</Label>
                            <Select value={isEditingProfile?.status} onValueChange={(v: any) => setIsEditingProfile({...isEditingProfile!, status: v})}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent><SelectItem value="pending">Pending</SelectItem><SelectItem value="approved">Approved</SelectItem><SelectItem value="suspended">Suspended</SelectItem></SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="space-y-2"><Label>Address</Label><Textarea value={isEditingProfile?.address || ''} onChange={e => setIsEditingProfile({...isEditingProfile!, address: e.target.value})} /></div>
                    <div className="space-y-2"><Label>NID Number</Label><Input value={isEditingProfile?.nidNumber || ''} onChange={e => setIsEditingProfile({...isEditingProfile!, nidNumber: e.target.value})} /></div>
                </div>
                <DialogFooter><Button variant="outline" onClick={() => setIsEditingProfile(null)}>Cancel</Button><Button onClick={handleProfileUpdate}>Save Profile</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    </div>
  );
}
