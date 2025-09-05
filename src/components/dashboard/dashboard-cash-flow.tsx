
'use client';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Banknote, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import type { CashTransaction } from '@/types';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea, ScrollBar } from '../ui/scroll-area';

type DashboardCashFlowProps = {
  transactions: CashTransaction[];
};

export default function DashboardCashFlow({ transactions }: DashboardCashFlowProps) {
  const sortedTransactions = useMemo(() => {
    return transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions]);
  
  const recentTransactions = sortedTransactions.slice(0, 5);
  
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
        
        <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground">Recent Transactions</h4>
            {recentTransactions.length > 0 ? (
                <ScrollArea className="w-full whitespace-nowrap">
                  <div className="flex w-max space-x-4 pb-4">
                    {recentTransactions.map(t => {
                        const { icon: Icon, color, bgColor } = getTransactionInfo(t.type);
                        const isIncome = t.type === 'reserve';

                        return (
                            <div key={t.id} className="flex-shrink-0 w-64">
                                <div className="flex flex-col h-full rounded-lg border bg-card/50 p-3 text-left">
                                     <div className="flex items-center gap-3">
                                        <div className={cn("flex h-8 w-8 items-center justify-center rounded-full", bgColor)}>
                                            <Icon className={cn("h-4 w-4", color)} />
                                        </div>
                                        <div className="flex-1">
                                            <TooltipProvider>
                                              <Tooltip>
                                                <TooltipTrigger asChild>
                                                  <p className="text-sm font-medium truncate">{t.memo}</p>
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                  <p>{t.memo}</p>
                                                </TooltipContent>
                                              </Tooltip>
                                            </TooltipProvider>
                                            <p className="text-xs text-muted-foreground">{new Date(t.date).toLocaleDateString('en-GB')}</p>
                                        </div>
                                    </div>
                                    <div className="mt-auto pt-2 text-right">
                                       <p className={cn("text-lg font-semibold", color)}>
                                          {isIncome ? '+' : '-'}৳{t.amount.toLocaleString()}
                                      </p>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                  </div>
                  <ScrollBar orientation="horizontal" />
                </ScrollArea>
            ) : (
                <p className="text-sm text-center text-muted-foreground py-4">No transactions yet.</p>
            )}
        </div>
      </CardContent>
    </Card>
  );
}
