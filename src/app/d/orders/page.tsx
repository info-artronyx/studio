'use client';
import { useState, useEffect, Suspense } from 'react';
import type { Order, User, InventoryItem, Reseller } from '@/types';
import { db, auth } from '@/lib/firebase';
import { collection, onSnapshot, query, where, getDoc, doc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { useSearchParams } from 'next/navigation';
import DropshipperOrderTable from '@/components/dashboard/dropshipper-order-table';
import { Skeleton } from '@/components/ui/skeleton';

export const dynamic = 'force-dynamic';

function MyOrdersPageContent() {
    const [user, setUser] = useState<User | null>(null);
    const [orders, setOrders] = useState<Order[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [resellers, setResellers] = useState<Reseller[]>([]);
    const [loading, setLoading] = useState(true);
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
            // If user is null after initial check, stop loading.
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
            <div className="p-4 sm:p-6 space-y-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-64 w-full" />
            </div>
        );
    }
    
    return (
        <div className="p-4 sm:p-6">
            <h1 className="text-2xl font-bold mb-4">My Orders</h1>
            <DropshipperOrderTable 
                orders={orders}
                user={user}
                inventory={inventory}
                resellers={resellers}
            />
        </div>
    );
}

export default function MyOrdersPage() {
    return (
        <Suspense fallback={
            <div className="p-4 sm:p-6 space-y-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-64 w-full" />
            </div>
        }>
            <MyOrdersPageContent />
        </Suspense>
    );
}
