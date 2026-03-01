
'use client';

import React, { useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { TrendingUp, DollarSign, Wallet, Hourglass, BarChart3, Zap, Eye, EyeOff, Activity, PackageCheck, Flame, Megaphone, Truck, Lightbulb, MoreHorizontal, Box, ShoppingCart, UserCheck, ShieldAlert, BadgePercent, Landmark } from 'lucide-react';
import type { Order, Expense, InventoryItem, Supplier, CashTransaction } from '@/types';
import { startOfMonth, endOfMonth } from 'date-fns';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import Autoplay from 'embla-carousel-autoplay';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type MonthlySummaryProps = {
    orders: Order[];
    expenses: Expense[];
    inventory: InventoryItem[];
    suppliers: Supplier[];
    transactions?: CashTransaction[];
};

export default function MonthlySummary({ orders, expenses, inventory, suppliers, transactions = [] }: MonthlySummaryProps) {
    const plugin = React.useRef(Autoplay({ delay: 4000, stopOnInteraction: false }));

    const summaryData = useMemo(() => {
        const now = new Date();
        const monthStart = startOfMonth(now);
        const monthEnd = endOfMonth(now);

        const monthlyOrders = (orders || []).filter(o => {
            const d = new Date(o.date);
            return d >= monthStart && d <= monthEnd;
        });
        
        const delivered = monthlyOrders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
        const pending = monthlyOrders.filter(o => ['Processing', 'Booked', 'Sent to Courier', 'Assigned to Delivery Man'].includes(o.deliveryStatus));
        
        const totalMonthlyCount = monthlyOrders.length || 1;
        const deliveredCount = delivered.length;
        const successRate = (deliveredCount / totalMonthlyCount) * 100;
        
        const monthlySales = delivered.reduce((sum, o) => sum + (Number(o.sellPrice) || 0), 0);
        const onlineDeliveredSales = delivered.filter(o => o.deliveryStatus === 'Delivered').reduce((sum, o) => sum + (Number(o.sellPrice) || 0), 0);
        const walkInSales = delivered.filter(o => o.deliveryStatus === 'Walk-in Customer').reduce((sum, o) => sum + (Number(o.sellPrice) || 0), 0);
        
        const totalOrderProfit = delivered.reduce((sum, o) => {
            const items = o.items || [];
            const purchaseTotal = items.reduce((s, i) => s + (Number(i.purchasePrice || 0) * (i.quantity || 1)), 0);
            const advance = Number(o.advancePayment) || 0;
            const codCharge = o.applyCodCharge !== false ? Math.round((Number(o.sellPrice) - advance) * 0.01) : 0;
            let profit = Number(o.sellPrice) - purchaseTotal - codCharge;
            if (o.deductDeliveryCost) profit -= (Number(o.deliveryCost) || 0);
            return sum + profit;
        }, 0);

        const monthlyExpenses = (expenses || []).filter(e => {
            const d = new Date(e.date);
            return d >= monthStart && d <= monthEnd && e.category !== 'Supplier Payment';
        });

        const totalExpensesAmount = monthlyExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
        
        const marketing = monthlyExpenses.filter(e => e.category === 'Advertising Campaign' || e.category === 'Marketing').reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
        const utilities = monthlyExpenses.filter(e => e.category === 'Utilities').reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
        const transportManual = monthlyExpenses.filter(e => e.category === 'Transport').reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
        
        const codChargesTotal = delivered.reduce((sum, o) => {
            const advance = Number(o.advancePayment) || 0;
            return sum + (o.applyCodCharge !== false ? Math.round((Number(o.sellPrice) - advance) * 0.01) : 0);
        }, 0);
        
        const deductedDeliveryTotal = monthlyOrders.filter(o => o.deductDeliveryCost).reduce((sum, o) => sum + (Number(o.deliveryCost) || 0), 0);
        
        const cogsTotal = delivered.reduce((sum, o) => {
            return sum + (o.items || []).reduce((s, i) => s + (Number(i.purchasePrice || 0) * (i.quantity || 1)), 0);
        }, 0);

        const grossProfit = monthlySales - cogsTotal;
        const netProfit = totalOrderProfit - totalExpensesAmount;
        const netProfitPercent = monthlySales > 0 ? (netProfit / monthlySales) * 100 : 0;

        return {
            sales: monthlySales,
            onlineSales: onlineDeliveredSales,
            walkInSales: walkInSales,
            grossProfit,
            netProfit,
            pendingCount: pending.length,
            pendingValue: pending.reduce((sum, o) => sum + (Number(o.sellPrice) || 0), 0),
            deliveredCount,
            successRate,
            cogs: cogsTotal,
            codCharges: codChargesTotal,
            deductedDelivery: deductedDeliveryTotal,
            transport: transportManual,
            marketing,
            utilities,
            netOpEx: totalExpensesAmount,
            otherExpenses: monthlyExpenses.filter(e => !['Advertising Campaign', 'Marketing', 'Utilities', 'Transport'].includes(e.category || '')).reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
            netProfitPercent
        };
    }, [orders, expenses]);

    const SlideItem = ({ label, value, count, percentage, icon: Icon, color, isCurrency = true, unitLabel = "Units" }: any) => (
        <div className={cn("p-4 h-[85px] text-white flex items-center justify-between transition-all relative overflow-hidden rounded-[5px] shadow-inner", color)}>
            <div className="absolute -right-4 -bottom-4 opacity-10 scale-[2.5] rotate-12"><Icon className="h-12 w-12" /></div>
            <div className="z-10 flex flex-col justify-center">
                <p className="text-[10px] font-black uppercase tracking-[0.15em] opacity-80 mb-0.5">{label}</p>
                <div className="text-xl font-black tracking-tighter leading-tight">
                    {isCurrency ? `৳${(Number(value) || 0).toLocaleString()}` : value}
                </div>
            </div>
            <div className="z-10 text-right flex flex-col justify-center border-l border-white/20 pl-4 h-full min-w-[100px]">
                <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Status</p>
                <div className="flex flex-col items-end gap-0.5">
                    <p className="text-[11px] font-bold leading-none uppercase">{count} {unitLabel}</p>
                    {percentage !== undefined && (
                        <Badge className="h-3.5 text-[8px] font-black bg-white/20 text-white border-none py-0 px-1.5 rounded-[2px]">
                            {Math.round(percentage)}%
                        </Badge>
                    )}
                </div>
            </div>
        </div>
    );

    return (
        <div className="grid gap-4 md:grid-cols-3">
            <Card className="overflow-hidden border-none shadow-lg rounded-[5px] bg-transparent">
                <Carousel plugins={[plugin.current]} className="w-full">
                    <CarouselContent>
                        <CarouselItem><SlideItem label="Monthly Sales" value={summaryData.sales} icon={TrendingUp} count={summaryData.deliveredCount} percentage={100} color="bg-gradient-to-br from-blue-600 to-blue-800" /></CarouselItem>
                        <CarouselItem><SlideItem label="Online Delivered" value={summaryData.onlineSales} icon={ShoppingCart} count={summaryData.deliveredCount} color="bg-gradient-to-br from-cyan-600 to-blue-700" /></CarouselItem>
                        <CarouselItem><SlideItem label="Walk in Sale" value={summaryData.walkInSales} icon={UserCheck} count={summaryData.deliveredCount} color="bg-gradient-to-br from-purple-600 to-indigo-800" /></CarouselItem>
                        <CarouselItem><SlideItem label="Pending Cycle" value={summaryData.pendingValue} icon={Hourglass} count={summaryData.pendingCount} color="bg-gradient-to-br from-amber-500 to-amber-700" /></CarouselItem>
                        <CarouselItem><SlideItem label="Success Rate" value={`${summaryData.successRate.toFixed(1)}%`} isCurrency={false} icon={PackageCheck} count={summaryData.deliveredCount} percentage={summaryData.successRate} color="bg-gradient-to-br from-indigo-600 to-violet-800" /></CarouselItem>
                    </CarouselContent>
                </Carousel>
            </Card>
            <Card className="overflow-hidden border-none shadow-lg rounded-[5px] bg-transparent">
                <Carousel plugins={[Autoplay({ delay: 4500, stopOnInteraction: false })]} className="w-full">
                    <CarouselContent>
                        <CarouselItem><SlideItem label="Net Gain" value={summaryData.netProfit} icon={DollarSign} count={summaryData.deliveredCount} percentage={summaryData.netProfitPercent} color="bg-gradient-to-br from-emerald-600 to-emerald-800" /></CarouselItem>
                        <CarouselItem><SlideItem label="Gross Profit" value={summaryData.grossProfit} icon={BarChart3} count={summaryData.deliveredCount} color="bg-gradient-to-br from-teal-600 to-emerald-700" /></CarouselItem>
                    </CarouselContent>
                </Carousel>
            </Card>
            <Card className="overflow-hidden border-none shadow-lg rounded-[5px] bg-transparent">
                <Carousel plugins={[Autoplay({ delay: 3800, stopOnInteraction: false })]} className="w-full">
                    <CarouselContent>
                        <CarouselItem><SlideItem label="Net OpEx" value={summaryData.netOpEx} icon={Landmark} count={1} unitLabel="Burn" color="bg-gradient-to-br from-slate-700 to-slate-900" /></CarouselItem>
                        <CarouselItem><SlideItem label="COGS" value={summaryData.cogs} icon={Box} count={summaryData.deliveredCount} color="bg-gradient-to-br from-red-600 to-rose-800" /></CarouselItem>
                        <CarouselItem><SlideItem label="Transport" value={summaryData.transport} icon={Truck} count={1} unitLabel="Manual" color="bg-gradient-to-br from-slate-600 to-slate-800" /></CarouselItem>
                        <CarouselItem><SlideItem label="COD Charges" value={summaryData.codCharges} icon={ShieldAlert} count={1} unitLabel="Logistics" color="bg-gradient-to-br from-rose-500 to-red-700" /></CarouselItem>
                        <CarouselItem><SlideItem label="Deducted Delivery" value={summaryData.deductedDelivery} icon={Activity} count={1} unitLabel="Logistics" color="bg-gradient-to-br from-amber-600 to-orange-700" /></CarouselItem>
                        <CarouselItem><SlideItem label="Marketing" value={summaryData.marketing} icon={Megaphone} count={1} unitLabel="Ads" color="bg-gradient-to-br from-orange-600 to-amber-700" /></CarouselItem>
                        <CarouselItem><SlideItem label="Utilities" value={summaryData.utilities} icon={Lightbulb} count={1} unitLabel="Overhead" color="bg-gradient-to-br from-slate-600 to-slate-800" /></CarouselItem>
                        <CarouselItem><SlideItem label="Other Expense" value={summaryData.otherExpenses} icon={MoreHorizontal} count={1} unitLabel="Misc" color="bg-gradient-to-br from-gray-700 to-gray-900" /></CarouselItem>
                    </CarouselContent>
                </Carousel>
            </Card>
        </div>
    );
}

export function CashBalanceSummary({ transactions }: { transactions: CashTransaction[] }) {
    const [isBalanceVisible, setIsBalanceVisible] = useState(false);
    
    // Corrected to show ALL-TIME balance
    const cashBalance = useMemo(() => {
        return (transactions || []).reduce((balance, t) => {
            if (t.type === 'reserve' || t.type === 'inflow') return balance + t.amount;
            if (['withdraw', 'supplier_payment', 'manual_expense', 'outflow'].includes(t.type)) return balance - t.amount;
            return balance;
        }, 0);
    }, [transactions]);

    return (
        <div className={cn("p-4 h-[85px] text-white flex items-center justify-between transition-all relative overflow-hidden rounded-[5px] shadow-lg bg-gradient-to-br from-teal-600 to-emerald-800")}>
            <div className="absolute -right-4 -bottom-4 opacity-10 scale-[2.5] rotate-12"><Wallet className="h-12 w-12" /></div>
            <div className="z-10 flex flex-col justify-center">
                <p className="text-[10px] font-black uppercase tracking-[0.15em] opacity-80 mb-0.5">All-Time Reserve</p>
                <div className="flex items-center gap-3">
                    <div className="relative h-8 flex items-center min-w-[120px]">
                        <div className={cn("absolute inset-0 flex items-center transition-all duration-500 ease-out", isBalanceVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-4")}>
                            <p className="text-xl font-black tracking-tighter text-white">৳{cashBalance.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</p>
                        </div>
                        <div className={cn("absolute inset-0 flex items-center transition-all duration-500 ease-out", !isBalanceVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4")}>
                            <p className="text-xl font-black tracking-[0.2em] text-white/40">••••••</p>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" className="h-6 w-6 rounded-full text-white/60 hover:bg-white/10 hover:text-white transition-colors" onClick={() => setIsBalanceVisible(!isBalanceVisible)}>
                        {isBalanceVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </Button>
                </div>
            </div>
            <div className="z-10 text-right flex flex-col justify-center border-l border-white/20 pl-4 h-full min-w-[100px]">
                <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">System Health</p>
                <div className="flex items-center justify-end gap-1.5">
                    <div className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </div>
                    <span className="text-[11px] font-bold leading-tight uppercase">Live</span>
                </div>
            </div>
        </div>
    );
}
