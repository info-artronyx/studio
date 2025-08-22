

'use client';
import { useState, useRef, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, User, FileText, MoreHorizontal, Image as ImageIcon, Filter, Calendar as CalendarIcon, Check, ChevronsUpDown } from 'lucide-react';
import type { Expense, CashTransaction, Supplier, SupplierPayment, InventoryItem, AdCampaign } from '@/types';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, writeBatch, onSnapshot, query, where, getDocs } from 'firebase/firestore';
import ExpenseVoucherDialog from './expense-voucher-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { Textarea } from '../ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../ui/command';
import { DateRange } from 'react-day-picker';
import { Calendar } from '../ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

type ExpensesSectionProps = {
  expenses: Expense[];
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
};

const MOCK_USER_NAME = 'Admin';

export default function ExpensesSection({ expenses, setExpenses }: ExpensesSectionProps) {
  const [newExpense, setNewExpense] = useState<Partial<Omit<Expense, 'id' | 'date'>> & { proofImage?: File | null, supplierId?: string }>({ 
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

  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<Expense> | null>(null);
  const { toast } = useToast();
  const [voucherExpense, setVoucherExpense] = useState<Expense | null>(null);
  const [filter, setFilter] = useState<'all' | 'manual' | 'supplier' | 'ad_campaign'>('all');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const proofImageInputRef = useRef<HTMLInputElement>(null);
  const [isProductPopoverOpen, setProductPopoverOpen] = useState(false);


   useEffect(() => {
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
            setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
        });
        return () => {
            unsubSuppliers();
            unsubInventory();
        };
    }, []);

  const filteredExpenses = useMemo(() => {
    const sortedExpenses = expenses.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    if (filter === 'all') {
      return sortedExpenses;
    }
    if (filter === 'manual') {
      return sortedExpenses.filter(e => e.category !== 'Supplier Payment' && e.category !== 'Advertising Campaign');
    }
    if (filter === 'supplier') {
      return sortedExpenses.filter(e => e.category === 'Supplier Payment');
    }
     if (filter === 'ad_campaign') {
      return sortedExpenses.filter(e => e.category === 'Advertising Campaign');
    }
    return sortedExpenses;
  }, [expenses, filter]);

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
    
    if(newExpense.category === 'Supplier Payment' && !newExpense.supplierId) {
        toast({ variant: 'destructive', title: 'Error', description: 'Please select a supplier for supplier payments.' });
        return;
    }

     if (isAdCampaign && (newAdCampaign.selectedProducts.length === 0 || !newAdCampaign.dateRange.from || !newAdCampaign.dateRange.to)) {
        toast({ variant: 'destructive', title: 'Error', description: 'Please select products and a date range for the ad campaign.' });
        return;
    }
    
    const supplier = suppliers.find(s => s.id === newExpense.supplierId);

    const batch = writeBatch(db);
    
    let proofImageUrl = '';
    if (newExpense.proofImage) {
        try {
            const storage = getStorage();
            const storageRef = ref(storage, `payment_proofs/${Date.now()}-${newExpense.proofImage.name}`);
            const snapshot = await uploadBytes(storageRef, newExpense.proofImage);
            proofImageUrl = await getDownloadURL(snapshot.ref);
        } catch (error) {
             console.error("Error uploading image: ", error);
             toast({ variant: "destructive", title: "Image Upload Failed", description: "Could not upload payment proof. Please try again." });
             return;
        }
    }
    
    const expenseData: Omit<Expense, 'id'> = {
      date: new Date().toISOString().split('T')[0],
      amount,
      description: supplier && newExpense.category === 'Supplier Payment' ? `Payment to ${supplier.name}` : description || '',
      user: newExpense.user || MOCK_USER_NAME,
      paymentMethod: newExpense.paymentMethod || 'Cash',
      transactionId: newExpense.transactionId || '',
      category: newExpense.category || 'General',
      reference: newExpense.reference || '',
      notes: newExpense.notes || '',
    };
    
    const expenseRef = doc(collection(db, 'expenses'));
    batch.set(expenseRef, expenseData);
    
    const newExpenseRecord = { id: expenseRef.id, ...expenseData };

    if (newExpense.category === 'Supplier Payment' && supplier) {
        const paymentData: Omit<SupplierPayment, 'id'> = {
            supplierId: supplier.id,
            supplierName: supplier.name,
            date: expenseData.date,
            amount,
            method: newExpense.paymentMethod || 'Cash',
            transactionId: newExpense.transactionId || '',
            notes: newExpense.notes || '',
            proofImageUrl,
            expenseId: expenseRef.id,
        };
        const paymentRef = doc(collection(db, 'supplierPayments'));
        batch.set(paymentRef, paymentData);

        const cashTransactionData: Omit<CashTransaction, 'id'> = {
            date: expenseData.date,
            amount: amount,
            type: 'supplier_payment',
            memo: `Payment to ${supplier.name}`,
            supplierId: supplier.id,
            expenseId: expenseRef.id
        }
        const cashRef = doc(collection(db, 'cashTransactions'));
        batch.set(cashRef, cashTransactionData);
        
        handleOpenVoucher(newExpenseRecord);

    } else if (isAdCampaign) {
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
         setNewAdCampaign({ name: '', dateRange: { from: new Date(), to: new Date() }, selectedProducts: [] });
    } else {
        const cashTransactionData: Omit<CashTransaction, 'id'> = {
          date: expenseData.date,
          amount: amount,
          type: 'manual_expense',
          memo: `Manual Expense: ${expenseData.description}`,
          expenseId: expenseRef.id,
        };
        const q = query(collection(db, "cashTransactions"), where("expenseId", "==", expenseRef.id));
        const existing = await getDocs(q);
        if (existing.empty) {
          const cashRef = doc(collection(db, 'cashTransactions'));
          batch.set(cashRef, cashTransactionData);
        }

        handleOpenVoucher(newExpenseRecord);
    }
    
    await batch.commit();

    setNewExpense({ amount: undefined, description: '', user: MOCK_USER_NAME, paymentMethod: 'Cash', category: 'General', proofImage: null, supplierId: '' });
    if(proofImageInputRef.current) {
        proofImageInputRef.current.value = '';
    }
    toast({ title: 'Success', description: 'Transaction recorded successfully.' });

  };
  
  const handleDelete = async (id: string, category?: string) => {
    
    const batch = writeBatch(db);
    const expenseRef = doc(db, 'expenses', id);
    batch.delete(expenseRef);

    const cashQuery = query(collection(db, "cashTransactions"), where("expenseId", "==", id));
    const cashDocs = await getDocs(cashQuery);
    cashDocs.forEach(doc => batch.delete(doc.ref));

    if (category === 'Supplier Payment') {
        const paymentQuery = query(collection(db, "supplierPayments"), where("expenseId", "==", id));
        const paymentDocs = await getDocs(paymentQuery);
        paymentDocs.forEach(doc => batch.delete(doc.ref));
    }
     if (category === 'Advertising Campaign') {
        const campaignQuery = query(collection(db, "adCampaigns"), where("expenseId", "==", id));
        const campaignDocs = await getDocs(campaignQuery);
        campaignDocs.forEach(doc => batch.delete(doc.ref));
    }

    await batch.commit();
    toast({ variant: 'destructive', title: "Deleted", description: "Expense has been removed." });
  };

  const handleEdit = (expense: Expense) => {
    if (expense.category === 'Supplier Payment' || expense.category === 'Advertising Campaign') {
        toast({ variant: 'destructive', title: 'Action Denied', description: `${expense.category} cannot be edited. Please remove and re-add it.` });
        return;
    }
    setEditingRowId(expense.id);
    setCurrentRowData(expense);
  };

  const handleCancel = () => {
    setEditingRowId(null);
    setCurrentRowData(null);
  };

  const handleSave = async () => {
      if (!currentRowData || !editingRowId) return;
      const { id, ...dataToSave } = currentRowData as Expense;
      await setDoc(doc(db, "expenses", id), dataToSave);
      
      setEditingRowId(null);
      setCurrentRowData(null);
      toast({ title: "Success", description: "Expense updated successfully." });
  };

  const handleChange = (field: keyof Expense, value: any) => {
      if (!currentRowData) return;
      setCurrentRowData({ ...currentRowData, [field]: value });
  };
  
  const renderCell = (expense: Expense, field: keyof Expense) => {
    const isEditing = editingRowId === expense.id;
    const value = isEditing && currentRowData ? currentRowData[field] : expense[field];

    if (isEditing) {
        if (field === 'amount') {
            return <Input type="number" value={value as number} onChange={(e) => handleChange('amount', parseFloat(e.target.value) || 0)} className="h-8" />;
        }
        if (field === 'description') {
            return <Input value={value as string} onChange={(e) => handleChange('description', e.target.value)} className="h-8" />;
        }
        if (field === 'date') {
            return <Input type="date" value={value as string} onChange={(e) => handleChange('date', e.target.value)} className="h-8" />;
        }
        if (field === 'user') {
            return <Input value={value as string} onChange={(e) => handleChange('user', e.target.value)} className="h-8" />;
        }
    }

    if (field === 'amount') return `BDT ${Number(value).toLocaleString()}`;
    if (field === 'date') return new Date(value as string).toLocaleDateString('en-CA');
    if (field === 'user') return <div className="flex items-center gap-2"><User className="h-4 w-4 text-muted-foreground" /> {value}</div>
    return value as string;
  };
  
  const handleProductSelection = (product: InventoryItem) => {
      setNewAdCampaign(prev => {
          const isSelected = prev.selectedProducts.some(p => p.id === product.id);
          if (isSelected) {
              return { ...prev, selectedProducts: prev.selectedProducts.filter(p => p.id !== product.id) };
          } else {
              return { ...prev, selectedProducts: [...prev.selectedProducts, product] };
          }
      });
  };

  return (
    <>
    <Card>
      <CardHeader>
        <CardTitle>Manage Payments & Expenses</CardTitle>
        <CardDescription>Add, edit, and track all your business expenses. A voucher will be generated automatically for manual expenses.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4 mb-6 p-4 border rounded-lg">
             <Select value={newExpense.category} onValueChange={(val: any) => setNewExpense({ ...newExpense, category: val, description: '' })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="General">General Expense</SelectItem>
                    <SelectItem value="Advertising Campaign">Advertising Campaign</SelectItem>
                    <SelectItem value="Marketing">Marketing</SelectItem>
                    <SelectItem value="Utilities">Utilities</SelectItem>
                    <SelectItem value="Salary">Salary</SelectItem>
                    <SelectItem value="Transport">Transport</SelectItem>
                    <SelectItem value="Supplier Payment">Supplier Payment</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
            </Select>

            {newExpense.category === 'Advertising Campaign' ? (
                <div className="space-y-4">
                    <Input placeholder="Campaign Name*" value={newAdCampaign.name} onChange={e => setNewAdCampaign({ ...newAdCampaign, name: e.target.value })} />
                    <Input type="number" placeholder="Total Ad Cost (BDT)*" value={newAdCampaign.cost || ''} onChange={e => setNewAdCampaign({ ...newAdCampaign, cost: Number(e.target.value) })} />
                    <Popover>
                        <PopoverTrigger asChild>
                          <Button id="date" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !newAdCampaign.dateRange && "text-muted-foreground")}>
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {newAdCampaign.dateRange?.from ? (
                              newAdCampaign.dateRange.to ? (
                                <>
                                  {format(newAdCampaign.dateRange.from, "LLL dd, y")} -{" "}
                                  {format(newAdCampaign.dateRange.to, "LLL dd, y")}
                                </>
                              ) : (
                                format(newAdCampaign.dateRange.from, "LLL dd, y")
                              )
                            ) : (
                              <span>Pick a date range</span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            initialFocus
                            mode="range"
                            defaultMonth={newAdCampaign.dateRange?.from}
                            selected={newAdCampaign.dateRange}
                            onSelect={(range) => setNewAdCampaign({...newAdCampaign, dateRange: range as DateRange})}
                            numberOfMonths={2}
                          />
                        </PopoverContent>
                    </Popover>
                    <Popover open={isProductPopoverOpen} onOpenChange={setProductPopoverOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" role="combobox" aria-expanded={isProductPopoverOpen} className="w-full justify-between font-normal">
                                {newAdCampaign.selectedProducts.length > 0 ? `${newAdCampaign.selectedProducts.length} product(s) selected` : "Select products..."}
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
                                                <Check className={cn("mr-2 h-4 w-4", newAdCampaign.selectedProducts.some(p=>p.id === item.id) ? "opacity-100" : "opacity-0")} />
                                                {item.name}
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                </CommandList>
                            </Command>
                        </PopoverContent>
                    </Popover>
                </div>
            ) : (
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {newExpense.category === 'Supplier Payment' ? (
                         <div className="col-span-1 sm:col-span-2">
                            <Select onValueChange={(val) => setNewExpense({...newExpense, supplierId: val, description: `Payment to ${suppliers.find(s=>s.id === val)?.name}` })} value={newExpense.supplierId}>
                                <SelectTrigger><SelectValue placeholder="Select Supplier..." /></SelectTrigger>
                                <SelectContent>
                                    {suppliers.map(s => (
                                        <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                         </div>
                    ) : (
                        <Input
                          placeholder="Expense Title / Purpose*"
                          value={newExpense.description || ''}
                          onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
                          className="sm:col-span-2"
                        />
                    )}
                    
                     <Input
                      type="number"
                      placeholder="Amount (BDT)*"
                      value={newExpense.amount || ''}
                      onChange={(e) => setNewExpense({ ...newExpense, amount: Number(e.target.value) })}
                    />
                     <Select value={newExpense.paymentMethod} onValueChange={(val: any) => setNewExpense({...newExpense, paymentMethod: val})}>
                        <SelectTrigger><SelectValue/></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Cash">Cash</SelectItem>
                            <SelectItem value="Bank">Bank Transfer</SelectItem>
                            <SelectItem value="bKash">bKash</SelectItem>
                            <SelectItem value="Nagad">Nagad</SelectItem>
                            <SelectItem value="Rocket">Rocket</SelectItem>
                            <SelectItem value="Upay">Upay</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                        </SelectContent>
                    </Select>
                    <Input
                      placeholder="Transaction ID"
                      value={newExpense.transactionId || ''}
                      onChange={(e) => setNewExpense({ ...newExpense, transactionId: e.target.value })}
                    />
                    <Input
                      placeholder="Spent By"
                      value={newExpense.user || ''}
                      onChange={(e) => setNewExpense({ ...newExpense, user: e.target.value })}
                    />
                    
                     <Textarea
                      placeholder="Notes / Description"
                      value={newExpense.notes || ''}
                      onChange={(e) => setNewExpense({ ...newExpense, notes: e.target.value })}
                      className="sm:col-span-2"
                      rows={2}
                    />
                    {newExpense.category === 'Supplier Payment' && (
                         <div className="sm:col-span-2">
                             <label htmlFor="proof-upload" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 flex items-center gap-2">
                                <ImageIcon className="h-4 w-4" /> Attach Proof (Optional)
                            </label>
                            <Input id="proof-upload" type="file" ref={proofImageInputRef} onChange={(e) => setNewExpense({...newExpense, proofImage: e.target.files ? e.target.files[0] : null})} className="mt-2" accept="image/*"/>
                        </div>
                    )}
                 </div>
            )}

          <Button onClick={handleAddExpense} className="w-full sm:w-auto mt-2">
            <PlusCircle className="mr-2 h-4 w-4" /> Add Record
          </Button>
        </div>
        <div className="flex items-center gap-2 mb-4">
            <Filter className="h-5 w-5 text-muted-foreground" />
            <Select value={filter} onValueChange={(value) => setFilter(value as any)}>
                <SelectTrigger className="w-full sm:w-[240px]">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Expenses</SelectItem>
                    <SelectItem value="manual">Manual Expenses</SelectItem>
                    <SelectItem value="supplier">Supplier Payments</SelectItem>
                    <SelectItem value="ad_campaign">Advertising Campaigns</SelectItem>
                </SelectContent>
            </Select>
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
                  <TableCell>{renderCell(expense, 'description')}</TableCell>
                  <TableCell>{renderCell(expense, 'user')}</TableCell>
                  <TableCell className="text-right">{renderCell(expense, 'amount')}</TableCell>
                  <TableCell className="text-right">
                     {editingRowId === expense.id ? (
                        <div className="flex items-center gap-1 justify-end">
                            <Button variant="ghost" size="icon" onClick={handleSave}><Save className="h-4 w-4 text-green-600" /></Button>
                            <Button variant="ghost" size="icon" onClick={handleCancel}><XCircle className="h-4 w-4 text-red-600" /></Button>
                        </div>
                    ) : (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="h-8 w-8 p-0">
                                    <span className="sr-only">Open menu</span>
                                    <MoreHorizontal className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleEdit(expense)} disabled={expense.category === 'Supplier Payment' || expense.category === 'Advertising Campaign'}>
                                    <Edit className="mr-2 h-4 w-4" /> Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleOpenVoucher(expense)}>
                                    <FileText className="mr-2 h-4 w-4" /> Download Voucher
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleDelete(expense.id, expense.category)} className="text-destructive focus:text-destructive">
                                    <Trash2 className="mr-2 h-4-4" /> Delete
                                </DropdownMenuItem>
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
    <ExpenseVoucherDialog 
      isOpen={!!voucherExpense}
      onOpenChange={(open) => !open && setVoucherExpense(null)}
      expense={voucherExpense}
    />
    </>
  );
}
