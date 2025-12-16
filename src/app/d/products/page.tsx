
'use client';
import { useState, useEffect } from 'react';
import type { InventoryItem } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import DropshipperInventoryTable from '@/components/dashboard/dropshipper-inventory-table';
import { Skeleton } from '@/components/ui/skeleton';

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
          <div className="p-4 sm:p-6 space-y-4">
              <Skeleton className="h-10 w-1/4 mb-4" />
              <Skeleton className="h-80 w-full" />
          </div>
      );
  }

  return (
    <div className="p-4 sm:p-6">
      <DropshipperInventoryTable inventory={inventory} />
    </div>
  );
}

    