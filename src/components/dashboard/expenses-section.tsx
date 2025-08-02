

'use client';
import { useState, useRef, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, User, FileText, MoreHorizontal } from 'lucide-react';
import type { Expense, CashTransaction } from '@/types';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection, writeBatch } from 'firebase/firestore';
import ExpenseVoucherDialog from './expense-voucher-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Textarea } from '../ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

type ExpensesSectionProps = {
  expenses: Expense[];
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
};

const users = ['Admin', 'Shafin', 'Rakib'];

export default function ExpensesSection({ expenses, setExpenses }: ExpensesSectionProps) {
  const [newExpense, setNewExpense] = useState<Partial<Omit<Expense, 'id' | 'date'>>>({ amount: undefined, description: '', user: 'Admin', paymentMethod: 'Cash', category: 'General' });
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<Expense> | null>(null);
  const { toast } = useToast();
  const [voucherExpense, setVoucherExpense] = useState<Expense | null>(null);
  const [filter, setFilter] = useState<'all' | 'manual' | 'supplier'>('all');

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
    if (!amount || isNaN(amount) || !newExpense.description?.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please enter a valid amount and description.' });
      return;
    }
    const newExpenseData: Omit<Expense, 'id'> = { 
        date: new Date().toISOString().split('T')[0], 
        amount, 
        description: newExpense.description, 
        user: newExpense.user || 'Admin',
        paymentMethod: newExpense.paymentMethod || 'Cash',
        transactionId: newExpense.transactionId || '',
        category: newExpense.category || 'General',
        reference: newExpense.reference || '',
        notes: newExpense.notes || ''
    };
    
    try {
      const batch = writeBatch(db);
      
      const expenseRef = doc(collection(db, "expenses"));
      batch.set(expenseRef, newExpenseData);

      const cashTransactionData: Omit<CashTransaction, 'id'> = {
        date: newExpenseData.date,
        amount: amount,
        type: 'manual_expense',
        memo: `Manual Expense: ${newExpenseData.description}`,
        expenseId: expenseRef.id,
      };
      const cashRef = doc(collection(db, 'cashTransactions'));
      batch.set(cashRef, cashTransactionData);

      await batch.commit();

      setNewExpense({ amount: undefined, description: '', user: 'Admin', paymentMethod: 'Cash' });
      toast({ title: 'Success', description: 'Expense added and cash flow updated. Voucher is ready.' });

      handleOpenVoucher({ id: expenseRef.id, ...newExpenseData });

    } catch (error) {
      console.error("Error adding expense:", error);
      toast({ variant: 'destructive', title: 'Database Error', description: 'Could not save the expense.' });
    }
  };
  
  const handleDelete = async (id: string, category?: string) => {
    if (category === 'Supplier Payment') {
        toast({ variant: 'destructive', title: 'Action Denied', description: 'Supplier payments cannot be deleted from here. Please manage them in the Supplier Hub.' });
        return;
    }
    await deleteDoc(doc(db, "expenses", id));
    toast({ variant: 'destructive', title: "Deleted", description: "Expense has been removed." });
  };

  const handleEdit = (expense: Expense) => {
    if (expense.category === 'Supplier Payment') {
        toast({ variant: 'destructive', title: 'Action Denied', description: 'Supplier payments cannot be edited from here.' });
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
        <CardTitle>Manage Expenses</CardTitle>
        <CardDescription>Add, edit, and track all your business expenses. A voucher will be generated automatically.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4 mb-6 p-4 border rounded-lg">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input
              placeholder="Expense Title / Purpose*"
              value={newExpense.description || ''}
              onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
              className="lg:col-span-2"
            />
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
             <Select value={newExpense.category} onValueChange={(val: any) => setNewExpense({...newExpense, category: val})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="General">General</SelectItem>
                    <SelectItem value="Marketing">Marketing</SelectItem>
                    <SelectItem value="Utilities">Utilities</SelectItem>
                    <SelectItem value="Salary">Salary</SelectItem>
                    <SelectItem value="Transport">Transport</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
            </Select>
            <Input
              placeholder="Reference (e.g., Order ID)"
              value={newExpense.reference || ''}
              onChange={(e) => setNewExpense({ ...newExpense, reference: e.target.value })}
            />
             <Textarea
              placeholder="Notes / Description"
              value={newExpense.notes || ''}
              onChange={(e) => setNewExpense({ ...newExpense, notes: e.target.value })}
              className="lg:col-span-3"
              rows={2}
            />
          </div>
          <Button onClick={handleAddExpense} className="w-full sm:w-auto">
            <PlusCircle className="mr-2 h-4 w-4" /> Add Expense & Get Voucher
          </Button>
        </div>
         <div className="flex items-center gap-2 mb-4">
            <Button variant={filter === 'all' ? 'secondary' : 'outline'} size="sm" onClick={() => setFilter('all')}>All Expenses</Button>
            <Button variant={filter === 'manual' ? 'secondary' : 'outline'} size="sm" onClick={() => setFilter('manual')}>Manual Expenses</Button>
            <Button variant={filter === 'supplier' ? 'secondary' : 'outline'} size="sm" onClick={() => setFilter('supplier')}>Supplier Payments</Button>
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
                                <DropdownMenuItem onClick={() => handleEdit(expense)}>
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
