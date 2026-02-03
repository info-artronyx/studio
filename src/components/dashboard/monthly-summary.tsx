
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TrendingUp, TrendingDown, DollarSign, Package, AlertTriangle, Sparkles, UserCheck, PackageCheck, ShoppingCart, Truck, Megaphone, Box, ListTodo, Landmark, Users, Hourglass } from 'lucide-react';
import type { Order, Expense, InventoryItem, Supplier, Task } from '@/types';
import { format, startOfMonth, endOfMonth, eachMonthOfInterval, subMonths } from 'date-fns';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';
import { cn } from '@/lib/utils';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '../ui/carousel';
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
        
        const monthlyOrders = orders.filter(order => {
            const orderDate = new Date(order.date);
            return orderDate >= monthStart && orderDate <= monthEnd;
        });

        const deliveredOrders = monthlyOrders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
        
        const totalSales = deliveredOrders.reduce((sum, order) => sum + order.sellPrice, 0);
        
        const manualExpenses = expenses.filter(e => {
            const expenseDate = new Date(e.date);
            return expenseDate >= monthStart && expenseDate <= monthEnd && e.category !== 'Supplier Payment' && e.category !== 'Advertising Campaign';
        });

        const otherExpensesTotal = manualExpenses.reduce((sum, expense) => sum + expense.amount, 0);

        const totalProfitFromOrders = deliveredOrders.reduce((sum, order) => {
             const orderProfit = order.profit || 0;
             return sum + orderProfit;
        }, 0);

        const netProfit = totalProfitFromOrders - otherExpensesTotal;
        const netProfitMargin = totalSales > 0 ? (netProfit / totalSales) * 100 : 0;
        
        const cogs = deliveredOrders.reduce((sum, order) => sum + (order.purchasePrice || 0), 0);
        
        const codCharges = deliveredOrders.reduce((sum, order) => sum + (order.codCharge || 0), 0);

        const deductibleDeliveryCosts = deliveredOrders.filter(o => o.deductDeliveryCost).reduce((sum, order) => sum + (order.deliveryCost || 0), 0);
        
        const grossProfit = totalSales - cogs;
        const grossProfitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;

        const successfulOrdersCount = deliveredOrders.length;
        
        const b2bSuppliers = suppliers.filter(s => s.sourceType === 'B2B Credit/Debit');
        const b2bSupplierSummary = b2bSuppliers.map(supplier => {
            let supplierTotalSell = 0;
            let supplierOrderCount = 0;

            deliveredOrders.forEach(order => {
                const items = order.items || [];
                const hasItemFromSupplier = items.some(i => i.supplierName === supplier.name);
                if (hasItemFromSupplier) {
                    supplierOrderCount++;
                    // We attribute the portion of the sell price related to this supplier's items
                    supplierTotalSell += items
                        .filter(i => i.supplierName === supplier.name)
                        .reduce((sum, i) => sum + (i.price * i.quantity), 0);
                }
            });

            return {
                name: supplier.name,
                orderCount: supplierOrderCount,
                totalSell: supplierTotalSell,
            };
        }).filter(s => s.orderCount > 0);

        const getCategoryIcon = (category: string) => {
            switch (category.toLowerCase()) {
                case 'utilities': return Truck;
                case 'marketing': return Megaphone;
                case 'transport': return Truck;
                case 'salary': return Users;
                default: return Box;
            }
        };

        const expenseBreakdown = Object.entries(
            manualExpenses.reduce((acc, expense) => {
                const category = expense.category || 'Other';
                acc[category] = (acc[category] || 0) + expense.amount;
                return acc;
            }, {} as { [key: string]: number })
        ).map(([name, value]) => ({
            title: name,
            value,
            icon: getCategoryIcon(name),
        }));
        
        const distributedAdCosts = deliveredOrders.reduce((sum, order) => sum + (order.distributedAdCost || 0), 0);
        
        const pendingStatuses: string[] = ['Processing', 'Sent to Courier', 'Confirmed', 'Assigned to Delivery Man'];
        const pendingOrders = monthlyOrders.filter(o => pendingStatuses.includes(o.deliveryStatus));
        
        const pendingAmount = pendingOrders.reduce((sum, order) => {
            const receivable = order.sellPrice - (order.advancePayment || 0);
            return sum + (receivable > 0 ? receivable : 0);
        }, 0);
        const pendingOrdersCount = pendingOrders.length;


        return {
            totalSales,
            totalExpenses: otherExpensesTotal,
            netProfit,
            netProfitMargin,
            grossProfit,
            grossProfitMargin,
            walkInSales: deliveredOrders.filter(o => o.deliveryStatus === 'Walk-in Customer').reduce((sum, order) => sum + order.sellPrice, 0),
            walkInOrdersCount: deliveredOrders.filter(o => o.deliveryStatus === 'Walk-in Customer').length,
            onlineDeliveredSales: deliveredOrders.filter(o => o.deliveryStatus === 'Delivered').reduce((sum, order) => sum + order.sellPrice, 0),
            onlineDeliveredOrdersCount: deliveredOrders.filter(o => o.deliveryStatus === 'Delivered').length,
            successfulOrdersCount,
            totalCOS: cogs + otherExpensesTotal + deductibleDeliveryCosts + codCharges + distributedAdCosts,
            cosBreakdown: [
                { title: 'Cost of Goods Sold', value: cogs, icon: ShoppingCart, className: "bg-gradient-to-br from-amber-500 to-amber-700" },
                ...expenseBreakdown.map(e => ({...e, className: "bg-gradient-to-br from-slate-500 to-slate-700"})),
                 { title: 'Delivery Costs (Deducted)', value: deductibleDeliveryCosts, icon: Truck, className: "bg-gradient-to-br from-indigo-500 to-indigo-700" },
                 { title: 'COD Charges (1%)', value: codCharges, icon: DollarSign, className: "bg-gradient-to-br from-rose-500 to-rose-700" },
                 { title: 'Distributed Ad Costs', value: distributedAdCosts, icon: Megaphone, className: "bg-gradient-to-br from-cyan-500 to-cyan-700" }
            ].filter(item => item.value > 0),
            b2bSupplierSummary,
            pendingAmount,
            pendingOrdersCount
        };
    }, [orders, expenses, inventory, suppliers]);

    return (
        <Card className="border-0 shadow-none bg-transparent">
            <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between px-2">
                <div>
                    <CardTitle>This Month's Financial Summary</CardTitle>
                    <CardDescription>
                        An overview of your finances for {format(new Date(), 'MMMM yyyy')}.
                    </CardDescription>
                </div>
            </CardHeader>
             <CardContent className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-4 px-2">
                <div className="lg:col-span-1">
                    <CarouselCard
                        items={[
                            { title: "Total Sales", value: summary.totalSales, icon: TrendingUp, count: summary.successfulOrdersCount, className: "bg-gradient-to-br from-blue-500 to-blue-700" },
                            { title: "Pending", value: summary.pendingAmount, icon: Hourglass, count: summary.pendingOrdersCount, className: "bg-gradient-to-br from-yellow-500 to-yellow-700" },
                            { title: "Online Delivered", value: summary.onlineDeliveredSales, icon: PackageCheck, count: summary.onlineDeliveredOrdersCount, className: "bg-gradient-to-br from-violet-500 to-violet-700" },
                            { title: "Walk-in Sales", value: summary.walkInSales, icon: UserCheck, count: summary.walkInOrdersCount, className: "bg-gradient-to-br from-pink-500 to-pink-700" }
                        ]}
                    />
                </div>
                <div className="lg:col-span-1">
                    <CarouselCard
                        items={[
                            { title: "Gross Profit", value: summary.grossProfit, icon: Landmark, isProfit: true, percentage: summary.grossProfitMargin, className: "bg-gradient-to-br from-lime-500 to-lime-700" },
                            { 
                                title: "Net Profit/Loss", 
                                value: summary.netProfit, 
                                icon: DollarSign, 
                                isProfit: true, 
                                percentage: summary.netProfitMargin, 
                                className: summary.netProfit >= 0 
                                    ? "bg-gradient-to-br from-green-500 to-green-700" 
                                    : "bg-gradient-to-br from-red-500 to-red-700" 
                            }
                        ]}
                    />
                </div>
                <div className="md:col-span-2 lg:col-span-2">
                     <CarouselCard items={summary.cosBreakdown} />
                </div>
            </CardContent>
        </Card>
    );
}

