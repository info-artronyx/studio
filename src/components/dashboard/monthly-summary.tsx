
'use client';

import React, { useMemo, useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, DollarSign, Package, Zap, Wallet, Hourglass, PackageCheck, BarChart3, PieChart } from 'lucide-react';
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
    const plugin = React.useRef(Autoplay({ delay: 3000, stopOnInteraction: false }));

    const summaryData = useMemo(() => {
        const now = new Date();
        const monthStart = startOfMonth(now);
        const monthEnd = endOfMonth(now);

        const monthlyOrders = orders.filter(o => new Date(o.date) >= monthStart && new Date(o.date) <= monthEnd);
        const delivered = monthlyOrders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
        const pending = monthlyOrders.filter(o => ['Processing', 'Sent to Courier', 'Confirmed', 'Assigned to Delivery Man'].includes(o.deliveryStatus));
        
        const monthlySales = delivered.reduce((sum, o) => sum + o.sellPrice, 0);
        const monthlyCOGS = delivered.reduce((sum, o) => sum + (o.purchasePrice || 0), 0);
        const grossProfit = monthlySales - monthlyCOGS;
        
        const monthlyExpenses = expenses.filter(e => new Date(e.date) >= monthStart && new Date(e.date) <= monthEnd);
        const totalExpensesAmount = monthlyExpenses.reduce((sum, e) => sum + e.amount, 0);
        
        const netProfit = grossProfit - totalExpensesAmount;

        // Group expenses by category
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

    const salesSlides = [
        { label: 'Monthly Sales', value: summaryData.sales, icon: TrendingUp, sub: `${summaryData.deliveredCount} Delivered`, color: 'bg-blue-600' },
        { label: 'Pending Orders', value: summaryData.pendingCount, isCount: true, icon: Hourglass, sub: 'Awaiting Action', color: 'bg-amber-500' },
        { label: 'Online Delivered', value: summaryData.deliveredCount, isCount: true, icon: PackageCheck, sub: 'Successful Drops', color: 'bg-emerald-500' },
        { label: 'Total Sales', value: summaryData.totalAllTimeSales, icon: Zap, sub: 'All-time Revenue', color: 'bg-purple-600' },
    ];

    const profitSlides = [
        { label: 'Net Profit', value: summaryData.netProfit, icon: DollarSign, sub: 'After Expenses', color: 'bg-primary' },
        { label: 'Gross Profit', value: summaryData.grossProfit, icon: BarChart3, sub: 'Revenue - COGS', color: 'bg-slate-900' },
    ];

    return (
        <div className="grid gap-6 md:grid-cols-3 mb-8">
            {/* Sales Carousel */}
            <Card className="overflow-hidden border-none shadow-xl bg-card">
                <Carousel plugins={[plugin.current]} className="w-full">
                    <CarouselContent>
                        {salesSlides.map((slide, idx) => (
                            <CarouselItem key={idx}>
                                <div className={cn("p-6 h-full text-white transition-all", slide.color)}>
                                    <div className="flex justify-between items-center mb-4">
                                        <p className="text-xs font-bold uppercase tracking-widest opacity-80">{slide.label}</p>
                                        <slide.icon className="h-5 w-5 opacity-60" />
                                    </div>
                                    <div className="text-3xl font-black tracking-tighter">
                                        {slide.isCount ? slide.value : `৳${slide.value.toLocaleString()}`}
                                    </div>
                                    <p className="text-xs mt-2 opacity-70 font-medium">{slide.sub}</p>
                                </div>
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                </Carousel>
            </Card>

            {/* Profit Carousel */}
            <Card className="overflow-hidden border-none shadow-xl bg-card">
                <Carousel plugins={[Autoplay({ delay: 4000, stopOnInteraction: false })]} className="w-full">
                    <CarouselContent>
                        {profitSlides.map((slide, idx) => (
                            <CarouselItem key={idx}>
                                <div className={cn("p-6 h-full text-white transition-all", slide.color)}>
                                    <div className="flex justify-between items-center mb-4">
                                        <p className="text-xs font-bold uppercase tracking-widest opacity-80">{slide.label}</p>
                                        <slide.icon className="h-5 w-5 opacity-60" />
                                    </div>
                                    <div className="text-3xl font-black tracking-tighter">
                                        ৳{slide.value.toLocaleString()}
                                    </div>
                                    <p className="text-xs mt-2 opacity-70 font-medium">{slide.sub}</p>
                                </div>
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                </Carousel>
            </Card>

            {/* Expense Carousel */}
            <Card className="overflow-hidden border-none shadow-xl bg-card">
                <Carousel plugins={[Autoplay({ delay: 3500, stopOnInteraction: false })]} className="w-full">
                    <CarouselContent>
                        <CarouselItem>
                            <div className="p-6 h-full bg-rose-600 text-white">
                                <div className="flex justify-between items-center mb-4">
                                    <p className="text-xs font-bold uppercase tracking-widest opacity-80">Total Expenses</p>
                                    <Wallet className="h-5 w-5 opacity-60" />
                                </div>
                                <div className="text-3xl font-black tracking-tighter">
                                    ৳{summaryData.totalExpenses.toLocaleString()}
                                </div>
                                <p className="text-xs mt-2 opacity-70 font-medium">Monthly Outflow</p>
                            </div>
                        </CarouselItem>
                        {summaryData.expenseGroups.map((group, idx) => (
                            <CarouselItem key={idx}>
                                <div className="p-6 h-full bg-slate-800 text-white">
                                    <div className="flex justify-between items-center mb-4">
                                        <p className="text-xs font-bold uppercase tracking-widest opacity-80">{group.name}</p>
                                        <PieChart className="h-5 w-5 opacity-60" />
                                    </div>
                                    <div className="text-3xl font-black tracking-tighter">
                                        ৳{group.value.toLocaleString()}
                                    </div>
                                    <p className="text-xs mt-2 opacity-70 font-medium">Category Breakdown</p>
                                </div>
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                </Carousel>
            </Card>
        </div>
    );
}
