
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
import { PlusCircle, Loader2, Send } from 'lucide-react';

export default function DropshipPage({ user }: { user: User }) {
  const [dropshippers, setDropshippers] = useState<Dropshipper[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  
  const [newDropshipper, setNewDropshipper] = useState({
      name: '',
      email: '',
      password: '',
      storeName: '',
      address: '',
      nidNumber: '',
      nidImageUrl: '',
  });
  const [isInviting, setIsInviting] = useState(false);

  useEffect(() => {
      const unsub = onSnapshot(collection(db, 'dropshippers'), (snapshot) => {
          setDropshippers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Dropshipper)));
          setLoading(false);
      });
      return () => unsub();
  }, []);

  const handleRegisterDropshipper = async () => {
    const { name, email, password, storeName, address, nidNumber, nidImageUrl } = newDropshipper;
    if (!name || !email || !password || !storeName || !address || !nidNumber) {
        toast({ variant: 'destructive', title: 'Error', description: 'Please fill all required fields.' });
        return;
    }
    setIsInviting(true);

    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const newFirebaseUser = userCredential.user;
        const uid = newFirebaseUser.uid;
        
        const batch = writeBatch(db);

        const userData: Partial<User> = {
            name: name,
            email: email,
            role: 'dropshipper',
            createdAt: new Date(),
        };
        batch.set(doc(db, "users", uid), userData);

        const dropshipperData: Omit<Dropshipper, 'id'> = {
            userId: uid,
            storeName: storeName,
            address: address,
            nidNumber: nidNumber,
            nidImageUrl: nidImageUrl,
            joinedAt: new Date(),
        };
        batch.set(doc(db, "dropshippers", uid), dropshipperData);
        
        await batch.commit();

        toast({ title: 'Dropshipper Registered', description: `${name} has been successfully registered.`});
        setNewDropshipper({ name: '', email: '', password: '', storeName: '', address: '', nidNumber: '', nidImageUrl: '' });

    } catch (error: any) {
        console.error("Error creating dropshipper:", error);
        toast({ variant: 'destructive', title: 'Registration Failed', description: error.message });
    } finally {
        setIsInviting(false);
    }
  };


  return (
    <div className="p-4 sm:p-8 pt-6 space-y-6">
        <h2 className="text-3xl font-bold tracking-tight">Dropshipping & Wholesale Hub</h2>
        
        <Card>
            <CardHeader>
                <CardTitle>Register New Dropshipper</CardTitle>
                <CardDescription>Create a new dropshipper account and store.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <Input placeholder="Full Name*" value={newDropshipper.name} onChange={e => setNewDropshipper({...newDropshipper, name: e.target.value})} />
                    <Input type="email" placeholder="Email Address*" value={newDropshipper.email} onChange={e => setNewDropshipper({...newDropshipper, email: e.target.value})} />
                    <Input type="password" placeholder="Set Password*" value={newDropshipper.password} onChange={e => setNewDropshipper({...newDropshipper, password: e.target.value})} />
                    <Input placeholder="Store Name*" value={newDropshipper.storeName} onChange={e => setNewDropshipper({...newDropshipper, storeName: e.target.value})} />
                    <Textarea placeholder="Full Address*" value={newDropshipper.address} onChange={e => setNewDropshipper({...newDropshipper, address: e.target.value})} className="md:col-span-2" />
                    <Input placeholder="NID Number*" value={newDropshipper.nidNumber} onChange={e => setNewDropshipper({...newDropshipper, nidNumber: e.target.value})} />
                    <Input placeholder="NID Image URL" value={newDropshipper.nidImageUrl} onChange={e => setNewDropshipper({...newDropshipper, nidImageUrl: e.target.value})} />
                </div>
                <Button onClick={handleRegisterDropshipper} disabled={isInviting}>
                    {isInviting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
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
                {/* Dropshipper list will be implemented here */}
                <p className="text-muted-foreground">Dropshipper management interface coming soon.</p>
            </CardContent>
        </Card>

    </div>
  );
}
