
'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import { format, subDays, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarIcon, DollarSign, Package, TrendingUp, TrendingDown, Percent, Download } from 'lucide-react';
import type { Order, Expense, Supplier } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';

export default function ProfitTrackerPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [dateRange, setDateRange] = useState<{from: Date | undefined, to: Date | undefined}>({
        from: subDays(new Date(), 30),
        to: new Date(),
    });
    const { toast } = useToast();
    const printRef = useRef<HTMLDivElement>(null);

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
    
    const handleDownloadPdf = async () => {
        const content = printRef.current;
        if (!content) return;

        toast({ title: "Generating PDF...", description: "Please wait while the report is being created." });

        try {
            const canvas = await html2canvas(content, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
            const imgData = canvas.toDataURL('image/png');

            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = 210; // A4 width in mm
            const pdfHeight = 297; // A4 height in mm
            const margin = 15;
            const contentWidth = pdfWidth - margin * 2;
            
            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            const ratio = canvasWidth / canvasHeight;
            const imgHeight = contentWidth / ratio;
            
            // Header
            pdf.setFont('Gegola', 'bold');
            pdf.setFontSize(18);
            pdf.text('artronyx', margin, margin + 5);
            pdf.setTextColor(220, 38, 38); // Red color for dot
            pdf.text('.', margin + pdf.getStringUnitWidth('artronyx') * 18 * 0.35, margin + 5);
            pdf.setTextColor(0, 0, 0); // Reset color
            
            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(12);
            pdf.text('Summarized Data Report', pdfWidth / 2, margin + 5, { align: 'center' });

            pdf.setFontSize(10);
            pdf.text(new Date().toLocaleString(), pdfWidth - margin, margin + 5, { align: 'right' });


            // Body Image
            pdf.addImage(imgData, 'PNG', margin, margin + 20, contentWidth, imgHeight);

            // Using autoTable for detailed data
            const orderData = filteredOrders.map(o => [
                o.orderId, 
                o.items.map(i => i.name).join(', '),
                o.purchasePrice.toFixed(2),
                o.sellPrice.toFixed(2),
                o.profit.toFixed(2)
            ]);
            
            (pdf as any).autoTable({
                startY: margin + 20 + imgHeight + 10,
                head: [['Order ID', 'Product(s)', 'Cost', 'Selling Price', 'Profit']],
                body: orderData,
                theme: 'striped',
                headStyles: { fillColor: [22, 163, 74] },
                margin: { left: margin, right: margin }
            });


            // Footer
            const pageCount = (pdf as any).internal.getNumberOfPages();
            for (let i = 1; i <= pageCount; i++) {
                pdf.setPage(i);
                pdf.setFontSize(8);
                pdf.setTextColor(150);
                pdf.text(`Page ${i} of ${pageCount}`, pdfWidth / 2, pdfHeight - margin + 10, { align: 'center' });
                pdf.text('www.artronyx.com', pdfWidth - margin, pdfHeight - margin + 10, { align: 'right' });
                pdf.text('Generated by artronyx', margin, pdfHeight - margin + 10, { align: 'left' });
            }


            pdf.save(`Profit_Tracker_Report_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
            
            toast({ title: "Success!", description: "Your PDF report has been downloaded." });

        } catch (error) {
            console.error("Error generating PDF:", error);
            toast({ variant: 'destructive', title: "Error", description: "Failed to generate PDF report." });
        }
    };


    return (
        <div className="p-2 sm:p-4 md:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <h2 className="text-2xl font-bold tracking-tight">Profit Tracker</h2>
                <div className="flex w-full sm:w-auto items-center gap-2">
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
                    <Button onClick={handleDownloadPdf} variant="outline">
                        <Download className="h-4 w-4" />
                        <span className="sr-only sm:not-sr-only sm:ml-2">Download PDF</span>
                    </Button>
                </div>
            </div>
            
           <div id="profit-tracker-content" ref={printRef} className="space-y-6 bg-background p-4 rounded-lg">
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
            </div>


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
