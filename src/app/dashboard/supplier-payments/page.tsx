
'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, addDoc, writeBatch, setDoc, deleteDoc, getDocs, query, where } from 'firebase/firestore';
import type { Order, Supplier, SupplierPayment, CashTransaction, Expense } from '@/types';
import { PlusCircle, HandCoins, Truck, AlertCircle, Banknote, CreditCard, Smartphone, Link2, MoreHorizontal, Trash2, Edit, Save, XCircle, Globe, Pencil, Upload, Image as ImageIcon } from 'lucide-react';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart as RechartsBarChart, XAxis, YAxis, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useIsMobile } from '@/hooks/use-mobile';


export default function SupplierPaymentsPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [payments, setPayments] = useState<SupplierPayment[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();
    const isMobile = useIsMobile();

    const [newPayment, setNewPayment] = useState({
        supplierId: '',
        amount: '',
        method: 'Bank' as SupplierPayment['method'],
        transactionId: '',
        notes: '',
        proofImage: null as File | null,
    });
    
    // State for supplier management
    const [isEditingSupplier, setIsEditingSupplier] = useState<Supplier | null>(null);
    const [newSupplier, setNewSupplier] = useState({ name: '', contactNumber: '', address: '', whatsappLink: '', sourceType: 'Local' as 'Local' | 'China', notes: '' });
    const proofImageInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const unsubOrders = onSnapshot(collection(db, 'orders'), (snapshot) => {
            setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
            setLoading(false);
        });
        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        const unsubPayments = onSnapshot(collection(db, 'supplierPayments'), (snapshot) => {
            setPayments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SupplierPayment)));
        });

        return () => {
            unsubOrders();
            unsubSuppliers();
            unsubPayments();
        };
    }, []);

    const supplierFinancials = useMemo(() => {
        const financials: { [key: string]: { totalDue: number; totalPaid: number; balance: number; name: string } } = {};

        suppliers.forEach(s => {
            financials[s.id] = { totalDue: 0, totalPaid: 0, balance: 0, name: s.name };
        });

        orders.forEach(order => {
            if (order.deliveryStatus === 'Delivered') {
                const supplier = suppliers.find(s => s.name === order.supplierName);
                if (supplier && financials[supplier.id]) {
                    financials[supplier.id].totalDue += order.purchasePrice;
                }
            }
        });

        payments.forEach(payment => {
            if (financials[payment.supplierId]) {
                financials[payment.supplierId].totalPaid += payment.amount;
            }
        });

        Object.keys(financials).forEach(id => {
            financials[id].balance = financials[id].totalDue - financials[id].totalPaid;
        });

        return Object.entries(financials).map(([id, data]) => ({ id, ...data }));
    }, [orders, suppliers, payments]);
    
    const duesChartData = useMemo(() => {
        return supplierFinancials
            .filter(s => s.balance > 0)
            .sort((a, b) => b.balance - a.balance)
            .slice(0, 10);
    }, [supplierFinancials]);
    
     const handleAddPayment = async () => {
        const { supplierId, amount: amountStr, method, transactionId, notes, proofImage } = newPayment;
        const amount = parseFloat(amountStr);

        if (!supplierId || !amount || isNaN(amount)) {
            toast({ variant: "destructive", title: "Error", description: "Please select a supplier and enter a valid amount." });
            return;
        }

        const supplier = suppliers.find(s => s.id === supplierId);
        if (!supplier) return;
        
        setLoading(true);

        let proofImageUrl = '';
        if (proofImage) {
            try {
                const storage = getStorage();
                const storageRef = ref(storage, `payment_proofs/${Date.now()}-${proofImage.name}`);
                const snapshot = await uploadBytes(storageRef, proofImage);
                proofImageUrl = await getDownloadURL(snapshot.ref);
            } catch (error) {
                 console.error("Error uploading image: ", error);
                 toast({ variant: "destructive", title: "Image Upload Failed", description: "Could not upload payment proof. Please try again." });
                 setLoading(false);
                 return;
            }
        }

        const paymentData: Omit<SupplierPayment, 'id'> = {
            supplierId,
            supplierName: supplier.name,
            date: new Date().toISOString().split('T')[0],
            amount,
            method,
            transactionId,
            notes,
            proofImageUrl,
        };
        
        const cashTransactionData: Omit<CashTransaction, 'id'> = {
            date: new Date().toISOString().split('T')[0],
            amount: amount,
            type: 'supplier_payment',
            memo: `Payment to ${supplier.name}`,
            supplierId: supplierId
        }
        
        const expenseData: Omit<Expense, 'id'> = {
            date: paymentData.date,
            amount: paymentData.amount,
            description: `Payment to supplier: ${supplier.name}`,
            user: 'Admin', // Or from auth context
            paymentMethod: paymentData.method,
            transactionId: paymentData.transactionId,
            category: 'Supplier Payment',
            reference: `sup-${supplier.id}`,
            notes: paymentData.notes,
        };

        try {
            const batch = writeBatch(db);
            const paymentRef = doc(collection(db, 'supplierPayments'));
            batch.set(paymentRef, paymentData);
            
            const cashRef = doc(collection(db, 'cashTransactions'));
            batch.set(cashRef, cashTransactionData);

            const expenseRef = doc(collection(db, 'expenses'));
            batch.set(expenseRef, expenseData);

            await batch.commit();

            toast({ title: "Success", description: "Payment recorded successfully and added to expenses." });
            setNewPayment({ supplierId: '', amount: '', method: 'Bank', transactionId: '', notes: '', proofImage: null });
            if (proofImageInputRef.current) {
                proofImageInputRef.current.value = '';
            }

        } catch (error) {
            console.error("Error adding payment: ", error);
            toast({ variant: "destructive", title: "Error", description: "Failed to record payment." });
        } finally {
            setLoading(false);
        }
    };
    
    const handleAddSupplier = async () => {
        if (!newSupplier.name) {
            toast({ variant: 'destructive', title: 'Error', description: 'Supplier name is required.' });
            return;
        }
        await addDoc(collection(db, 'suppliers'), newSupplier);
        toast({ title: 'Success', description: 'Supplier added successfully.' });
        setNewSupplier({ name: '', contactNumber: '', address: '', whatsappLink: '', sourceType: 'Local', notes: '' });
    };

    const handleUpdateSupplier = async () => {
        if (!isEditingSupplier) return;
        const { id, ...dataToSave } = isEditingSupplier;
        await setDoc(doc(db, 'suppliers', id), dataToSave);
        toast({ title: 'Success', description: 'Supplier updated successfully.' });
        setIsEditingSupplier(null);
    };

    const handleRemoveSupplier = async (supplierId: string) => {
        await deleteDoc(doc(db, 'suppliers', supplierId));
        toast({ variant: 'destructive', title: 'Supplier Removed', description: 'The supplier has been removed.' });
    };
    
    const renderSupplierCell = (supplier: Supplier, field: keyof Supplier) => {
        const isCurrentEditing = isEditingSupplier?.id === supplier.id;
        const value = isCurrentEditing && isEditingSupplier ? isEditingSupplier[field] : supplier[field];

        if (isCurrentEditing) {
             if (field === 'sourceType') {
                return (
                    <Select value={value as any} onValueChange={val => setIsEditingSupplier({...isEditingSupplier, sourceType: val as any})}>
                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Local">Local</SelectItem>
                            <SelectItem value="China">China</SelectItem>
                        </SelectContent>
                    </Select>
                );
            }
            if (field === 'notes') {
                return <Textarea value={value as string || ''} onChange={(e) => setIsEditingSupplier({...isEditingSupplier, [field]: e.target.value})} className="h-8" />;
            }
            return <Input value={value as string || ''} onChange={(e) => setIsEditingSupplier({...isEditingSupplier, [field]: e.target.value})} className="h-8" />;
        }
        if (field === 'whatsappLink' && value) {
            return (
                <a href={value as string} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                    <Link2 className="h-4 w-4" />
                    Open
                </a>
            );
        }
        return value;
    }
    
    const getPaymentMethodIcon = (method: string) => {
        switch(method) {
            case 'Bank': return <CreditCard className="h-4 w-4" />;
            case 'Cash': return <Banknote className="h-4 w-4" />;
            case 'bKash':
            case 'Nagad':
            case 'Rocket':
            case 'Upay':
                 return <Smartphone className="h-4 w-4" />;
            default: return <HandCoins className="h-4 w-4" />;
        }
    }


    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <h2 className="text-3xl font-bold tracking-tight">Supplier Hub</h2>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                 <Card className="lg:col-span-1">
                    <CardHeader>
                        <CardTitle>Record New Payment</CardTitle>
                        <CardDescription>Log a new payment made to a supplier.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <Select onValueChange={(val) => setNewPayment({...newPayment, supplierId: val})} value={newPayment.supplierId}>
                            <SelectTrigger><SelectValue placeholder="Select Supplier..." /></SelectTrigger>
                            <SelectContent>
                                {suppliers.map(s => (
                                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Input type="number" placeholder="Amount Paid (BDT)" value={newPayment.amount} onChange={e => setNewPayment({...newPayment, amount: e.target.value})} />
                         <Select onValueChange={(val: any) => setNewPayment({...newPayment, method: val})} value={newPayment.method}>
                            <SelectTrigger><SelectValue/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Bank">Bank Transfer</SelectItem>
                                <SelectItem value="Cash">Cash Payment</SelectItem>
                                <SelectItem value="bKash">bKash</SelectItem>
                                <SelectItem value="Nagad">Nagad</SelectItem>
                                <SelectItem value="Rocket">Rocket</SelectItem>
                                <SelectItem value="Upay">Upay</SelectItem>
                                <SelectItem value="Other">Other</SelectItem>
                            </SelectContent>
                        </Select>
                        <Input placeholder="Transaction ID / Reference" value={newPayment.transactionId} onChange={e => setNewPayment({...newPayment, transactionId: e.target.value})} />
                        <Textarea placeholder="Payment Notes (optional)" value={newPayment.notes} onChange={e => setNewPayment({...newPayment, notes: e.target.value})} />
                        <div>
                             <label htmlFor="proof-upload" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 flex items-center gap-2">
                                <ImageIcon className="h-4 w-4" /> Attach Proof (Optional)
                            </label>
                            <Input id="proof-upload" type="file" ref={proofImageInputRef} onChange={(e) => setNewPayment({...newPayment, proofImage: e.target.files ? e.target.files[0] : null})} className="mt-2" accept="image/*"/>
                        </div>
                        <Button onClick={handleAddPayment} className="w-full" disabled={loading}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Add Payment Record
                        </Button>
                    </CardContent>
                </Card>
                 {!isMobile && (
                    <Card className="lg:col-span-2">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                               <AlertCircle className="h-5 w-5 text-destructive"/>
                               Top Supplier Dues
                            </CardTitle>
                            <CardDescription>Total outstanding balance for top suppliers.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ChartContainer config={{
                                balance: {
                                    label: "Balance",
                                    color: "hsl(var(--destructive))",
                                },
                            }} className="w-full h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <RechartsBarChart accessibilityLayer data={duesChartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                                        <CartesianGrid vertical={false} />
                                        <XAxis dataKey="name" tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} angle={-45} textAnchor="end" height={60} />
                                        <YAxis tickFormatter={(value) => `BDT ${Number(value)/1000}k`} tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} />
                                        <ChartTooltip
                                            cursor={{ fill: 'hsl(var(--muted))' }}
                                            content={<ChartTooltipContent hideLabel formatter={(value, name, props) => [`BDT ${Number(value).toLocaleString()}`, props.payload.name]} />} 
                                        />
                                        <Legend />
                                        <Bar dataKey="balance" name="Balance Owed" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} />
                                    </RechartsBarChart>
                                </ResponsiveContainer>
                            </ChartContainer>
                        </CardContent>
                    </Card>
                 )}
            </div>
            
            <Card>
                <CardHeader>
                    <CardTitle>Supplier Financials Overview</CardTitle>
                    <CardDescription>Summary of total dues, payments, and outstanding balances for each supplier.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Supplier</TableHead>
                                    <TableHead className="text-right">Total Purchase (Due)</TableHead>
                                    <TableHead className="text-right">Total Paid</TableHead>
                                    <TableHead className="text-right font-bold">Balance Owed</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {supplierFinancials.sort((a,b) => b.balance - a.balance).map(s => (
                                    <TableRow key={s.id} className={s.balance > 0 ? "bg-red-50/50 hover:bg-red-50/80 dark:bg-red-900/20 dark:hover:bg-red-900/30" : ""}>
                                        <TableCell className="font-medium">{s.name}</TableCell>
                                        <TableCell className="text-right">BDT {s.totalDue.toLocaleString()}</TableCell>
                                        <TableCell className="text-right text-green-600">BDT {s.totalPaid.toLocaleString()}</TableCell>
                                        <TableCell className="text-right font-bold text-destructive">BDT {s.balance.toLocaleString()}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Payment History</CardTitle>
                    <CardDescription>A log of all payments made to suppliers.</CardDescription>
                </CardHeader>
                <CardContent>
                     <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Supplier</TableHead>
                                    <TableHead>Method</TableHead>
                                    <TableHead>Transaction ID / Ref</TableHead>
                                    <TableHead>Notes</TableHead>
                                    <TableHead>Proof</TableHead>
                                    <TableHead className="text-right">Amount Paid</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {payments.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(p => (
                                    <TableRow key={p.id}>
                                        <TableCell>{new Date(p.date).toLocaleDateString('en-CA')}</TableCell>
                                        <TableCell className="font-medium">{p.supplierName}</TableCell>
                                        <TableCell><div className="flex items-center gap-2">{getPaymentMethodIcon(p.method)} {p.method}</div></TableCell>
                                        <TableCell className="font-mono text-xs">{p.transactionId}</TableCell>
                                        <TableCell>{p.notes}</TableCell>
                                        <TableCell>
                                            {p.proofImageUrl && (
                                                <a href={p.proofImageUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                                    <Link2 className="h-4 w-4" />
                                                </a>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right font-semibold text-green-600">BDT {p.amount.toLocaleString()}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                     </div>
                </CardContent>
            </Card>
            
            <Card>
                <CardHeader>
                    <CardTitle>Add New Supplier</CardTitle>
                    <CardDescription>Enter the details for a new supplier.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input placeholder="Supplier Name*" value={newSupplier.name} onChange={e => setNewSupplier({ ...newSupplier, name: e.target.value })} />
                        <Input placeholder="Contact Number" value={newSupplier.contactNumber} onChange={e => setNewSupplier({ ...newSupplier, contactNumber: e.target.value })} />
                        <Select value={newSupplier.sourceType} onValueChange={(val: 'Local' | 'China') => setNewSupplier({ ...newSupplier, sourceType: val })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                              <SelectItem value="Local">Local</SelectItem>
                              <SelectItem value="China">China</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input placeholder="Store Address" value={newSupplier.address} onChange={e => setNewSupplier({ ...newSupplier, address: e.target.value })} />
                        <Input placeholder="WhatsApp Group Link" className="sm:col-span-2" value={newSupplier.whatsappLink} onChange={e => setNewSupplier({ ...newSupplier, whatsappLink: e.target.value })} />
                        <Textarea placeholder="Notes (location, product type, usual prices)" className="sm:col-span-2" value={newSupplier.notes} onChange={e => setNewSupplier({ ...newSupplier, notes: e.target.value })} />
                    </div>
                    <Button onClick={handleAddSupplier} className="w-full sm:w-auto">
                        <PlusCircle className="mr-2 h-4 w-4" /> Add Supplier
                    </Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Manage Suppliers</CardTitle>
                    <CardDescription>View, edit, or remove existing suppliers.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Name</TableHead>
                                    <TableHead><div className="flex items-center gap-2"><Globe className="h-4 w-4" />Source</div></TableHead>
                                    <TableHead>Contact</TableHead>
                                    <TableHead>Address</TableHead>
                                    <TableHead><div className="flex items-center gap-2"><Pencil className="h-4 w-4" />Notes</div></TableHead>
                                    <TableHead>WhatsApp</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {suppliers.map((supplier) => (
                                    <TableRow key={supplier.id}>
                                        <TableCell className="font-medium">{renderSupplierCell(supplier, 'name')}</TableCell>
                                        <TableCell>{renderSupplierCell(supplier, 'sourceType')}</TableCell>
                                        <TableCell>{renderSupplierCell(supplier, 'contactNumber')}</TableCell>
                                        <TableCell>{renderSupplierCell(supplier, 'address')}</TableCell>
                                        <TableCell>{renderSupplierCell(supplier, 'notes')}</TableCell>
                                        <TableCell>{renderSupplierCell(supplier, 'whatsappLink')}</TableCell>
                                        <TableCell className="text-right">
                                             {isEditingSupplier?.id === supplier.id ? (
                                                <div className="flex items-center gap-1 justify-end">
                                                    <Button variant="ghost" size="icon" onClick={handleUpdateSupplier}><Save className="h-4 w-4 text-green-600" /></Button>
                                                    <Button variant="ghost" size="icon" onClick={() => setIsEditingSupplier(null)}><XCircle className="h-4 w-4 text-red-600" /></Button>
                                                </div>
                                            ) : (
                                            <AlertDialog>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" className="h-8 w-8 p-0">
                                                            <span className="sr-only">Open menu</span>
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onClick={() => setIsEditingSupplier(supplier)}>
                                                            <Edit className="mr-2 h-4 w-4" /> Edit
                                                        </DropdownMenuItem>
                                                        <AlertDialogTrigger asChild>
                                                            <DropdownMenuItem className="text-destructive focus:text-destructive">
                                                                <Trash2 className="mr-2 h-4 w-4" /> Remove
                                                            </DropdownMenuItem>
                                                        </AlertDialogTrigger>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                        <AlertDialogDescription>
                                                            This will permanently remove the supplier. This action cannot be undone.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                        <AlertDialogAction onClick={() => handleRemoveSupplier(supplier.id)} className="bg-destructive hover:bg-destructive/90">
                                                            Yes, remove supplier
                                                        </AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
