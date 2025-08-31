
'use client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShoppingBag, TrendingUp, TrendingDown, DollarSign, Landmark, AlertTriangle, Star, Sparkles, Truck, CalendarDays } from 'lucide-react';
import type { Order, SupplierPayment, InventoryItem } from '@/types';
import { useMemo } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import Image from 'next/image';
import { useIsMobile } from '@/hooks/use-mobile';

export default function AnalyticsSection({ orders, inventory }: { orders: Order[], inventory: InventoryItem[] }) {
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
    const productData: { [key: string]: { name: string, quantity: number; profit: number, imageUrl?: string } } = {};

    orders.forEach(order => {
        if(order.deliveryStatus !== 'Delivered' && order.deliveryStatus !== 'Walk-in Customer') return;
        
        order.items.forEach(item => {
            if (!productData[item.name]) {
                const inventoryItem = inventory.find(inv => inv.name === item.name);
                productData[item.name] = { name: item.name, quantity: 0, profit: 0, imageUrl: inventoryItem?.imageUrl };
            }
            productData[item.name].quantity += item.quantity;
            const itemRevenue = item.price * item.quantity - (item.discount || 0);
            const orderTotalRevenue = order.sellPrice > 0 ? order.sellPrice : 1;
            const itemProfitShare = (itemRevenue / orderTotalRevenue) * order.profit;
            productData[item.name].profit += itemProfitShare;
        });
    });
    
    const performanceArray = Object.values(productData);

    return {
        topSellers: [...performanceArray].sort((a,b) => b.quantity - a.quantity).slice(0,10),
        topProfitMakers: [...performanceArray].sort((a,b) => b.profit - a.profit).slice(0,10),
    };
  }, [orders, inventory]);

  const ProductPerformanceTable = ({ title, description, data, dataKey, unit }: { title: string, description: string, data: typeof productPerformance.topSellers, dataKey: 'quantity' | 'profit', unit: 'units' | 'BDT' }) => (
     <Card>
        <CardHeader>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead className="w-[80px]">Image</TableHead>
                        <TableHead>Product Name</TableHead>
                        <TableHead className="text-right">{unit === 'units' ? 'Units Sold' : 'Profit'}</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {data.map(product => (
                        <TableRow key={product.name}>
                            <TableCell>
                                <Image 
                                    src={product.imageUrl || 'https://placehold.co/400x400.png'} 
                                    alt={product.name} 
                                    width={40} 
                                    height={40} 
                                    className="rounded-md object-cover" 
                                />
                            </TableCell>
                            <TableCell className="font-medium">{product.name}</TableCell>
                            <TableCell className="text-right font-semibold">
                                {unit === 'BDT' && '৳'}
                                {product[dataKey].toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                {unit === 'units' && ` ${unit}`}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </CardContent>
    </Card>
  );

  return (
    <>
      <div className="grid gap-6 md:grid-cols-1 lg:grid-cols-2 mt-6">
        <ProductPerformanceTable
            title="Top 10 Best Selling Products"
            description="Products with the highest number of units sold."
            data={productPerformance.topSellers}
            dataKey="quantity"
            unit="units"
        />
        <ProductPerformanceTable
            title="Top 10 Most Profitable Products"
            description="Products generating the most profit."
            data={productPerformance.topProfitMakers}
            dataKey="profit"
            unit="BDT"
        />
        </div>
    </>
  );
}
