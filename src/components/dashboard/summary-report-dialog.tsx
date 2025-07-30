'use client';
import { useState, useMemo, useRef } from 'react';
import { format, subMonths, startOfMonth, endOfMonth } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarIcon, FileDown } from 'lucide-react';
import type { Order, Expense } from '@/types';
import { AreaChart, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Area, Bar, Legend } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

type SummaryReportDialogProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  orders: Order[];
  expenses: Expense[];
};

type MonthlySummary = {
  month: string;
  totalSales: number;
  itemCount: number;
  totalExpenses: number;
  totalProfit: number;
};

export default function SummaryReportDialog({ isOpen, onOpenChange, orders, expenses }: SummaryReportDialogProps) {
  const [dateRange, setDateRange] = useState({
    from: startOfMonth(subMonths(new Date(), 5)), // Default to last 6 months
    to: endOfMonth(new Date()),
  });
  const reportRef = useRef<HTMLDivElement>(null);

  const summaryData = useMemo(() => {
    const filteredOrders = orders.filter(order => {
      const orderDate = new Date(order.date);
      return orderDate >= dateRange.from && orderDate <= dateRange.to;
    });

    const filteredExpenses = expenses.filter(expense => {
      const expenseDate = new Date(expense.date);
      return expenseDate >= dateRange.from && expenseDate <= dateRange.to;
    });

    const monthlyData: { [key: string]: MonthlySummary } = {};

    filteredOrders.forEach(order => {
      const month = format(new Date(order.date), 'MMM yyyy');
      if (!monthlyData[month]) {
        monthlyData[month] = { month, totalSales: 0, itemCount: 0, totalExpenses: 0, totalProfit: 0 };
      }
      monthlyData[month].totalSales += order.sellPrice;
      monthlyData[month].itemCount += order.items.reduce((sum, item) => sum + item.quantity, 0);
      monthlyData[month].totalProfit += order.profit;
    });

    filteredExpenses.forEach(expense => {
      const month = format(new Date(expense.date), 'MMM yyyy');
      if (!monthlyData[month]) {
        monthlyData[month] = { month, totalSales: 0, itemCount: 0, totalExpenses: 0, totalProfit: 0 };
      }
      monthlyData[month].totalExpenses += expense.amount;
    });

    // Adjust profit for expenses
    Object.keys(monthlyData).forEach(month => {
        monthlyData[month].totalProfit -= monthlyData[month].totalExpenses;
    });

    return Object.values(monthlyData).sort((a, b) => new Date(a.month).getTime() - new Date(b.month).getTime());
  }, [orders, expenses, dateRange]);

  const handleDownloadPdf = async () => {
    const reportElement = reportRef.current;
    if (!reportElement) return;

    const canvas = await html2canvas(reportElement, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff'
    });
    
    const imgData = canvas.toDataURL('image/png');
    
    const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [canvas.width, canvas.height]
    });

    pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
    pdf.save(`summary-report-${format(dateRange.from, 'yyyy-MM-dd')}-to-${format(dateRange.to, 'yyyy-MM-dd')}.pdf`);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Summarized Data Report</DialogTitle>
          <DialogDescription>
            Select a date range to view a summary of sales, expenses, and profit.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-4 py-4">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                id="date"
                variant={"outline"}
                className="w-[300px] justify-start text-left font-normal"
              >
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
              <Calendar
                initialFocus
                mode="range"
                defaultMonth={dateRange?.from}
                selected={dateRange}
                onSelect={(range) => setDateRange(range || { from: new Date(), to: new Date() })}
                numberOfMonths={2}
              />
            </PopoverContent>
          </Popover>
          <Button onClick={handleDownloadPdf}>
            <FileDown className="mr-2 h-4 w-4" />
            Download PDF
          </Button>
        </div>

        <div ref={reportRef} className="p-4 bg-white">
            <h3 className="text-lg font-semibold mb-4 text-center text-black">
                Summary Report ({format(dateRange.from, "MMM dd, yyyy")} - {format(dateRange.to, "MMM dd, yyyy")})
            </h3>
          {summaryData.length > 0 ? (
            <div className="space-y-8">
              <div>
                <h4 className="font-semibold mb-2 text-center text-black">Sales & Profit</h4>
                <ChartContainer config={{}} className="w-full h-[300px]">
                    <AreaChart data={summaryData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="month" tick={{ fill: '#000' }} />
                        <YAxis tickFormatter={(value) => `BDT ${value/1000}k`} tick={{ fill: '#000' }} />
                        <Tooltip content={<ChartTooltipContent formatter={(value) => `BDT ${Number(value).toLocaleString()}`} />} />
                        <Legend />
                        <Area type="monotone" dataKey="totalSales" name="Total Sales" stackId="1" stroke="#8884d8" fill="#8884d8" />
                        <Area type="monotone" dataKey="totalProfit" name="Total Profit" stackId="1" stroke="#82ca9d" fill="#82ca9d" />
                    </AreaChart>
                </ChartContainer>
              </div>

              <div>
                <h4 className="font-semibold mb-2 text-center text-black">Items Sold & Expenses</h4>
                 <ChartContainer config={{}} className="w-full h-[300px]">
                    <BarChart data={summaryData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="month" tick={{ fill: '#000' }} />
                        <YAxis yAxisId="left" orientation="left" stroke="#ff7300" tickFormatter={(value) => `${value}`} tick={{ fill: '#000' }}/>
                        <YAxis yAxisId="right" orientation="right" stroke="#387908" tickFormatter={(value) => `BDT ${value/1000}k`} tick={{ fill: '#000' }}/>
                        <Tooltip content={<ChartTooltipContent formatter={(value, name) => name === 'itemCount' ? value : `BDT ${Number(value).toLocaleString()}`} />} />
                        <Legend />
                        <Bar yAxisId="left" dataKey="itemCount" name="Items Sold" fill="#ff7300" />
                        <Bar yAxisId="right" dataKey="totalExpenses" name="Expenses" fill="#387908" />
                    </BarChart>
                </ChartContainer>
              </div>
            </div>
          ) : (
            <div className="text-center text-muted-foreground py-16">
              <p>No data available for the selected date range.</p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
