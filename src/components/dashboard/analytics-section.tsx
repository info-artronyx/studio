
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
    const productSalesData: { [key: string]: { name: string, quantity: number, imageUrl?: string } } = {};
    const productProfitData: { [key: string]: { name: string, profitPercentage: number, imageUrl?: string } } = {};

    // Calculate total units sold
    orders.forEach(order => {
        if(order.deliveryStatus !== 'Delivered' && order.deliveryStatus !== 'Walk-in Customer') return;
        
        order.items.forEach(item => {
            if (!productSalesData[item.name]) {
                const inventoryItem = inventory.find(inv => inv.name === item.name);
                productSalesData[item.name] = { name: item.name, quantity: 0, imageUrl: inventoryItem?.imageUrl };
            }
            productSalesData[item.name].quantity += item.quantity;
        });
    });

    // Calculate single sale profit percentage for each inventory item
    inventory.forEach(item => {
        if (item.purchasePrice > 0) {
            productProfitData[item.name] = {
                name: item.name,
                profitPercentage: ((item.sellPrice - item.purchasePrice) / item.purchasePrice) * 100,
                imageUrl: item.imageUrl
            };
        }
    });
    
    const salesArray = Object.values(productSalesData);
    const profitArray = Object.values(productProfitData);

    return {
        topSellers: [...salesArray].sort((a,b) => b.quantity - a.quantity).slice(0,10),
        topProfitMakers: [...profitArray].sort((a,b) => b.profitPercentage - a.profitPercentage).slice(0,10),
    };
  }, [orders, inventory]);

  const ProductPerformanceTable = ({ title, description, data, dataKey, unit }: { title: string, description: string, data: any[], dataKey: 'quantity' | 'profitPercentage', unit: 'units' | '%' }) => (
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
                        <TableHead className="text-right">{unit === 'units' ? 'Units Sold' : 'Profit %'}</TableHead>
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
                                {(product as any)[dataKey].toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                {` ${unit}`}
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
            description="Products generating the most profit per single sale by percentage."
            data={productPerformance.topProfitMakers}
            dataKey="profitPercentage"
            unit="%"
        />
        </div>
    </>
  );
}
