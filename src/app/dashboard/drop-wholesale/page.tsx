'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, InventoryItem, User, Reseller } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, setDoc, addDoc, deleteDoc, writeBatch, query, where, getDocs, updateDoc } from 'firebase/firestore';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, Loader2, Send, Copy, Link as LinkIcon, MoreHorizontal, MessageSquare, Play, Pause, Eye } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';

export default function DropshipPage() {
  const [resellers, setResellers] = useState<Reseller[]>([]);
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


  useEffect(() => {
      setRegistrationLink(`${window.location.origin}/register`);
      const q = query(collection(db, 'dropshippers'));
      const unsub = onSnapshot(q, async (snapshot) => {
          const fetchedResellers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller));
          setResellers(fetchedResellers);
          setLoading(false);
      });
      return () => unsub();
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
                storeName: storeName,
                address: address,
                nidNumber: nidNumber,
                nidImageUrl: newReseller.nidImageUrl,
                joinedAt: new Date(),
                status: 'active',
                notice: ''
            });
            
            await batch.commit();
            
            toast({ title: 'User Created', description: `${name} has been successfully added as a dropshipper.` });
            setNewReseller({ name: '', email: '', password: '', phone: '', storeName: '', address: '', nidNumber: '', nidImageUrl: '' });

        } catch (error: any) {
            console.error("Error creating reseller:", error);
            toast({ variant: 'destructive', title: 'Creation Failed', description: error.message });
        } finally {
            setIsInviting(false);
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
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Store Name</TableHead>
                            <TableHead>NID</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={4} className="text-center">Loading resellers...</TableCell>
                            </TableRow>
                        ) : resellers.map((ds) => (
                            <TableRow key={ds.id}>
                                <TableCell className="font-medium whitespace-nowrap">{ds.storeName}</TableCell>
                                <TableCell className="whitespace-nowrap">{ds.nidNumber}</TableCell>
                                <TableCell>
                                    <Badge variant={ds.status === 'active' ? 'default' : 'secondary'} className={ds.status === 'active' ? 'bg-green-600' : ''}>
                                        {ds.status || 'active'}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right">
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
                                        </DropdownMenuContent>
                                    </DropdownMenu>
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

    </div>
  );
}
