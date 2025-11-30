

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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';


type MonthlySummaryProps = {
    orders: Order[];
    expenses: Expense[];
    inventory: InventoryItem[];
    suppliers: Supplier[];
    tasks: Task[];
};

export default function MonthlySummary({ orders, expenses, inventory, suppliers, tasks }: MonthlySummaryProps) {
    const [selectedTask, setSelectedTask] = useState<Task | null>(null);
    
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
            const supplierOrders = deliveredOrders.filter(o => o.supplierName === supplier.name);
            return {
                name: supplier.name,
                orderCount: supplierOrders.length,
                totalSell: supplierOrders.reduce((sum, order) => sum + order.sellPrice, 0),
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
        
        const pendingOrders = orders.filter(o => o.deliveryStatus === 'Sent to Courier');
        const pendingAmount = pendingOrders.reduce((sum, order) => {
            const receivable = order.sellPrice - (order.advancePayment || 0) - (order.codCharge || 0);
            return sum + receivable;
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
                { title: 'Cost of Goods Sold', value: cogs, icon: ShoppingCart },
                ...expenseBreakdown,
                 { title: 'Delivery Costs (Deducted)', value: deductibleDeliveryCosts, icon: Truck },
                 { title: 'COD Charges (1%)', value: codCharges, icon: DollarSign },
                 { title: 'Distributed Ad Costs', value: distributedAdCosts, icon: Megaphone }
            ].filter(item => item.value > 0),
            b2bSupplierSummary,
            pendingAmount,
            pendingOrdersCount
        };
    }, [orders, expenses, inventory, suppliers]);
    
    const upcomingTasks = useMemo(() => {
        return tasks
            .filter(t => t.status === 'Pending')
            .sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map(task => ({
                title: task.name,
                value: new Date(task.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric'}),
                icon: ListTodo,
                isTask: true,
                task
            }));
    }, [tasks]);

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
             <CardContent className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-5 px-2">
                <div className="lg:col-span-1">
                    <CarouselCard
                        items={[
                            { title: "Total Sales", value: summary.totalSales, icon: TrendingUp, count: summary.successfulOrdersCount },
                            { title: "Pending", value: summary.pendingAmount, icon: Hourglass, count: summary.pendingOrdersCount },
                            { title: "Online Delivered", value: summary.onlineDeliveredSales, icon: PackageCheck, count: summary.onlineDeliveredOrdersCount },
                            { title: "Walk-in Sales", value: summary.walkInSales, icon: UserCheck, count: summary.walkInOrdersCount }
                        ]}
                    />
                </div>
                <div className="lg:col-span-1">
                    <CarouselCard
                        items={[
                            { title: "Gross Profit", value: summary.grossProfit, icon: Landmark, isProfit: true, percentage: summary.grossProfitMargin },
                            { title: "Net Profit/Loss", value: summary.netProfit, icon: DollarSign, isProfit: true, percentage: summary.netProfitMargin }
                        ]}
                    />
                </div>
                <div className="md:col-span-1 lg:col-span-1">
                     <CarouselCard items={summary.cosBreakdown} />
                </div>
                 <div className="md:col-span-1 lg:col-span-1">
                    <CarouselCard items={upcomingTasks} />
                </div>
                 <Card className="rounded-2xl border-border/30 bg-card/10 text-card-foreground p-0 transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm h-full flex flex-col justify-between">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Users className="h-4 w-4 text-primary" /> B2B / Credit Sales</CardTitle>
                        <CardDescription>Sales from B2B suppliers.</CardDescription>
                    </CardHeader>
                    <CardContent className="h-full overflow-y-auto">
                        {summary.b2bSupplierSummary.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Supplier</TableHead>
                                        <TableHead className="text-right">Orders</TableHead>
                                        <TableHead className="text-right">Amount</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {summary.b2bSupplierSummary.map(s => (
                                        <TableRow key={s.name}>
                                            <TableCell className="font-medium">{s.name}</TableCell>
                                            <TableCell className="text-right">{s.orderCount}</TableCell>
                                            <TableCell className="text-right">৳{s.totalSell.toLocaleString()}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        ) : (
                            <p className="text-sm text-muted-foreground text-center py-4">No sales from B2B suppliers this month.</p>
                        )}
                    </CardContent>
                </Card>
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
                             <div className="p-6">
                                <StatCard {...item} />
                            </div>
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
};

const StatCard = ({ title, value, icon: Icon, isProfit = false, percentage, count, isCount = false, isTask = false }: StatCardProps) => {
    const isNegative = typeof value === 'number' && value < 0;
    const currencyPrefix = '৳';

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                     <div className="h-full">
                        <div className="flex items-center justify-between pb-2">
                            <h3 className="text-sm font-medium tracking-tight text-muted-foreground">{title}</h3>
                            <div className="flex items-center gap-2">
                                {percentage !== undefined && (
                                    <span className={cn("text-xs font-bold", isNegative ? "text-red-500" : "text-green-500")}>
                                        {percentage.toFixed(1)}%
                                    </span>
                                )}
                                <Icon className={cn("h-4 w-4 text-muted-foreground", isProfit && !isNegative ? "text-green-500" : (isNegative ? "text-red-500" : "text-primary"))} />
                            </div>
                        </div>
                        
                        <div className={cn("text-2xl font-bold", isNegative ? 'text-red-500' : 'text-foreground')}>
                        {!isCount && !isTask && currencyPrefix}
                        {typeof value === 'number' ? value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) : value}
                        </div>
                        
                        {count !== undefined && <p className="text-xs text-muted-foreground mt-1">{count} orders</p>}
                    </div>
                </TooltipTrigger>
                 {(!isCount && !isTask) && <TooltipContent>
                    <p>৳ {Number(value).toLocaleString('en-IN')}</p>
                </TooltipContent>}
            </Tooltip>
        </TooltipProvider>
    );
};
