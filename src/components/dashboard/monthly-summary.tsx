
'use client';

import React, { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { TrendingUp, DollarSign, Wallet, Hourglass, PackageCheck, BarChart3, Zap } from 'lucide-react';
import type { Order, Expense, InventoryItem, Supplier } from '@/types';
import { startOfMonth, endOfMonth } from 'date-fns';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import Autoplay from 'embla-carousel-autoplay';
import { cn } from '@/lib/utils';

type MonthlySummaryProps = {
    orders: Order[];
    expenses: Expense[];
    inventory: InventoryItem[];
    suppliers: Supplier[];
};

export default function MonthlySummary({ orders, expenses, inventory, suppliers }: MonthlySummaryProps) {
    const plugin = React.useRef(Autoplay({ delay: 4000, stopOnInteraction: false }));

    const summaryData = useMemo(() => {
        const now = new Date();
        const monthStart = startOfMonth(now);
        const monthEnd = endOfMonth(now);

        const monthlyOrders = orders.filter(o => {
            const d = new Date(o.date);
            return d >= monthStart && d <= monthEnd;
        });
        const delivered = monthlyOrders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
        
        // Redefined Pending: Processing, Sent to Courier, Assigned to Delivery Man
        const pending = monthlyOrders.filter(o => ['Processing', 'Sent to Courier', 'Assigned to Delivery Man'].includes(o.deliveryStatus));
        
        const monthlySales = delivered.reduce((sum, o) => sum + (Number(o.sellPrice) || 0), 0);
        const monthlyCOGS = delivered.reduce((sum, o) => sum + (Number(o.purchasePrice) || 0), 0);
        const grossProfit = monthlySales - monthlyCOGS;
        
        const pendingValue = pending.reduce((sum, o) => sum + (Number(o.sellPrice) || 0), 0);

        const monthlyExpenses = expenses.filter(e => {
            const d = new Date(e.date);
            return d >= monthStart && d <= monthEnd;
        });
        const totalExpensesAmount = monthlyExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
        
        const netProfit = grossProfit - totalExpensesAmount;

        const expenseGroups = monthlyExpenses.reduce((acc, curr) => {
            const cat = curr.category || 'Other';
            acc[cat] = (acc[cat] || 0) + (Number(curr.amount) || 0);
            return acc;
        }, {} as Record<string, number>);

        const totalAllTimeSales = orders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer').reduce((sum, o) => sum + (Number(o.sellPrice) || 0), 0);

        return {
            sales: monthlySales,
            grossProfit,
            netProfit,
            pendingCount: pending.length,
            pendingValue,
            deliveredCount: delivered.length,
            totalExpenses: totalExpensesAmount,
            expenseGroups: Object.entries(expenseGroups).map(([name, value]) => ({ name, value })),
            totalAllTimeSales
        };
    }, [orders, expenses]);

    const SlideItem = ({ label, value, sub, icon: Icon, color, isCurrency = true }: any) => (
        <div className={cn("p-4 h-[85px] text-white flex items-center justify-between transition-all relative overflow-hidden rounded-xl", color)}>
            <div className="absolute -right-4 -bottom-4 opacity-10 scale-[2.5] rotate-12">
                <Icon className="h-12 w-12" />
            </div>
            <div className="z-10 flex flex-col justify-center">
                <p className="text-[10px] font-black uppercase tracking-[0.15em] opacity-80 mb-0.5">{label}</p>
                <div className="text-xl font-black tracking-tighter leading-tight">
                    {isCurrency ? `৳${(Number(value) || 0).toLocaleString()}` : value}
                </div>
            </div>
            <div className="z-10 text-right flex flex-col justify-center border-l border-white/20 pl-4 h-full min-w-[100px]">
                <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Activity</p>
                <p className="text-[11px] font-bold leading-tight opacity-100 uppercase truncate">{sub}</p>
            </div>
        </div>
    );

    const salesSlides = [
        { label: 'Monthly Sales', value: summaryData.sales, icon: TrendingUp, sub: `${summaryData.deliveredCount} Orders`, color: 'bg-gradient-to-br from-blue-600 to-blue-800' },
        { label: 'Pending Cycle', value: summaryData.pendingValue, isCurrency: true, icon: Hourglass, sub: `${summaryData.pendingCount} Parcels`, color: 'bg-gradient-to-br from-amber-500 to-amber-700' },
        { label: 'Total Revenue', value: summaryData.totalAllTimeSales, icon: Zap, sub: 'Lifetime Flow', color: 'bg-gradient-to-br from-indigo-600 to-indigo-800' },
    ];

    const profitSlides = [
        { label: 'Net Earnings', value: summaryData.netProfit, icon: DollarSign, sub: 'Bottom Line', color: 'bg-gradient-to-br from-emerald-600 to-emerald-800' },
        { label: 'Gross Reserve', value: summaryData.grossProfit, icon: BarChart3, sub: 'Equity Pool', color: 'bg-gradient-to-br from-slate-800 to-black' },
    ];

    return (
        <div className="grid gap-4 md:grid-cols-3 mb-6">
            <Card className="overflow-hidden border-none shadow-lg rounded-xl bg-transparent">
                <Carousel plugins={[plugin.current]} className="w-full">
                    <CarouselContent>
                        {salesSlides.map((slide, idx) => (
                            <CarouselItem key={idx}>
                                <SlideItem {...slide} />
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                </Carousel>
            </Card>

            <Card className="overflow-hidden border-none shadow-lg rounded-xl bg-transparent">
                <Carousel plugins={[Autoplay({ delay: 4500, stopOnInteraction: false })]} className="w-full">
                    <CarouselContent>
                        {profitSlides.map((slide, idx) => (
                            <CarouselItem key={idx}>
                                <SlideItem {...slide} />
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                </Carousel>
            </Card>

            <Card className="overflow-hidden border-none shadow-lg rounded-xl bg-transparent">
                <Carousel plugins={[Autoplay({ delay: 3800, stopOnInteraction: false })]} className="w-full">
                    <CarouselContent>
                        <CarouselItem>
                            <SlideItem label="Total Burn" value={summaryData.totalExpenses} icon={Wallet} sub="Operational" color="bg-gradient-to-br from-rose-600 to-rose-800" />
                        </CarouselItem>
                        {summaryData.expenseGroups.length > 0 ? summaryData.expenseGroups.map((group, idx) => (
                            <CarouselItem key={idx}>
                                <SlideItem label={group.name} value={group.value} icon={Wallet} sub="Categorized" color="bg-gradient-to-br from-zinc-800 to-zinc-950" />
                            </CarouselItem>
                        )) : (
                            <CarouselItem>
                                <SlideItem label="OpEx Clear" value={0} icon={Wallet} sub="Optimized" color="bg-gradient-to-br from-zinc-800 to-zinc-950" />
                            </CarouselItem>
                        )}
                    </CarouselContent>
                </Carousel>
            </Card>
        </div>
    );
}
