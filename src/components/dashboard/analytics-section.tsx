
'use client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ShoppingBag, TrendingUp, TrendingDown, DollarSign, Landmark, AlertTriangle, Star, Sparkles } from 'lucide-react';
import type { Order } from '@/types';
import { useMemo } from 'react';
import { Bar, BarChart as RechartsBarChart, Pie, PieChart as RechartsPieChart, Line, LineChart as RechartsLineChart, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, Legend, CartesianGrid, Area, AreaChart } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from '@/components/ui/chart';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

export default function AnalyticsSection({ orders, totalExpenses, cashBalance }: { orders: Order[], totalExpenses: number, cashBalance: number }) {
  const isMobile = useIsMobile();
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, order) => sum + order.sellPrice, 0);
    const profitFromOrders = orders.reduce((sum, order) => sum + order.profit, 0);
    const totalProfit = profitFromOrders - totalExpenses;
    const profitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
    return { totalOrders, totalRevenue, totalProfit, profitMargin };
  }, [orders, totalExpenses]);

  const chartData = useMemo(() => {
    const monthlyProfit: { [key: string]: number } = {};
    const productProfit: { [key: string]: { profit: number, units: number } } = {};
    const sourceOrders: { [key: string]: number } = {};
    
    orders.forEach(order => {
      const month = new Date(order.date).toLocaleString('default', { month: 'short' });
      monthlyProfit[month] = (monthlyProfit[month] || 0) + order.profit;
      order.items.forEach(item => {
        if (!productProfit[item.name]) {
            productProfit[item.name] = { profit: 0, units: 0 };
        }
        productProfit[item.name].profit += (item.price * item.quantity);
        productProfit[item.name].units += item.quantity;
      })
      sourceOrders[order.orderSource] = (sourceOrders[order.orderSource] || 0) + 1;
    });

    const top10Products = Object.entries(productProfit)
        .map(([name, data]) => ({ name, value: data.profit, units: data.units }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10);

    return {
      monthlyProfit: Object.entries(monthlyProfit).map(([name, profit]) => ({ name, profit })).slice(-6),
      productProfit: top10Products,
      sourceOrders: Object.entries(sourceOrders).map(([name, orders]) => ({ name, orders })),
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
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">BDT {stats.totalRevenue.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">+20.1% from last month</p>
          </CardContent>
        </Card>
        <Card className={profitCardClass}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Net Profit</CardTitle>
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
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <ShoppingBag className="h-5 w-5 text-primary-foreground/80" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalOrders}</div>
            <p className="text-xs text-primary-foreground/80">+180.1% from last month</p>
          </CardContent>
        </Card>
      </div>

      {!isMobile && (
      <>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card className="lg:col-span-2 shadow-lg">
            <CardHeader>
                <CardTitle>Monthly Profit Trend</CardTitle>
            </CardHeader>
            <CardContent>
                <ChartContainer config={{ profit: { label: "Profit", color: "hsl(var(--accent))" } }} className="w-full" style={{ height: chartHeight }}>
                <AreaChart data={chartData.monthlyProfit} accessibilityLayer margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <defs>
                        <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--accent))" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="hsl(var(--accent))" stopOpacity={0}/>
                        </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `BDT ${value/1000}k`} />
                    <Tooltip
                        contentStyle={{
                            backgroundColor: 'hsl(var(--background))',
                            border: '1px solid hsl(var(--border))',
                            borderRadius: 'var(--radius)',
                        }}
                        cursor={{
                            stroke: 'hsl(var(--accent))',
                            strokeWidth: 2,
                            strokeDasharray: '5 5',
                        }}
                        content={<ChartTooltipContent indicator="dot" formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />}
                    />
                    <Area type="monotone" dataKey="profit" stroke="hsl(var(--accent))" strokeWidth={3} fillOpacity={1} fill="url(#colorProfit)" />
                </AreaChart>
                </ChartContainer>
            </CardContent>
            </Card>
            <Card className="shadow-lg">
                <CardHeader>
                <CardTitle>Sales Channel</CardTitle>
                </CardHeader>
                <CardContent>
                <ChartContainer config={{ orders: { label: "Orders", color: 'hsl(var(--chart-2))' } }} className="w-full" style={{ height: chartHeight }}>
                    <RechartsBarChart data={chartData.sourceOrders} layout="vertical" margin={{ right: 20 }}>
                    <CartesianGrid horizontal={false} />
                    <XAxis type="number" dataKey="orders" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={80} tick={{ fill: 'hsl(var(--foreground))', fontSize: 14 }} />
                    <Tooltip
                        cursor={{ fill: 'hsl(var(--muted))' }}
                        contentStyle={{
                            backgroundColor: 'hsl(var(--background))',
                            border: '1px solid hsl(var(--border))',
                            borderRadius: 'var(--radius)',
                        }}
                        content={<ChartTooltipContent hideLabel />} 
                    />
                    <Bar dataKey="orders" fill="hsl(var(--accent))" radius={[0, 4, 4, 0]} barSize={24}>
                        {chartData.sourceOrders.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                    </Bar>
                    </RechartsBarChart>
                </ChartContainer>
                </CardContent>
            </Card>
        </div>
        <div className="grid gap-4 md:grid-cols-1 lg:grid-cols-2 mt-4">
            <Card className="shadow-lg">
                <CardHeader>
                <CardTitle>Best Selling Products</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                <ChartContainer config={chartData.productProfit.reduce((acc, item, index) => ({...acc, [item.name]: {label: item.name, color: PIE_COLORS[index % PIE_COLORS.length]}}), {})} className="w-full" style={{ height: chartHeight }}>
                        <RechartsPieChart>
                            <Tooltip
                                contentStyle={{
                                    backgroundColor: 'hsl(var(--background))',
                                    border: '1px solid hsl(var(--border))',
                                    borderRadius: 'var(--radius)',
                                }}
                                content={<ChartTooltipContent hideLabel nameKey="name" formatter={(value, name, props) => (
                                    <div className="flex flex-col">
                                        <span>{name}: BDT {Number(value).toLocaleString()}</span>
                                        <span className="text-muted-foreground text-xs">Units Sold: {props.payload.units}</span>
                                    </div>
                                )} />} 
                            />
                            <Pie data={chartData.productProfit} dataKey="value" nameKey="name" innerRadius={50} strokeWidth={5} paddingAngle={5}>
                                {chartData.productProfit.map((entry, index) => (
                                    <Cell key={`cell-${entry.name}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                                ))}
                            </Pie>
                            <ChartLegend content={<ChartLegendContent nameKey="name" />} />
                        </RechartsPieChart>
                    </ChartContainer>
                </CardContent>
            </Card>
            <Card className="shadow-lg">
                <CardHeader>
                <CardTitle>Profit by Product</CardTitle>
                </CardHeader>
                <CardContent>
                <ChartContainer config={{ value: { label: "Profit", color: 'hsl(var(--accent))' } }} className="w-full" style={{ height: chartHeight }}>
                    <RechartsBarChart data={chartData.productProfit} layout="vertical" margin={{ left: 10, right: 10 }}>
                    <CartesianGrid horizontal={false} />
                    <XAxis type="number" dataKey="value" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={(value) => `BDT ${value/1000}k`}/>
                    <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={100} tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} />
                    <Tooltip
                        cursor={{ fill: 'hsl(var(--muted))' }}
                        contentStyle={{
                            backgroundColor: 'hsl(var(--background))',
                            border: '1px solid hsl(var(--border))',
                            borderRadius: 'var(--radius)',
                        }}
                        content={<ChartTooltipContent hideLabel formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />} 
                    />
                    <Bar dataKey="value" fill="hsl(var(--accent))" radius={[0, 4, 4, 0]} barSize={16}>
                        {chartData.productProfit.map((entry, index) => (
                            <Cell key={`cell-${entry.name}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                    </Bar>
                    </RechartsBarChart>
                </ChartContainer>
                </CardContent>
            </Card>
        </div>
      </>
    )}
    </>
  );
}
