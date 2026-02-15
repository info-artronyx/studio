
'use client';

import React, { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { TrendingUp, DollarSign, Wallet, Hourglass, PackageCheck, BarChart3, PieChart, Zap } from 'lucide-react';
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
    const plugin = React.useRef(Autoplay({ delay: 3500, stopOnInteraction: false }));

    const summaryData = useMemo(() => {
        const now = new Date();
        const monthStart = startOfMonth(now);
        const monthEnd = endOfMonth(now);

        const monthlyOrders = orders.filter(o => new Date(o.date) >= monthStart && new Date(o.date) <= monthEnd);
        const delivered = monthlyOrders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
        const pending = monthlyOrders.filter(o => ['Processing', 'Sent to Courier', 'Confirmed', 'Assigned to Delivery Man', 'Unapproved'].includes(o.deliveryStatus));
        
        const monthlySales = delivered.reduce((sum, o) => sum + o.sellPrice, 0);
        const monthlyCOGS = delivered.reduce((sum, o) => sum + (o.purchasePrice || 0), 0);
        const grossProfit = monthlySales - monthlyCOGS;
        
        const monthlyExpenses = expenses.filter(e => new Date(e.date) >= monthStart && new Date(e.date) <= monthEnd);
        const totalExpensesAmount = monthlyExpenses.reduce((sum, e) => sum + e.amount, 0);
        
        const netProfit = grossProfit - totalExpensesAmount;

        const expenseGroups = monthlyExpenses.reduce((acc, curr) => {
            const cat = curr.category || 'Other';
            acc[cat] = (acc[cat] || 0) + curr.amount;
            return acc;
        }, {} as Record<string, number>);

        const totalAllTimeSales = orders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer').reduce((sum, o) => sum + o.sellPrice, 0);

        return {
            sales: monthlySales,
            grossProfit,
            netProfit,
            pendingCount: pending.length,
            deliveredCount: delivered.length,
            totalExpenses: totalExpensesAmount,
            expenseGroups: Object.entries(expenseGroups).map(([name, value]) => ({ name, value })),
            totalAllTimeSales
        };
    }, [orders, expenses]);

    const SlideItem = ({ label, value, sub, icon: Icon, color, isCurrency = true }: any) => (
        <div className={cn("p-4 h-[85px] text-white flex items-center justify-between transition-all relative overflow-hidden", color)}>
            <div className="absolute -right-4 -bottom-4 opacity-10 scale-[2.5] rotate-12">
                <Icon className="h-12 w-12" />
            </div>
            <div className="z-10 flex flex-col justify-center">
                <p className="text-[10px] font-black uppercase tracking-[0.15em] opacity-80 mb-0.5">{label}</p>
                <div className="text-xl font-black tracking-tighter leading-tight">
                    {isCurrency ? `৳${value.toLocaleString()}` : value}
                </div>
            </div>
            <div className="z-10 text-right flex flex-col justify-center border-l border-white/20 pl-4 h-full min-w-[80px]">
                <p className="text-[10px] font-black uppercase tracking-widest opacity-60 mb-1">Status</p>
                <p className="text-[11px] font-bold leading-tight opacity-100 uppercase">{sub}</p>
            </div>
        </div>
    );

    const salesSlides = [
        { label: 'Monthly Sales', value: summaryData.sales, icon: TrendingUp, sub: `${summaryData.deliveredCount} Orders`, color: 'bg-blue-600' },
        { label: 'Pending Sales', value: summaryData.pendingCount * 5000, isCurrency: true, icon: Hourglass, sub: `${summaryData.pendingCount} Parcels`, color: 'bg-amber-500' },
        { label: 'Total Revenue', value: summaryData.totalAllTimeSales, icon: Zap, sub: 'All Time', color: 'bg-indigo-600' },
    ];

    const profitSlides = [
        { label: 'Net Profit', value: summaryData.netProfit, icon: DollarSign, sub: 'Net Bottom', color: 'bg-primary' },
        { label: 'Gross Profit', value: summaryData.grossProfit, icon: BarChart3, sub: 'Gross Pool', color: 'bg-slate-900' },
    ];

    return (
        <div className="grid gap-4 md:grid-cols-3 mb-6">
            <Card className="overflow-hidden border-none shadow-lg rounded-xl">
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

            <Card className="overflow-hidden border-none shadow-lg rounded-xl">
                <Carousel plugins={[Autoplay({ delay: 4000, stopOnInteraction: false })]} className="w-full">
                    <CarouselContent>
                        {profitSlides.map((slide, idx) => (
                            <CarouselItem key={idx}>
                                <SlideItem {...slide} />
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                </Carousel>
            </Card>

            <Card className="overflow-hidden border-none shadow-lg rounded-xl">
                <Carousel plugins={[Autoplay({ delay: 3500, stopOnInteraction: false })]} className="w-full">
                    <CarouselContent>
                        <CarouselItem>
                            <SlideItem label="Total Expenses" value={summaryData.totalExpenses} icon={Wallet} sub="Monthly Out" color="bg-rose-600" />
                        </CarouselItem>
                        {summaryData.expenseGroups.length > 0 ? summaryData.expenseGroups.map((group, idx) => (
                            <CarouselItem key={idx}>
                                <SlideItem label={group.name} value={group.value} icon={PieChart} sub="Spent" color="bg-slate-800" />
                            </CarouselItem>
                        )) : (
                            <CarouselItem>
                                <SlideItem label="No Expenses" value={0} icon={PieChart} sub="Clean" color="bg-slate-800" />
                            </CarouselItem>
                        )}
                    </CarouselContent>
                </Carousel>
            </Card>
        </div>
    );
}
