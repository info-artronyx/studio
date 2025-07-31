
'use client';
import { useState, useMemo, useEffect } from 'react';
import { format, subDays } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarIcon, ArrowDownUp, DollarSign, Package } from 'lucide-react';
import type { Order, Supplier } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';

export default function ProfitTrackerPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [dateRange, setDateRange] = useState<{from: Date | undefined, to: Date | undefined}>({
        from: subDays(new Date(), 30),
        to: new Date(),
    });

    useEffect(() => {
        const unsubOrders = onSnapshot(collection(db, 'orders'), (snapshot) => {
            setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
        });
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        return () => {
            unsubOrders();
            unsubSuppliers();
        };
    }, []);

    const filteredOrders = useMemo(() => {
        if (!dateRange.from || !dateRange.to) {
            return [];
        }
        return orders.filter(order => {
            const orderDate = new Date(order.date);
            return orderDate >= (dateRange.from as Date) && orderDate <= (dateRange.to as Date);
        });
    }, [orders, dateRange]);

    const summary = useMemo(() => {
        const totalOrders = filteredOrders.length;
        const totalProfit = filteredOrders.reduce((sum, order) => sum + order.profit, 0);
        const profitBySource: { [key: string]: number } = {};

        filteredOrders.forEach(order => {
            const source = order.supplierName || 'Unknown';
            profitBySource[source] = (profitBySource[source] || 0) + order.profit;
        });
        
        return {
            totalOrders,
            totalProfit,
            profitBySource: Object.entries(profitBySource).map(([name, profit]) => ({ name, profit })),
        }
    }, [filteredOrders]);

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <div className="flex items-center justify-between">
                <h2 className="text-3xl font-bold tracking-tight">Profit Tracker</h2>
                 <Popover>
                    <PopoverTrigger asChild>
                      <Button id="date" variant={"outline"} className="w-[300px] justify-start text-left font-normal">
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
                    <PopoverContent className="w-auto p-0" align="end">
                      <Calendar
                        initialFocus
                        mode="range"
                        defaultMonth={dateRange?.from}
                        selected={dateRange}
                        onSelect={setDateRange}
                        numberOfMonths={2}
                      />
                    </PopoverContent>
                </Popover>
            </div>
            
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
                        <Package className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{summary.totalOrders}</div>
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Profit</CardTitle>
                        <DollarSign className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">BDT {summary.totalProfit.toLocaleString()}</div>
                    </CardContent>
                </Card>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
                <Card>
                     <CardHeader>
                        <CardTitle>Order-wise Breakdown</CardTitle>
                        <CardDescription>Detailed profit from each order in the selected date range.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Table>
                             <TableHeader>
                                <TableRow>
                                    <TableHead>Order ID</TableHead>
                                    <TableHead>Product(s)</TableHead>
                                    <TableHead className="text-right">Cost</TableHead>
                                    <TableHead className="text-right">Selling Price</TableHead>
                                    <TableHead className="text-right text-green-600">Profit</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOrders.map(order => (
                                <TableRow key={order.id}>
                                    <TableCell className="font-mono text-xs">{order.orderId}</TableCell>
                                    <TableCell>{order.items.map(i => i.name).join(', ')}</TableCell>
                                    <TableCell className="text-right">BDT {order.purchasePrice.toLocaleString()}</TableCell>
                                    <TableCell className="text-right">BDT {order.sellPrice.toLocaleString()}</TableCell>
                                    <TableCell className="text-right font-medium text-green-600">BDT {order.profit.toLocaleString()}</TableCell>
                                </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
                 <Card>
                     <CardHeader>
                        <CardTitle>Profit by Source</CardTitle>
                        <CardDescription>Profit generated from each supplier.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Supplier</TableHead>
                                    <TableHead className="text-right">Profit</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {summary.profitBySource.sort((a,b) => b.profit - a.profit).map(source => (
                                <TableRow key={source.name}>
                                    <TableCell className="font-medium">{source.name}</TableCell>
                                    <TableCell className="text-right font-medium text-green-600">BDT {source.profit.toLocaleString()}</TableCell>
                                </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

