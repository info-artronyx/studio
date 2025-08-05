
'use client';
import { useState, useMemo, useEffect } from 'react';
import { format, subDays, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarIcon, DollarSign, Package, TrendingUp, TrendingDown, Percent } from 'lucide-react';
import type { Order, Expense, Supplier } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export default function ProfitTrackerPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [dateRange, setDateRange] = useState<{from: Date | undefined, to: Date | undefined}>({
        from: subDays(new Date(), 30),
        to: new Date(),
    });

    useEffect(() => {
        const unsubscribes = [
            onSnapshot(collection(db, 'orders'), (snapshot) => {
                setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
            }),
             onSnapshot(collection(db, 'expenses'), (snapshot) => {
                setExpenses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Expense)));
            }),
            onSnapshot(collection(db, 'suppliers'), (snapshot) => {
                setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
            })
        ];
        
        return () => unsubscribes.forEach(unsub => unsub());
    }, []);

    const { filteredOrders, filteredExpenses } = useMemo(() => {
        if (!dateRange.from || !dateRange.to) {
            return { filteredOrders: [], filteredExpenses: [] };
        }
        const fOrders = orders.filter(order => {
            const orderDate = new Date(order.date);
            return orderDate >= (dateRange.from as Date) && orderDate <= (dateRange.to as Date);
        });
        const fExpenses = expenses.filter(expense => {
            const expenseDate = new Date(expense.date);
            return expenseDate >= (dateRange.from as Date) && expenseDate <= (dateRange.to as Date);
        });
        return { filteredOrders: fOrders, filteredExpenses: fExpenses };
    }, [orders, expenses, dateRange]);

    const summary = useMemo(() => {
        const totalSales = filteredOrders.reduce((sum, order) => sum + order.sellPrice, 0);
        const totalProfitFromOrders = filteredOrders.reduce((sum, order) => sum + order.profit, 0);
        const totalExpenses = filteredExpenses.reduce((sum, expense) => sum + expense.amount, 0);
        const netProfit = totalProfitFromOrders - totalExpenses;
        const netProfitMargin = totalSales > 0 ? (netProfit / totalSales) * 100 : 0;
        
        const profitBySource: { [key: string]: number } = {};
        filteredOrders.forEach(order => {
            const source = order.supplierName || 'Store Stock';
            profitBySource[source] = (profitBySource[source] || 0) + order.profit;
        });
        
        return {
            totalOrders: filteredOrders.length,
            totalSales,
            totalProfit: totalProfitFromOrders,
            totalExpenses,
            netProfit,
            netProfitMargin,
            profitBySource: Object.entries(profitBySource).map(([name, profit]) => ({ name, profit })),
        }
    }, [filteredOrders, filteredExpenses]);

    const dailyChartData = useMemo(() => {
        if (!dateRange.from || !dateRange.to) return [];

        const dailyData: { [key: string]: { date: string, sales: number, profit: number } } = {};
        
        const dateInterval = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
        dateInterval.forEach(day => {
            const formattedDate = format(day, 'MMM dd');
            dailyData[formattedDate] = { date: formattedDate, sales: 0, profit: 0 };
        });

        filteredOrders.forEach(order => {
            const date = format(new Date(order.date), 'MMM dd');
            if (dailyData[date]) {
                dailyData[date].sales += order.sellPrice;
                dailyData[date].profit += order.profit;
            }
        });

        return Object.values(dailyData);
    }, [filteredOrders, dateRange]);


    return (
        <div className="p-2 sm:p-4 md:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <h2 className="text-2xl font-bold tracking-tight">Profit Tracker</h2>
                 <Popover>
                    <PopoverTrigger asChild>
                      <Button id="date" variant={"outline"} className="w-full sm:w-[300px] justify-start text-left font-normal">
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
                        <CardTitle className="text-sm font-medium">Total Sales</CardTitle>
                        <TrendingUp className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">BDT {summary.totalSales.toLocaleString()}</div>
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Net Profit</CardTitle>
                        <DollarSign className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">BDT {summary.netProfit.toLocaleString()}</div>
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Expenses</CardTitle>
                        <TrendingDown className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">BDT {summary.totalExpenses.toLocaleString()}</div>
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Net Profit Margin</CardTitle>
                        <Percent className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{summary.netProfitMargin.toFixed(2)}%</div>
                    </CardContent>
                </Card>
            </div>

             <Card>
                <CardHeader>
                    <CardTitle>Sales vs Profit Over Time</CardTitle>
                    <CardDescription>Visual representation of your sales and profit for the selected period.</CardDescription>
                </CardHeader>
                <CardContent>
                     <ChartContainer config={{
                        sales: {
                            label: "Sales",
                            color: "hsl(var(--chart-1))",
                        },
                        profit: {
                            label: "Profit",
                            color: "hsl(var(--chart-2))",
                        },
                     }} className="w-full h-[300px]">
                        <AreaChart data={dailyChartData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="date" tick={{ fontSize: 12 }} tickMargin={10} />
                            <YAxis tickFormatter={(value) => `BDT ${Number(value)/1000}k`} tick={{ fontSize: 12 }} />
                            <Tooltip content={<ChartTooltipContent formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />} />
                            <Legend />
                            <Area type="monotone" dataKey="sales" fill="var(--color-sales)" stroke="var(--color-sales)" fillOpacity={0.4} />
                            <Area type="monotone" dataKey="profit" fill="var(--color-profit)" stroke="var(--color-profit)" fillOpacity={0.4} />
                        </AreaChart>
                     </ChartContainer>
                </CardContent>
            </Card>

            <div className="grid gap-6 md:grid-cols-2">
                <Card>
                     <CardHeader>
                        <CardTitle>Order-wise Breakdown</CardTitle>
                        <CardDescription>Detailed profit from each order in the selected date range.</CardDescription>
                    </CardHeader>
                    <CardContent className="max-h-80 overflow-y-auto">
                        <div className="overflow-x-auto">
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
                                        <TableCell className="font-mono text-xs whitespace-nowrap">{order.orderId}</TableCell>
                                        <TableCell className="text-sm whitespace-nowrap">{order.items.map(i => i.name).join(', ')}</TableCell>
                                        <TableCell className="text-right whitespace-nowrap">BDT {order.purchasePrice.toLocaleString()}</TableCell>
                                        <TableCell className="text-right whitespace-nowrap">BDT {order.sellPrice.toLocaleString()}</TableCell>
                                        <TableCell className="text-right font-medium text-green-600 whitespace-nowrap">BDT {order.profit.toLocaleString()}</TableCell>
                                    </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
                 <Card>
                     <CardHeader>
                        <CardTitle>Profit by Source</CardTitle>
                        <CardDescription>Profit generated from each supplier.</CardDescription>
                    </CardHeader>
                    <CardContent className="max-h-80 overflow-y-auto">
                        <div className="overflow-x-auto">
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
                                        <TableCell className="font-medium whitespace-nowrap">{source.name}</TableCell>
                                        <TableCell className="text-right font-medium text-green-600 whitespace-nowrap">BDT {source.profit.toLocaleString()}</TableCell>
                                    </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
