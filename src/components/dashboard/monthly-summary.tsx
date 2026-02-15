
'use client';

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { TrendingUp, DollarSign, Package, UserCheck, PackageCheck, Hourglass, Zap } from 'lucide-react';
import type { Order, Expense, InventoryItem, Supplier } from '@/types';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';
import { cn } from '@/lib/utils';
import { Carousel, CarouselContent, CarouselItem } from '../ui/carousel';
import Autoplay from "embla-carousel-autoplay"

type MonthlySummaryProps = {
    orders: Order[];
    expenses: Expense[];
    inventory: InventoryItem[];
    suppliers: Supplier[];
};

export default function MonthlySummary({ orders, expenses, inventory, suppliers }: MonthlySummaryProps) {
    const summary = useMemo(() => {
        const monthStart = startOfMonth(new Date());
        const monthEnd = endOfMonth(new Date());
        const monthlyOrders = orders.filter(o => {
            const d = new Date(o.date);
            return d >= monthStart && d <= monthEnd;
        });
        const delivered = monthlyOrders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
        const sales = delivered.reduce((sum, o) => sum + o.sellPrice, 0);
        const profit = delivered.reduce((sum, o) => sum + (o.profit || 0), 0);
        return { sales, profit, count: delivered.length };
    }, [orders]);

    return (
        <div className="grid gap-4 md:grid-cols-3 mb-8">
            <Card className="bg-primary text-primary-foreground">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium">Monthly Sales</CardTitle>
                    <TrendingUp className="h-4 w-4 opacity-70" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">৳{summary.sales.toLocaleString()}</div>
                    <p className="text-xs opacity-70">{summary.count} successful orders</p>
                </CardContent>
            </Card>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium">Net Profit</CardTitle>
                    <Zap className="h-4 w-4 text-primary" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold text-primary">৳{summary.profit.toLocaleString()}</div>
                    <p className="text-xs text-muted-foreground">Estimated margin</p>
                </CardContent>
            </Card>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium">Orders</CardTitle>
                    <Package className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">{summary.count}</div>
                    <p className="text-xs text-muted-foreground">Delivered this month</p>
                </CardContent>
            </Card>
        </div>
    );
}
