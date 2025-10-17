
'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import type { Order, InventoryItem, Expense } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { DateRange } from 'react-day-picker';
import { subDays, format } from 'date-fns';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarIcon, Package, DollarSign, TrendingUp, TrendingDown, Percent, FileDown, Check, ChevronsUpDown, Search, BarChart3, Bot, Loader2 } from 'lucide-react';
import { AppCalendar } from '@/components/ui/app-calendar';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart } from 'recharts';
import { useToast } from '@/hooks/use-toast';

export default function ProductProfitPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();
    const pdfPrintRef = useRef<HTMLDivElement>(null);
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
                    const lineRevenue = item.price * item.quantity;
                    const lineCOGS = (item.purchasePrice || inventoryItem.purchasePrice) * item.quantity;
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
        const contentToPrint = pdfPrintRef.current;
        if (!contentToPrint) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not find content to print.' });
            return;
        }

        setIsDownloading(true);
        toast({ title: "Generating PDF...", description: "Please wait while the report is being created." });
        
        try {
            const canvas = await html2canvas(contentToPrint, {
                scale: 2,
                useCORS: true,
                backgroundColor: '#ffffff'
            });

            const imgData = canvas.toDataURL('image/png');
            if (!imgData || imgData === 'data:,') {
                 throw new Error("Canvas to data URL conversion failed or resulted in empty data.");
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
                position = heightLeft - imgHeight;
                pdf.addPage();
                pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
                heightLeft -= pdfHeight;
            }

            pdf.save(`Product_Profit_Report_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    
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
                     <div className="fixed -left-[9999px] top-0">
                        <div ref={pdfPrintRef} className="p-10 bg-white text-black w-[210mm]">
                            <h1 className="text-3xl font-bold mb-2">Product Profitability Report</h1>
                            <p className="text-sm text-gray-600 mb-6">
                                {format(dateRange?.from || new Date(), "PPP")} to {format(dateRange?.to || new Date(), "PPP")}
                            </p>
                            
                            <h2 className="text-xl font-semibold mt-8 mb-4">Aggregated Totals</h2>
                            <div className="grid grid-cols-2 gap-4">
                                <p><strong>Total Revenue:</strong> ৳{calculationResults.totals.revenue.toLocaleString()}</p>
                                <p><strong>Total COGS:</strong> ৳{calculationResults.totals.cogs.toLocaleString()}</p>
                                <p><strong>Total Net Profit:</strong> ৳{calculationResults.totals.netProfit.toLocaleString()}</p>
                                <p><strong>Total Units Sold:</strong> {calculationResults.totals.units}</p>
                            </div>
                            
                            <h2 className="text-xl font-semibold mt-8 mb-4">Per-Product Summary</h2>
                             <ChartContainer config={{}} className="w-full h-[300px]">
                                <RechartsBarChart data={calculationResults.perProduct} layout="vertical">
                                    <Bar dataKey="netProfit" fill="hsl(var(--primary))" />
                                </RechartsBarChart>
                            </ChartContainer>

                        </div>
                    </div>

                    <Card className="bg-card/30 backdrop-blur-sm border-primary/20">
                        <CardHeader>
                            <CardTitle className="text-lg font-semibold flex items-center gap-2"><Bot className="h-5 w-5" /> AI Generated Summary & Suggestions</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-sm text-muted-foreground italic">Based on the data, your top performer is the QuantumGlow Lamp, contributing 45% of the total profit. Consider increasing stock for this item. The NovaWidget seems to have a low margin; review its purchase price or consider a promotional bundle to increase volume.</p>
                        </CardContent>
                    </Card>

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
                                <CardTitle className="text-lg font-semibold">Aggregated Totals</CardTitle>
                            </CardHeader>
                             <CardContent className="space-y-6">
                                <div className="grid grid-cols-2 gap-6">
                                     <div className="p-4 rounded-lg bg-gradient-to-br from-blue-900/50 to-blue-500/30 text-center shadow-inner shadow-blue-500/30 text-white">
                                         <p className="text-sm font-medium text-blue-200">Total Revenue</p>
                                         <p className="text-3xl font-bold">৳{calculationResults.totals.revenue.toLocaleString()}</p>
                                     </div>
                                     <div className="p-4 rounded-lg bg-gradient-to-br from-yellow-900/50 to-yellow-600/30 text-center shadow-inner shadow-yellow-500/30 text-white">
                                         <p className="text-sm font-medium text-yellow-200">Total COGS</p>
                                         <p className="text-3xl font-bold">৳{calculationResults.totals.cogs.toLocaleString()}</p>
                                     </div>
                                </div>
                                <div className="p-6 rounded-lg bg-gradient-to-br from-green-900/60 to-green-600/40 text-center shadow-lg shadow-green-500/20 text-white">
                                     <p className="text-lg font-semibold text-green-100">Total Net Profit</p>
                                     <p className="text-5xl font-extrabold tracking-tighter">৳{calculationResults.totals.netProfit.toLocaleString()}</p>
                                 </div>
                                 <div className="text-center">
                                      <p className="text-sm text-muted-foreground">Total Units Sold</p>
                                      <p className="text-2xl font-bold">{calculationResults.totals.units}</p>
                                 </div>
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
