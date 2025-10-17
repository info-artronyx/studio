
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, InventoryItem, Expense } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { DateRange } from 'react-day-picker';
import { subDays, format } from 'date-fns';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarIcon, Package, DollarSign, TrendingUp, TrendingDown, Percent, FileDown } from 'lucide-react';
import { AppCalendar } from '@/components/ui/app-calendar';
import { ProductSearchCombobox } from '@/components/dashboard/product-search-combobox';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Check, ChevronsUpDown } from "lucide-react"
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function ProductProfitPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [loading, setLoading] = useState(true);

    const [selectedProducts, setSelectedProducts] = useState<InventoryItem[]>([]);
    const [dateRange, setDateRange] = useState<DateRange | undefined>({
        from: subDays(new Date(), 30),
        to: new Date(),
    });

    useEffect(() => {
        const unsubscribes = [
            onSnapshot(collection(db, 'orders'), snap => {
                setOrders(snap.docs.map(d => ({id: d.id, ...d.data()} as Order)));
                setLoading(false);
            }),
            onSnapshot(collection(db, 'inventory'), snap => setInventory(snap.docs.map(d => ({id: d.id, ...d.data()} as InventoryItem)))),
            onSnapshot(collection(db, 'expenses'), snap => setExpenses(snap.docs.map(d => ({id: d.id, ...d.data()} as Expense)))),
        ];
        return () => unsubscribes.forEach(unsub => unsub());
    }, []);

    const calculationResults = useMemo(() => {
        if (selectedProducts.length === 0) return null;

        const productIds = selectedProducts.map(p => p.id);

        const filteredOrders = orders.filter(order => {
            const orderDate = new Date(order.date);
            const isInDateRange = dateRange?.from && dateRange?.to && orderDate >= dateRange.from && orderDate <= dateRange.to;
            const isDelivered = order.deliveryStatus === 'Delivered' || order.deliveryStatus === 'Walk-in Customer';
            const hasSelectedProduct = Array.isArray(order.items) && order.items.some(item => {
                const inventoryItem = inventory.find(inv => inv.name === item.name);
                return inventoryItem && productIds.includes(inventoryItem.id);
            });
            return isInDateRange && isDelivered && hasSelectedProduct;
        });

        const rows: any[] = [];
        const perProductSummary: { [key: string]: { productId: string, name: string, units: number, revenue: number, cogs: number, netProfit: number } } = {};
        
        selectedProducts.forEach(p => {
             perProductSummary[p.id] = { productId: p.id, name: p.name, units: 0, revenue: 0, cogs: 0, netProfit: 0 };
        });

        filteredOrders.forEach(order => {
            order.items.forEach(item => {
                const inventoryItem = inventory.find(inv => inv.name === item.name);
                if (inventoryItem && productIds.includes(inventoryItem.id)) {
                    const lineRevenue = item.price * item.quantity;
                    const lineCOGS = item.purchasePrice * item.quantity;
                    // Simplified profit for now.
                    const lineNetProfit = lineRevenue - lineCOGS;

                    rows.push({
                        orderId: order.invoiceId,
                        date: order.date,
                        customer: order.customerName,
                        product: item.name,
                        qty: item.quantity,
                        unitSellingPrice: item.price,
                        lineRevenue: lineRevenue,
                        unitCost: item.purchasePrice,
                        lineCOGS: lineCOGS,
                        lineNetProfit: lineNetProfit,
                        netMargin: lineRevenue > 0 ? (lineNetProfit / lineRevenue) * 100 : 0,
                    });
                    
                    perProductSummary[inventoryItem.id].units += item.quantity;
                    perProductSummary[inventoryItem.id].revenue += lineRevenue;
                    perProductSummary[inventoryItem.id].cogs += lineCOGS;
                    perProductSummary[inventoryItem.id].netProfit += lineNetProfit;
                }
            });
        });

        const totals = {
            units: Object.values(perProductSummary).reduce((sum, p) => sum + p.units, 0),
            revenue: Object.values(perProductSummary).reduce((sum, p) => sum + p.revenue, 0),
            cogs: Object.values(perProductSummary).reduce((sum, p) => sum + p.cogs, 0),
            netProfit: Object.values(perProductSummary).reduce((sum, p) => sum + p.netProfit, 0),
        };

        return { rows, perProduct: Object.values(perProductSummary), totals };
    }, [orders, inventory, expenses, selectedProducts, dateRange]);


    const handleProductSelection = (product: InventoryItem) => {
      setSelectedProducts(prev => {
          const isSelected = prev.some(p => p.id === product.id);
          if (isSelected) {
              return prev.filter(p => p.id !== product.id);
          } else {
              return [...prev, product];
          }
      });
    };

    if (loading) {
        return (
             <div className="p-4 sm:p-8 pt-6 space-y-6">
                <Skeleton className="h-10 w-1/4" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-64 w-full" />
             </div>
        )
    }

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
             <h2 className="text-2xl font-bold tracking-tight">Product Wise Profitability</h2>
            
            <Card>
                <CardHeader>
                    <CardTitle>Filters</CardTitle>
                    <CardDescription>Select products and a date range to analyze profitability.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col md:flex-row gap-4">
                     <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="outline" role="combobox" className="w-full md:w-[300px] justify-between font-normal">
                                {selectedProducts.length > 0 ? `${selectedProducts.length} product(s) selected` : "Select products..."}
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[300px] p-0">
                             <Command>
                                <CommandInput placeholder="Search product..." />
                                <CommandList>
                                    <CommandEmpty>No product found.</CommandEmpty>
                                    <CommandGroup>
                                        {inventory.map(item => (
                                            <CommandItem key={item.id} onSelect={() => handleProductSelection(item)}>
                                                <Check className={cn("mr-2 h-4 w-4", selectedProducts.some(p=>p.id === item.id) ? "opacity-100" : "opacity-0")} />
                                                {item.name}
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                </CommandList>
                            </Command>
                        </PopoverContent>
                    </Popover>

                    <Popover>
                        <PopoverTrigger asChild>
                          <Button id="date" variant={"outline"} className="w-full md:w-[300px] justify-start text-left font-normal">
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {dateRange?.from ? (
                              dateRange.to ? (
                                <>
                                  {format(dateRange.from, "LLL dd, y")} -{" "}
                                  {format(dateRange.to, "LLL dd, y")}
                                </>
                              ) : (
                                format(dateRange.from, "LLL dd, y")
                              )
                            ) : (
                              <span>Pick a date</span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <AppCalendar
                            initialFocus
                            mode="range"
                            defaultMonth={dateRange?.from}
                            selected={dateRange}
                            onSelect={setDateRange}
                            numberOfMonths={2}
                          />
                        </PopoverContent>
                    </Popover>
                    <Button disabled={selectedProducts.length === 0}>Run Calculation</Button>
                </CardContent>
            </Card>

            {calculationResults && (
                <>
                    <Card>
                        <CardHeader>
                            <CardTitle>Profit Analysis</CardTitle>
                            <CardDescription>Detailed profit breakdown for each order line item.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Order ID</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Product</TableHead>
                                        <TableHead className="text-right">Qty</TableHead>
                                        <TableHead className="text-right">Revenue</TableHead>
                                        <TableHead className="text-right">COGS</TableHead>
                                        <TableHead className="text-right">Net Profit</TableHead>
                                        <TableHead className="text-right">Margin %</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {calculationResults.rows.map((row, index) => (
                                        <TableRow key={index}>
                                            <TableCell>{row.orderId}</TableCell>
                                            <TableCell>{new Date(row.date).toLocaleDateString()}</TableCell>
                                            <TableCell>{row.product}</TableCell>
                                            <TableCell className="text-right">{row.qty}</TableCell>
                                            <TableCell className="text-right">৳{row.lineRevenue.toLocaleString()}</TableCell>
                                            <TableCell className="text-right">৳{row.lineCOGS.toLocaleString()}</TableCell>
                                            <TableCell className="text-right font-semibold">৳{row.lineNetProfit.toLocaleString()}</TableCell>
                                            <TableCell className="text-right">{row.netMargin.toFixed(2)}%</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Card>
                            <CardHeader>
                                <CardTitle>Per-Product Summary</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {calculationResults.perProduct.map(p => (
                                    <div key={p.productId} className="p-4 border rounded-lg">
                                        <h4 className="font-semibold">{p.name}</h4>
                                        <div className="grid grid-cols-2 gap-2 mt-2 text-sm">
                                            <p>Units Sold: {p.units}</p>
                                            <p>Revenue: ৳{p.revenue.toLocaleString()}</p>
                                            <p>COGS: ৳{p.cogs.toLocaleString()}</p>
                                            <p>Net Profit: ৳{p.netProfit.toLocaleString()}</p>
                                        </div>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle>Aggregated Totals</CardTitle>
                            </CardHeader>
                             <CardContent className="space-y-4">
                                <p>Total Units Sold: {calculationResults.totals.units}</p>
                                <p>Total Revenue: ৳{calculationResults.totals.revenue.toLocaleString()}</p>
                                <p>Total COGS: ৳{calculationResults.totals.cogs.toLocaleString()}</p>
                                <p className="font-bold">Total Net Profit: ৳{calculationResults.totals.netProfit.toLocaleString()}</p>
                            </CardContent>
                        </Card>
                    </div>
                </>
            )}

        </div>
    )
}
