
'use client';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Banknote, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import type { CashTransaction } from '@/types';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

type DashboardCashFlowProps = {
  transactions: CashTransaction[];
};

export default function DashboardCashFlow({ transactions }: DashboardCashFlowProps) {
  const sortedTransactions = useMemo(() => {
    return transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions]);
  
  const recentTransactions = sortedTransactions.slice(0, 3);
  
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

  const getTransactionInfo = (type: CashTransaction['type']) => {
    switch (type) {
      case 'reserve':
        return { icon: ArrowUpRight, color: 'text-green-500', bgColor: 'bg-green-500/10' };
      case 'withdraw':
      case 'supplier_payment':
      case 'manual_expense':
      default:
        return { icon: ArrowDownLeft, color: 'text-red-500', bgColor: 'bg-red-500/10' };
    }
  };

  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-center gap-2">
            <Banknote className="h-5 w-5 text-primary" />
            <CardTitle>Cash Flow</CardTitle>
        </div>
        <CardDescription>Your current cash on hand and recent transactions.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Current Cash Balance</p>
          <p className={cn("text-3xl font-bold tracking-tight", cashBalance >= 0 ? "text-foreground" : "text-destructive")}>
            ৳{cashBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        
        <div className="space-y-4">
            <h4 className="text-sm font-medium text-muted-foreground">Recent Transactions</h4>
            {recentTransactions.length > 0 ? (
                <ul className="space-y-3">
                    {recentTransactions.map(t => {
                        const { icon: Icon, color, bgColor } = getTransactionInfo(t.type);
                        const isIncome = t.type === 'reserve';

                        return (
                            <li key={t.id} className="flex items-center gap-3">
                                <div className={cn("flex h-8 w-8 items-center justify-center rounded-full", bgColor)}>
                                    <Icon className={cn("h-4 w-4", color)} />
                                </div>
                                <div className="flex-1">
                                    <p className="text-sm font-medium truncate">{t.memo}</p>
                                    <p className="text-xs text-muted-foreground">{new Date(t.date).toLocaleDateString('en-GB')}</p>
                                </div>
                                 <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <p className={cn("text-sm font-semibold", color)}>
                                                {isIncome ? '+' : '-'}৳{t.amount.toLocaleString()}
                                            </p>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                            <p>{t.memo}</p>
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </li>
                        )
                    })}
                </ul>
            ) : (
                <p className="text-sm text-center text-muted-foreground py-4">No transactions yet.</p>
            )}
        </div>
      </CardContent>
    </Card>
  );
}
