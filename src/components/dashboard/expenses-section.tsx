
'use client';
import { useState, useRef, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, User, FileText, MoreHorizontal, Image as ImageIcon, Filter, Calendar as CalendarIcon, Check, ChevronsUpDown, Search } from 'lucide-react';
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
import { Label } from '@/components/ui/label';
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
        return () => {
            unsubInventory();
        };
    }, []);

  const filteredExpenses = useMemo(() => {
    let sortedExpenses = expenses
        .filter(e => e.category !== 'Supplier Payment')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    if (filter !== 'all') {
      if (filter === 'manual') {
        sortedExpenses = sortedExpenses.filter(e => e.category !== 'Advertising Campaign');
      } else if (filter === 'ad_campaign') {
        sortedExpenses = sortedExpenses.filter(e => e.category === 'Advertising Campaign');
      }
    }
    
    if(searchQuery) {
        const q = searchQuery.toLowerCase();
        sortedExpenses = sortedExpenses.filter(e => 
            e.description.toLowerCase().includes(q) ||
            (e.user && e.user.toLowerCase().includes(q))
        );
    }
    
    return sortedExpenses;
  }, [expenses, filter, searchQuery]);

  const handleOpenVoucher = (expense: Expense) => {
    setVoucherExpense(expense);
  };
  
  const handleAddExpense = async () => {
    const isAdCampaign = newExpense.category === 'Advertising Campaign';
    const amount = isAdCampaign ? Number(newAdCampaign.cost) : Number(newExpense.amount);
    const description = isAdCampaign ? newAdCampaign.name : newExpense.description;

    if (!amount || isNaN(amount) || !description?.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please enter a valid amount and description.' });
      return;
    }

     if (isAdCampaign && (newAdCampaign.selectedProducts.length === 0 || !newAdCampaign.dateRange.from || !newAdCampaign.dateRange.to)) {
        toast({ variant: 'destructive', title: 'Error', description: 'Please select products and a date range for the ad campaign.' });
        return;
    }
    
    const batch = writeBatch(db);
    const expenseData: Omit<Expense, 'id'> = {
      date: new Date().toISOString().split('T')[0],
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
    
    if (isAdCampaign) {
        const adCampaignData: Omit<AdCampaign, 'id'> = {
            name: newAdCampaign.name,
            cost: amount,
            startDate: newAdCampaign.dateRange.from!.toISOString().split('T')[0],
            endDate: newAdCampaign.dateRange.to!.toISOString().split('T')[0],
            productIds: newAdCampaign.selectedProducts.map(p => p.id),
            productNames: newAdCampaign.selectedProducts.map(p => p.name),
            expenseId: expenseRef.id,
        };
        const campaignRef = doc(collection(db, 'adCampaigns'));
        batch.set(campaignRef, adCampaignData);
    }
        
    const cashTransactionData: Omit<CashTransaction, 'id'> = {
        date: expenseData.date,
        amount: amount,
        type: 'manual_expense',
        memo: `Manual Expense: ${expenseData.description}`,
        expenseId: expenseRef.id,
    };
    batch.set(doc(collection(db, 'cashTransactions')), cashTransactionData);

    await batch.commit();

    if (!isAdCampaign) handleOpenVoucher({ id: expenseRef.id, ...expenseData });

    setNewExpense({ amount: undefined, description: '', user: MOCK_USER_NAME, paymentMethod: 'Cash', category: 'General' });
    setNewAdCampaign({ name: '', dateRange: { from: new Date(), to: new Date() }, selectedProducts: [] });
    setIsAddDialogOpen(false);
    toast({ title: 'Success', description: 'Record added successfully.' });
  };
  
  const handleDelete = async (id: string, category?: string) => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'expenses', id));
    const cashQuery = query(collection(db, "cashTransactions"), where("expenseId", "==", id));
    const cashDocs = await getDocs(cashQuery);
    cashDocs.forEach(d => batch.delete(d.ref));
     if (category === 'Advertising Campaign') {
        const campaignQuery = query(collection(db, "adCampaigns"), where("expenseId", "==", id));
        const campaignDocs = await getDocs(campaignQuery);
        campaignDocs.forEach(d => batch.delete(d.ref));
    }
    await batch.commit();
    toast({ variant: 'destructive', title: "Deleted", description: "Expense has been removed." });
  };

  const handleEdit = (expense: Expense) => {
    if (expense.category === 'Advertising Campaign') {
        toast({ variant: 'destructive', title: 'Denied', description: 'Ad campaigns cannot be edited.' });
        return;
    }
    setEditingRowId(expense.id);
    setCurrentRowData(expense);
  };

  const handleSave = async () => {
      if (!currentRowData || !editingRowId) return;
      const { id, ...dataToSave } = currentRowData as Expense;
      const batch = writeBatch(db);
      batch.update(doc(db, "expenses", id), dataToSave);
      const cashQuery = query(collection(db, "cashTransactions"), where("expenseId", "==", id));
      const cashDocs = await getDocs(cashQuery);
      if (!cashDocs.empty) {
          batch.update(cashDocs.docs[0].ref, {
              amount: dataToSave.amount,
              memo: `Manual Expense: ${dataToSave.description}`,
              date: dataToSave.date,
          });
      }
      await batch.commit();
      setEditingRowId(null);
      setCurrentRowData(null);
      toast({ title: "Success", description: "Expense updated." });
  };

  const handleChange = (field: keyof Expense, value: any) => {
      if (!currentRowData) return;
      setCurrentRowData({ ...currentRowData, [field]: value });
  };
  
  const renderCell = (expense: Expense, field: keyof Expense) => {
    const isEditing = editingRowId === expense.id;
    const value = isEditing && currentRowData ? currentRowData[field] : expense[field];
    if (isEditing) {
        if (field === 'amount') return <Input type="number" value={value as number} onChange={(e) => handleChange('amount', parseFloat(e.target.value) || 0)} className="h-8" />;
        if (field === 'description') return <Input value={value as string} onChange={(e) => handleChange('description', e.target.value)} className="h-8" />;
        if (field === 'date') return <Input type="date" value={value as string} onChange={(e) => handleChange('date', e.target.value)} className="h-8" />;
        if (field === 'user') return <Input value={value as string} onChange={(e) => handleChange('user', e.target.value)} className="h-8" />;
    }
    if (field === 'amount') return `৳${Number(value).toLocaleString()}`;
    if (field === 'date') return format(new Date(value as string), 'dd MMM yyyy');
    if (field === 'user') return <div className="flex items-center gap-2"><User className="h-4 w-4 text-muted-foreground" /> {value}</div>;
    return value as string;
  };

  return (
    <>
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
            <CardTitle>Business Expenses</CardTitle>
            <CardDescription>Track all outflows and ad campaigns.</CardDescription>
        </div>
        <Button onClick={() => setIsAddDialogOpen(true)}>
            <PlusCircle className="mr-2 h-4 w-4" /> Add Record
        </Button>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex flex-col sm:flex-row gap-4">
            <div className="flex items-center gap-2 flex-grow">
                <Select value={filter} onValueChange={(v) => setFilter(v as any)}>
                    <SelectTrigger className="w-full sm:w-[240px]">
                         <div className="flex items-center gap-2"><Filter className="h-4 w-4 text-muted-foreground" /><SelectValue /></div>
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Expenses</SelectItem>
                        <SelectItem value="manual">Manual Expenses</SelectItem>
                        <SelectItem value="ad_campaign">Advertising</SelectItem>
                    </SelectContent>
                </Select>
                 <div className="relative w-full">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="Search records..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-8" />
                </div>
            </div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>User</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-[100px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredExpenses.map((expense) => (
                <TableRow key={expense.id}>
                  <TableCell>{renderCell(expense, 'date')}</TableCell>
                  <TableCell className="font-medium">{renderCell(expense, 'description')}</TableCell>
                  <TableCell>{renderCell(expense, 'user')}</TableCell>
                  <TableCell className="text-right font-bold">{renderCell(expense, 'amount')}</TableCell>
                  <TableCell className="text-right">
                     {editingRowId === expense.id ? (
                        <div className="flex items-center gap-1 justify-end">
                            <Button variant="ghost" size="icon" onClick={handleSave}><Save className="h-4 w-4 text-green-600" /></Button>
                            <Button variant="ghost" size="icon" onClick={handleCancel}><XCircle className="h-4 w-4 text-red-600" /></Button>
                        </div>
                    ) : (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleEdit(expense)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleOpenVoucher(expense)}><FileText className="mr-2 h-4 w-4" /> Voucher</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleDelete(expense.id, expense.category)} className="text-destructive focus:text-destructive"><Trash2 className="mr-2 h-4-4" /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>

    <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="sm:max-w-xl">
            <DialogHeader>
                <DialogTitle>Add New Record</DialogTitle>
                <DialogDescription>Input business expense or ad campaign data.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
                <Select value={newExpense.category} onValueChange={(val: any) => setNewExpense({ ...newExpense, category: val, description: '' })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="General">General Expense</SelectItem>
                        <SelectItem value="Advertising Campaign">Advertising Campaign</SelectItem>
                        <SelectItem value="Salary">Salary</SelectItem>
                        <SelectItem value="Transport">Transport</SelectItem>
                        <SelectItem value="Utilities">Utilities</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                </Select>

                {newExpense.category === 'Advertising Campaign' ? (
                    <div className="space-y-4">
                        <div className="grid gap-2"><Label>Campaign Name*</Label><Input value={newAdCampaign.name} onChange={e => setNewAdCampaign({ ...newAdCampaign, name: e.target.value })} /></div>
                        <div className="grid gap-2"><Label>Total Cost (BDT)*</Label><Input type="number" value={newAdCampaign.cost || ''} onChange={e => setNewAdCampaign({ ...newAdCampaign, cost: Number(e.target.value) })} /></div>
                        <div className="grid gap-2"><Label>Duration*</Label>
                            <Popover>
                                <PopoverTrigger asChild><Button variant="outline" className="w-full justify-start text-left"><CalendarIcon className="mr-2 h-4 w-4" />{newAdCampaign.dateRange?.from ? (newAdCampaign.dateRange.to ? <>{format(newAdCampaign.dateRange.from, "PPP")} - {format(newAdCampaign.dateRange.to, "PPP")}</> : format(newAdCampaign.dateRange.from, "PPP")) : "Select Range"}</Button></PopoverTrigger>
                                <PopoverContent className="w-auto p-0"><Calendar initialFocus mode="range" defaultMonth={newAdCampaign.dateRange?.from} selected={newAdCampaign.dateRange} onSelect={(r) => setNewAdCampaign({...newAdCampaign, dateRange: r as DateRange})} numberOfMonths={2}/></PopoverContent>
                            </Popover>
                        </div>
                        <div className="grid gap-2"><Label>Target Products*</Label>
                            <Popover open={isProductPopoverOpen} onOpenChange={setProductPopoverOpen}>
                                <PopoverTrigger asChild><Button variant="outline" className="w-full justify-between">{newAdCampaign.selectedProducts.length > 0 ? `${newAdCampaign.selectedProducts.length} selected` : "Choose products..."}<ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger>
                                <PopoverContent className="w-[300px] p-0"><Command><CommandInput placeholder="Search..." /><CommandList><CommandEmpty>None found.</CommandEmpty><CommandGroup>{inventory.map(item => (<CommandItem key={item.id} onSelect={() => { const isS = newAdCampaign.selectedProducts.some(p => p.id === item.id); setNewAdCampaign(prev => ({...prev, selectedProducts: isS ? prev.selectedProducts.filter(p=>p.id !== item.id) : [...prev.selectedProducts, item]})); }}><Check className={cn("mr-2 h-4 w-4", newAdCampaign.selectedProducts.some(p=>p.id === item.id) ? "opacity-100" : "opacity-0")} />{item.name}</CommandItem>))}</CommandGroup></CommandList></Command></PopoverContent>
                            </Popover>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4">
                        <div className="space-y-2"><Label>Expense Title*</Label><Input value={newExpense.description || ''} onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })} /></div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2"><Label>Amount (BDT)*</Label><Input type="number" value={newExpense.amount || ''} onChange={(e) => setNewExpense({ ...newExpense, amount: Number(e.target.value) })} /></div>
                            <div className="space-y-2"><Label>Method</Label>
                                <Select value={newExpense.paymentMethod} onValueChange={(val: any) => setNewExpense({...newExpense, paymentMethod: val})}>
                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                    <SelectContent><SelectItem value="Cash">Cash</SelectItem><SelectItem value="Bank">Bank</SelectItem><SelectItem value="bKash">bKash</SelectItem><SelectItem value="Nagad">Nagad</SelectItem></SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="space-y-2"><Label>Transaction ID / Ref</Label><Input value={newExpense.transactionId || ''} onChange={(e) => setNewExpense({ ...newExpense, transactionId: e.target.value })} /></div>
                        <div className="space-y-2"><Label>Spent By</Label><Input value={newExpense.user || ''} onChange={(e) => setNewExpense({ ...newExpense, user: e.target.value })} /></div>
                        <div className="space-y-2"><Label>Notes</Label><Textarea value={newExpense.notes || ''} onChange={(e) => setNewExpense({ ...newExpense, notes: e.target.value })} rows={2} /></div>
                    </div>
                )}
            </div>
            <DialogFooter>
                <DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose>
                <Button onClick={handleAddExpense}>Confirm Record</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

    <ExpenseVoucherDialog isOpen={!!voucherExpense} onOpenChange={() => setVoucherExpense(null)} expense={voucherExpense} />
    </>
  );
}