const CarouselCard = ({ items }: { items: StatCardProps[] }) => {
    if (!items || items.length === 0) {
        return (
             <Card className="rounded-2xl border-border/30 bg-card/10 text-card-foreground p-6 transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm h-full flex flex-col justify-center items-center">
                 <p className="text-sm text-muted-foreground">No data to display.</p>
             </Card>
        );
    }

    return (
        <Card className="rounded-2xl border-border/30 bg-card/10 text-card-foreground p-0 transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm h-full flex flex-col justify-between">
            <Carousel
                opts={{ align: "start", loop: true }}
                plugins={[ Autoplay({ delay: 5000, stopOnInteraction: true }) ]}
                className="w-full"
            >
                <CarouselContent>
                    {items.map((item, index) => (
                        <CarouselItem key={index}>
                            <StatCard {...item} />
                        </CarouselItem>
                    ))}
                </CarouselContent>
            </Carousel>
        </Card>
    );
};


type StatCardProps = {
    title: string;
    value: number | string;
    icon: React.ElementType;
    isProfit?: boolean;
    percentage?: number;
    count?: number;
    isCount?: boolean;
    isTask?: boolean;
    task?: Task;
    className?: string;
};

const StatCard = ({ title, value, icon: Icon, isProfit = false, percentage, count, isCount = false, isTask = false, className }: StatCardProps) => {
    const isNegative = typeof value === 'number' && value < 0;
    const currencyPrefix = '৳';

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Card className={cn("p-6 rounded-2xl h-full transition-all duration-300 hover:-translate-y-1 text-white", className)}>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-0">
                            <CardTitle className="text-sm font-medium text-white/80">{title}</CardTitle>
                            <div className="flex items-center gap-2">
                                {percentage !== undefined && (
                                    <span className={cn("text-xs font-bold", isNegative ? "text-red-300" : "text-green-300")}>
                                        {percentage.toFixed(1)}%
                                    </span>
                                )}
                                <Icon className={cn("h-4 w-4 text-white/70", isProfit && !isNegative ? "text-green-300" : (isNegative ? "text-red-300" : "text-white/80"))} />
                            </div>
                        </CardHeader>
                        <CardContent className="p-0">
                             <div className={cn("text-2xl font-bold text-white")} style={{ textShadow: '2px 2px 4px rgba(0,0,0,0.2)'}}>
                                {!isCount && !isTask && currencyPrefix}
                                {typeof value === 'number' ? value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) : value}
                            </div>
                            {count !== undefined && <p className="text-xs text-white/70 mt-1">{count} orders</p>}
                        </CardContent>
                    </Card>
                </TooltipTrigger>
                 {(!isCount && !isTask) && <TooltipContent>
                    <p>৳ {Number(value).toLocaleString('en-IN')}</p>
                </TooltipContent>}
            </Tooltip>
        </TooltipProvider>
    );
};
