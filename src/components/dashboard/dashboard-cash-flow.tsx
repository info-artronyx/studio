
'use client';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Banknote, Eye, EyeOff, Zap } from 'lucide-react';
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
    <Card className="h-full border-none shadow-2xl relative overflow-hidden group transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_20px_40px_rgba(0,0,0,0.3)] bg-gradient-to-br from-teal-500 via-emerald-600 to-slate-900 text-white rounded-2xl">
        {/* Animated Background Elements */}
        <div className="absolute -right-4 -top-4 h-32 w-32 rounded-full bg-white/10 blur-3xl group-hover:scale-150 transition-transform duration-1000"></div>
        <div className="absolute inset-0 bg-grid-white/[0.05] [mask-image:linear-gradient(0deg,white,transparent)]"></div>
        
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 z-10">
            <div className="flex flex-col">
                <CardTitle className="text-[10px] font-black text-white/80 uppercase tracking-[0.2em]">Liquid Reserve</CardTitle>
                <CardDescription className="text-[11px] text-emerald-200/60 font-bold mt-0.5">Live Cash on Hand</CardDescription>
            </div>
            <div className="flex items-center gap-2">
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full text-white/60 hover:bg-white/10 hover:text-white transition-colors"
                    onClick={() => setIsBalanceVisible(!isBalanceVisible)}
                >
                    {isBalanceVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                <div className="p-2 rounded-lg bg-white/10 backdrop-blur-md">
                    <Banknote className="h-5 w-5 text-emerald-300" />
                </div>
            </div>
        </CardHeader>
        
        <CardContent className="z-10 mt-2">
            <div className="relative h-12 flex items-center">
                <div 
                    className={cn(
                        "absolute inset-0 flex items-center transition-all duration-500 ease-out",
                        isBalanceVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-4"
                    )}
                >
                    <p className="text-4xl font-black tracking-tighter text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.3)]">
                        ৳{cashBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                </div>
                <div 
                    className={cn(
                        "absolute inset-0 flex items-center transition-all duration-500 ease-out",
                        !isBalanceVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
                    )}
                >
                    <p className="text-4xl font-black tracking-[0.3em] text-white/30 drop-shadow-md">
                        ••••••••
                    </p>
                </div>
            </div>
            
            <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </div>
                    <span className="text-[10px] text-white/40 uppercase font-black tracking-widest">Protocol Active</span>
                </div>
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/5 border border-white/10">
                    <Zap className="h-3 w-3 text-emerald-400 fill-emerald-400" />
                    <span className="text-[9px] font-bold uppercase tracking-tighter text-white/60">Verified</span>
                </div>
            </div>
        </CardContent>
    </Card>
  );
}
