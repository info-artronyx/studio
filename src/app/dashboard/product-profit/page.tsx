
'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import type { Order, InventoryItem, Expense } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { DateRange } from 'react-day-picker';
import { subDays, format } from 'date-fns';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import html2canvas from 'html2canvas';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarIcon, Package, DollarSign, TrendingUp, TrendingDown, Percent, FileDown, Check, ChevronsUpDown, Search, BarChart3, Loader2 } from 'lucide-react';
import { AppCalendar } from '@/components/ui/app-calendar';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { useToast } from '@/hooks/use-toast';

export default function ProductProfitPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();
    const [isDownloading, setIsDownloading] = useState(false);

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
            if (!order.items) return false;
            const orderDate = new Date(order.date);
            const isInDateRange = dateRange?.from && dateRange?.to && orderDate >= dateRange.from && orderDate <= dateRange.to;
            const isDelivered = order.deliveryStatus === 'Delivered' || order.deliveryStatus === 'Walk-in Customer';
            const hasSelectedProduct = order.items.some(item => {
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
                    const lineRevenue = (item.price * item.quantity) - (item.discount || 0);
                    const lineCOGS = (item.purchasePrice || inventoryItem.purchasePrice) * item.quantity;
                    // Note: a more complex profit calculation would allocate order-level costs here.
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
            netProfit: 0, // Recalculate based on revenue and cogs
        };
        
        totals.netProfit = totals.revenue - totals.cogs;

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
    
    const handleDownloadPdf = async () => {
        if (!calculationResults || !dateRange?.from || !dateRange?.to) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please generate a report first.' });
            return;
        }

        setIsDownloading(true);
        toast({ title: "Generating PDF...", description: "Please wait while the report is being created." });

        try {
            const doc = new jsPDF();
            const { totals, perProduct, rows } = calculationResults;
            const fromDate = format(dateRange.from, "PPP");
            const toDate = format(dateRange.to, "PPP");

            // --- Page 1: Cover & Summary ---
            doc.setFontSize(22);
            doc.setTextColor(40);
            doc.text("Product Profitability Report", doc.internal.pageSize.getWidth() / 2, 25, { align: 'center' });

            doc.setFontSize(11);
            doc.setTextColor(100);
            doc.text(`Date Range: ${fromDate} to ${toDate}`, doc.internal.pageSize.getWidth() / 2, 35, { align: 'center' });

            // Summary Cards (as text)
            doc.setFontSize(14);
            doc.setTextColor(40);
            doc.text("Aggregated Totals", 14, 55);
            doc.setFontSize(11);
            doc.setTextColor(100);
            doc.text(`Total Revenue: BDT ${totals.revenue.toLocaleString()}`, 14, 65);
            doc.text(`Total COGS: BDT ${totals.cogs.toLocaleString()}`, 14, 72);
            doc.text(`Total Net Profit: BDT ${totals.netProfit.toLocaleString()}`, 14, 79);
            doc.text(`Total Units Sold: ${totals.units}`, 14, 86);
            
            // Bar Chart
            const chartCanvas = document.createElement('canvas');
            chartCanvas.width = 600; chartCanvas.height = 300;
            const chartNode = document.getElementById('profit-chart-for-pdf');

            if(chartNode) {
                const canvas = await html2canvas(chartNode, { scale: 2, backgroundColor: '#ffffff' });
                const imgData = canvas.toDataURL('image/png');
                if (imgData.length > 10) { // Basic check for valid image data
                    doc.addImage(imgData, 'PNG', 14, 100, 180, 90);
                }
            }
            
            // --- Page 2: Per-Product Summary ---
            doc.addPage();
            doc.setFontSize(18);
            doc.text("Per-Product Summary", 14, 20);

            (doc as any).autoTable({
                startY: 28,
                head: [['Product', 'Units Sold', 'Revenue', 'COGS', 'Net Profit']],
                body: perProduct.map(p => [p.name, p.units, `BDT ${p.revenue.toLocaleString()}`, `BDT ${p.cogs.toLocaleString()}`, `BDT ${p.netProfit.toLocaleString()}`]),
                theme: 'striped',
                headStyles: { fillColor: [22, 163, 74] },
            });
            
            // --- Page 3+: Line Items ---
             if (rows.length > 0) {
                let finalY = (doc as any).lastAutoTable.finalY || 20;
                if (finalY > 250) {
                     doc.addPage();
                     finalY = 20;
                } else {
                    finalY += 15;
                }

                 doc.setFontSize(18);
                 doc.text("Detailed Line Items", 14, finalY);
                (doc as any).autoTable({
                     startY: finalY + 8,
                    head: [['Order ID', 'Date', 'Product', 'Qty', 'Revenue', 'COGS', 'Profit']],
                    body: rows.map(r => [r.orderId, new Date(r.date).toLocaleDateString(), r.product, r.qty, `BDT ${r.lineRevenue.toLocaleString()}`, `BDT ${r.lineCOGS.toLocaleString()}`, `BDT ${r.lineNetProfit.toLocaleString()}`]),
                    theme: 'grid',
                });
             }

            doc.save(`Product_Profit_Report_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
            toast({ title: "Success!", description: "Your PDF report has been downloaded." });

        } catch (error: any) {
            console.error("PDF generation error:", error);
            toast({ variant: 'destructive', title: 'PDF Error', description: error.message || 'An error occurred while generating the PDF.' });
        } finally {
            setIsDownloading(false);
        }
    };


    if (loading) {
        return (
             <div className="p-4 sm:p-8 pt-6 space-y-6">
                <Skeleton className="h-10 w-full max-w-lg" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-80 w-full" />
             </div>
        )
    }

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                     <h2 className="text-2xl font-bold tracking-tight text-primary flex items-center gap-2" style={{ textShadow: '0 0 10px hsl(var(--primary)/0.3)' }}>
                        <BarChart3 className="h-6 w-6" />
                        Product Profitability Analysis
                     </h2>
                     <p className="text-muted-foreground mt-2">Select products and a date range to analyze their performance.</p>
                </div>
                <Button onClick={handleDownloadPdf} disabled={!calculationResults || isDownloading}>
                    {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
                    {isDownloading ? 'Generating...' : 'Download PDF Report'}
                </Button>
            </div>
            
            <Card className="bg-card/30 backdrop-blur-sm border-primary/20">
                <CardHeader>
                    <CardTitle className="text-lg font-semibold">Analysis Filters</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col md:flex-row gap-4">
                     <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="outline" role="combobox" className="w-full md:w-[300px] justify-between font-normal text-base h-12">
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
                          <Button id="date" variant={"outline"} className="w-full md:w-[300px] justify-start text-left font-normal text-base h-12">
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
                </CardContent>
            </Card>

            {calculationResults && (
                <>
                    {/* Hidden Chart for PDF generation */}
                    <div id="profit-chart-for-pdf" className="fixed -left-[9999px] top-0 w-[800px] h-[400px] bg-white p-4">
                        <ResponsiveContainer width="100%" height="100%">
                            <RechartsBarChart data={calculationResults.perProduct}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="name" />
                                <YAxis />
                                <Tooltip />
                                <Legend />
                                <Bar dataKey="netProfit" fill="#16a34a" name="Net Profit" />
                                <Bar dataKey="revenue" fill="#3b82f6" name="Revenue" />
                            </RechartsBarChart>
                        </ResponsiveContainer>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <Card className="p-4 rounded-lg bg-gradient-to-br from-blue-500/20 to-teal-500/10 text-center shadow-inner shadow-blue-500/10">
                            <CardHeader className="p-2">
                                <CardTitle className="text-sm font-medium text-blue-800 dark:text-blue-200">Total Revenue</CardTitle>
                            </CardHeader>
                             <CardContent className="p-2">
                                <p className="text-3xl font-bold">৳{calculationResults.totals.revenue.toLocaleString()}</p>
                            </CardContent>
                        </Card>
                        <Card className="p-4 rounded-lg bg-gradient-to-br from-yellow-500/20 to-orange-500/10 text-center shadow-inner shadow-yellow-500/10">
                             <CardHeader className="p-2">
                                <CardTitle className="text-sm font-medium text-yellow-800 dark:text-yellow-200">Total COGS</CardTitle>
                            </CardHeader>
                            <CardContent className="p-2">
                                <p className="text-3xl font-bold">৳{calculationResults.totals.cogs.toLocaleString()}</p>
                            </CardContent>
                        </Card>
                        <Card className="p-4 rounded-lg bg-gradient-to-br from-green-500/20 to-lime-500/10 text-center shadow-inner shadow-green-500/10">
                            <CardHeader className="p-2">
                                <CardTitle className="text-sm font-medium text-green-800 dark:text-green-200">Total Net Profit</CardTitle>
                            </CardHeader>
                            <CardContent className="p-2">
                                <p className="text-3xl font-bold">৳{calculationResults.totals.netProfit.toLocaleString()}</p>
                            </CardContent>
                        </Card>
                         <Card className="p-4 rounded-lg bg-gradient-to-br from-indigo-500/20 to-purple-500/10 text-center shadow-inner shadow-indigo-500/10">
                            <CardHeader className="p-2">
                                <CardTitle className="text-sm font-medium text-indigo-800 dark:text-indigo-200">Total Units Sold</CardTitle>
                            </CardHeader>
                           <CardContent className="p-2">
                                <p className="text-3xl font-bold">{calculationResults.totals.units}</p>
                            </CardContent>
                        </Card>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-lg font-semibold">Per-Product Summary</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4 max-h-96 overflow-y-auto">
                                {calculationResults.perProduct.map(p => (
                                    <div key={p.productId} className="p-4 border rounded-lg bg-background/50">
                                        <h4 className="font-semibold text-primary">{p.name}</h4>
                                        <div className="grid grid-cols-2 gap-2 mt-2 text-sm">
                                            <div><p className="text-muted-foreground">Units Sold:</p> <p className="font-semibold">{p.units}</p></div>
                                            <div><p className="text-muted-foreground">Revenue:</p> <p className="font-semibold">৳{p.revenue.toLocaleString()}</p></div>
                                            <div><p className="text-muted-foreground">COGS:</p> <p className="font-semibold">৳{p.cogs.toLocaleString()}</p></div>
                                            <div><p className="text-muted-foreground">Net Profit:</p> <p className="font-bold text-green-500">৳{p.netProfit.toLocaleString()}</p></div>
                                        </div>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                         <Card>
                             <CardHeader>
                                <CardTitle className="text-lg font-semibold">Profit Contribution</CardTitle>
                                <CardDescription>How much each product contributes to the total profit.</CardDescription>
                            </CardHeader>
                            <CardContent>
                               <ChartContainer config={{ netProfit: { label: 'Net Profit' } }} className="w-full h-[250px]">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <RechartsBarChart data={calculationResults.perProduct} layout="vertical" margin={{ left: 20, right: 20 }}>
                                            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                                            <XAxis type="number" tickFormatter={(value) => `৳${Number(value) / 1000}k`} />
                                            <YAxis dataKey="name" type="category" width={80} tick={{ fontSize: 12 }}/>
                                            <Tooltip
                                                cursor={{ fill: 'hsl(var(--muted))' }}
                                                content={<ChartTooltipContent formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />}
                                            />
                                            <Bar dataKey="netProfit" name="Net Profit" fill="hsl(var(--chart-2))" radius={[0, 4, 4, 0]} />
                                        </RechartsBarChart>
                                    </ResponsiveContainer>
                                </ChartContainer>
                            </CardContent>
                        </Card>
                    </div>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg font-semibold">Profit Analysis Line Items</CardTitle>
                            <CardDescription>Detailed profit breakdown for each order line item.</CardDescription>
                        </CardHeader>
                        <CardContent>
                             <div className="relative max-h-[60vh] overflow-auto">
                                <Table>
                                    <TableHeader className="sticky top-0 z-10 bg-card/80 backdrop-blur-sm">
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
                                                <TableCell className="font-mono text-xs">{row.orderId}</TableCell>
                                                <TableCell>{new Date(row.date).toLocaleDateString()}</TableCell>
                                                <TableCell>{row.product}</TableCell>
                                                <TableCell className="text-right">{row.qty}</TableCell>
                                                <TableCell className="text-right">৳{row.lineRevenue.toLocaleString()}</TableCell>
                                                <TableCell className="text-right">৳{row.lineCOGS.toLocaleString()}</TableCell>
                                                <TableCell className="text-right font-semibold text-green-500">৳{row.lineNetProfit.toLocaleString()}</TableCell>
                                                <TableCell className="text-right font-semibold">{row.netMargin.toFixed(2)}%</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </>
            )}

        </div>
    )
}
