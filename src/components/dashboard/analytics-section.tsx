

'use client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ShoppingBag, TrendingUp, TrendingDown, DollarSign, Landmark, AlertTriangle, Star, Sparkles, Truck, CalendarDays } from 'lucide-react';
import type { Order } from '@/types';
import { useMemo } from 'react';
import { Bar, BarChart as RechartsBarChart, Pie, PieChart as RechartsPieChart, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, Legend, CartesianGrid } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from '@/components/ui/chart';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

export default function AnalyticsSection({ orders, totalExpenses, cashBalance, todaysSales }: { orders: Order[], totalExpenses: number, cashBalance: number, todaysSales: number }) {
  const isMobile = useIsMobile();
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, order) => sum + order.sellPrice, 0);
    const profitFromOrders = orders.reduce((sum, order) => sum + order.profit, 0);
    const totalProfit = profitFromOrders - totalExpenses;
    const profitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
    return { totalOrders, totalRevenue, totalProfit, profitMargin };
  }, [orders, totalExpenses]);

  const supplierChartData = useMemo(() => {
    const supplierProfit: { [key: string]: number } = {};
    const supplierUnits: { [key: string]: number } = {};

    orders.forEach(order => {
        if(order.supplierName){
            supplierProfit[order.supplierName] = (supplierProfit[order.supplierName] || 0) + order.profit;
            supplierUnits[order.supplierName] = (supplierUnits[order.supplierName] || 0) + order.items.reduce((sum, item) => sum + item.quantity, 0);
        }
    });
    
    return {
        profitBySupplier: Object.entries(supplierProfit)
            .map(([name, value]) => ({ name, value }))
            .sort((a,b) => b.value - a.value)
            .slice(0,10),
        unitsBySupplier: Object.entries(supplierUnits)
            .map(([name, value]) => ({ name, value }))
            .sort((a,b) => b.value - a.value)
            .slice(0, 10),
    };
  }, [orders]);
  
  const PIE_COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];
  const chartHeight = isMobile ? '250px' : '300px';

  const profitCardClass = cn(
    "shadow-lg hover:shadow-xl transition-all duration-300",
    {
      'bg-red-50 border-red-200 hover:bg-red-100': stats.profitMargin < 5,
      'bg-yellow-50 border-yellow-200 hover:bg-yellow-100': stats.profitMargin >= 5 && stats.profitMargin < 20,
      'bg-green-50 border-green-200 hover:bg-green-100': stats.profitMargin >= 20,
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
            <p className="text-xs text-muted-foreground">Total revenue from delivered orders today</p>
          </CardContent>
        </Card>
        <Card className={profitCardClass}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Net Profit (All Time)</CardTitle>
            {profitCardIcon}
          </CardHeader>
          <CardContent>
            <div className={cn("text-2xl font-bold", {
                'text-red-600': stats.profitMargin < 5,
                'text-yellow-600': stats.profitMargin >= 5 && stats.profitMargin < 20,
                'text-green-600': stats.profitMargin >= 20,
            })}>BDT {stats.totalProfit.toLocaleString()}</div>
             <p className={cn("text-xs", {
                'text-red-500': stats.profitMargin < 5,
                'text-yellow-500': stats.profitMargin >= 5 && stats.profitMargin < 20,
                'text-green-500': stats.profitMargin >= 20,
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
      <>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-2">
             <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Truck className="h-5 w-5 text-primary" />
                        Profit by Supplier
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <ChartContainer config={{ profit: { label: "Profit", color: "hsl(var(--accent))" } }} className="w-full" style={{ height: chartHeight }}>
                         <RechartsBarChart data={supplierChartData.profitBySupplier} layout="vertical" margin={{ left: 20, right: 20 }}>
                            <CartesianGrid horizontal={false} />
                            <XAxis type="number" dataKey="value" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={(value) => `BDT ${Number(value)/1000}k`} />
                            <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={80} tick={{ fill: 'hsl(var(--foreground))', fontSize: 14 }} />
                            <Tooltip
                                cursor={{ fill: 'hsl(var(--muted))' }}
                                contentStyle={{
                                    backgroundColor: 'hsl(var(--background))',
                                    border: '1px solid hsl(var(--border))',
                                    borderRadius: 'var(--radius)',
                                }}
                                content={<ChartTooltipContent hideLabel formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />} 
                            />
                            <Bar dataKey="value" fill="hsl(var(--accent))" radius={[0, 4, 4, 0]} barSize={24}>
                                 {supplierChartData.profitBySupplier.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                                ))}
                            </Bar>
                        </RechartsBarChart>
                    </ChartContainer>
                </CardContent>
            </Card>
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <ShoppingBag className="h-5 w-5 text-primary"/>
                        Top Suppliers by Units Sold
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <ChartContainer config={supplierChartData.unitsBySupplier.reduce((acc, item, index) => ({...acc, [item.name]: {label: item.name, color: PIE_COLORS[index % PIE_COLORS.length]}}), {})} className="w-full" style={{ height: chartHeight }}>
                        <RechartsPieChart>
                            <Tooltip
                                contentStyle={{
                                    backgroundColor: 'hsl(var(--background))',
                                    border: '1px solid hsl(var(--border))',
                                    borderRadius: 'var(--radius)',
                                }}
                                content={<ChartTooltipContent hideLabel nameKey="name" formatter={(value, name) => `${name}: ${value} units`} />} 
                            />
                            <Pie data={supplierChartData.unitsBySupplier} dataKey="value" nameKey="name" innerRadius={50} strokeWidth={5} paddingAngle={5}>
                                {supplierChartData.unitsBySupplier.map((entry, index) => (
                                    <Cell key={`cell-${entry.name}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                                ))}
                            </Pie>
                            <ChartLegend content={<ChartLegendContent nameKey="name" />} />
                        </RechartsPieChart>
                    </ChartContainer>
                </CardContent>
            </Card>
        </div>
        
      </>
    )}
    </>
  );
}

  