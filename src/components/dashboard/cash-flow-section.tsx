

'use client';
import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PlusCircle, Trash2, Edit, Save, XCircle, Filter, Banknote, FileSpreadsheet, Search, Copy, Calendar as CalendarIcon } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { CashTransaction, Supplier } from '@/types';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import * as XLSX from 'xlsx';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { AppCalendar } from '@/components/ui/app-calendar';
import { format, subDays } from 'date-fns';


type CashFlowSectionProps = {
  transactions: CashTransaction[];
};

export default function CashFlowSection({ transactions }: CashFlowSectionProps) {
  const [newTransaction, setNewTransaction] = useState({ amount: '', memo: '', type: 'reserve' as 'reserve' | 'withdraw' });
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<CashTransaction> | null>(null);
  const [filter, setFilter] = useState<'all' | 'reserve' | 'withdraw' | 'supplier_payment' | 'manual_expense'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const { toast } = useToast();
  const [isExportPopoverOpen, setIsExportPopoverOpen] = useState(false);
  const [exportDateRange, setExportDateRange] = useState<DateRange | undefined>({ from: subDays(new Date(), 30), to: new Date() });
  
  const getSourceId = (transaction: CashTransaction): string => {
        if (transaction.orderId) {
            const order = transaction.memo.match(/#(\d+)/);
            return order ? `#${order[1]}`: `#${transaction.orderId.slice(-6)}`;
        }
        if (transaction.expenseId && transaction.memo.toLowerCase().includes('manual expense')) return `#EXP${transaction.expenseId.slice(-6).toUpperCase()}`;
        if (transaction.expenseId && transaction.memo.toLowerCase().includes('payment')) return `#PAY${transaction.expenseId.slice(-6).toUpperCase()}`;
        if (transaction.purchaseReceiptId) return `#RCPT${transaction.purchaseReceiptId.slice(-6).toUpperCase()}`;
        return 'N/A';
    };

  const filteredTransactions = useMemo(() => {
    let sortedTransactions = [...transactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    
    if (filter !== 'all') {
      sortedTransactions = sortedTransactions.filter(t => t.type === filter);
    }
    
    if (searchQuery) {
        const lowercasedQuery = searchQuery.toLowerCase();
        sortedTransactions = sortedTransactions.filter(t => 
            t.memo.toLowerCase().includes(lowercasedQuery) ||
            getSourceId(t).toLowerCase().includes(lowercasedQuery)
        );
    }

    return sortedTransactions;
  }, [transactions, filter, searchQuery]);

  const cashBalance = useMemo(() => {
    return transactions.reduce((balance, t) => {
        if (t.type === 'reserve') {
            return balance + t.amount;
        }
        if (['withdraw', 'supplier_payment', 'manual_expense'].includes(t.type)) {
            return balance - t.amount;
        }
        return balance;
    }, 0);
  }, [transactions]);


  const handleAddTransaction = async () => {
    const amount = parseFloat(newTransaction.amount);
    if (!amount || isNaN(amount)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please enter a valid amount.' });
      return;
    }
    const newTransactionData: Omit<CashTransaction, 'id'> = { 
        date: new Date().toISOString().split('T')[0], 
        amount, 
        memo: newTransaction.memo, 
        type: newTransaction.type 
    };

    await addDoc(collection(db, "cashTransactions"), newTransactionData);

    setNewTransaction({ amount: '', memo: '', type: 'reserve' });
    toast({ title: 'Success', description: 'Transaction added successfully.' });
  };
  
  const handleDelete = async (id: string) => {
    await deleteDoc(doc(db, "cashTransactions", id));
    toast({ variant: 'destructive', title: "Deleted", description: "Transaction has been removed." });
  };

  const handleEdit = (transaction: CashTransaction) => {
    setEditingRowId(transaction.id);
    setCurrentRowData(transaction);
  };

  const handleCancel = () => {
    setEditingRowId(null);
    setCurrentRowData(null);
  };

  const handleSave = async () => {
      if (!currentRowData || !editingRowId) return;
      const { id, ...dataToSave } = currentRowData as CashTransaction;
      await setDoc(doc(db, "cashTransactions", id), dataToSave);
      
      setEditingRowId(null);
      setCurrentRowData(null);
      toast({ title: "Success", description: "Transaction updated successfully." });
  };

  const handleChange = (field: keyof CashTransaction, value: any) => {
      if (!currentRowData) return;
      setCurrentRowData({ ...currentRowData, [field]: value });
  };

  
    const handleExportExcel = () => {
        let transactionsToExport = filteredTransactions;
        if (exportDateRange?.from && exportDateRange?.to) {
            transactionsToExport = transactionsToExport.filter(t => {
                const tDate = new Date(t.date);
                return tDate >= exportDateRange.from! && tDate <= exportDateRange.to!;
            });
        }
        
        const dataToExport = transactionsToExport.map(t => ({
            Date: new Date(t.date).toLocaleDateString('en-CA'),
            Type: t.type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
            Memo: t.memo,
            'Source / Ref ID': getSourceId(t),
            Amount: t.type === 'reserve' ? t.amount : -t.amount,
        }));

        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'CashFlow');
        XLSX.writeFile(workbook, `cash_flow_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast({ title: 'Export Successful', description: 'Cash flow data has been exported to Excel.' });
        setIsExportPopoverOpen(false);
    };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Copied!", description: `${text} copied to clipboard.` });
  };


  const renderCell = (transaction: CashTransaction, field: keyof CashTransaction | 'sourceId') => {
    const isEditing = editingRowId === transaction.id;

    if (field === 'sourceId') {
        const id = getSourceId(transaction);
        if (id === 'N/A') return <span className="text-xs text-muted-foreground">{id}</span>;
        return (
            <Button variant="ghost" size="sm" className="font-mono text-xs h-auto p-1" onClick={() => handleCopy(id)}>
                {id} <Copy className="ml-2 h-3 w-3"/>
            </Button>
        );
    }
    
    const value = isEditing && currentRowData ? currentRowData[field] : transaction[field];

    if (isEditing) {
        if (field === 'amount') return <Input type="number" value={value as number} onChange={(e) => handleChange('amount', parseFloat(e.target.value) || 0)} className="h-8" />;
        if (field === 'memo') return <Input value={value as string} onChange={(e) => handleChange('memo', e.target.value)} className="h-8" />;
        if (field === 'date') return <Input type="date" value={value as string} onChange={(e) => handleChange('date', e.target.value)} className="h-8" />;
        if (field === 'type') return (
            <Select value={value as any} onValueChange={val => handleChange('type', val)} disabled={transaction.type === 'supplier_payment' || transaction.orderId !== undefined || transaction.expenseId !== undefined || transaction.purchaseReceiptId !== undefined}>
                <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="reserve">Reserve</SelectItem>
                    <SelectItem value="withdraw">Withdraw</SelectItem>
                </SelectContent>
            </Select>
        );
    }

    if (field === 'amount') return `BDT ${Number(value).toLocaleString()}`;
    if (field === 'date') return new Date(value as string).toLocaleDateString('en-CA');
    if (field === 'type') {
      let colorClass = '';
      if (value === 'reserve') colorClass = 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300';
      else if (value === 'withdraw') colorClass = 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300';
      else if (value === 'supplier_payment') colorClass = 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300';
       else if (value === 'manual_expense') colorClass = 'bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300';
      
      return (
        <span className={`capitalize px-2 py-1 text-xs font-medium rounded-full ${colorClass}`}>
            { (value as string).replace(/_/g, ' ')}
        </span>
      );
    }
    return value;
  };

  return (
    <>
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center">
            <div>
                 <CardTitle>Cash Balance Transactions</CardTitle>
                 <CardDescription>Manage reserve and withdraw transactions for your cash balance.</CardDescription>
            </div>
            <div className="mt-4 sm:mt-0 text-left sm:text-right">
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <Banknote className="h-4 w-4"/>
                    Current Cash Balance
                </p>
                <p className={cn("text-3xl font-bold", cashBalance >= 0 ? "text-green-600" : "text-destructive")}>
                    BDT {cashBalance.toLocaleString()}
                </p>
            </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col sm:flex-row items-center gap-4 mb-6 p-4 border rounded-lg">
          <Select value={newTransaction.type} onValueChange={(val: 'reserve' | 'withdraw') => setNewTransaction({ ...newTransaction, type: val })}>
              <SelectTrigger className="w-full sm:w-[180px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                  <SelectItem value="reserve">Reserve</SelectItem>
                  <SelectItem value="withdraw">Withdraw</SelectItem>
              </SelectContent>
          </Select>
          <Input
            type="number"
            placeholder="Amount"
            value={newTransaction.amount}
            onChange={(e) => setNewTransaction({ ...newTransaction, amount: e.target.value })}
            className="flex-grow"
          />
          <Textarea
            placeholder="Memo (optional)"
            value={newTransaction.memo}
            onChange={(e) => setNewTransaction({ ...newTransaction, memo: e.target.value })}
            className="flex-grow min-h-[40px]"
            rows={1}
          />
          <Button onClick={handleAddTransaction} className="w-full sm:w-auto">
            <PlusCircle className="mr-2 h-4 w-4" /> Add Transaction
          </Button>
        </div>
        <div className="mb-4 flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-2 w-full">
                <Select value={filter} onValueChange={(value) => setFilter(value as any)}>
                    <SelectTrigger className="w-full sm:w-[240px]">
                        <div className="flex items-center gap-2">
                            <Filter className="h-4 w-4 text-muted-foreground" />
                            <SelectValue />
                        </div>
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Transactions</SelectItem>
                        <SelectItem value="reserve">Inflow (Reserve)</SelectItem>
                        <SelectItem value="withdraw">Outflow (Withdraw)</SelectItem>
                        <SelectItem value="supplier_payment">Outflow (Supplier Payments)</SelectItem>
                        <SelectItem value="manual_expense">Outflow (Manual & COGS Expenses)</SelectItem>
                    </SelectContent>
                </Select>
                <div className="relative w-full sm:flex-grow">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search memo or ID..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-8"
                    />
                </div>
            </div>
            <Popover open={isExportPopoverOpen} onOpenChange={setIsExportPopoverOpen}>
                <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full sm:w-auto flex-shrink-0">
                        <FileSpreadsheet className="mr-2 h-4 w-4" /> Export to Excel
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                    <div className="p-4 space-y-2">
                        <h4 className="font-medium leading-none">Export Options</h4>
                        <p className="text-sm text-muted-foreground">Select a date range for your export.</p>
                        <AppCalendar
                            mode="range"
                            selected={exportDateRange}
                            onSelect={setExportDateRange}
                        />
                        <Button onClick={handleExportExcel} size="sm" className="w-full">
                            <FileSpreadsheet className="mr-2 h-4 w-4"/> Confirm Export
                        </Button>
                    </div>
                </PopoverContent>
            </Popover>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Memo</TableHead>
                <TableHead>Source / Ref ID</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-[100px] text-right"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTransactions.map((transaction) => (
                <TableRow key={transaction.id}>
                  <TableCell>{renderCell(transaction, 'date')}</TableCell>
                  <TableCell>{renderCell(transaction, 'type')}</TableCell>
                  <TableCell>{renderCell(transaction, 'memo')}</TableCell>
                  <TableCell>{renderCell(transaction, 'sourceId')}</TableCell>
                  <TableCell className="text-right">{renderCell(transaction, 'amount')}</TableCell>
                  <TableCell className="text-right">
                     {editingRowId === transaction.id ? (
                        <div className="flex items-center gap-1 justify-end">
                            <Button variant="ghost" size="icon" onClick={handleSave}><Save className="h-4 w-4 text-green-600" /></Button>
                            <Button variant="ghost" size="icon" onClick={handleCancel}><XCircle className="h-4 w-4 text-red-600" /></Button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-1 justify-end">
                          {transaction.type !== 'supplier_payment' && transaction.orderId === undefined && transaction.expenseId === undefined && transaction.purchaseReceiptId === undefined &&(
                            <>
                              <Button variant="ghost" size="icon" onClick={() => handleEdit(transaction)}><Edit className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" onClick={() => handleDelete(transaction.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                            </>
                          )}
                        </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
    </>
  );
}
