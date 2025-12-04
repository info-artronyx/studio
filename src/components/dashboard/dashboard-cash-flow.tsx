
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
    <Card className="h-full flex flex-col justify-center bg-gradient-to-br from-teal-400 to-teal-600 text-white rounded-2xl shadow-lg shadow-teal-500/30 border-teal-500/30">
      <CardHeader>
        <div className="flex items-center gap-2">
            <Banknote className="h-5 w-5 text-white/80" style={{ filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.5))' }} />
            <CardTitle className="text-white/90" style={{ textShadow: '1px 1px 2px rgba(0,0,0,0.2)'}}>Cash on Hand</CardTitle>
        </div>
        <CardDescription className="text-white/70">Your current available cash balance.</CardDescription>
      </CardHeader>
      <CardContent>
        <div>
          <p className={cn("text-4xl font-bold tracking-tight", cashBalance < 0 && "text-red-300")} style={{ textShadow: '2px 2px 4px rgba(0,0,0,0.2)'}}>
            ৳{cashBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
