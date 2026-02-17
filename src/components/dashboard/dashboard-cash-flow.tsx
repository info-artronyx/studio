
'use client';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Banknote, Eye, EyeOff, Zap, Wallet } from 'lucide-react';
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
    <Card className="h-[85px] border-none shadow-lg relative overflow-hidden group transition-all duration-500 bg-gradient-to-br from-teal-600 to-emerald-800 text-white rounded-xl">
        <div className="absolute -right-4 -bottom-4 opacity-10 scale-[2.5] rotate-12">
            <Wallet className="h-12 w-12" />
        </div>
        
        <CardContent className="p-4 h-full flex items-center justify-between relative z-10">
            <div className="flex flex-col justify-center">
                <p className="text-[10px] font-black uppercase tracking-[0.15em] opacity-80 mb-0.5">Liquid Reserve</p>
                <div className="flex items-center gap-3">
                    <div className="relative h-8 flex items-center min-w-[120px]">
                        <div 
                            className={cn(
                                "absolute inset-0 flex items-center transition-all duration-500 ease-out",
                                isBalanceVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-4"
                            )}
                        >
                            <p className="text-xl font-black tracking-tighter text-white">
                                ৳{cashBalance.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                            </p>
                        </div>
                        <div 
                            className={cn(
                                "absolute inset-0 flex items-center transition-all duration-500 ease-out",
                                !isBalanceVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
                            )}
                        >
                            <p className="text-xl font-black tracking-[0.2em] text-white/40">
                                ••••••
                            </p>
                        </div>
                    </div>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 rounded-full text-white/60 hover:bg-white/10 hover:text-white transition-colors"
                        onClick={() => setIsBalanceVisible(!isBalanceVisible)}
                    >
                        {isBalanceVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </Button>
                </div>
            </div>

            <div className="text-right flex flex-col justify-center border-l border-white/20 pl-4 h-full min-w-[100px]">
                <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Live Status</p>
                <div className="flex items-center justify-end gap-1.5">
                    <div className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </div>
                    <span className="text-[11px] font-bold leading-tight uppercase">Active</span>
                </div>
            </div>
        </CardContent>
    </Card>
  );
}
