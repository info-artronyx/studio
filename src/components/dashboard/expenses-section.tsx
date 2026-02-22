
'use client';
import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, FileText, MoreHorizontal, Filter, Search, Loader2, X, XCircle } from 'lucide-react';
import type { Expense } from '@/types';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc, collection, writeBatch, deleteDoc } from 'firebase/firestore';
import ExpenseVoucherDialog from './expense-voucher-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Label } from '../ui/label';
import { ScrollArea } from '../ui/scroll-area';
import { Badge } from '@/components/ui/badge';

const MOCK_USER_NAME = 'Admin';

type ExpensesSectionProps = {
  expenses: Expense[];
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
};

export default function ExpensesSection({ expenses, setExpenses }: ExpensesSectionProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();

  const [newExpense, setNewExpense] = useState<Partial<Omit<Expense, 'id' | 'date'>>>({ 
      amount: undefined, 
      description: '', 
      user: MOCK_USER_NAME, 
      paymentMethod: 'Cash', 
      category: 'General' 
  });

  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [voucherExpense, setVoucherExpense] = useState<Expense | null>(null);
  const [filter, setFilter] = useState<'all' | 'manual' | 'ad_campaign'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (searchParams.get('add-expense') === 'true') {
      setIsAddDialogOpen(true);
      const params = new URLSearchParams(searchParams.toString());
      params.delete('add-expense');
      router.replace(`?${params.toString()}`);
    }
  }, [searchParams, router]);

  const filteredExpenses = useMemo(() => {
    let sortedExpenses = expenses
        .filter(e => e.category !== 'Supplier Payment')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    if (filter !== 'all') {
      if (filter === 'manual') sortedExpenses = sortedExpenses.filter(e => e.category !== 'Advertising Campaign' && e.category !== 'Marketing');
      else if (filter === 'ad_campaign') sortedExpenses = sortedExpenses.filter(e => e.category === 'Advertising Campaign' || e.category === 'Marketing');
    }
    
    if(searchQuery) {
        const q = searchQuery.toLowerCase();
        sortedExpenses = sortedExpenses.filter(e => e.description.toLowerCase().includes(q) || (e.user && e.user.toLowerCase().includes(q)));
    }
    
    return sortedExpenses;
  }, [expenses, filter, searchQuery]);

  const handleAddExpense = async () => {
    const amount = Number(newExpense.amount);
    if (!amount || isNaN(amount) || !newExpense.description?.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please enter a valid amount and description.' });
      return;
    }

    setIsSubmitting(true);
    try {
        const batch = writeBatch(db);
        const today = new Date().toISOString().split('T')[0];
        
        const expenseRef = doc(collection(db, 'expenses'));
        const expenseData: Omit<Expense, 'id'> = {
          date: today,
          amount,
          description: newExpense.description || '',
          user: newExpense.user || MOCK_USER_NAME,
          paymentMethod: newExpense.paymentMethod || 'Cash',
          transactionId: newExpense.transactionId || '',
          category: newExpense.category || 'General',
          reference: newExpense.reference || '',
          notes: newExpense.notes || '',
        };
        
        batch.set(expenseRef, expenseData);
        
        // Deterministic ID for Cash Flow to prevent double entry
        const cashRef = doc(db, 'cashTransactions', `exp_${expenseRef.id}`);
        batch.set(cashRef, {
            date: today,
            amount: amount,
            type: 'manual_expense',
            memo: `Expense: ${newExpense.description}`,
            expenseId: expenseRef.id,
        });

        await batch.commit();
        setIsAddDialogOpen(false);
        setNewExpense({ amount: undefined, description: '', user: MOCK_USER_NAME, paymentMethod: 'Cash', category: 'General' });
        toast({ title: 'Success', description: 'Expense recorded.' });
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleUpdateExpense = async () => {
    if (!editingExpense) return;
    setIsSubmitting(true);
    try {
        const batch = writeBatch(db);
        const expenseRef = doc(db, 'expenses', editingExpense.id);
        const { id, ...dataToSave } = editingExpense;
        
        batch.update(expenseRef, { ...dataToSave, amount: Number(dataToSave.amount) });

        // Sync with deterministic cash transaction
        const cashRef = doc(db, 'cashTransactions', `exp_${id}`);
        batch.set(cashRef, {
            date: dataToSave.date.split('T')[0],
            amount: Number(dataToSave.amount),
            type: 'manual_expense',
            memo: `Expense: ${dataToSave.description}`,
            expenseId: id,
        }, { merge: true });

        await batch.commit();
        toast({ title: 'Success', description: 'Expense record updated.' });
        setEditingExpense(null);
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Update Failed', description: e.message });
    } finally {
        setIsSubmitting(false);
    }
  };
  
  const handleDelete = async (id: string) => {
    try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'expenses', id));
        batch.delete(doc(db, 'cashTransactions', `exp_${id}`));
        await batch.commit();
        toast({ variant: 'destructive', title: "Deleted" });
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  return (
    <>
    <Card className="rounded-[5px] border-none shadow-xl bg-card/50 backdrop-blur-xl">
      <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div><CardTitle className="text-xl font-black uppercase tracking-tight">Expense Ledger</CardTitle><CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Track all outflows and overheads.</CardDescription></div>
        <Button onClick={() => setIsAddDialogOpen(true)} className="rounded-[5px] h-10 px-6 font-black uppercase text-[10px] tracking-widest shadow-lg shadow-primary/20 w-full sm:w-auto"><PlusCircle className="mr-2 h-4 w-4" /> Add Record</Button>
      </CardHeader>
      <CardContent>
        <div className="mb-6 flex flex-col sm:flex-row gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-3 flex-grow">
                <Select value={filter} onValueChange={(v) => setFilter(v as any)}>
                    <SelectTrigger className="w-full sm:w-[200px] h-10 rounded-[5px] bg-muted/30 border-none font-bold text-[10px] uppercase shadow-sm"><div className="flex items-center gap-2"><Filter className="h-3.5 w-3.5 opacity-50" /><SelectValue /></div></SelectTrigger>
                    <SelectContent className="rounded-[5px]"><SelectItem value="all">All Records</SelectItem><SelectItem value="manual">Operational</SelectItem><SelectItem value="ad_campaign">Advertising</SelectItem></SelectContent>
                </Select>
                 <div className="relative w-full"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" /><Input placeholder="Trace records..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10 h-10 rounded-[5px] bg-muted/30 border-none shadow-inner text-xs font-bold" /></div>
            </div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow className="bg-slate-900 hover:bg-slate-900 border-none"><TableHead className="text-[9px] font-black uppercase text-white/60 py-3 pl-6">Date</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60 py-3">Description</TableHead><TableHead className="text-[9px] font-black uppercase text-white/60 py-3">Category</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60 py-3">Amount</TableHead><TableHead className="text-right text-[9px] font-black uppercase text-white/60 py-3 pr-6">Control</TableHead></TableRow></TableHeader>
            <TableBody>
              {filteredExpenses.map((expense) => (
                <TableRow key={expense.id} className="border-b border-border/20 hover:bg-muted/30 transition-colors">
                  <TableCell className="py-4 pl-6 text-[10px] font-black opacity-40 uppercase">{format(new Date(expense.date), 'dd MMM yy')}</TableCell>
                  <TableCell className="py-4 font-bold text-xs uppercase tracking-tight truncate max-w-[150px]">{expense.description}</TableCell>
                  <TableCell className="py-4"><Badge variant="outline" className="text-[9px] font-black uppercase rounded-[3px] border-primary/20 text-primary/60">{expense.category}</Badge></TableCell>
                  <TableCell className="py-4 text-right font-black text-sm tracking-tighter">৳{expense.amount.toLocaleString()}</TableCell>
                  <TableCell className="py-4 text-right pr-6">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10 transition-colors"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuPortal>
                                <DropdownMenuContent align="end" className="w-[180px] rounded-xl bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2 z-[100]">
                                    <DropdownMenuItem onClick={() => setVoucherExpense(expense)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><FileText className="mr-3 h-4 w-4 opacity-50" /> Voucher</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setEditingExpense(expense)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-blue-600"><Edit className="mr-3 h-4 w-4 opacity-50" /> Modify</DropdownMenuItem>
                                    <DropdownMenuSeparator className="bg-border/30" />
                                    <DropdownMenuItem onClick={() => handleDelete(expense.id)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-rose-600"><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Delete</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenuPortal>
                        </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
              {filteredExpenses.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-20 font-black text-[10px] uppercase opacity-20 tracking-widest">No records identified</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>

    <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="sm:max-w-xl w-[95vw] rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl">
            <div className="bg-primary p-6 text-white flex items-center justify-between">
                <div><DialogTitle className="text-xl md:text-2xl font-black tracking-tight uppercase">New Record</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Manual Expense Entry Protocol</DialogDescription></div>
                <Button variant="ghost" size="icon" onClick={() => setIsAddDialogOpen(false)} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button>
            </div>
            <div className="p-6 md:p-8 space-y-6">
                <div className="space-y-4">
                    <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Classification</Label>
                        <Select value={newExpense.category} onValueChange={(val: any) => setNewExpense({ ...newExpense, category: val })}>
                            <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-black text-[10px] uppercase shadow-inner"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-[5px]">
                                <SelectItem value="General">General Operational</SelectItem>
                                <SelectItem value="Advertising Campaign">Marketing (Ads)</SelectItem>
                                <SelectItem value="Transport">Transport / Logistics</SelectItem>
                                <SelectItem value="Utilities">Utilities (Rent/Bills)</SelectItem>
                                <SelectItem value="Salary">Human Resources</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Description*</Label><Input value={newExpense.description || ''} onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold text-xs uppercase" placeholder="e.g., Office Rent, Facebook Ads" /></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Sum (BDT)*</Label><Input type="number" value={newExpense.amount || ''} onChange={(e) => setNewExpense({ ...newExpense, amount: Number(e.target.value) })} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black" /></div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Settlement</Label>
                            <Select value={newExpense.paymentMethod} onValueChange={(val: any) => setNewExpense({...newExpense, paymentMethod: val})}>
                                <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-black text-[10px] uppercase shadow-inner"><SelectValue/></SelectTrigger>
                                <SelectContent className="rounded-[5px]"><SelectItem value="Cash">Physical Cash</SelectItem><SelectItem value="Bank">Bank Protocol</SelectItem><SelectItem value="bKash">Digital (bKash)</SelectItem></SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>
            </div>
            <DialogFooter className="p-4 md:p-6 bg-muted/30 border-t flex flex-row gap-3">
                <Button variant="ghost" onClick={() => setIsAddDialogOpen(false)} className="flex-1 rounded-[5px] font-black uppercase text-[10px] h-12">Abort</Button>
                <Button onClick={handleAddExpense} disabled={isSubmitting} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20">
                    {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : 'Authorize Record'}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

    <Dialog open={!!editingExpense} onOpenChange={(open) => !open && setEditingExpense(null)}>
        <DialogContent className="sm:max-w-xl w-[95vw] rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl">
            <div className="bg-blue-600 p-6 text-white flex items-center justify-between">
                <div><DialogTitle className="text-xl md:text-2xl font-black tracking-tight uppercase">Modify Record</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Refining Expense Intelligence</DialogDescription></div>
                <Button variant="ghost" size="icon" onClick={() => setEditingExpense(null)} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button>
            </div>
            <ScrollArea className="max-h-[70vh]">
                <div className="p-6 md:p-8 space-y-6">
                    <div className="space-y-4">
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Classification</Label>
                            <Select value={editingExpense?.category} onValueChange={(val: any) => setEditingExpense(prev => prev ? { ...prev, category: val } : null)}>
                                <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-black text-[10px] uppercase shadow-inner"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-[5px]">
                                    <SelectItem value="General">General Operational</SelectItem>
                                    <SelectItem value="Advertising Campaign">Marketing (Ads)</SelectItem>
                                    <SelectItem value="Transport">Transport / Logistics</SelectItem>
                                    <SelectItem value="Utilities">Utilities (Rent/Bills)</SelectItem>
                                    <SelectItem value="Salary">Human Resources</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Description*</Label><Input value={editingExpense?.description || ''} onChange={(e) => setEditingExpense(prev => prev ? { ...prev, description: e.target.value } : null)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold text-xs uppercase" /></div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Sum (BDT)*</Label><Input type="number" value={editingExpense?.amount || ''} onChange={(e) => setEditingExpense(prev => prev ? { ...prev, amount: Number(e.target.value) } : null)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-black" /></div>
                            <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Method</Label>
                                <Select value={editingExpense?.paymentMethod} onValueChange={(val: any) => setEditingExpense(prev => prev ? { ...prev, paymentMethod: val } : null)}>
                                    <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-black text-[10px] uppercase shadow-inner"><SelectValue/></SelectTrigger>
                                    <SelectContent className="rounded-[5px]"><SelectItem value="Cash">Physical Cash</SelectItem><SelectItem value="Bank">Bank Protocol</SelectItem><SelectItem value="bKash">Digital (bKash)</SelectItem></SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Record Date</Label><Input type="date" value={editingExpense?.date || ''} onChange={(e) => setEditingExpense(prev => prev ? { ...prev, date: e.target.value } : null)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold" /></div>
                    </div>
                </div>
            </ScrollArea>
            <DialogFooter className="p-4 md:p-6 bg-muted/30 border-t flex flex-row gap-3">
                <Button variant="ghost" onClick={() => setEditingExpense(null)} className="flex-1 rounded-[5px] font-black uppercase text-[10px] h-12">Cancel</Button>
                <Button onClick={handleUpdateExpense} disabled={isSubmitting} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] bg-blue-600 text-white shadow-xl shadow-blue-500/20">
                    {isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />} Update Intelligence
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

    <ExpenseVoucherDialog isOpen={!!voucherExpense} onOpenChange={() => setVoucherExpense(null)} expense={voucherExpense} />
    </>
  );
}
