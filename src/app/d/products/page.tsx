
'use client';
import { useState, useEffect } from 'react';
import type { InventoryItem } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import DropshipperInventoryTable from '@/components/dashboard/dropshipper-inventory-table';
import { Skeleton } from '@/components/ui/skeleton';
import { Box, Package, Sparkles } from 'lucide-react';

export default function ProductsPage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const inventoryQuery = query(collection(db, 'inventory'), where('isDropship', '==', true));
    const unsubInventory = onSnapshot(inventoryQuery, (snapshot) => {
      const fetchedInventory = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem));
      setInventory(fetchedInventory);
      setLoading(false);
    });

    return () => unsubInventory();
  }, []);

  if (loading) {
      return (
          <div className="p-4 sm:p-6 space-y-6">
              <Skeleton className="h-12 w-64 rounded-2xl" />
              <Skeleton className="h-96 w-full rounded-3xl" />
          </div>
      );
  }

  return (
    <div className="p-4 sm:p-6 space-y-8 font-sans">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
              <div className="p-4 rounded-[1.5rem] bg-primary/10 shadow-lg shadow-primary/5">
                  <Box className="h-8 w-8 text-primary" />
              </div>
              <div>
                  <h1 className="text-3xl font-black uppercase tracking-tighter">Dropship Inventory</h1>
                  <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] flex items-center gap-2">
                      <Sparkles className="h-3 w-3 text-primary" /> Available Products for Your Store
                  </p>
              </div>
          </div>
      </div>
      
      <div className="mt-4">
        <DropshipperInventoryTable inventory={inventory} />
      </div>
    </div>
  );
}
