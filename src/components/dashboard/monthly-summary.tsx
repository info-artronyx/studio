
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TrendingUp, TrendingDown, DollarSign, Package, AlertTriangle, Sparkles, UserCheck, PackageCheck, ShoppingCart, Truck, Megaphone, Box, ListTodo, Landmark } from 'lucide-react';
import type { Order, Expense, InventoryItem, Supplier, Task } from '@/types';
import { format, startOfMonth, endOfMonth, eachMonthOfInterval, subMonths } from 'date-fns';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';
import { cn } from '@/lib/utils';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '../ui/carousel';
import Autoplay from "embla-carousel-autoplay"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';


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
        const deliveredOrders = orders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
        
        const totalSales = deliveredOrders.reduce((sum, order) => sum + order.sellPrice, 0);
        
        const cos_productPurchase = deliveredOrders.reduce((sum, order) => sum + order.purchasePrice, 0);
        const cos_transport = deliveredOrders.reduce((sum, order) => sum + (order.deductDeliveryCost ? (order.deliveryCost || 0) : 0), 0);
        const cos_marketing = expenses.filter(e => e.category === 'Marketing' || e.category === 'Packaging').reduce((sum, expense) => sum + expense.amount, 0);
        const cos_advertising = expenses.filter(e => e.category === 'Advertising Campaign').reduce((sum, expense) => sum + expense.amount, 0);
        const totalCOS = cos_productPurchase + cos_transport + cos_marketing + cos_advertising;

        const grossProfit = totalSales - totalCOS;
        const grossProfitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;

        const generalExpenses = expenses.filter(e => !['Marketing', 'Packaging', 'Advertising Campaign', 'Supplier Payment'].includes(e.category || '')).reduce((sum, expense) => sum + expense.amount, 0);

        const netProfit = grossProfit - generalExpenses;
        const netProfitMargin = totalSales > 0 ? (netProfit / totalSales) * 100 : 0;
        
        const successfulOrdersCount = deliveredOrders.length;
        
        const supplierSummary = suppliers.map(supplier => {
            const supplierOrders = deliveredOrders.filter(o => o.supplierName === supplier.name);
            return {
                name: supplier.name,
                orderCount: supplierOrders.length,
                totalPurchase: supplierOrders.reduce((sum, order) => sum + order.purchasePrice, 0),
            };
        }).filter(s => s.orderCount > 0);


        return {
            totalSales,
            totalExpenses: generalExpenses,
            netProfit,
            netProfitMargin,
            grossProfit,
            grossProfitMargin,
            walkInSales: deliveredOrders.filter(o => o.deliveryStatus === 'Walk-in Customer').reduce((sum, order) => sum + order.sellPrice, 0),
            walkInOrdersCount: deliveredOrders.filter(o => o.deliveryStatus === 'Walk-in Customer').length,
            onlineDeliveredSales: deliveredOrders.filter(o => o.deliveryStatus === 'Delivered').reduce((sum, order) => sum + order.sellPrice, 0),
            onlineDeliveredOrdersCount: deliveredOrders.filter(o => o.deliveryStatus === 'Delivered').length,
            successfulOrdersCount,
            totalCOS,
            cosBreakdown: [
                { name: 'Product Cost', value: cos_productPurchase, icon: ShoppingCart },
                { name: 'Transport Cost', value: cos_transport, icon: Truck },
                { name: 'Marketing/Packaging', value: cos_marketing, icon: Box },
                { name: 'Advertisement', value: cos_advertising, icon: Megaphone }
            ],
            supplierSummary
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
             <CardContent className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 px-2">
                <CarouselCard
                    items={[
                        { title: "Total Sales", value: summary.totalSales, icon: TrendingUp, count: summary.successfulOrdersCount },
                        { title: "Online Delivered", value: summary.onlineDeliveredSales, icon: PackageCheck, count: summary.onlineDeliveredOrdersCount },
                        { title: "Walk-in Sales", value: summary.walkInSales, icon: UserCheck, count: summary.walkInOrdersCount }
                    ]}
                />
                <CarouselCard
                    items={[
                        { title: "Gross Profit", value: summary.grossProfit, icon: Landmark, isProfit: true, percentage: summary.grossProfitMargin },
                        { title: "Profit/Loss", value: summary.netProfit, icon: DollarSign, isProfit: true, percentage: summary.netProfitMargin }
                    ]}
                />
                 <CarouselCard
                    items={[
                        { title: "Cost of Sales", value: summary.totalCOS, icon: TrendingDown },
                        { title: "General Expenses", value: summary.totalExpenses, icon: TrendingDown },
                         ...summary.cosBreakdown.map(item => ({ title: item.name, value: item.value, icon: item.icon }))
                    ]}
                />
            </CardContent>
        </Card>
    );
}

const CarouselCard = ({ items }: { items: StatCardProps[] }) => (
    <Card className="rounded-2xl border-border/30 bg-card/10 text-card-foreground p-0 transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1 backdrop-blur-sm h-full flex flex-col justify-between">
        <Carousel
            opts={{ align: "start", loop: true }}
            plugins={[ Autoplay({ delay: 4000, stopOnInteraction: false }) ]}
            className="w-full"
        >
            <CarouselContent>
                {items.map((item, index) => (
                    <CarouselItem key={index}>
                         <div className="p-4">
                            <StatCard {...item} />
                        </div>
                    </CarouselItem>
                ))}
            </CarouselContent>
        </Carousel>
    </Card>
);


type StatCardProps = {
    title: string;
    value: number;
    icon: React.ElementType;
    isProfit?: boolean;
    percentage?: number;
    count?: number;
    isCount?: boolean;
};

const StatCard = ({ title, value, icon: Icon, isProfit = false, percentage, count, isCount = false }: StatCardProps) => {
    const isNegative = isProfit && value < 0;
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
                                <Icon className={cn("h-4 w-4 text-muted-foreground", isNegative ? "text-red-500" : "text-primary")} />
                            </div>
                        </div>
                        
                        <div className={cn("text-2xl font-bold", isNegative ? 'text-red-500' : 'text-foreground')}>
                        {!isCount && currencyPrefix}{value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </div>
                        
                        {count !== undefined && <p className="text-xs text-muted-foreground mt-1">{count} orders</p>}
                    </div>
                </TooltipTrigger>
                 {!isCount && <TooltipContent>
                    <p>৳ {value.toLocaleString('en-IN')}</p>
                </TooltipContent>}
            </Tooltip>
        </TooltipProvider>
    );
};
