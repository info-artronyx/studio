

'use client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShoppingBag, TrendingUp, TrendingDown, DollarSign, Landmark, AlertTriangle, Star, Sparkles, Truck, CalendarDays } from 'lucide-react';
import type { Order, SupplierPayment } from '@/types';
import { useMemo } from 'react';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

export default function AnalyticsSection({ orders, totalExpenses, cashBalance, todaysSales, supplierPayments }: { orders: Order[], totalExpenses: number, cashBalance: number, todaysSales: number, supplierPayments: SupplierPayment[] }) {
  const isMobile = useIsMobile();
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, order) => sum + order.sellPrice, 0);
    const profitFromOrders = orders.reduce((sum, order) => sum + order.profit, 0);
    const totalProfit = profitFromOrders;
    const profitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
    return { totalOrders, totalRevenue, totalProfit, profitMargin };
  }, [orders, totalExpenses]);

  const productPerformance = useMemo(() => {
    const productData: { [key: string]: { quantity: number; profit: number } } = {};

    orders.forEach(order => {
        order.items.forEach(item => {
            if (!productData[item.name]) {
                productData[item.name] = { quantity: 0, profit: 0 };
            }
            productData[item.name].quantity += item.quantity;
            // Assuming item-level profit can be derived. If not, we'll approximate.
            // For simplicity, we'll distribute order profit over items by their price ratio.
            const itemRevenue = item.price * item.quantity - (item.discount || 0);
            const orderTotalRevenue = order.sellPrice > 0 ? order.sellPrice : 1;
            const itemProfitShare = (itemRevenue / orderTotalRevenue) * order.profit;
            productData[item.name].profit += itemProfitShare;
        });
    });
    
    const performanceArray = Object.entries(productData).map(([name, data]) => ({ name, ...data }));

    return {
        topSellers: [...performanceArray].sort((a,b) => b.quantity - a.quantity).slice(0,10),
        topProfitMakers: [...performanceArray].sort((a,b) => b.profit - a.profit).slice(0,10),
    };
  }, [orders]);
  
  const profitCardClass = cn(
    "shadow-lg hover:shadow-xl transition-all duration-300",
    {
      'bg-red-50 border-red-200 hover:bg-red-100 dark:bg-red-900/20 dark:border-red-800 dark:hover:bg-red-900/30': stats.profitMargin < 5,
      'bg-yellow-50 border-yellow-200 hover:bg-yellow-100 dark:bg-yellow-900/20 dark:border-yellow-800 dark:hover:bg-yellow-900/30': stats.profitMargin >= 5 && stats.profitMargin < 20,
      'bg-green-50 border-green-200 hover:bg-green-100 dark:bg-green-900/20 dark:border-green-800 dark:hover:bg-green-900/30': stats.profitMargin >= 20,
    }
   );

   const profitCardIcon = useMemo(() => {
    if (stats.profitMargin < 5) return <AlertTriangle className="h-5 w-5 text-red-500" />;
    if (stats.profitMargin >= 20) return <Sparkles className="h-5 w-5 text-green-500" />;
    return <TrendingUp className="h-5 w-5 text-yellow-500" />;
  }, [stats.profitMargin]);

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Today's Sales</CardTitle>
            <CalendarDays className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">BDT {todaysSales.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">Total revenue from all orders today</p>
          </CardContent>
        </Card>
        <Card className={profitCardClass}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Net Profit (Delivered)</CardTitle>
            {profitCardIcon}
          </CardHeader>
          <CardContent>
            <div className={cn("text-2xl font-bold", {
                'text-red-600 dark:text-red-300': stats.profitMargin < 5,
                'text-yellow-600 dark:text-yellow-300': stats.profitMargin >= 5 && stats.profitMargin < 20,
                'text-green-600 dark:text-green-300': stats.profitMargin >= 20,
            })}>BDT {stats.totalProfit.toLocaleString()}</div>
             <p className={cn("text-xs", {
                'text-red-500 dark:text-red-400': stats.profitMargin < 5,
                'text-yellow-500 dark:text-yellow-400': stats.profitMargin >= 5 && stats.profitMargin < 20,
                'text-green-500 dark:text-green-400': stats.profitMargin >= 20,
            })}>
                {stats.profitMargin.toFixed(2)}% profit margin
             </p>
          </CardContent>
        </Card>
        <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Expenses</CardTitle>
            <TrendingDown className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">BDT {totalExpenses.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">All operational costs</p>
          </CardContent>
        </Card>
         <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cash Balance</CardTitle>
            <Landmark className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">BDT {cashBalance.toLocaleString()}</div>
             <p className="text-xs text-muted-foreground">Available cash on hand</p>
          </CardContent>
        </Card>
        <Card className="bg-primary text-primary-foreground shadow-lg hover:shadow-2xl transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Delivered Orders</CardTitle>
            <ShoppingBag className="h-5 w-5 text-primary-foreground/80" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalOrders}</div>
            <p className="text-xs text-primary-foreground/80">All time delivered orders</p>
          </CardContent>
        </Card>
      </div>

      {!isMobile && (
        <div className="grid gap-6 md:grid-cols-2 mt-6">
            <Card>
                <CardHeader>
                    <CardTitle>Top 10 Best Selling Products</CardTitle>
                    <CardDescription>Products with the highest number of units sold.</CardDescription>
                </CardHeader>
                <CardContent>
                    <ChartContainer config={{}} className="w-full h-[350px]">
                        <RechartsBarChart data={productPerformance.topSellers} layout="vertical" margin={{ left: 20, right: 20 }}>
                            <CartesianGrid horizontal={false} />
                            <XAxis type="number" dataKey="quantity" tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} axisLine={false} tickLine={false} />
                            <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={120} tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} />
                            <Tooltip
                                cursor={{ fill: 'hsl(var(--muted))' }}
                                contentStyle={{
                                    backgroundColor: 'hsl(var(--background))',
                                    border: '1px solid hsl(var(--border))',
                                    borderRadius: 'var(--radius)',
                                }}
                                content={<ChartTooltipContent hideLabel />} 
                            />
                            <Bar dataKey="quantity" name="Units Sold" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} barSize={20} />
                        </RechartsBarChart>
                    </ChartContainer>
                </CardContent>
            </Card>
             <Card>
                <CardHeader>
                    <CardTitle>Top 10 Most Profitable Products</CardTitle>
                    <CardDescription>Products generating the most profit.</CardDescription>
                </CardHeader>
                <CardContent>
                     <ChartContainer config={{}} className="w-full h-[350px]">
                        <RechartsBarChart data={productPerformance.topProfitMakers} layout="vertical" margin={{ left: 20, right: 20 }}>
                            <CartesianGrid horizontal={false} />
                            <XAxis type="number" dataKey="profit" tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={(value) => `BDT ${Number(value)/1000}k`} />
                            <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={120} tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} />
                            <Tooltip
                                cursor={{ fill: 'hsl(var(--muted))' }}
                                contentStyle={{
                                    backgroundColor: 'hsl(var(--background))',
                                    border: '1px solid hsl(var(--border))',
                                    borderRadius: 'var(--radius)',
                                }}
                                content={<ChartTooltipContent hideLabel formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />} 
                            />
                            <Bar dataKey="profit" name="Profit" fill="hsl(var(--chart-2))" radius={[0, 4, 4, 0]} barSize={20} />
                        </RechartsBarChart>
                    </ChartContainer>
                </CardContent>
            </Card>
        </div>
      )}
    </>
  );
}
