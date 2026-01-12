'use client';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Banknote, Eye, EyeOff } from 'lucide-react';
import type { CashTransaction } from '@/types';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';

type DashboardCashFlowProps = {
  transactions: CashTransaction[];
};

export default function DashboardCashFlow({ transactions }: DashboardCashFlowProps) {
  const [isBalanceVisible, setIsBalanceVisible] = useState(false);
  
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
    <Card className="h-full flex flex-col justify-center bg-gradient-to-br from-teal-500 to-teal-700 text-white rounded-2xl shadow-lg shadow-teal-500/30 border-teal-500/30 overflow-hidden relative">
        <div className="absolute inset-0 bg-grid-slate-100/[0.04] bg-[bottom_1px_center] [mask-image:linear-gradient(to_bottom,transparent,white,transparent)]"></div>
        <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-3xl"></div>
      <CardHeader className="flex flex-row items-start justify-between z-10">
        <div>
            <div className="flex items-center gap-2">
                <Banknote className="h-5 w-5 text-white/80" style={{ filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.5))' }} />
                <CardTitle className="text-white/90" style={{ textShadow: '1px 1px 2px rgba(0,0,0,0.2)'}}>Cash on Hand</CardTitle>
            </div>
            <CardDescription className="text-white/70">Your current available cash balance.</CardDescription>
        </div>
         <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-full text-white/80 hover:bg-white/20 hover:text-white"
            onClick={() => setIsBalanceVisible(!isBalanceVisible)}
        >
            {isBalanceVisible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            <span className="sr-only">{isBalanceVisible ? 'Hide balance' : 'Show balance'}</span>
        </Button>
      </CardHeader>
      <CardContent className="z-10">
        <div className="relative h-10">
           <div 
              className={cn(
                  "absolute inset-0 flex items-center transition-all duration-300",
                  isBalanceVisible ? "opacity-100 transform-none" : "opacity-0 -translate-y-2"
              )}
          >
              <p className={cn("text-4xl font-bold tracking-tight", cashBalance < 0 && "text-red-300")} style={{ textShadow: '2px 2px 4px rgba(0,0,0,0.2)'}}>
                ৳{cashBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
          </div>
           <div 
              className={cn(
                  "absolute inset-0 flex items-center transition-all duration-300",
                  !isBalanceVisible ? "opacity-100 transform-none" : "opacity-0 translate-y-2"
              )}
          >
              <p className="text-4xl font-bold tracking-widest" style={{ textShadow: '2px 2px 4px rgba(0,0,0,0.2)'}}>
                ••••••••
              </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
