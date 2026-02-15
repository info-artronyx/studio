
'use client';
import { useState, useEffect } from 'react';
import type { Expense } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import ExpensesSection from '@/components/dashboard/expenses-section';
import { Skeleton } from '@/components/ui/skeleton';

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'expenses'), snap => {
      setExpenses(snap.docs.map(d => ({id:d.id, ...d.data()} as Expense)));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  if (loading) {
    return <div className="p-4 sm:p-8 space-y-6"><Skeleton className="h-[600px] w-full" /></div>;
  }

  return (
    <div className="p-4 sm:p-8 pt-6 space-y-6">
      <h2 className="text-3xl font-black tracking-tighter uppercase text-primary">Expense Hub</h2>
      <ExpensesSection expenses={expenses} setExpenses={setExpenses} />
    </div>
  );
}
