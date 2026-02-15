'use client';

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { TrendingUp, DollarSign, Package, Zap } from 'lucide-react';
import type { Order, Expense, InventoryItem, Supplier } from '@/types';
import { startOfMonth, endOfMonth } from 'date-fns';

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
            <Card className="bg-primary text-primary-foreground border-none shadow-lg">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium uppercase tracking-wider opacity-80">Monthly Sales</CardTitle>
                    <TrendingUp className="h-4 w-4 opacity-70" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">৳{summary.sales.toLocaleString()}</div>
                    <p className="text-xs opacity-70 mt-1">{summary.count} successful orders</p>
                </CardContent>
            </Card>
            <Card className="border-primary/20 shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Net Profit</CardTitle>
                    <Zap className="h-4 w-4 text-primary" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold text-primary">৳{summary.profit.toLocaleString()}</div>
                    <p className="text-xs text-muted-foreground mt-1">Estimated margin</p>
                </CardContent>
            </Card>
            <Card className="border-border shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Orders</CardTitle>
                    <Package className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">{summary.count}</div>
                    <p className="text-xs text-muted-foreground mt-1">Delivered this month</p>
                </CardContent>
            </Card>
        </div>
    );
}
