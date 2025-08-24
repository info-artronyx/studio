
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
        const netProfitMargin = totalSales > 0 ? (netProfit / totalSales) * 100 : 0;

        const inventoryValuation = inventory.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
        const pendingProfit = pendingOrders.reduce((sum, order) => sum + order.profit, 0);

        const potentialProfit = netProfit + inventoryValuation + pendingProfit;
        const potentialProfitMargin = totalSales > 0 ? (potentialProfit / totalSales) * 100 : 0;

        return {
            totalSales,
            totalExpenses,
            netProfit,
            potentialProfit,
            netProfitMargin,
            potentialProfitMargin,
            walkInSales: walkInRevenue,
            walkInOrdersCount: walkInOrders.length,
            onlineDeliveredSales: deliveredRevenue,
            onlineDeliveredOrdersCount: deliveredOrders.length,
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
                <StatCard title="Net Profit" value={summary.netProfit} icon={DollarSign} isProfit color="green" percentage={summary.netProfitMargin} />
                <StatCard title="Walk-in Sales" value={summary.walkInSales} icon={UserCheck} color="green" count={summary.walkInOrdersCount} />
                <StatCard title="Online Delivered" value={summary.onlineDeliveredSales} icon={PackageCheck} color="blue" count={summary.onlineDeliveredOrdersCount} />
                <StatCard title="Potential Profit" value={summary.potentialProfit} icon={Sparkles} isProfit color="teal" percentage={summary.potentialProfitMargin}/>
            </CardContent>
        </Card>
    );
}

const StatCard = ({ title, value, icon: Icon, isProfit = false, color = 'gray', percentage, count }: { title: string, value: number, icon: React.ElementType, isProfit?: boolean, color?: string, percentage?: number, count?: number }) => {
    const isNegative = isProfit && value < 0;

    const colorClasses = {
        blue: "border-blue-500/30 hover:shadow-blue-500/20",
        orange: "border-yellow-500/30 hover:shadow-yellow-500/20",
        green: "border-green-500/30 hover:shadow-green-500/20",
        purple: "border-purple-500/30 hover:shadow-purple-500/20",
        indigo: "border-indigo-500/30 hover:shadow-indigo-500/20",
        teal: "border-teal-500/30 hover:shadow-teal-500/20",
        gray: 'border-border'
    };
    
    const iconColorClasses = {
        blue: "text-blue-500",
        orange: "text-yellow-500",
        green: "text-green-500",
        purple: "text-purple-400",
        indigo: "text-indigo-400",
        teal: "text-teal-400",
        gray: 'text-muted-foreground'
    }

    const currencyPrefix = '৳';

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                     <div className={cn("rounded-2xl border bg-card/10 text-card-foreground p-4 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 backdrop-blur-sm", colorClasses[color as keyof typeof colorClasses])}>
                        <div className="flex items-center justify-between pb-2">
                            <h3 className="text-sm font-medium tracking-tight text-muted-foreground">{title}</h3>
                             <div className="flex items-center gap-2">
                                {percentage !== undefined && (
                                    <span className={cn("text-xs font-bold", isNegative ? "text-red-500" : "text-green-500")}>
                                        {percentage.toFixed(1)}%
                                    </span>
                                )}
                                <Icon className={cn("h-4 w-4 text-muted-foreground", iconColorClasses[color as keyof typeof iconColorClasses])} />
                            </div>
                        </div>
                        <div className={cn("text-2xl font-bold", isNegative ? 'text-red-500' : 'text-foreground')}>
                           {currencyPrefix}{value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </div>
                        {count !== undefined && <p className="text-xs text-muted-foreground">{count} orders</p>}
                    </div>
                </TooltipTrigger>
                <TooltipContent>
                    <p>৳ {value.toLocaleString('en-IN')}</p>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
};
