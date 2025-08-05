
'use client';
import { useState, useMemo } from 'react';
import { format, subDays } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarIcon, DollarSign, Package, TrendingUp, TrendingDown, Percent } from 'lucide-react';
import type { Order, Expense } from '@/types';

type SummaryReportDialogProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  orders: Order[];
  expenses: Expense[];
};

export default function SummaryReportDialog({ isOpen, onOpenChange, orders, expenses }: SummaryReportDialogProps) {
    const [dateRange, setDateRange] = useState<{from: Date | undefined, to: Date | undefined}>({
        from: subDays(new Date(), 30),
        to: new Date(),
    });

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
        
        return {
            totalOrders: filteredOrders.length,
            totalSales,
            totalProfit: totalProfitFromOrders,
            totalExpenses,
            netProfit,
            netProfitMargin,
        }
    }, [filteredOrders, filteredExpenses]);

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Summarized Data Report</DialogTitle>
                    <DialogDescription>
                        A summary of your sales and expenses for the selected date range.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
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
                        <PopoverContent className="w-auto p-0" align="start">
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
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
