
'use client';
import { useState, useEffect } from 'react';
import type { CashTransaction } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import CashFlowSection from '@/components/dashboard/cash-flow-section';
import { Skeleton } from '@/components/ui/skeleton';

export default function CashFlowPage() {
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'cashTransactions'), snap => {
      setTransactions(snap.docs.map(d => ({id:d.id, ...d.data()} as CashTransaction)));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  if (loading) {
    return <div className="p-4 sm:p-8 space-y-6"><Skeleton className="h-[600px] w-full" /></div>;
  }

  return (
    <div className="p-4 sm:p-8 pt-6 space-y-6">
      <h2 className="text-3xl font-black tracking-tighter uppercase text-primary">Cash Flow Protocol</h2>
      <CashFlowSection transactions={transactions} />
    </div>
  );
}
