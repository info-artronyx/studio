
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
import { Calendar as CalendarIcon, Package, DollarSign, TrendingUp, TrendingDown, Percent, FileDown, Check, ChevronsUpDown, Search, BarChart3, Loader2, FileText } from 'lucide-react';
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
    const chartContainerRef = useRef<HTMLDivElement>(null);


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
            if (!order.items || !Array.isArray(order.items)) return false;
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
            netProfit: 0,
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
            // Header
            doc.setFillColor(17, 24, 39); // dark gray
            doc.rect(0, 0, doc.internal.pageSize.getWidth(), 40, 'F');
            doc.setFontSize(22);
            doc.setTextColor(255);
            doc.setFont("helvetica", "bold");
            doc.text("Product Profitability Report", doc.internal.pageSize.getWidth() / 2, 25, { align: 'center' });
            
            doc.setFontSize(11);
            doc.setTextColor(200);
            doc.setFont("helvetica", "normal");
            doc.text(`Date Range: ${fromDate} to ${toDate}`, doc.internal.pageSize.getWidth() / 2, 32, { align: 'center' });

            // Summary Infographics
            doc.setFontSize(14);
            doc.setTextColor(17, 24, 39);
            doc.text("Aggregated Totals", 14, 55);

            const summaryItems = [
                { title: "Total Revenue", value: `BDT ${totals.revenue.toLocaleString()}`, color: "#10B981" },
                { title: "Total COGS", value: `BDT ${totals.cogs.toLocaleString()}`, color: "#F59E0B" },
                { title: "Total Net Profit", value: `BDT ${totals.netProfit.toLocaleString()}`, color: "#3B82F6" },
                { title: "Total Units Sold", value: `${totals.units}`, color: "#8B5CF6" },
            ];

            let startY = 65;
            summaryItems.forEach((item, index) => {
                doc.setFillColor(item.color);
                doc.roundedRect(14, startY + (index * 20), 180, 15, 3, 3, 'F');
                doc.setTextColor(255);
                doc.setFontSize(12);
                doc.text(item.title, 20, startY + (index * 20) + 9);
                doc.setFont("helvetica", "bold");
                doc.text(item.value, 190, startY + (index * 20) + 9, { align: 'right' });
                doc.setFont("helvetica", "normal");
            });

            // Bar Chart
            const chartElement = chartContainerRef.current;
            if (chartElement) {
                const canvas = await html2canvas(chartElement, { scale: 2, backgroundColor: null });
                const imgData = canvas.toDataURL('image/png');
                if (imgData && imgData.length > 10) {
                    doc.addImage(imgData, 'PNG', 14, 150, 180, 90);
                }
            }
            
            // --- Page 2: Per-Product Summary ---
            if (rows.length > 0) {
                doc.addPage();
                doc.setFillColor(17, 24, 39);
                doc.rect(0, 0, doc.internal.pageSize.getWidth(), 20, 'F');
                doc.setFontSize(18);
                doc.setTextColor(255);
                doc.text("Per-Product & Line Item Details", 14, 13);
                
                (doc as any).autoTable({
                    startY: 28,
                    head: [['Product', 'Units Sold', 'Revenue', 'COGS', 'Net Profit']],
                    body: perProduct.map(p => [p.name, p.units, `BDT ${p.revenue.toLocaleString()}`, `BDT ${p.cogs.toLocaleString()}`, `BDT ${p.netProfit.toLocaleString()}`]),
                    theme: 'striped',
                    headStyles: { fillColor: [59, 130, 246] },
                });

                (doc as any).autoTable({
                    startY: (doc as any).lastAutoTable.finalY + 10,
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
                     <h2 className="text-3xl font-bold tracking-tight text-primary flex items-center gap-2" style={{ textShadow: '0 0 10px hsl(var(--primary)/0.3)' }}>
                        <BarChart3 className="h-8 w-8" />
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
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="relative p-6 rounded-2xl bg-gradient-to-br from-blue-900/80 to-blue-600/80 text-white shadow-2xl shadow-blue-500/30 overflow-hidden">
                            <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-white/10"></div>
                            <TrendingUp className="h-8 w-8 mb-4 text-white/50" />
                            <CardTitle className="text-sm font-medium text-white/80">Total Revenue</CardTitle>
                            <p className="text-4xl font-bold mt-1">৳{calculationResults.totals.revenue.toLocaleString()}</p>
                        </div>
                         <div className="relative p-6 rounded-2xl bg-gradient-to-br from-yellow-800/80 to-yellow-500/80 text-white shadow-2xl shadow-yellow-500/30 overflow-hidden">
                            <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-white/10"></div>
                            <TrendingDown className="h-8 w-8 mb-4 text-white/50" />
                            <CardTitle className="text-sm font-medium text-white/80">Total COGS</CardTitle>
                            <p className="text-4xl font-bold mt-1">৳{calculationResults.totals.cogs.toLocaleString()}</p>
                        </div>
                        <div className="relative p-6 rounded-2xl bg-gradient-to-br from-green-800/80 to-green-500/80 text-white shadow-2xl shadow-green-500/30 overflow-hidden">
                            <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-white/10"></div>
                            <DollarSign className="h-8 w-8 mb-4 text-white/50" />
                            <CardTitle className="text-sm font-medium text-white/80">Total Net Profit</CardTitle>
                            <p className="text-4xl font-bold mt-1">৳{calculationResults.totals.netProfit.toLocaleString()}</p>
                        </div>
                        <div className="relative p-6 rounded-2xl bg-gradient-to-br from-purple-800/80 to-purple-500/80 text-white shadow-2xl shadow-purple-500/30 overflow-hidden">
                            <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-white/10"></div>
                            <Package className="h-8 w-8 mb-4 text-white/50" />
                            <CardTitle className="text-sm font-medium text-white/80">Total Units Sold</CardTitle>
                            <p className="text-4xl font-bold mt-1">{calculationResults.totals.units}</p>
                        </div>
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
                         <Card ref={chartContainerRef}>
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
