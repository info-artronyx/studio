
'use client';
import { useState, useEffect, useMemo } from 'react';
import type { Customer, Order } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MoreHorizontal, Trash2, Edit, Save, XCircle, UserPlus, Phone, MapPin, Mail, FileSpreadsheet, Search, Check, TrendingUp, XIcon, CheckIcon, History, MessageSquare, ArrowUpDown, X, Loader2, Send, AlertCircle } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useToast } from "@/hooks/use-toast";
import * as XLSX from 'xlsx';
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
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, setDoc, addDoc, deleteDoc } from 'firebase/firestore';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogContent, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

type FilterType = 'most_ordered' | 'most_delivered' | 'most_cancelled';

export default function CustomersPage() {
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [isEditing, setIsEditing] = useState<Customer | null>(null);
    const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', address: '', email: '', tags: '' });
    const { toast } = useToast();
    const [searchQuery, setSearchQuery] = useState('');
    const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);
    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    const [filter, setFilter] = useState<FilterType>('most_ordered');
    const [isBulkSmsOpen, setIsBulkSmsOpen] = useState(false);
    const [bulkSmsMessage, setBulkSmsMessage] = useState('Hi {{name}}, thanks for being our valued customer! — ARTRONYX');
    const [isSendingSms, setIsSendingSms] = useState(false);

    useEffect(() => {
        const unsubCustomers = onSnapshot(collection(db, 'customers'), (snapshot) => {
            setCustomers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer)));
        });
        const unsubOrders = onSnapshot(collection(db, 'orders'), (snapshot) => {
            setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
        });
        return () => {
            unsubCustomers();
            unsubOrders();
        };
    }, []);
    
     const augmentedCustomers = useMemo(() => {
        return customers.map(customer => {
            const customerOrders = orders.filter(o => o.customerContact === customer.phone);
            const totalOrders = customerOrders.length;
            const deliveredOrders = customerOrders.filter(o => o.deliveryStatus === 'Delivered' || o.deliveryStatus === 'Walk-in Customer').length;
            const cancelledOrders = customerOrders.filter(o => ['Cancelled', 'Returned', 'Failed'].includes(o.deliveryStatus)).length;
            return {
                ...customer,
                totalOrders,
                deliveredOrders,
                cancelledOrders
            };
        });
    }, [customers, orders]);
    
    const filteredCustomers = useMemo(() => {
        let sorted = [...augmentedCustomers];
        
        if (filter === 'most_ordered') sorted.sort((a, b) => b.totalOrders - a.totalOrders);
        else if (filter === 'most_delivered') sorted.sort((a, b) => b.deliveredOrders - a.deliveredOrders);
        else if (filter === 'most_cancelled') sorted.sort((a, b) => b.cancelledOrders - a.cancelledOrders);

        if (!searchQuery) return sorted;
        const lowercasedQuery = searchQuery.toLowerCase();
        return sorted.filter(customer =>
            customer.name.toLowerCase().includes(lowercasedQuery) ||
            customer.phone.toLowerCase().includes(lowercasedQuery) ||
            (customer.email && customer.email.toLowerCase().includes(lowercasedQuery))
        );
    }, [augmentedCustomers, searchQuery, filter]);

    const isAllSelected = useMemo(() => filteredCustomers.length > 0 && selectedRows.length === filteredCustomers.length, [filteredCustomers, selectedRows]);

    const handleSelectAll = (checked: boolean) => setSelectedRows(checked ? filteredCustomers.map(c => c.id) : []);
    const handleRowSelect = (id: string, checked: boolean) => setSelectedRows(prev => checked ? [...prev, id] : prev.filter(rowId => rowId !== id));

    const handleAddCustomer = async () => {
        if (!newCustomer.name || !newCustomer.phone) {
            toast({ variant: 'destructive', title: 'Error', description: 'Customer name and phone are required.' });
            return;
        }
        const newCustomerData: Omit<Customer, 'id'> = {
            name: newCustomer.name,
            phone: newCustomer.phone,
            address: newCustomer.address,
            email: newCustomer.email,
            tags: newCustomer.tags.split(',').map(tag => tag.trim()).filter(Boolean),
            orderHistory: [],
        };
        await addDoc(collection(db, 'customers'), newCustomerData);
        toast({ title: 'Success', description: 'Customer added successfully.' });
        setNewCustomer({ name: '', phone: '', address: '', email: '', tags: '' });
    };
    
    const handleUpdateCustomer = async () => {
        if (!isEditing) return;
        const { id, ...dataToSave } = isEditing;
        if (typeof dataToSave.tags === 'string') dataToSave.tags = (dataToSave.tags as string).split(',').map(tag => tag.trim()).filter(Boolean);
        await setDoc(doc(db, 'customers', id), dataToSave);
        toast({ title: 'Success', description: 'Customer updated successfully.' });
        setIsEditing(null);
    };

    const handleRemoveCustomer = (customerId: string) => {
        deleteDoc(doc(db, 'customers', customerId));
        toast({ variant: "destructive", title: "Customer Removed", description: `The customer has been removed.` });
    };

    const handleEditingChange = (field: keyof Customer, value: any) => {
      if (!isEditing) return;
      setIsEditing({ ...isEditing, [field]: value });
    };

    const handleExportExcel = () => {
        const dataToExport = filteredCustomers.map(c => ({ Name: c.name, Phone: c.phone, Email: c.email || '', Address: c.address, Tags: (c.tags || []).join(', '), 'Total Orders': c.totalOrders, 'Delivered Orders': c.deliveredOrders, 'Cancelled Orders': c.cancelledOrders }));
        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Customers');
        XLSX.writeFile(workbook, 'customers.xlsx');
        toast({ title: 'Export Successful' });
    };
    
    const handleSendBulkSms = async () => {
        if (selectedRows.length === 0 || !bulkSmsMessage.trim()) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select customers and write a message.' });
            return;
        }
        setIsSendingSms(true);
        try {
            const selectedCustomers = customers.filter(c => selectedRows.includes(c.id));
            const phones = selectedCustomers.map(c => ({ name: c.name, phone: c.phone }));
            const response = await fetch('/api/bulk-sms', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phones, message: bulkSmsMessage }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Failed to send bulk SMS.');
            toast({ title: 'Bulk SMS Sent', description: `${result.successCount} messages sent successfully.` });
            setIsBulkSmsOpen(false);
            setSelectedRows([]);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Bulk SMS Error', description: error.message });
        } finally {
            setIsSendingSms(false);
        }
    };

    const renderCell = (customer: any, field: keyof Customer | 'totalOrders' | 'deliveredOrders' | 'cancelledOrders') => {
        const isCurrentEditing = isEditing?.id === customer.id;
        let value = isCurrentEditing && isEditing ? (isEditing as any)[field] : customer[field];
        if (isCurrentEditing) {
            if (field === 'tags') return <Input value={Array.isArray(value) ? value.join(', ') : ''} onChange={(e) => handleEditingChange(field, e.target.value)} className="h-8" />;
            return <Input value={value as string || ''} onChange={(e) => handleEditingChange(field, e.target.value)} className="h-8" />;
        }
        if (field === 'tags') return (Array.isArray(value) ? value : []).map(tag => <span key={tag} className="mr-1 inline-block bg-muted text-muted-foreground text-xs px-2 py-1 rounded-full">{tag}</span>);
        if (field === 'orderHistory') return `${customer.totalOrders} Orders`;
        return value;
    }

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <h2 className="text-2xl font-bold tracking-tight">Customer Book</h2>
            <Card>
                <CardHeader><CardTitle>Add New Customer</CardTitle><CardDescription>Enter details for a new entry.</CardDescription></CardHeader>
                <CardContent className="space-y-4">
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input placeholder="Name*" value={newCustomer.name} onChange={e => setNewCustomer({ ...newCustomer, name: e.target.value })} />
                        <Input placeholder="Phone*" value={newCustomer.phone} onChange={e => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
                        <Input placeholder="Email" value={newCustomer.email} onChange={e => setNewCustomer({ ...newCustomer, email: e.target.value })} className="sm:col-span-2" />
                        <Textarea placeholder="Address" className="sm:col-span-2" value={newCustomer.address} onChange={e => setNewCustomer({ ...newCustomer, address: e.target.value })} rows={2}/>
                        <Input placeholder="Tags (VIP, COD...)" className="sm:col-span-2" value={newCustomer.tags} onChange={e => setNewCustomer({ ...newCustomer, tags: e.target.value })} />
                    </div>
                    <Button onClick={handleAddCustomer} className="w-full sm:w-auto"><UserPlus className="mr-2 h-4 w-4" /> Add Customer</Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center">
                    <div><CardTitle>Manage Customers</CardTitle><CardDescription>View, edit, or remove existing records.</CardDescription></div>
                    <div className="flex gap-2">
                        {selectedRows.length > 0 && <Button onClick={() => setIsBulkSmsOpen(true)}><MessageSquare className="mr-2 h-4 w-4"/> Send Bulk SMS ({selectedRows.length})</Button>}
                        <Button variant="outline" onClick={handleExportExcel}><FileSpreadsheet className="mr-2 h-4 w-4" /> Export Excel</Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="mb-4 space-y-4">
                        <div className="relative w-full sm:max-w-xs"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-8" /></div>
                         <div className="flex items-center gap-2 rounded-md bg-muted p-1 overflow-x-auto">
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", filter === 'most_ordered' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} size="sm" onClick={() => setFilter('most_ordered')}><TrendingUp className="h-4 w-4" />Most Ordered</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", filter === 'most_delivered' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} size="sm" onClick={() => setFilter('most_delivered')}><CheckIcon className="h-4 w-4" />Most Delivered</Button>
                            <Button className={cn("h-8 flex-shrink-0 gap-1.5", filter === 'most_cancelled' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} size="sm" onClick={() => setFilter('most_cancelled')}><XIcon className="h-4 w-4" />Most Cancelled</Button>
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} /></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><UserPlus className="h-4 w-4" />Name</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><Phone className="h-4 w-4" />Phone</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><Mail className="h-4 w-4" />Email</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><MapPin className="h-4 w-4" />Address</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><ArrowUpDown className="h-4 w-4" />Orders</div></TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredCustomers.map((customer) => (
                                    <TableRow key={customer.id} data-state={selectedRows.includes(customer.id) ? "selected" : ""}>
                                         <TableCell><Checkbox checked={selectedRows.includes(customer.id)} onCheckedChange={(checked) => handleRowSelect(customer.id, !!checked)} /></TableCell>
                                        <TableCell className="font-medium">{renderCell(customer, 'name')}</TableCell>
                                        <TableCell>{renderCell(customer, 'phone')}</TableCell>
                                        <TableCell>{renderCell(customer, 'email')}</TableCell>
                                        <TableCell>{renderCell(customer, 'address')}</TableCell>
                                        <TableCell>{renderCell(customer, 'totalOrders')}</TableCell>
                                        <TableCell className="text-right">
                                             {isEditing?.id === customer.id ? (
                                                <div className="flex items-center gap-1 justify-end"><Button variant="ghost" size="icon" onClick={handleUpdateCustomer}><Save className="h-4 w-4 text-green-600" /></Button><Button variant="ghost" size="icon" onClick={() => setIsEditing(null)}><XCircle className="h-4 w-4 text-red-600" /></Button></div>
                                            ) : (
                                            <AlertDialog>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onClick={() => setIsEditing(customer)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => setHistoryCustomer(customer)}><History className="mr-2 h-4 w-4" /> History</DropdownMenuItem>
                                                        <AlertDialogTrigger asChild><DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={(e) => e.preventDefault()}><Trash2 className="mr-2 h-4 w-4" /> Purge</DropdownMenuItem></AlertDialogTrigger>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                                <AlertDialogContent className="rounded-[5px]"><AlertDialogHeader><AlertDialogTitle className="font-black uppercase">Delete Customer?</AlertDialogTitle><AlertDialogDescription className="text-xs">Irreversible action. This will delete the customer and all history.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="text-[10px] font-black uppercase">Abort</AlertDialogCancel><AlertDialogAction onClick={() => handleRemoveCustomer(customer.id)} className="bg-destructive text-[10px] font-black uppercase">Confirm Purge</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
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

             <Dialog open={isBulkSmsOpen} onOpenChange={setIsBulkSmsOpen}>
                <DialogContent className="max-w-md rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-xl">
                    <div className="bg-primary p-6 text-white flex items-center justify-between">
                        <div><DialogTitle className="text-xl font-black tracking-tight uppercase">Bulk SMS Preview</DialogTitle><DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Review message for {selectedRows.length} recipient(s)</DialogDescription></div>
                        <Button variant="ghost" size="icon" onClick={() => setIsBulkSmsOpen(false)} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button>
                    </div>
                    <div className="p-6 space-y-4">
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase opacity-40">Message Body</Label>
                            <Textarea value={bulkSmsMessage} onChange={(e) => setBulkSmsMessage(e.target.value)} className="min-h-[150px] rounded-[5px] bg-muted/30 border-none shadow-inner p-4 font-medium text-sm" />
                        </div>
                        <Alert className="bg-primary/5 border-primary/20 rounded-[5px] py-3"><AlertCircle className="h-4 w-4 text-primary" /><div className="text-[10px] font-black uppercase text-primary/60 tracking-widest ml-2">Tip: Use {"{{name}}"} and {"{{brand}}"} placeholders.</div></Alert>
                    </div>
                    <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                        <Button variant="ghost" onClick={() => setIsBulkSmsOpen(false)} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-12">Cancel</Button>
                        <Button onClick={handleSendBulkSms} disabled={isSendingSms} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20 bg-primary text-white">
                            {isSendingSms ? <Loader2 className="animate-spin h-4 w-4" /> : <><Send className="mr-2 h-4 w-4" /> Send Bulk</>}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
