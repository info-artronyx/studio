'use client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, LineChartIcon, PieChart, ShoppingBag, TrendingUp, TrendingDown } from 'lucide-react';
import type { Order } from '@/types';
import { useMemo } from 'react';
import { Bar, BarChart as RechartsBarChart, Pie, PieChart as RechartsPieChart, Line, LineChart as RechartsLineChart, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, Legend } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from '@/components/ui/chart';

export default function AnalyticsSection({ orders }: { orders: Order[] }) {
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, order) => sum + order.sellPrice, 0);
    const totalSpend = orders.reduce((sum, order) => sum + order.purchasePrice + order.deliveryCost + order.adsCost, 0);
    const totalProfit = orders.reduce((sum, order) => sum + order.profit, 0);
    return { totalOrders, totalRevenue, totalSpend, totalProfit };
  }, [orders]);

  const chartData = useMemo(() => {
    const monthlyProfit: { [key: string]: number } = {};
    const productProfit: { [key: string]: number } = {};
    const sourceOrders: { [key: string]: number } = {};
    
    orders.forEach(order => {
      const month = new Date(order.date).toLocaleString('default', { month: 'short' });
      monthlyProfit[month] = (monthlyProfit[month] || 0) + order.profit;
      order.items.forEach(item => {
        productProfit[item.name] = (productProfit[item.name] || 0) + (item.price * item.quantity);
      })
      sourceOrders[order.orderSource] = (sourceOrders[order.orderSource] || 0) + 1;
    });

    return {
      monthlyProfit: Object.entries(monthlyProfit).map(([name, profit]) => ({ name, profit })).slice(-6),
      productProfit: Object.entries(productProfit).map(([name, value]) => ({ name, value })),
      sourceOrders: Object.entries(sourceOrders).map(([name, orders]) => ({ name, orders })),
    };
  }, [orders]);
  
  const PIE_COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <ShoppingBag className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalOrders}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">BDT {stats.totalRevenue.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Spend</CardTitle>
            <TrendingDown className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">BDT {stats.totalSpend.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card className="bg-primary text-primary-foreground">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Profit</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary-foreground/70" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">BDT {stats.totalProfit.toLocaleString()}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Monthly Profit Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{ profit: { label: "Profit", color: "hsl(var(--chart-1))" } }} className="h-[300px] w-full">
              <RechartsLineChart data={chartData.monthlyProfit} accessibilityLayer>
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `BDT ${value/1000}k`} />
                <ChartTooltip cursor={true} content={<ChartTooltipContent indicator="line" formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />} />
                <Line type="monotone" dataKey="profit" stroke="var(--color-profit)" strokeWidth={2} dot={false} />
              </RechartsLineChart>
            </ChartContainer>
          </CardContent>
        </Card>
        <div className="grid gap-6 md:grid-cols-1">
          <Card>
            <CardHeader>
              <CardTitle>Profit Distribution by Product</CardTitle>
            </CardHeader>
            <CardContent>
                <ChartContainer config={chartData.productProfit.reduce((acc, item, index) => ({...acc, [item.name]: {label: item.name, color: PIE_COLORS[index % PIE_COLORS.length]}}), {})} className="h-[150px] w-full">
                    <RechartsPieChart>
                        <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="name" formatter={(value) => `BDT ${Number(value).toLocaleString()}`}/>} />
                        <Pie data={chartData.productProfit} dataKey="value" nameKey="name" innerRadius={40} strokeWidth={5}>
                            {chartData.productProfit.map((entry) => (
                                <Cell key={`cell-${entry.name}`} fill={`var(--color-${entry.name})`} />
                            ))}
                        </Pie>
                    </RechartsPieChart>
                </ChartContainer>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Source-wise Order Stats</CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer config={{ orders: { label: "Orders", color: 'hsl(var(--chart-2))' } }} className="h-[150px] w-full">
                <RechartsBarChart data={chartData.sourceOrders} layout="vertical" margin={{ left: 10 }}>
                  <XAxis type="number" hide />
                  <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={80} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                  <Bar dataKey="orders" fill="var(--color-orders)" radius={4} barSize={20} />
                </RechartsBarChart>
              </ChartContainer>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
