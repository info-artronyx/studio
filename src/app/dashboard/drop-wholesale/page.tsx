'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, Expense, InventoryItem, User, Dropshipper } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, setDoc, addDoc, deleteDoc, writeBatch, query, where, getDocs } from 'firebase/firestore';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, Loader2, Send, Copy, Link as LinkIcon } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function DropshipPage() {
  const [dropshippers, setDropshippers] = useState<Dropshipper[]>([]);
  const [loading, setLoading] = useState(true);
  const [isInviting, setIsInviting] = useState(false);
  const [newDropshipper, setNewDropshipper] = useState({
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

  useEffect(() => {
      setRegistrationLink(`${window.location.origin}/register`);
      const q = query(collection(db, 'dropshippers'));
      const unsub = onSnapshot(q, (snapshot) => {
          setDropshippers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Dropshipper)));
          setLoading(false);
      });
      return () => unsub();
  }, []);

  const handleInviteUser = async () => {
        const { name, email, password, phone, storeName, address, nidNumber } = newDropshipper;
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

            const dropshipperDocRef = doc(db, "dropshippers", user.uid);
            batch.set(dropshipperDocRef, {
                userId: user.uid,
                storeName: storeName,
                address: address,
                nidNumber: nidNumber,
                nidImageUrl: newDropshipper.nidImageUrl,
                joinedAt: new Date(),
            });
            
            await batch.commit();
            
            toast({ title: 'User Created', description: `${name} has been successfully added as a dropshipper.` });
            setNewDropshipper({ name: '', email: '', password: '', phone: '', storeName: '', address: '', nidNumber: '', nidImageUrl: '' });

        } catch (error: any) {
            console.error("Error creating dropshipper:", error);
            toast({ variant: 'destructive', title: 'Creation Failed', description: error.message });
        } finally {
            setIsInviting(false);
        }
  };
  
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setNewDropshipper(prev => ({ ...prev, [name]: value }));
  };

  const copyAppLink = (dropshipper: Dropshipper) => {
    const link = `${window.location.origin}/dashboard`;
    navigator.clipboard.writeText(link);
    toast({
        title: 'Link Copied!',
        description: `Dashboard link for ${dropshipper.storeName} has been copied.`,
    });
  }

  const copyRegistrationLink = () => {
    navigator.clipboard.writeText(registrationLink);
    toast({
        title: 'Link Copied!',
        description: 'Registration link has been copied to your clipboard.',
    });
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
                    <Input name="name" placeholder="Full Name" onChange={handleInputChange} value={newDropshipper.name} />
                    <Input name="email" type="email" placeholder="Email Address" onChange={handleInputChange} value={newDropshipper.email} />
                    <Input name="password" type="password" placeholder="Set Password" onChange={handleInputChange} value={newDropshipper.password} />
                    <Input name="phone" placeholder="Phone Number" onChange={handleInputChange} value={newDropshipper.phone} />
                    <Input name="storeName" placeholder="Store Name" onChange={handleInputChange} value={newDropshipper.storeName} />
                    <Input name="nidNumber" placeholder="NID Number" onChange={handleInputChange} value={newDropshipper.nidNumber} />
                </div>
                <Textarea name="address" placeholder="Full Address" onChange={handleInputChange} value={newDropshipper.address} className="mb-4" />
                <Input name="nidImageUrl" placeholder="NID Image URL (Optional)" onChange={handleInputChange} value={newDropshipper.nidImageUrl} className="mb-4" />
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
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Store Name</TableHead>
                            <TableHead>NID</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={3} className="text-center">Loading dropshippers...</TableCell>
                            </TableRow>
                        ) : dropshippers.map((ds) => (
                            <TableRow key={ds.id}>
                                <TableCell className="font-medium">{ds.storeName}</TableCell>
                                <TableCell>{ds.nidNumber}</TableCell>
                                <TableCell className="text-right">
                                    <Button variant="outline" size="sm" onClick={() => copyAppLink(ds)}>
                                        <Copy className="mr-2 h-4 w-4"/> Copy App Link
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>

    </div>
  );
}
