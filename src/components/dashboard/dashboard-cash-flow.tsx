
'use client';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Banknote, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import type { CashTransaction } from '@/types';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea } from '../ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';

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
                <ScrollArea className="h-64 w-full">
                   <div className="overflow-x-auto">
                       <Table className="min-w-full">
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="whitespace-nowrap">Date</TableHead>
                                    <TableHead className="whitespace-nowrap">Memo</TableHead>
                                    <TableHead className="text-right whitespace-nowrap">Amount</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {recentTransactions.map(t => {
                                    const { color } = getTransactionInfo(t.type);
                                    const isIncome = t.type === 'reserve';

                                    return (
                                        <TableRow key={t.id}>
                                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{new Date(t.date).toLocaleDateString('en-GB')}</TableCell>
                                            <TableCell className="text-sm font-medium truncate whitespace-nowrap">{t.memo}</TableCell>
                                            <TableCell className={cn("text-right font-semibold whitespace-nowrap", color)}>
                                                {isIncome ? '+' : '-'}৳{t.amount.toLocaleString()}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                   </div>
                </ScrollArea>
            ) : (
                <p className="text-sm text-center text-muted-foreground py-4">No transactions yet.</p>
            )}
        </div>
      </CardContent>
    </Card>
  );
}
