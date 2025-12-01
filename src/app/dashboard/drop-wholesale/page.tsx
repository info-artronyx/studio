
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
import { PlusCircle, Loader2, Send, Copy } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function DropshipPage() {
  const [dropshippers, setDropshippers] = useState<Dropshipper[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
      const q = query(collection(db, 'dropshippers'));
      const unsub = onSnapshot(q, (snapshot) => {
          setDropshippers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Dropshipper)));
          setLoading(false);
      });
      return () => unsub();
  }, []);

  const copyAppLink = (dropshipper: Dropshipper) => {
    const link = `${window.location.origin}/dashboard`;
    navigator.clipboard.writeText(link);
    toast({
        title: 'Link Copied!',
        description: `Dashboard link for ${dropshipper.storeName} has been copied.`,
    });
  }


  return (
    <div className="p-4 sm:p-8 pt-6 space-y-6">
        <h2 className="text-3xl font-bold tracking-tight">Dropshipping & Wholesale Hub</h2>
        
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
