
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TrendingUp, TrendingDown, DollarSign, Package, AlertTriangle, Sparkles, UserCheck, PackageCheck, ShoppingCart, Truck, Megaphone, Box, ListTodo } from 'lucide-react';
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

        const generalExpenses = expenses.filter(e => !['Marketing', 'Packaging', 'Advertising Campaign', 'Supplier Payment'].includes(e.category || '')).reduce((sum, expense) => sum + expense.amount, 0);

        const netProfit = totalSales - totalCOS - generalExpenses;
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
    
    const latestTask = useMemo(() => {
        if (!tasks || tasks.length === 0) return null;
        return tasks
            .filter(t => t.status === 'Pending')
            .sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0];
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
             <CardContent className="grid gap-4 grid-cols-2 md:grid-cols-5 lg:grid-cols-8 px-2">
                <StatCard title="Total Sales" value={summary.totalSales} icon={TrendingUp} color="blue" count={summary.successfulOrdersCount} />
                <StatCard title="Net Profit" value={summary.netProfit} icon={DollarSign} isProfit color="green" percentage={summary.netProfitMargin} />
                 <Card className="col-span-2 md:col-span-1 lg:col-span-2 rounded-2xl border-yellow-500/30 hover:shadow-yellow-500/20 text-card-foreground p-4 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 backdrop-blur-sm">
                    <div className="flex items-center justify-between pb-2">
                        <h3 className="text-sm font-medium tracking-tight text-muted-foreground">Cost of Sales</h3>
                        <TrendingDown className="h-4 w-4 text-yellow-500" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">
                        ৳{summary.totalCOS.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                    </div>
                     <Carousel
                        opts={{
                            align: "start",
                            loop: true,
                        }}
                         plugins={[
                            Autoplay({
                              delay: 3000,
                              stopOnInteraction: false,
                            }),
                          ]}
                        className="w-full mt-2"
                        >
                        <CarouselContent className="-ml-2">
                            {summary.cosBreakdown.map((item, index) => (
                            <CarouselItem key={index} className="pl-2 basis-full">
                                 <div className="flex items-center justify-between text-xs text-muted-foreground">
                                    <div className="flex items-center gap-1.5">
                                      <item.icon className="h-3 w-3" />
                                      <span>{item.name}</span>
                                    </div>
                                    <span className="font-semibold">৳{item.value.toLocaleString()}</span>
                                </div>
                            </CarouselItem>
                            ))}
                        </CarouselContent>
                    </Carousel>
                </Card>
                <StatCard title="Total Expenses" value={summary.totalExpenses} icon={TrendingDown} color="orange" />
                <StatCard title="Online Delivered" value={summary.onlineDeliveredSales} icon={PackageCheck} color="blue" count={summary.onlineDeliveredOrdersCount} />
                <StatCard title="Walk-in Sales" value={summary.walkInSales} icon={UserCheck} color="green" count={summary.walkInOrdersCount} />

                {latestTask && (
                     <div className="md:hidden col-span-1">
                         <button onClick={() => setSelectedTask(latestTask)} className="w-full h-full text-left">
                           <StatCard title="Latest Task" value={0} icon={ListTodo} color="indigo" isCount>
                             <div className="text-sm font-bold text-foreground truncate">{latestTask.name}</div>
                             <p className="text-xs text-muted-foreground">{format(new Date(latestTask.date), 'PP')}</p>
                           </StatCard>
                        </button>
                    </div>
                )}
                 
                 <Card className="col-span-2 hidden md:block md:col-span-2 lg:col-span-2 rounded-2xl border-purple-500/30 hover:shadow-purple-500/20 text-card-foreground p-4 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 backdrop-blur-sm">
                    <div className="flex items-center justify-between pb-2">
                        <h3 className="text-sm font-medium tracking-tight text-muted-foreground">Supplier Summary</h3>
                        <Truck className="h-4 w-4 text-purple-400" />
                    </div>
                     <Carousel
                        opts={{
                            align: "start",
                            loop: summary.supplierSummary.length > 1,
                        }}
                         plugins={[
                            Autoplay({
                              delay: 5000,
                              stopOnInteraction: false,
                            }),
                          ]}
                        className="w-full"
                        >
                        <CarouselContent>
                            {summary.supplierSummary.map((item, index) => (
                            <CarouselItem key={index}>
                                 <div className="text-lg font-bold text-foreground -mb-1">{item.name}</div>
                                 <div className="flex items-center justify-between text-xs text-muted-foreground mt-2">
                                    <span>Total Orders: {item.orderCount}</span>
                                    <span className="font-semibold">Purchase: ৳{item.totalPurchase.toLocaleString()}</span>
                                </div>
                            </CarouselItem>
                            ))}
                        </CarouselContent>
                        {summary.supplierSummary.length > 1 && (
                            <>
                                <CarouselPrevious className="absolute left-[-8px] top-1/2 -translate-y-1/2 h-6 w-6" />
                                <CarouselNext className="absolute right-[-8px] top-1/2 -translate-y-1/2 h-6 w-6" />
                            </>
                        )}
                    </Carousel>
                </Card>

                {selectedTask && (
                    <Dialog open={!!selectedTask} onOpenChange={(open) => !open && setSelectedTask(null)}>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>{selectedTask.name}</DialogTitle>
                                <DialogDescription>
                                    Due on {format(new Date(selectedTask.date), 'PPP')} {selectedTask.time ? `at ${selectedTask.time}` : ''}
                                </DialogDescription>
                            </DialogHeader>
                            {selectedTask.notes && <p className="py-4 text-sm">{selectedTask.notes}</p>}
                        </DialogContent>
                    </Dialog>
                )}
            </CardContent>
        </Card>
    );
}

const StatCard = ({ title, value, icon: Icon, isProfit = false, color = 'gray', percentage, count, isCount = false, children }: { title: string, value: number, icon: React.ElementType, isProfit?: boolean, color?: string, percentage?: number, count?: number, isCount?: boolean, children?: React.ReactNode }) => {
    const isNegative = isProfit && value < 0;

    const colorClasses = {
        blue: "border-blue-500/30 hover:shadow-blue-500/20",
        orange: "border-orange-500/30 hover:shadow-orange-500/20",
        green: "border-green-500/30 hover:shadow-green-500/20",
        purple: "border-purple-500/30 hover:shadow-purple-500/20",
        indigo: "border-indigo-500/30 hover:shadow-indigo-500/20",
        teal: "border-teal-500/30 hover:shadow-teal-500/20",
        gray: 'border-border'
    };
    
    const iconColorClasses = {
        blue: "text-blue-500",
        orange: "text-orange-500",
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
                     <div className={cn("rounded-2xl border bg-card/10 text-card-foreground p-4 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 backdrop-blur-sm h-full flex flex-col justify-between", colorClasses[color as keyof typeof colorClasses])}>
                        <div>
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
                            {children ? (
                                <div className="mt-1">{children}</div>
                            ) : (
                                <div className={cn("text-2xl font-bold", isNegative ? 'text-red-500' : 'text-foreground')}>
                                {!isCount && currencyPrefix}{value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                                </div>
                            )}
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
