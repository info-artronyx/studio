
'use client';
import { useState, useEffect } from 'react';
import type { InventoryItem } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import InventorySection from '@/components/dashboard/inventory-section';
import { Skeleton } from '@/components/ui/skeleton';

export default function InventoryPage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'inventory'), snap => {
      setInventory(snap.docs.map(d => ({id:d.id, ...d.data()} as InventoryItem)));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  if (loading) {
    return <div className="p-4 sm:p-8 space-y-6"><Skeleton className="h-[600px] w-full" /></div>;
  }

  return (
    <div className="p-4 sm:p-8 pt-6 space-y-6">
      <h2 className="text-3xl font-black tracking-tighter uppercase text-primary">Inventory Hub</h2>
      <InventorySection inventory={inventory} setInventory={setInventory} />
    </div>
  );
}
