
'use client';
import { useState, useEffect, Suspense } from 'react';
import type { Order, User, InventoryItem, Reseller } from '@/types';
import { db, auth } from '@/lib/firebase';
import { collection, onSnapshot, query, where, getDoc, doc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { useSearchParams } from 'next/navigation';
import { DataTable } from '@/components/dashboard/data-table';
import { Skeleton } from '@/components/ui/skeleton';
import { ShoppingBag, Package } from 'lucide-react';

export const dynamic = 'force-dynamic';

function MyOrdersPageContent() {
    const [user, setUser] = useState<User | null>(null);
    const [orders, setOrders] = useState<Order[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [resellers, setResellers] = useState<Reseller[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    const searchParams = useSearchParams();
    const impersonatedId = searchParams.get('impersonate');

    useEffect(() => {
        const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
            if (firebaseUser) {
                const targetUserId = impersonatedId || firebaseUser.uid;
                const userDocRef = doc(db, 'users', targetUserId);
                const userDocSnap = await getDoc(userDocRef);
                if (userDocSnap.exists()) {
                    setUser({ id: userDocSnap.id, ...userDocSnap.data() } as User);
                } else {
                    setLoading(false);
                }
            } else {
                setLoading(false);
            }
        });

        const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
            setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
        });

        const unsubResellers = onSnapshot(collection(db, 'dropshippers'), (snapshot) => {
            setResellers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller)));
        });

        return () => {
            unsubscribeAuth();
            unsubInventory();
            unsubResellers();
        };
    }, [impersonatedId]);

    useEffect(() => {
        if (!user) {
            if(!loading) setLoading(false);
            return;
        };

        setLoading(true);
        const ordersQuery = query(collection(db, 'orders'), where('resellerId', '==', user.id));
        const unsubOrders = onSnapshot(ordersQuery, (snapshot) => {
            const fetchedOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
            setOrders(fetchedOrders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
            setLoading(false);
        }, (error) => {
            console.error("Error fetching orders:", error);
            setLoading(false);
        });

        return () => unsubOrders();
    }, [user]);

    if (loading || !user) {
        return (
            <div className="p-4 sm:p-6 space-y-6">
                <Skeleton className="h-12 w-full rounded-2xl" />
                <Skeleton className="h-96 w-full rounded-3xl" />
            </div>
        );
    }
    
    return (
        <div className="p-4 sm:p-6 space-y-6">
            <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-primary/10">
                    <ShoppingBag className="h-6 w-6 text-primary" />
                </div>
                <div>
                    <h1 className="text-2xl font-black uppercase tracking-tighter">My Order Protocol</h1>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Tracking History</p>
                </div>
            </div>
            
            <DataTable 
                orders={orders}
                selectedRows={selectedRows}
                setSelectedRows={setSelectedRows}
                expenses={[]}
                inventory={inventory}
                resellers={resellers}
                user={user}
            />
        </div>
    );
}

export default function MyOrdersPage() {
    return (
        <Suspense fallback={
            <div className="flex items-center justify-center min-h-screen">
                <Package className="h-10 w-10 text-primary animate-pulse" />
            </div>
        }>
            <MyOrdersPageContent />
        </Suspense>
    );
}
