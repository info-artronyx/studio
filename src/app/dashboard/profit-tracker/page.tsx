'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import { format, subDays, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarIcon, DollarSign, Package, TrendingUp, TrendingDown, Percent, Download, UserCheck, PackageCheck, Truck, Users, Crown } from 'lucide-react';
import type { Order, Expense, Supplier, InventoryItem } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Area, AreaChart, Bar, BarChart as RechartsBarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis, Pie, PieChart, Cell } from 'recharts';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';


const COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];


export default function ProfitTrackerPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [dateRange, setDateRange] = useState<{from: Date | undefined, to: Date | undefined}>({
        from: subDays(new Date(), 30),
        to: new Date(),
    });
    const { toast } = useToast();
    const isMobile = useIsMobile();
    const printRef = useRef<HTMLDivElement>(null);
    const [generatedDate, setGeneratedDate] = useState<Date | null>(null);

    useEffect(() => {
        setGeneratedDate(new Date());

        const unsubscribes = [
            onSnapshot(collection(db, 'orders'), (snapshot) => {
                setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
            }),
             onSnapshot(collection(db, 'expenses'), (snapshot) => {
                setExpenses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Expense)));
            }),
            onSnapshot(collection(db, 'suppliers'), (snapshot) => {
                setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
            }),
            onSnapshot(collection(db, 'inventory'), (snapshot) => {
                setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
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
        const deliveredOrders = filteredOrders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer');
        
        const totalSales = deliveredOrders.reduce((sum, order) => sum + order.sellPrice, 0);
        const onlineDeliveredSales = filteredOrders.filter(o => o.deliveryStatus === 'Delivered').reduce((sum, order) => sum + order.sellPrice, 0);
        const walkInSales = filteredOrders.filter(o => o.deliveryStatus === 'Walk-in Customer').reduce((sum, order) => sum + order.sellPrice, 0);

        const totalOrderProfit = deliveredOrders.reduce((sum, order) => sum + (order.sellPrice - (order.purchasePrice || 0)), 0);
        
        const manualExpenses = filteredExpenses.filter(e => e.category !== 'Supplier Payment');
        const totalManualExpenses = manualExpenses.reduce((sum, expense) => sum + expense.amount, 0);

        const codCharges = deliveredOrders.reduce((sum, order) => sum + (order.codCharge || 0), 0);
        const deductibleDeliveryCosts = deliveredOrders.filter(o => o.deductDeliveryCost).reduce((sum, order) => sum + (order.deliveryCost || 0), 0);
        
        const netProfit = totalOrderProfit - totalManualExpenses - codCharges - deductibleDeliveryCosts;
        const netProfitMargin = totalSales > 0 ? (netProfit / totalSales) * 100 : 0;
        
        const inventoryValuation = inventory.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);

        const profitBySource: { [key: string]: number } = {};
        deliveredOrders.forEach(order => {
            (order.items || []).forEach(item => {
                const source = item.supplierName || 'Store Stock';
                const itemProfit = (item.price * item.quantity) - (item.purchasePrice * item.quantity);
                profitBySource[source] = (profitBySource[source] || 0) + itemProfit;
            });
        });

        const topProfitableOrders = [...deliveredOrders].sort((a,b) => {
            const profitA = a.sellPrice - (a.purchasePrice || 0);
            const profitB = b.sellPrice - (b.purchasePrice || 0);
            return profitB - profitA;
        }).slice(0, 10);
        
        return {
            totalOrders: deliveredOrders.length,
            totalSales,
            totalProfit: totalOrderProfit,
            totalExpenses: totalManualExpenses,
            netProfit,
            netProfitMargin,
            onlineDeliveredSales,
            walkInSales,
            inventoryValuation,
            profitBySource: Object.entries(profitBySource).map(([name, profit]) => ({ name, profit })).sort((a,b) => b.profit - a.profit),
            topProfitableOrders,
        }
    }, [filteredOrders, filteredExpenses, inventory]);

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
            if (dailyData[date] && (order.deliveryStatus === 'Delivered' || order.deliveryStatus === 'Walk-in Customer')) {
                dailyData[date].sales += order.sellPrice;
                const orderProfit = order.sellPrice - (order.purchasePrice || 0);
                dailyData[date].profit += orderProfit;
            }
        });
        
        filteredExpenses.forEach(expense => {
            if(expense.category !== 'Supplier Payment') {
                const date = format(new Date(expense.date), 'MMM dd');
                if (dailyData[date]) {
                   dailyData[date].profit -= expense.amount;
                }
            }
        });

        return Object.values(dailyData);
    }, [filteredOrders, filteredExpenses, dateRange]);
    
    const handleDownloadPdf = async () => {
        const contentToPrint = printRef.current;
        if (!contentToPrint) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not find content to print.' });
            return;
        }

        toast({ title: "Generating PDF...", description: "Please wait while the report is being created." });
        
        const clonedElement = contentToPrint.cloneNode(true) as HTMLElement;
        document.body.appendChild(clonedElement);
    
        clonedElement.style.position = 'absolute';
        clonedElement.style.left = '0';
        clonedElement.style.top = '0';
        clonedElement.style.zIndex = '-9999';
        clonedElement.style.width = '210mm'; 
        clonedElement.style.backgroundColor = 'white';
        clonedElement.classList.remove('dark');

        try {
            const canvas = await html2canvas(clonedElement, {
                scale: 3,
                useCORS: true,
                backgroundColor: '#ffffff',
                windowWidth: clonedElement.scrollWidth,
                windowHeight: clonedElement.scrollHeight,
            });
    
            if (!canvas) {
                toast({ variant: 'destructive', title: 'PDF Generation Error', description: 'Could not capture content as an image.' });
                return;
            }
    
            const imgData = canvas.toDataURL('image/png');
            if (!imgData || imgData === 'data:,') {
                toast({ variant: 'destructive', title: 'PDF Generation Error', description: 'Generated image data is empty.' });
                return;
            }
    
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
    
            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            const ratio = canvasWidth / canvasHeight;
            let imgHeight = pdfWidth / ratio;
            let heightLeft = imgHeight;
            let position = 0;
            
            pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
            heightLeft -= pdfHeight;

            while (heightLeft > 0) {
                position -= pdfHeight;
                pdf.addPage();
                pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
                heightLeft -= pdfHeight;
            }

            const blob = pdf.output('blob');
            const url = URL.createObjectURL(blob);
    
            const pdfWindow = window.open(url, '_blank');
            if (pdfWindow) {
                pdfWindow.document.title = "Profit Report";
            } else {
                toast({ variant: "destructive", title: "Popup Blocked", description: "Please allow popups for this site to preview the PDF." });
            }
    
            URL.revokeObjectURL(url);
    
            toast({ title: "Success!", description: "Your PDF report has been opened in a new tab." });
    
        } catch (error) {
            console.error("Error generating PDF:", error);
            toast({ variant: 'destructive', title: "Error", description: "Failed to generate PDF report." });
        } finally {
            if (document.body.contains(clonedElement)) {
                document.body.removeChild(clonedElement);
            }
        }
    };


    return (
        <div className="p-2 sm:p-4 md:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <h2 className="text-2xl font-bold tracking-tight text-primary" style={{ textShadow: '0 0 10px hsl(var(--primary)/0.7)' }}>Profit Tracker</h2>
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

            <div className="fixed -left-[9999px] top-0">
                <div id="profit-tracker-content" ref={printRef} className="space-y-6 bg-white p-8 font-sans">
                    <header className="flex justify-between items-start pb-4 border-b-2">
                         <div className="font-gebola text-4xl font-bold">
                               <span className="text-black">artronyx</span><span className="text-red-600">.</span>
                            </div>
                        <div className="text-right">
                            <h2 className="text-xl font-semibold text-gray-800">Summarized Data Report</h2>
                            <p className="text-xs text-gray-500">Generated on: {generatedDate ? format(generatedDate, 'PPpp') : '...'}</p>
                            <p className="text-xs text-gray-500">
                                {dateRange?.from && dateRange?.to ? 
                                    `${format(dateRange.from, "LLL dd, y")} - ${format(dateRange.to, "LLL dd, y")}` 
                                    : 'All Time'
                                }
                            </p>
                        </div>
                    </header>
                    <div className="grid gap-4 grid-cols-4">
                        <Card className="col-span-1">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">Total Sales</CardTitle>
                                <TrendingUp className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">৳{summary.totalSales.toLocaleString()}</div>
                            </CardContent>
                        </Card>
                         <Card className="col-span-1">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">Net Profit</CardTitle>
                                <DollarSign className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">৳{summary.netProfit.toLocaleString()}</div>
                            </CardContent>
                        </Card>
                         <Card className="col-span-1">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">Total Expenses</CardTitle>
                                <TrendingDown className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">৳{summary.totalExpenses.toLocaleString()}</div>
                            </CardContent>
                        </Card>
                         <Card className="col-span-1">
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
                        </CardHeader>
                        <CardContent>
                             <ChartContainer config={{
                                sales: { label: "Sales", color: "hsl(var(--chart-1))" },
                                profit: { label: "Profit", color: "hsl(var(--chart-2))" },
                             }} className="w-full h-[300px]">
                                <AreaChart data={dailyChartData}>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis dataKey="date" tick={{ fontSize: 12 }} tickMargin={10} />
                                    <YAxis tickFormatter={(value) => `৳${Number(value)/1000}k`} tick={{ fontSize: 12 }} />
                                    <Tooltip content={<ChartTooltipContent formatter={(value) => `৳${Number(value).toLocaleString()}`} />} />
                                    <Legend />
                                    <Area type="monotone" dataKey="sales" fill="hsl(var(--chart-1))" stroke="hsl(var(--chart-1))" fillOpacity={0.4} />
                                    <Area type="monotone" dataKey="profit" fill="hsl(var(--chart-2))" stroke="hsl(var(--chart-2))" fillOpacity={0.4} />
                                </AreaChart>
                             </ChartContainer>
                        </CardContent>
                    </Card>
                     <div className="grid grid-cols-2 gap-6 pt-4">
                        <Card>
                             <CardHeader>
                                <CardTitle>Profit by Source</CardTitle>
                            </CardHeader>
                            <CardContent>
                                 <ChartContainer config={{ profit: { label: "Profit", color: "hsl(var(--chart-3))" } }} className="w-full h-[300px]">
                                     <RechartsBarChart data={summary.profitBySource} layout="vertical" margin={{ left: 20 }}>
                                        <CartesianGrid horizontal={false} />
                                        <YAxis dataKey="name" type="category" width={80} tick={{ fontSize: 12 }} />
                                        <XAxis dataKey="profit" type="number" tickFormatter={(value) => `৳${Number(value)/1000}k`} tick={{ fontSize: 12 }} />
                                        <Tooltip content={<ChartTooltipContent formatter={(value) => `৳${Number(value).toLocaleString()}`} />} />
                                        <Bar dataKey="profit" fill="var(--color-profit)" radius={[0, 4, 4, 0]} />
                                     </RechartsBarChart>
                                 </ChartContainer>
                            </CardContent>
                        </Card>
                         <Card>
                             <CardHeader>
                                <CardTitle>Top 10 Profitable Orders</CardTitle>
                            </CardHeader>
                             <CardContent className="max-h-[300px] overflow-y-auto">
                                <Table>
                                     <TableHeader>
                                        <TableRow>
                                            <TableHead>Order ID</TableHead>
                                            <TableHead className="text-right">Profit</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {summary.topProfitableOrders.map(order => (
                                        <TableRow key={order.id}>
                                            <TableCell className="font-mono text-xs">{order.invoiceId}</TableCell>
                                            <TableCell className="text-right font-medium text-green-600">৳{(order.sellPrice - (order.purchasePrice || 0)).toLocaleString()}</TableCell>
                                        </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>

                    <footer className="text-center pt-4 border-t text-xs text-gray-500">
                        <p>Page 1 of 1 | www.artronyx.com | Generated by artronyx</p>
                    </footer>
                </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Sales</CardTitle>
                        <TrendingUp className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">৳{summary.totalSales.toLocaleString()}</div>
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Online Delivered</CardTitle>
                        <PackageCheck className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">৳{summary.onlineDeliveredSales.toLocaleString()}</div>
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Walk-in Sales</CardTitle>
                        <UserCheck className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">৳{summary.walkInSales.toLocaleString()}</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Inventory Valuation</CardTitle>
                        <Package className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">৳{summary.inventoryValuation.toLocaleString()}</div>
                    </CardContent>
                </Card>
                 <Card className={cn(summary.netProfit < 0 ? "border-red-500/30" : "border-green-500/30")}>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Net Profit</CardTitle>
                        <DollarSign className={cn("h-4 w-4", summary.netProfit < 0 ? "text-red-500" : "text-green-500")} />
                    </CardHeader>
                    <CardContent>
                        <div className={cn("text-2xl font-bold", summary.netProfit < 0 ? "text-red-500" : "text-foreground")}>৳{summary.netProfit.toLocaleString()}</div>
                    </CardContent>
                </Card>
            </div>

             <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-lg font-semibold"><TrendingUp className="h-5 w-5 text-primary"/> Total Sales & Profit Trend</CardTitle>
                    <CardDescription>Visual representation of your sales and profit for the selected period.</CardDescription>
                </CardHeader>
                <CardContent>
                     <ChartContainer config={{
                        sales: { label: "Sales", color: "hsl(var(--chart-1))" },
                        profit: { label: "Profit", color: "hsl(var(--chart-2))" },
                     }} className="w-full h-[300px]">
                        <AreaChart data={dailyChartData} margin={{ left: -20, right: 10, top: 10 }}>
                            <defs>
                                <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.8}/>
                                    <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0}/>
                                </linearGradient>
                                <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="hsl(var(--chart-2))" stopOpacity={0.8}/>
                                    <stop offset="95%" stopColor="hsl(var(--chart-2))" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border)/20)" vertical={false} />
                            <XAxis dataKey="date" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} tickMargin={10} axisLine={false} tickLine={false} />
                            <YAxis tickFormatter={(value) => `৳${Number(value)/1000}k`} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                            <Tooltip content={<ChartTooltipContent formatter={(value) => `৳${Number(value).toLocaleString()}`} />} cursor={{ stroke: 'hsl(var(--primary))', strokeWidth: 1, strokeDasharray: '3 3' }}/>
                            <Legend />
                            <Area type="monotone" dataKey="sales" stroke="hsl(var(--chart-1))" strokeWidth={2} fillOpacity={1} fill="url(#colorSales)" />
                            <Area type="monotone" dataKey="profit" stroke="hsl(var(--chart-2))" strokeWidth={2} fillOpacity={1} fill="url(#colorProfit)" />
                        </AreaChart>
                     </ChartContainer>
                </CardContent>
            </Card>


            <div className="grid gap-6 md:grid-cols-2">
                 <Card>
                     <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-lg font-semibold"><Truck className="h-5 w-5 text-primary"/> Profit by Source</CardTitle>
                        <CardDescription>Profit generated from each supplier or from store stock.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         <ChartContainer config={{ profit: { label: "Profit" } }} className={cn("w-full h-[300px]", { 'h-[250px]': isMobile })}>
                            <ResponsiveContainer width="100%" height="100%">
                                 <RechartsBarChart data={summary.profitBySource.slice(0, 10)} layout="vertical" margin={{ left: 10, right:10, top:10, bottom:10 }}>
                                    <CartesianGrid stroke="hsl(var(--border)/20)" horizontal={false} />
                                    <YAxis dataKey="name" type="category" width={isMobile ? 60 : 80} tick={{ fontSize: isMobile ? 10 : 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false}/>
                                    <XAxis dataKey="profit" type="number" tickFormatter={(value) => `৳${Number(value)/1000}k`} tick={{ fontSize: isMobile ? 10 : 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false}/>
                                    <Tooltip content={<ChartTooltipContent formatter={(value) => `৳${Number(value).toLocaleString()}`} />} cursor={{fill: 'hsla(var(--primary)/0.2)'}} />
                                    <Bar dataKey="profit" name="Profit" radius={[4, 4, 0, 0]}>
                                         {summary.profitBySource.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Bar>
                                 </RechartsBarChart>
                             </ResponsiveContainer>
                         </ChartContainer>
                    </CardContent>
                </Card>
                 <Card>
                     <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-lg font-semibold"><Crown className="h-5 w-5 text-yellow-400"/>Top 10 Profitable Orders</CardTitle>
                        <CardDescription>Detailed profit from each order in the selected date range.</CardDescription>
                    </CardHeader>
                    <CardContent className="max-h-80 overflow-y-auto">
                        <div className="overflow-x-auto">
                            <Table>
                                 <TableHeader>
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead>Order ID</TableHead>
                                        <TableHead>Product(s)</TableHead>
                                        <TableHead className="text-right text-green-400">Profit</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {summary.topProfitableOrders.map(order => (
                                    <TableRow key={order.id} className="border-b-primary/20 hover:bg-primary/10">
                                        <TableCell className="font-mono text-xs">{order.invoiceId}</TableCell>
                                        <TableCell className="text-sm">{(order.items || []).map(i => i.name).join(', ')}</TableCell>
                                        <TableCell className="text-right font-medium text-green-400">৳{(order.sellPrice - (order.purchasePrice || 0)).toLocaleString()}</TableCell>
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
