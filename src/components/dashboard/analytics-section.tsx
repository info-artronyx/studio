

'use client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShoppingBag, TrendingUp, TrendingDown, DollarSign, Landmark, AlertTriangle, Star, Sparkles, Truck, CalendarDays } from 'lucide-react';
import type { Order, SupplierPayment } from '@/types';
import { useMemo } from 'react';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

export default function AnalyticsSection({ orders }: { orders: Order[] }) {
  const isMobile = useIsMobile();
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, order) => sum + order.sellPrice, 0);
    const profitFromOrders = orders.reduce((sum, order) => sum + order.profit, 0);
    const totalProfit = profitFromOrders;
    const profitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
    return { totalOrders, totalRevenue, totalProfit, profitMargin };
  }, [orders]);

  const productPerformance = useMemo(() => {
    const productData: { [key: string]: { quantity: number; profit: number } } = {};

    orders.forEach(order => {
        if(order.deliveryStatus !== 'Delivered' && order.deliveryStatus !== 'Walk-in Customer') return;
        
        order.items.forEach(item => {
            if (!productData[item.name]) {
                productData[item.name] = { quantity: 0, profit: 0 };
            }
            productData[item.name].quantity += item.quantity;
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

  if (isMobile) {
    return null;
  }

  return (
    <>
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
    </>
  );
}
