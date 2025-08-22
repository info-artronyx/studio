
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TrendingUp, TrendingDown, DollarSign, Package, AlertTriangle, Sparkles, UserCheck, PackageCheck } from 'lucide-react';
import type { Order, Expense, InventoryItem } from '@/types';
import { format, startOfMonth, endOfMonth, eachMonthOfInterval, subMonths } from 'date-fns';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';
import { cn } from '@/lib/utils';

type MonthlySummaryProps = {
    orders: Order[];
    expenses: Expense[];
    inventory: InventoryItem[];
};

export default function MonthlySummary({ orders, expenses, inventory }: MonthlySummaryProps) {
    const [selectedMonth, setSelectedMonth] = useState<string>(format(new Date(), 'yyyy-MM'));

    const monthOptions = useMemo(() => {
        const end = new Date();
        const start = subMonths(end, 12);
        return eachMonthOfInterval({ start, end })
            .map(date => ({
                value: format(date, 'yyyy-MM'),
                label: format(date, 'MMMM yyyy'),
            }))
            .reverse();
    }, []);

    const summary = useMemo(() => {
        const year = parseInt(selectedMonth.split('-')[0]);
        const month = parseInt(selectedMonth.split('-')[1]) - 1;
        const startDate = startOfMonth(new Date(year, month));
        const endDate = endOfMonth(new Date(year, month));

        const filteredOrders = orders.filter(order => {
            const orderDate = new Date(order.date);
            return orderDate >= startDate && orderDate <= endDate;
        });

        const filteredExpenses = expenses.filter(expense => {
            const expenseDate = new Date(expense.date);
            return expenseDate >= startDate && expenseDate <= endDate;
        });

        const deliveredOrders = filteredOrders.filter(o => o.deliveryStatus === 'Delivered');
        const walkInOrders = filteredOrders.filter(o => o.deliveryStatus === 'Walk-in Customer');
        const pendingOrders = filteredOrders.filter(o => o.deliveryStatus !== 'Delivered' && o.deliveryStatus !== 'Cancelled' && o.deliveryStatus !== 'Returned');

        const totalSales = deliveredOrders.reduce((sum, order) => sum + order.sellPrice, 0) + walkInOrders.reduce((sum, order) => sum + order.sellPrice, 0);
        const deliveredRevenue = deliveredOrders.reduce((sum, order) => sum + order.sellPrice, 0);
        const walkInRevenue = walkInOrders.reduce((sum, order) => sum + order.sellPrice, 0);
        const totalExpenses = filteredExpenses.reduce((sum, expense) => sum + expense.amount, 0);
        
        const netProfit = deliveredOrders.reduce((sum, order) => sum + order.profit, 0) + walkInOrders.reduce((sum, order) => sum + order.profit, 0) - totalExpenses;

        const inventoryValuation = inventory.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
        const pendingProfit = pendingOrders.reduce((sum, order) => sum + order.profit, 0);

        const potentialProfit = netProfit + inventoryValuation + pendingProfit;
        
        return {
            totalSales,
            totalExpenses,
            netProfit,
            potentialProfit,
            inventoryValuation,
            walkInRevenue,
            deliveredRevenue
        };
    }, [selectedMonth, orders, expenses, inventory]);

    return (
        <Card className="border-0 shadow-none bg-transparent">
            <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between px-2">
                <div>
                    <CardTitle>Monthly Financial Summary</CardTitle>
                    <CardDescription>
                        An overview of your finances for the selected month.
                    </CardDescription>
                </div>
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                    <SelectTrigger className="w-full md:w-[200px] mt-4 md:mt-0">
                        <SelectValue placeholder="Select a month" />
                    </SelectTrigger>
                    <SelectContent>
                        {monthOptions.map(option => (
                            <SelectItem key={option.value} value={option.value}>
                                {option.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </CardHeader>
            <CardContent className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6 px-2">
                <StatCard title="Total Sales" value={summary.totalSales} icon={TrendingUp} color="blue" />
                <StatCard title="Total Expenses" value={summary.totalExpenses} icon={TrendingDown} color="orange"/>
                <StatCard title="Net Profit" value={summary.netProfit} icon={DollarSign} isProfit color="green"/>
                <StatCard title="Potential Profit" value={summary.potentialProfit} icon={Sparkles} isProfit color="teal"/>
            </CardContent>
        </Card>
    );
}

const StatCard = ({ title, value, icon: Icon, isProfit = false, color = 'gray' }: { title: string, value: number, icon: React.ElementType, isProfit?: boolean, color?: string }) => {
    const isNegative = isProfit && value < 0;

    const colorClasses = {
        blue: "border-neon-blue/30 hover:shadow-neon-blue/20",
        orange: "border-orange-500/30 hover:shadow-orange-500/20",
        green: "border-electric-cyan/30 hover:shadow-electric-cyan/20",
        purple: "border-cyber-purple/30 hover:shadow-cyber-purple/20",
        indigo: "border-indigo-500/30 hover:shadow-indigo-500/20",
        teal: "border-teal-500/30 hover:shadow-teal-500/20",
        gray: 'border-border'
    };
    
    const iconColorClasses = {
        blue: "text-neon-blue",
        orange: "text-orange-500",
        green: "text-electric-cyan",
        purple: "text-cyber-purple",
        indigo: "text-indigo-400",
        teal: "text-teal-400",
        gray: 'text-muted-foreground'
    }

    const currencyPrefix = <span className="sm:hidden">৳</span>;
    const currencyPrefixDesktop = <span className="hidden sm:inline">৳</span>;

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <div className={cn("rounded-2xl border bg-card text-card-foreground p-4 transition-all duration-300 hover:shadow-lg hover:-translate-y-1", colorClasses[color as keyof typeof colorClasses])}>
                        <div className="flex items-center justify-between pb-2">
                            <h3 className="text-sm font-medium tracking-tight text-muted-foreground">{title}</h3>
                            <Icon className={cn("h-4 w-4 text-muted-foreground", iconColorClasses[color as keyof typeof iconColorClasses])} />
                        </div>
                        <div className={cn("text-2xl font-bold", isNegative ? 'text-red-500' : 'text-foreground')}>
                           {currencyPrefix}{currencyPrefixDesktop}{value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </div>
                    </div>
                </TooltipTrigger>
                <TooltipContent>
                    <p>৳ {value.toLocaleString('en-IN')}</p>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
};
