
'use client';
import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, Filter, Banknote, FileSpreadsheet, Search, Copy, Calendar as CalendarIcon, AlertTriangle } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { CashTransaction } from '@/types';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import * as XLSX from 'xlsx';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { AppCalendar } from '@/components/ui/app-calendar';
import { format, subDays } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { 
    AlertDialog, 
    AlertDialogAction, 
    AlertDialogCancel, 
    AlertDialogContent, 
    AlertDialogDescription, 
    AlertDialogFooter, 
    AlertDialogHeader, 
    AlertDialogTitle 
} from '@/components/ui/alert-dialog';

type CashFlowSectionProps = {
  transactions: CashTransaction[];
};

export default function CashFlowSection({ transactions }: CashFlowSectionProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [newTransaction, setNewTransaction] = useState({ amount: '', memo: '', type: 'inflow' as 'inflow' | 'outflow' });
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<CashTransaction> | null>(null);
  const [filter, setFilter] = useState<'all' | 'inflow' | 'outflow' | 'reserve' | 'withdraw' | 'supplier_payment' | 'manual_expense'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Double Confirmation States
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [txToPurgeId, setTxToPurgeId] = useState<string | null>(null);
  
  useEffect(() => {
    if (searchParams.get('add-transaction') === 'true') {
      setIsAddDialogOpen(true);
      const params = new URLSearchParams(searchParams.toString());
      params.delete('add-transaction');
      router.replace(`?${params.toString()}`);
    }
  }, [searchParams, router]);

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
    let sorted = [...transactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    if (filter !== 'all') sorted = sorted.filter(t => t.type === filter);
    if (searchQuery) {
        const q = searchQuery.toLowerCase();
        sorted = sorted.filter(t => t.memo.toLowerCase().includes(q) || getSourceId(t).toLowerCase().includes(q));
    }
    return sorted;
  }, [transactions, filter, searchQuery]);

  const cashBalance = useMemo(() => {
    return transactions.reduce((balance, t) => {
        if (t.type === 'reserve' || t.type === 'inflow') return balance + t.amount;
        if (['withdraw', 'supplier_payment', 'manual_expense', 'outflow'].includes(t.type)) return balance - t.amount;
        return balance;
    }, 0);
  }, [transactions]);

  const handleAddTransaction = async () => {
    const amount = parseFloat(newTransaction.amount);
    if (!amount || isNaN(amount)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Invalid amount.' });
      return;
    }
    const data: Omit<CashTransaction, 'id'> = { 
        date: new Date().toISOString().split('T')[0], 
        amount, 
        memo: newTransaction.memo, 
        type: newTransaction.type 
    };
    await addDoc(collection(db, "cashTransactions"), data);
    setNewTransaction({ amount: '', memo: '', type: 'inflow' });
    setIsAddDialogOpen(false);
    toast({ title: 'Success' });
  };
  
  const handleDelete = async (id: string) => {
    await deleteDoc(doc(db, "cashTransactions", id));
    toast({ variant: 'destructive', title: "Deleted" });
  };

  const handleSave = async () => {
      if (!currentRowData || !editingRowId) return;
      await setDoc(doc(db, "cashTransactions", editingRowId), currentRowData as CashTransaction);
      setEditingRowId(null);
      setCurrentRowData(null);
      toast({ title: "Success" });
  };

  const handleChange = (field: keyof CashTransaction, value: any) => {
      if (!currentRowData) return;
      setCurrentRowData({ ...currentRowData, [field]: value });
  };

  const handleExportExcel = () => {
        const worksheet = XLSX.utils.json_to_sheet(filteredTransactions.map(t => ({
            Date: t.date,
            Type: t.type,
            Memo: t.memo,
            Ref: getSourceId(t),
            Amount: (t.type === 'reserve' || t.type === 'inflow') ? t.amount : -t.amount,
        })));
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'CashFlow');
        XLSX.writeFile(workbook, `cash_flow_${Date.now()}.xlsx`);
    };

  const renderCell = (transaction: CashTransaction, field: keyof CashTransaction | 'sourceId') => {
    const isEditing = editingRowId === transaction.id;
    if (field === 'sourceId') {
        const id = getSourceId(transaction);
        return <span className="font-mono text-[10px] opacity-60">{id}</span>;
    }
    const value = isEditing && currentRowData ? currentRowData[field] : transaction[field];
    if (isEditing) {
        if (field === 'amount') return <Input type="number" value={value as number} onChange={(e) => handleChange('amount', parseFloat(e.target.value))} className="h-8" />;
        if (field === 'memo') return <Input value={value as string} onChange={(e) => handleChange('memo', e.target.value)} className="h-8" />;
        if (field === 'date') return <Input type="date" value={value as string} onChange={(e) => handleChange('date', e.target.value)} className="h-8" />;
    }
    if (field === 'amount') return `৳${Number(value).toLocaleString()}`;
    if (field === 'date') return format(new Date(value as string), 'dd MMM yyyy');
    if (field === 'type') {
      const colors: any = { reserve: 'bg-green-500/10 text-green-600', inflow: 'bg-emerald-500/10 text-emerald-600', withdraw: 'bg-red-500/10 text-red-600', outflow: 'bg-rose-500/10 text-rose-600', supplier_payment: 'bg-amber-500/10 text-amber-600', manual_expense: 'bg-blue-500/10 text-blue-600' };
      return <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest", colors[value as string])}>{ (value as string).replace(/_/g, ' ')}</span>;
    }
    return value;
  };

  return (
    <>
    <Card className="rounded-[5px]">
      <CardHeader className="flex flex-row items-center justify-between">
        <div><CardTitle>Cash Ledger</CardTitle><CardDescription>Reserve and liquidity tracking.</CardDescription></div>
        <div className="flex flex-col items-end">
            <p className="text-[10px] font-black uppercase opacity-40">All-Time Balance</p>
            <p className={cn("text-2xl font-black tracking-tighter", cashBalance >= 0 ? "text-emerald-600" : "text-destructive")}>৳{cashBalance.toLocaleString()}</p>
            <Button size="sm" onClick={() => setIsAddDialogOpen(true)} className="mt-2 rounded-[5px]"><PlusCircle className="h-4 w-4 mr-1.5" /> Transaction</Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-2 w-full">
                <Select value={filter} onValueChange={(v) => setFilter(v as any)}>
                    <SelectTrigger className="w-full sm:w-[240px] rounded-[5px]"><Filter className="h-4 w-4 mr-2 opacity-50" /><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-[5px]"><SelectItem value="all">All Entries</SelectItem><SelectItem value="inflow">Inflow (Manual)</SelectItem><SelectItem value="outflow">Outflow (Manual)</SelectItem><SelectItem value="reserve">Courier Reserve</SelectItem><SelectItem value="withdraw">Withdrawals</SelectItem></SelectContent>
                </Select>
                <div className="relative w-full"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search ledger..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-8 rounded-[5px]" /></div>
            </div>
            <Button variant="outline" size="sm" onClick={handleExportExcel} className="hidden sm:flex rounded-[5px]"><FileSpreadsheet className="mr-2 h-4 w-4" /> Export</Button>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Memo</TableHead><TableHead>Ref</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody>
              {filteredTransactions.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>{renderCell(t, 'date')}</TableCell>
                  <TableCell>{renderCell(t, 'type')}</TableCell>
                  <TableCell className="font-medium">{renderCell(t, 'memo')}</TableCell>
                  <TableCell>{renderCell(t, 'sourceId')}</TableCell>
                  <TableCell className="text-right font-bold">{renderCell(t, 'amount')}</TableCell>
                  <TableCell className="text-right">
                     {editingRowId === t.id ? (
                        <div className="flex gap-1 justify-end"><Button variant="ghost" size="icon" onClick={handleSave}><Save className="h-4 w-4 text-green-600" /></Button><Button variant="ghost" size="icon" onClick={() => setEditingRowId(null)}><XCircle className="h-4 w-4 text-red-600" /></Button></div>
                    ) : (
                        <div className="flex gap-1 justify-end">
                          {['inflow', 'outflow', 'reserve', 'withdraw'].includes(t.type) ? (
                            <><Button variant="ghost" size="icon" onClick={() => { setEditingRowId(t.id); setCurrentRowData(t); }}><Edit className="h-4 w-4" /></Button><Button variant="ghost" size="icon" onClick={() => { setTxToPurgeId(t.id); setDeleteStep(1); }}><Trash2 className="h-4 w-4 text-destructive" /></Button></>
                          ) : <span className="text-[10px] opacity-30 italic">System Auto</span>}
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

    {/* Double Confirmation Dialog */}
    <AlertDialog open={deleteStep > 0} onOpenChange={(open) => !open && setDeleteStep(0)}>
        <AlertDialogContent className="rounded-[5px] border-none shadow-2xl bg-card/95 backdrop-blur-2xl">
            <AlertDialogHeader>
                <AlertDialogTitle className="font-black uppercase tracking-tight flex items-center gap-2">
                    <AlertTriangle className={cn("h-5 w-5", deleteStep === 2 ? "text-destructive" : "text-amber-500")} />
                    {deleteStep === 1 ? "Confirm Transaction Deletion" : "Final Warning: Absolute Wipe"}
                </AlertDialogTitle>
                <AlertDialogDescription className="text-xs font-medium leading-relaxed">
                    {deleteStep === 1 
                        ? "Are you sure you want to delete this cash transaction? It will affect your total liquid balance." 
                        : "CRITICAL: This is the final step. This transaction record will be permanently erased. Proceed?"}
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="flex flex-row gap-3">
                <AlertDialogCancel onClick={() => setDeleteStep(0)} className="flex-1 rounded-[3px] text-[10px] font-black uppercase h-12">Abort</AlertDialogCancel>
                <AlertDialogAction 
                    onClick={() => {
                        if (deleteStep === 1) setDeleteStep(2);
                        else {
                            handleDelete(txToPurgeId!);
                            setDeleteStep(0);
                            setTxToPurgeId(null);
                        }
                    }} 
                    className={cn("flex-1 rounded-[3px] text-[10px] font-black uppercase h-12", deleteStep === 2 ? "bg-destructive text-white" : "bg-primary text-white")}
                >
                    {deleteStep === 1 ? "Yes, Proceed" : "Execute Wipe"}
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>

    <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-[5px]">
            <DialogHeader><DialogTitle>New Transaction</DialogTitle><DialogDescription>Manual inflow or outflow recording.</DialogDescription></DialogHeader>
            <div className="space-y-4 py-4">
                <div className="space-y-2"><Label>Transaction Type</Label>
                    <Select value={newTransaction.type} onValueChange={(v: any) => setNewTransaction({ ...newTransaction, type: v })}>
                        <SelectTrigger className="rounded-[5px]"><SelectValue /></SelectTrigger>
                        <SelectContent className="rounded-[5px]"><SelectItem value="inflow">Inflow (Cash In)</SelectItem><SelectItem value="outflow">Outflow (Cash Out)</SelectItem></SelectContent>
                    </Select>
                </div>
                <div className="space-y-2"><Label>Amount (BDT)*</Label><Input type="number" value={newTransaction.amount} onChange={e => setNewTransaction({...newTransaction, amount: e.target.value})} className="rounded-[5px]" /></div>
                <div className="space-y-2"><Label>Memo / Reason*</Label><Textarea value={newTransaction.memo} onChange={e => setNewTransaction({...newTransaction, memo: e.target.value})} className="rounded-[5px]" /></div>
            </div>
            <DialogFooter>
                <DialogClose asChild><Button variant="secondary" className="rounded-[5px]">Cancel</Button></DialogClose>
                <Button onClick={handleAddTransaction} className="rounded-[5px]">Confirm Transaction</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
    </>
  );
}
