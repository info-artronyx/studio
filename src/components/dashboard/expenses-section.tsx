'use client';
import { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle, Trash2, Edit, Save, XCircle, User, FileText, MoreHorizontal } from 'lucide-react';
import type { Expense } from '@/types';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, deleteDoc, collection } from 'firebase/firestore';
import ExpenseVoucherDialog from './expense-voucher-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

type ExpensesSectionProps = {
  expenses: Expense[];
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
};

const users = ['Admin', 'Shafin', 'Rakib'];

export default function ExpensesSection({ expenses, setExpenses }: ExpensesSectionProps) {
  const [newExpense, setNewExpense] = useState({ amount: '', description: '', user: 'Admin' });
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [currentRowData, setCurrentRowData] = useState<Partial<Expense> | null>(null);
  const { toast } = useToast();
  const [voucherExpense, setVoucherExpense] = useState<Expense | null>(null);
  const voucherRef = useRef<HTMLDivElement>(null);

  const generateAndDownloadVoucher = async (expense: Expense) => {
      setVoucherExpense(expense);

      // Allow time for the hidden voucher to render with the correct data
      await new Promise(resolve => setTimeout(resolve, 50)); 
      
      const voucherElement = voucherRef.current;
      if (!voucherElement) {
          toast({ variant: 'destructive', title: 'Error', description: 'Could not find voucher element to render.' });
          setVoucherExpense(null);
          return;
      }

      try {
        const canvas = await html2canvas(voucherElement, {
            scale: 2,
            useCORS: true,
            backgroundColor: '#ffffff'
        });

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const canvasWidth = canvas.width;
        const canvasHeight = canvas.height;
        const ratio = canvasWidth / canvasHeight;
        const imgWidth = pdfWidth;
        const imgHeight = imgWidth / ratio;
        
        pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
        pdf.save(`expense-voucher-${expense.id}.pdf`);
        toast({ title: "Voucher Downloaded", description: `Voucher for "${expense.description}" has been downloaded.` });
      } catch (error) {
        console.error("PDF Generation Error", error);
        toast({ variant: 'destructive', title: 'PDF Error', description: 'Failed to generate PDF voucher.' });
      } finally {
        setVoucherExpense(null);
      }
  };


  const handleAddExpense = async () => {
    const amount = parseFloat(newExpense.amount);
    if (!amount || isNaN(amount) || !newExpense.description.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please enter a valid amount and description.' });
      return;
    }
    const newExpenseData: Omit<Expense, 'id'> = { 
        date: new Date().toISOString().split('T')[0], 
        amount, 
        description: newExpense.description, 
        user: newExpense.user || 'Admin' 
    };
    
    try {
      const docRef = await addDoc(collection(db, "expenses"), newExpenseData);
      
      setNewExpense({ amount: '', description: '', user: 'Admin' });
      toast({ title: 'Success', description: 'Expense added successfully.' });

      // Auto-download voucher
      await generateAndDownloadVoucher({ id: docRef.id, ...newExpenseData });

    } catch (error) {
      console.error("Error adding expense:", error);
      toast({ variant: 'destructive', title: 'Database Error', description: 'Could not save the expense.' });
    }
  };
  
  const handleDelete = async (id: string) => {
    await deleteDoc(doc(db, "expenses", id));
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
    return value;
  };

  return (
    <>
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
           <Input
            placeholder="Who is spending"
            value={newExpense.user}
            onChange={(e) => setNewExpense({ ...newExpense, user: e.target.value })}
            className="w-full sm:w-[180px]"
          />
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
                <TableHead className="w-[100px] text-right">Actions</TableHead>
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
                                <DropdownMenuItem onClick={() => generateAndDownloadVoucher(expense)}>
                                    <FileText className="mr-2 h-4 w-4" /> Download Voucher
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleDelete(expense.id)} className="text-destructive focus:text-destructive">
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
    {/* Hidden voucher for rendering */}
    {voucherExpense && (
        <div className="fixed -left-[9999px] top-0 opacity-0 pointer-events-none">
            <div ref={voucherRef} className="bg-white text-gray-900 p-8 w-[210mm]">
                <div className="text-center mb-8">
                    <h1 className="text-2xl font-bold font-headline">ARTRONYX Expense Voucher</h1>
                    <p className="text-sm">Level 2 (By Lift), Concord Town Center, Khulshi, Chittagong</p>
                    <p className="text-sm">info.artronyx@gmail.com | +880 1615923340</p>
                </div>

                <div className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm mb-8">
                    <div><strong className="font-medium text-gray-600">Expense Purpose:</strong> {voucherExpense.description}</div>
                    <div><strong className="font-medium text-gray-600">Category:</strong> Manual Expense</div>
                    <div><strong className="font-medium text-gray-600">Expense Date:</strong> {new Date(voucherExpense.date).toLocaleDateString('en-CA')}</div>
                    <div><strong className="font-medium text-gray-600">Added By:</strong> {voucherExpense.user}</div>
                    <div className="col-span-2"><strong className="font-medium text-gray-600">Amount:</strong> <span className="font-bold text-lg">BDT {voucherExpense.amount.toLocaleString()}</span></div>
                </div>

                <div className="mt-20 pt-10 grid grid-cols-2 gap-8 text-center text-sm">
                    <div>
                        <p className="border-t border-gray-400 pt-2">Paid By</p>
                    </div>
                    <div>
                         <p className="border-t border-gray-400 pt-2">Approved By</p>
                    </div>
                </div>
                 <p className="text-xs text-gray-500 text-center mt-8">
                    Voucher generated on: {new Date().toLocaleString()}
                </p>
            </div>
        </div>
    )}
    </>
  );
}
