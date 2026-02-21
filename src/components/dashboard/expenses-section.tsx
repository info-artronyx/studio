
'use client';
import { useState, useRef, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, User, FileText, MoreHorizontal, Image as ImageIcon, Filter, Calendar as CalendarIcon, Check, ChevronsUpDown, Search, Loader2 } from 'lucide-react';
import type { Expense, CashTransaction, InventoryItem, AdCampaign } from '@/types';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, collection, writeBatch, onSnapshot, query, where, getDocs } from 'firebase/firestore';
import ExpenseVoucherDialog from './expense-voucher-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { DateRange } from 'react-day-picker';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Label } from '../ui/label';
import { Separator } from '@/components/ui/separator';

type ExpensesSectionProps = {
  expenses: Expense[];
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
};

const MOCK_USER_NAME = 'Admin';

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
   const [newAdCampaign, setNewAdCampaign] = useState<{name: string, cost?: number, dateRange: DateRange, selectedProducts: InventoryItem[]}>({
      name: '',
      dateRange: { from: new Date(), to: new Date() },
      selectedProducts: [],
  });

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<Expense> | null>(null);
  const [voucherExpense, setVoucherExpense] = useState<Expense | null>(null);
  const [filter, setFilter] = useState<'all' | 'manual' | 'ad_campaign'>('all');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [isProductPopoverOpen, setProductPopoverOpen] = useState(false);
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

   useEffect(() => {
        const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
            setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
        });
        return () => unsubInventory();
    }, []);

  const filteredExpenses = useMemo(() => {
    let sortedExpenses = expenses
        .filter(e => e.category !== 'Supplier Payment')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    if (filter !== 'all') {
      if (filter === 'manual') sortedExpenses = sortedExpenses.filter(e => e.category !== 'Advertising Campaign');
      else if (filter === 'ad_campaign') sortedExpenses = sortedExpenses.filter(e => e.category === 'Advertising Campaign');
    }
    
    if(searchQuery) {
        const q = searchQuery.toLowerCase();
        sortedExpenses = sortedExpenses.filter(e => e.description.toLowerCase().includes(q) || (e.user && e.user.toLowerCase().includes(q)));
    }
    
    return sortedExpenses;
  }, [expenses, filter, searchQuery]);

  const handleAddExpense = async () => {
    const isAdCampaign = newExpense.category === 'Advertising Campaign';
    const amount = isAdCampaign ? Number(newAdCampaign.cost) : Number(newExpense.amount);
    const description = isAdCampaign ? newAdCampaign.name : newExpense.description;

    if (!amount || isNaN(amount) || !description?.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please enter a valid amount and description.' });
      return;
    }

    setIsSubmitting(true);
    const batch = writeBatch(db);
    const today = new Date().toISOString().split('T')[0];
    
    const expenseData: Omit<Expense, 'id'> = {
      date: today,
      amount,
      description: description || '',
      user: newExpense.user || MOCK_USER_NAME,
      paymentMethod: newExpense.paymentMethod || 'Cash',
      transactionId: newExpense.transactionId || '',
      category: newExpense.category || 'General',
      reference: newExpense.reference || '',
      notes: newExpense.notes || '',
    };
    
    const expenseRef = doc(collection(db, 'expenses'));
    batch.set(expenseRef, expenseData);
    
    const cashRef = doc(collection(db, 'cashTransactions'));
    batch.set(cashRef, {
        date: today,
        amount: amount,
        type: 'manual_expense',
        memo: `Expense: ${description}`,
        expenseId: expenseRef.id,
    });

    await batch.commit();
    setIsSubmitting(false);
    setIsAddDialogOpen(false);
    setNewExpense({ amount: undefined, description: '', user: MOCK_USER_NAME, paymentMethod: 'Cash', category: 'General' });
    toast({ title: 'Success', description: 'Expense recorded in Cash Flow.' });
  };
  
  const handleDelete = async (id: string) => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'expenses', id));
    const cashQuery = query(collection(db, "cashTransactions"), where("expenseId", "==", id));
    const cashDocs = await getDocs(cashQuery);
    cashDocs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    toast({ variant: 'destructive', title: "Deleted" });
  };

  const renderCell = (expense: Expense, field: keyof Expense) => {
    const isEditing = editingRowId === expense.id;
    const value = isEditing && currentRowData ? currentRowData[field] : expense[field];
    if (field === 'amount') return `৳${Number(value).toLocaleString()}`;
    if (field === 'date') return format(new Date(value as string), 'dd MMM yyyy');
    if (field === 'user') return <div className="flex items-center gap-2"><User className="h-4 w-4 text-muted-foreground" /> {value}</div>;
    return value as string;
  };

  return (
    <>
    <Card className="rounded-[5px]">
      <CardHeader className="flex flex-row items-center justify-between">
        <div><CardTitle>Business Expenses</CardTitle><CardDescription>Track all outflows and campaigns.</CardDescription></div>
        <Button onClick={() => setIsAddDialogOpen(true)} className="rounded-[5px]"><PlusCircle className="mr-2 h-4 w-4" /> Add Record</Button>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex flex-col sm:flex-row gap-4">
            <div className="flex items-center gap-2 flex-grow">
                <Select value={filter} onValueChange={(v) => setFilter(v as any)}>
                    <SelectTrigger className="w-full sm:w-[240px] rounded-[5px]"><div className="flex items-center gap-2"><Filter className="h-4 w-4 text-muted-foreground" /><SelectValue /></div></SelectTrigger>
                    <SelectContent className="rounded-[5px]"><SelectItem value="all">All Expenses</SelectItem><SelectItem value="manual">Manual Expenses</SelectItem><SelectItem value="ad_campaign">Advertising</SelectItem></SelectContent>
                </Select>
                 <div className="relative w-full"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search records..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-8 rounded-[5px]" /></div>
            </div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead>User</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="w-[100px] text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody>
              {filteredExpenses.map((expense) => (
                <TableRow key={expense.id}>
                  <TableCell>{renderCell(expense, 'date')}</TableCell>
                  <TableCell className="font-medium">{renderCell(expense, 'description')}</TableCell>
                  <TableCell>{renderCell(expense, 'user')}</TableCell>
                  <TableCell className="text-right font-bold">{renderCell(expense, 'amount')}</TableCell>
                  <TableCell className="text-right">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="rounded-[5px]">
                                <DropdownMenuItem onClick={() => setVoucherExpense(expense)} className="rounded-[3px]"><FileText className="mr-2 h-4 w-4" /> Voucher</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleDelete(expense.id)} className="text-destructive focus:text-destructive rounded-[3px]"><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>

    <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="sm:max-w-xl rounded-[5px]">
            <DialogHeader><DialogTitle>Add New Record</DialogTitle><DialogDescription>Input business expense or ad campaign data.</DialogDescription></DialogHeader>
            <div className="space-y-4 py-4">
                <Select value={newExpense.category} onValueChange={(val: any) => setNewExpense({ ...newExpense, category: val, description: '' })}>
                    <SelectTrigger className="rounded-[5px]"><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-[5px]"><SelectItem value="General">General Expense</SelectItem><SelectItem value="Advertising Campaign">Advertising Campaign</SelectItem><SelectItem value="Salary">Salary</SelectItem></SelectContent>
                </Select>
                <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-2"><Label>Expense Title*</Label><Input value={newExpense.description || ''} onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })} className="rounded-[5px]" /></div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2"><Label>Amount (BDT)*</Label><Input type="number" value={newExpense.amount || ''} onChange={(e) => setNewExpense({ ...newExpense, amount: Number(e.target.value) })} className="rounded-[5px]" /></div>
                        <div className="space-y-2"><Label>Method</Label>
                            <Select value={newExpense.paymentMethod} onValueChange={(val: any) => setNewExpense({...newExpense, paymentMethod: val})}>
                                <SelectTrigger className="rounded-[5px]"><SelectValue/></SelectTrigger>
                                <SelectContent className="rounded-[5px]"><SelectItem value="Cash">Cash</SelectItem><SelectItem value="Bank">Bank</SelectItem><SelectItem value="bKash">bKash</SelectItem></SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>
            </div>
            <DialogFooter><Button variant="secondary" onClick={() => setIsAddDialogOpen(false)} className="rounded-[5px]">Cancel</Button><Button onClick={handleAddExpense} disabled={isSubmitting} className="rounded-[5px]">{isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : 'Confirm Record'}</Button></DialogFooter>
        </DialogContent>
    </Dialog>
    <ExpenseVoucherDialog isOpen={!!voucherExpense} onOpenChange={() => setVoucherExpense(null)} expense={voucherExpense} />
    </>
  );
}
