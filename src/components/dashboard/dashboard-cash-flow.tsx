
'use client';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Banknote } from 'lucide-react';
import type { CashTransaction } from '@/types';
import { cn } from '@/lib/utils';

type DashboardCashFlowProps = {
  transactions: CashTransaction[];
};

export default function DashboardCashFlow({ transactions }: DashboardCashFlowProps) {
  
  const cashBalance = useMemo(() => {
    return transactions.reduce((balance, t) => {
        if (t.type === 'reserve') {
            return balance + t.amount;
        }
        if (['withdraw', 'supplier_payment', 'manual_expense'].includes(t.type)) {
            return balance - t.amount;
        }
        return balance;
    }, 0);
  }, [transactions]);


  return (
    <Card className="h-full flex flex-col justify-center">
      <CardHeader>
        <div className="flex items-center gap-2">
            <Banknote className="h-5 w-5 text-primary" />
            <CardTitle>Cash on Hand</CardTitle>
        </div>
        <CardDescription>Your current available cash balance.</CardDescription>
      </CardHeader>
      <CardContent>
        <div>
          <p className={cn("text-4xl font-bold tracking-tight", cashBalance >= 0 ? "text-foreground" : "text-destructive")}>
            ৳{cashBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
