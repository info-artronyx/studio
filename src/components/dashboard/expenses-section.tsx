

'use client';
import { useState, useRef, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, User, FileText, MoreHorizontal, Image as ImageIcon, Filter } from 'lucide-react';
import type { Expense, CashTransaction, Supplier, SupplierPayment } from '@/types';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, writeBatch, onSnapshot, query, where, getDocs } from 'firebase/firestore';
import ExpenseVoucherDialog from './expense-voucher-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { Textarea } from '../ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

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
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<Expense> | null>(null);
  const { toast } = useToast();
  const [voucherExpense, setVoucherExpense] = useState<Expense | null>(null);
  const [filter, setFilter] = useState<'all' | 'manual' | 'supplier'>('all');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const proofImageInputRef = useRef<HTMLInputElement>(null);

   useEffect(() => {
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        return () => unsubSuppliers();
    }, []);

  const filteredExpenses = useMemo(() => {
    const sortedExpenses = expenses.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    if (filter === 'all') {
      return sortedExpenses;
    }
    if (filter === 'manual') {
      return sortedExpenses.filter(e => e.category !== 'Supplier Payment');
    }
    if (filter === 'supplier') {
      return sortedExpenses.filter(e => e.category === 'Supplier Payment');
    }
    return sortedExpenses;
  }, [expenses, filter]);

  const handleOpenVoucher = (expense: Expense) => {
    setVoucherExpense(expense);
  };
  
  const handleAddExpense = async () => {
    const amount = Number(newExpense.amount);
    const category = newExpense.category || 'General';

    if (!amount || isNaN(amount) || !newExpense.description?.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please enter a valid amount and description.' });
      return;
    }
    
    if(category === 'Supplier Payment' && !newExpense.supplierId) {
        toast({ variant: 'destructive', title: 'Error', description: 'Please select a supplier for supplier payments.' });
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
      description: supplier && category === 'Supplier Payment' ? `Payment to ${supplier.name}` : newExpense.description || '',
      user: newExpense.user || MOCK_USER_NAME,
      paymentMethod: newExpense.paymentMethod || 'Cash',
      transactionId: newExpense.transactionId || '',
      category,
      reference: newExpense.reference || '',
      notes: newExpense.notes || '',
    };
    
    const expenseRef = doc(collection(db, 'expenses'));
    batch.set(expenseRef, expenseData);
    
    const newExpenseRecord = { id: expenseRef.id, ...expenseData };

    if (category === 'Supplier Payment' && supplier) {
        const paymentData: Omit<SupplierPayment, 'id'> = {
            supplierId: supplier.id,
            supplierName: supplier.name,
            date: expenseData.date,
            amount,
            method: newExpense.paymentMethod || 'Cash',
            transactionId: newExpense.transactionId,
            notes: newExpense.notes,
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

    await batch.commit();
    toast({ variant: 'destructive', title: "Deleted", description: "Expense has been removed." });
  };

  const handleEdit = (expense: Expense) => {
    if (expense.category === 'Supplier Payment') {
        toast({ variant: 'destructive', title: 'Action Denied', description: 'Supplier payments cannot be edited from here. Please remove and re-add it.' });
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

  return (
    <>
    <Card>
      <CardHeader>
        <CardTitle>Manage Payments & Expenses</CardTitle>
        <CardDescription>Add, edit, and track all your business expenses. A voucher will be generated automatically for manual expenses.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4 mb-6 p-4 border rounded-lg">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
             <div className="col-span-1 sm:col-span-2">
                <Select value={newExpense.category} onValueChange={(val: any) => setNewExpense({...newExpense, category: val})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="General">General Expense</SelectItem>
                        <SelectItem value="Marketing">Marketing</SelectItem>
                        <SelectItem value="Utilities">Utilities</SelectItem>
                        <SelectItem value="Salary">Salary</SelectItem>
                        <SelectItem value="Transport">Transport</SelectItem>
                        <SelectItem value="Supplier Payment">Supplier Payment</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                </Select>
             </div>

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
          <Button onClick={handleAddExpense} className="w-full sm:w-auto mt-2">
            <PlusCircle className="mr-2 h-4 w-4" /> Add Record
          </Button>
        </div>
        <div className="flex items-center gap-2 mb-4">
            <Filter className="h-5 w-5 text-muted-foreground" />
            <Select value={filter} onValueChange={(value) => setFilter(value as any)}>
                <SelectTrigger className="w-full sm:w-[200px]">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Expenses</SelectItem>
                    <SelectItem value="manual">Manual Expenses</SelectItem>
                    <SelectItem value="supplier">Supplier Payments</SelectItem>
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
                                <DropdownMenuItem onClick={() => handleEdit(expense)} disabled={expense.category === 'Supplier Payment'}>
                                    <Edit className="mr-2 h-4 w-4" /> Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleOpenVoucher(expense)}>
                                    <FileText className="mr-2 h-4 w-4" /> Download Voucher
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleDelete(expense.id, expense.category)} className="text-destructive focus:text-destructive">
                                    <Trash2 className="mr-2 h-4 w-4" /> Delete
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
