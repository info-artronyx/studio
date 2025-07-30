'use client';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PlusCircle, Trash2, Edit, Save, XCircle, User } from 'lucide-react';
import type { Expense } from '@/types';
import { useToast } from "@/hooks/use-toast";

type ExpensesSectionProps = {
  expenses: Expense[];
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
};

const users = ['Admin', 'Shafin', 'Rakib'];

export default function ExpensesSection({ expenses, setExpenses }: ExpensesSectionProps) {
  const [newExpense, setNewExpense] = useState({ amount: '', description: '', user: users[0] });
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<Expense> | null>(null);
  const { toast } = useToast();

  const handleAddExpense = () => {
    const amount = parseFloat(newExpense.amount);
    if (!amount || isNaN(amount) || !newExpense.description.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please enter a valid amount and description.' });
      return;
    }
    const newId = `expense-${Date.now()}`;
    setExpenses(prev => [...prev, { id: newId, date: new Date().toISOString().split('T')[0], amount, description: newExpense.description, user: newExpense.user }]);
    setNewExpense({ amount: '', description: '', user: users[0] });
    toast({ title: 'Success', description: 'Expense added successfully.' });
  };
  
  const handleDelete = (id: string) => {
    setExpenses(prev => prev.filter(e => e.id !== id));
    toast({ variant: 'destructive', title: "Deleted", description: "Expense has been removed." });
  };

  const handleEdit = (expense: Expense) => {
    setEditingRowId(expense.id);
    setCurrentRowData(expense);
  };

  const handleCancel = () => {
    setEditingRowId(null);
    setCurrentRowData(null);
  };

  const handleSave = () => {
      if (!currentRowData || !editingRowId) return;
      setExpenses(prev => prev.map(e => e.id === editingRowId ? (currentRowData as Expense) : e));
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
            return (
                 <Select value={value as string} onValueChange={val => handleChange('user', val)}>
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        {users.map(user => <SelectItem key={user} value={user}>{user}</SelectItem>)}
                    </SelectContent>
                </Select>
            )
        }
    }

    if (field === 'amount') return `BDT ${Number(value).toLocaleString()}`;
    if (field === 'date') return new Date(value as string).toLocaleDateString('en-CA');
    if (field === 'user') return <div className="flex items-center gap-2"><User className="h-4 w-4 text-muted-foreground" /> {value}</div>
    return value;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Manage Expenses</CardTitle>
        <CardDescription>Add, edit, and track all your business expenses.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col sm:flex-row items-center gap-4 mb-6 p-4 border rounded-lg">
          <Input
            type="number"
            placeholder="Amount"
            value={newExpense.amount}
            onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })}
            className="flex-grow"
          />
          <Input
            placeholder="Description"
            value={newExpense.description}
            onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
            className="flex-grow"
          />
           <Select value={newExpense.user} onValueChange={val => setNewExpense({...newExpense, user: val})}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Select User" />
              </SelectTrigger>
              <SelectContent>
                  {users.map(user => <SelectItem key={user} value={user}>{user}</SelectItem>)}
              </SelectContent>
          </Select>
          <Button onClick={handleAddExpense} className="w-full sm:w-auto">
            <PlusCircle className="mr-2 h-4 w-4" /> Add Expense
          </Button>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>User</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-[100px] text-right"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.map((expense) => (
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
                        <div className="flex items-center gap-1 justify-end">
                            <Button variant="ghost" size="icon" onClick={() => handleEdit(expense)}><Edit className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDelete(expense.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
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
  );
}
