
'use client';
import { useState, useEffect, useMemo } from 'react';
import type { Customer, Order } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MoreHorizontal, Trash2, Edit, Save, XCircle, UserPlus, Phone, MapPin, Tag, History, Mail, FileSpreadsheet, Search, FileText, Checkbox, MessageSquare, ArrowUpDown, TrendingUp, XIcon, CheckIcon } from 'lucide-react';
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
import InvoiceDialog from '@/components/dashboard/invoice-dialog';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';

type FilterType = 'most_ordered' | 'most_delivered' | 'most_cancelled';

export default function CustomersPage() {
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [isEditing, setIsEditing] = useState<Customer | null>(null);
    const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', address: '', email: '', tags: '' });
    const { toast } = useToast();
    const [searchQuery, setSearchQuery] = useState('');
    const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);
    const [orderForInvoice, setOrderForInvoice] = useState<Order | null>(null);
    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    const [filter, setFilter] = useState<FilterType>('most_ordered');
    const [isBulkSmsOpen, setIsBulkSmsOpen] = useState(false);
    const [bulkSmsMessage, setBulkSmsMessage] = useState('');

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
        
        if (filter === 'most_ordered') {
            sorted.sort((a, b) => b.totalOrders - a.totalOrders);
        } else if (filter === 'most_delivered') {
            sorted.sort((a, b) => b.deliveredOrders - a.deliveredOrders);
        } else if (filter === 'most_cancelled') {
            sorted.sort((a, b) => b.cancelledOrders - a.cancelledOrders);
        }

        if (!searchQuery) return sorted;
        
        const lowercasedQuery = searchQuery.toLowerCase();
        return sorted.filter(customer =>
            customer.name.toLowerCase().includes(lowercasedQuery) ||
            customer.phone.toLowerCase().includes(lowercasedQuery) ||
            (customer.email && customer.email.toLowerCase().includes(lowercasedQuery))
        );
    }, [augmentedCustomers, searchQuery, filter]);

    const isAllSelected = useMemo(() => filteredCustomers.length > 0 && selectedRows.length === filteredCustomers.length, [filteredCustomers, selectedRows]);

    const handleSelectAll = (checked: boolean) => {
        setSelectedRows(checked ? filteredCustomers.map(c => c.id) : []);
    };
    const handleRowSelect = (id: string, checked: boolean) => {
        setSelectedRows(prev => checked ? [...prev, id] : prev.filter(rowId => rowId !== id));
    };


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
        if (typeof dataToSave.tags === 'string') {
            dataToSave.tags = (dataToSave.tags as string).split(',').map(tag => tag.trim()).filter(Boolean);
        }
        await setDoc(doc(db, 'customers', id), dataToSave);
        toast({ title: 'Success', description: 'Customer updated successfully.' });
        setIsEditing(null);
    };

    const handleRemoveCustomer = (customerId: string) => {
        // This is a simplified delete. In a real app, you might want to handle associated orders.
        deleteDoc(doc(db, 'customers', customerId));
        toast({
            variant: "destructive",
            title: "Customer Removed",
            description: `The customer has been removed.`
        });
    };

    const handleEditingChange = (field: keyof Customer, value: any) => {
      if (!isEditing) return;
      setIsEditing({ ...isEditing, [field]: value });
    };

    const handleExportExcel = () => {
        const dataToExport = filteredCustomers.map(c => ({
            Name: c.name,
            Phone: c.phone,
            Email: c.email || '',
            Address: c.address,
            Tags: (c.tags || []).join(', '),
            'Total Orders': c.totalOrders,
            'Delivered Orders': c.deliveredOrders,
            'Cancelled Orders': c.cancelledOrders,
        }));
        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Customers');
        XLSX.writeFile(workbook, 'customers.xlsx');
        toast({ title: 'Export Successful', description: 'Customer data has been exported to Excel.' });
    };
    
    const handleSendBulkSms = async () => {
        if (selectedRows.length === 0 || !bulkSmsMessage.trim()) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select customers and write a message.' });
            return;
        }

        const selectedCustomers = customers.filter(c => selectedRows.includes(c.id));
        const phones = selectedCustomers.map(c => ({ name: c.name, phone: c.phone }));
        
        try {
            const response = await fetch('/api/bulk-sms', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phones, message: bulkSmsMessage }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to send bulk SMS.');
            }

            const result = await response.json();
            toast({
                title: 'Bulk SMS Sent',
                description: `${result.successCount} messages sent successfully. ${result.failureCount} failed.`,
            });
            setIsBulkSmsOpen(false);
            setBulkSmsMessage('');
            setSelectedRows([]);

        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Bulk SMS Error', description: error.message });
        }
    };


    const renderCell = (customer: any, field: keyof Customer | 'totalOrders' | 'deliveredOrders' | 'cancelledOrders') => {
        const isCurrentEditing = isEditing?.id === customer.id;
        let value = isCurrentEditing && isEditing ? (isEditing as any)[field] : customer[field];

        if (isCurrentEditing) {
            if (field === 'tags') {
               return <Input value={Array.isArray(value) ? value.join(', ') : ''} onChange={(e) => handleEditingChange(field, e.target.value)} className="h-8" />;
            }
            return <Input value={value as string || ''} onChange={(e) => handleEditingChange(field, e.target.value)} className="h-8" />;
        }
        if (field === 'tags') {
            return (Array.isArray(value) ? value : []).map(tag => <span key={tag} className="mr-1 inline-block bg-muted text-muted-foreground text-xs px-2 py-1 rounded-full">{tag}</span>);
        }
        if (field === 'orderHistory') {
            return `${customer.totalOrders} Orders`;
        }
        return value;
    }

    const renderOrderHistoryDialog = () => {
        if (!historyCustomer) return null;
        const customerOrders = orders
            .filter(o => o.customerContact === historyCustomer.phone)
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

        return (
            <Dialog open={!!historyCustomer} onOpenChange={() => setHistoryCustomer(null)}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Order History for {historyCustomer.name}</DialogTitle>
                        <DialogDescription>Showing all past orders for this customer.</DialogDescription>
                    </DialogHeader>
                    <div className="max-h-[60vh] overflow-y-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Invoice ID</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Total</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Action</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {customerOrders.map(order => (
                                    <TableRow key={order.id}>
                                        <TableCell>{order.invoiceId}</TableCell>
                                        <TableCell>{new Date(order.date).toLocaleDateString()}</TableCell>
                                        <TableCell>৳{order.sellPrice.toLocaleString()}</TableCell>
                                        <TableCell>{order.deliveryStatus}</TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="outline" size="sm" onClick={() => setOrderForInvoice(order)}>
                                                <FileText className="mr-2 h-4 w-4" /> View Invoice
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                         {customerOrders.length === 0 && <p className="text-center text-muted-foreground p-4">No orders found for this customer.</p>}
                    </div>
                    <DialogFooter>
                        <Button variant="secondary" onClick={() => setHistoryCustomer(null)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    }


    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <h2 className="text-2xl font-bold tracking-tight">Customer Book</h2>
            <Card>
                <CardHeader>
                    <CardTitle>Add New Customer</CardTitle>
                    <CardDescription>Enter the details for a new customer.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input placeholder="Customer Name*" value={newCustomer.name} onChange={e => setNewCustomer({ ...newCustomer, name: e.target.value })} />
                        <Input placeholder="Phone Number*" value={newCustomer.phone} onChange={e => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
                        <Input placeholder="Email Address" value={newCustomer.email} onChange={e => setNewCustomer({ ...newCustomer, email: e.target.value })} className="sm:col-span-2" />
                        <Textarea placeholder="Address" className="sm:col-span-2" value={newCustomer.address} onChange={e => setNewCustomer({ ...newCustomer, address: e.target.value })} rows={2}/>
                        <Input placeholder="Tags (comma-separated, e.g., VIP, COD)" className="sm:col-span-2" value={newCustomer.tags} onChange={e => setNewCustomer({ ...newCustomer, tags: e.target.value })} />
                    </div>
                    <Button onClick={handleAddCustomer} className="w-full sm:w-auto">
                        <UserPlus className="mr-2 h-4 w-4" /> Add Customer
                    </Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center">
                    <div>
                        <CardTitle>Manage Customers</CardTitle>
                        <CardDescription>View, edit, or remove existing customers.</CardDescription>
                    </div>
                    <div className="flex gap-2">
                        {selectedRows.length > 0 && (
                            <Button onClick={() => setIsBulkSmsOpen(true)}>
                                <MessageSquare className="mr-2 h-4 w-4"/> Send Bulk SMS ({selectedRows.length})
                            </Button>
                        )}
                        <Button variant="outline" onClick={handleExportExcel}>
                            <FileSpreadsheet className="mr-2 h-4 w-4" />
                            Export to Excel
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="mb-4 space-y-4">
                        <div className="relative w-full sm:max-w-xs">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search customers..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-8"
                            />
                        </div>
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
                                    <TableHead>
                                        <Checkbox checked={isAllSelected} onCheckedChange={handleSelectAll} aria-label="Select all rows" />
                                    </TableHead>
                                    <TableHead><div className="flex items-center gap-2"><UserPlus className="h-4 w-4" />Name</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><Phone className="h-4 w-4" />Phone</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><Mail className="h-4 w-4" />Email</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><MapPin className="h-4 w-4" />Address</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><ArrowUpDown className="h-4 w-4" />Orders</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><CheckIcon className="h-4 w-4" />Delivered</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><XIcon className="h-4 w-4" />Cancelled</div></TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredCustomers.map((customer) => (
                                    <TableRow key={customer.id} data-state={selectedRows.includes(customer.id) ? "selected" : ""}>
                                         <TableCell>
                                            <Checkbox checked={selectedRows.includes(customer.id)} onCheckedChange={(checked) => handleRowSelect(customer.id, !!checked)} aria-label="Select row" />
                                        </TableCell>
                                        <TableCell className="font-medium">{renderCell(customer, 'name')}</TableCell>
                                        <TableCell>{renderCell(customer, 'phone')}</TableCell>
                                        <TableCell>{renderCell(customer, 'email')}</TableCell>
                                        <TableCell>{renderCell(customer, 'address')}</TableCell>
                                        <TableCell>{renderCell(customer, 'totalOrders')}</TableCell>
                                        <TableCell>{renderCell(customer, 'deliveredOrders')}</TableCell>
                                        <TableCell>{renderCell(customer, 'cancelledOrders')}</TableCell>
                                        <TableCell className="text-right">
                                             {isEditing?.id === customer.id ? (
                                                <div className="flex items-center gap-1 justify-end">
                                                    <Button variant="ghost" size="icon" onClick={handleUpdateCustomer}><Save className="h-4 w-4 text-green-600" /></Button>
                                                    <Button variant="ghost" size="icon" onClick={() => setIsEditing(null)}><XCircle className="h-4 w-4 text-red-600" /></Button>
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
                                                        <DropdownMenuItem onClick={() => setIsEditing(customer)}>
                                                            <Edit className="mr-2 h-4 w-4" /> Edit
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => setHistoryCustomer(customer)}>
                                                            <History className="mr-2 h-4 w-4" /> View History
                                                        </DropdownMenuItem>
                                                        <AlertDialogTrigger asChild>
                                                            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={(e) => e.preventDefault()}>
                                                                <Trash2 className="mr-2 h-4 w-4" /> Remove
                                                            </DropdownMenuItem>
                                                        </AlertDialogTrigger>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                        <AlertDialogDescription>
                                                            This will permanently remove the customer. This action cannot be undone.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                        <AlertDialogAction onClick={() => handleRemoveCustomer(customer.id)} className="bg-destructive hover:bg-destructive/90">
                                                            Yes, remove customer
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
            {renderOrderHistoryDialog()}
            {orderForInvoice && (
                <InvoiceDialog 
                    isOpen={!!orderForInvoice} 
                    onOpenChange={(open) => !open && setOrderForInvoice(null)} 
                    order={orderForInvoice} 
                />
            )}
             <Dialog open={isBulkSmsOpen} onOpenChange={setIsBulkSmsOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Send Bulk SMS</DialogTitle>
                        <DialogDescription>
                            Write a marketing message to send to {selectedRows.length} selected customer(s).
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                             <Label htmlFor="bulk-sms-message">Message</Label>
                            <Textarea
                                id="bulk-sms-message"
                                placeholder="Write your SMS message here..."
                                value={bulkSmsMessage}
                                onChange={(e) => setBulkSmsMessage(e.target.value)}
                                rows={5}
                            />
                        </div>
                        <p className="text-xs text-muted-foreground">
                            You can use <code className="bg-muted px-1 py-0.5 rounded-sm">{"{{name}}"}</code> to insert the customer's name and <code className="bg-muted px-1 py-0.5 rounded-sm">{"{{brand}}"}</code> to insert your brand name.
                        </p>
                    </div>
                    <DialogFooter>
                         <DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose>
                        <Button onClick={handleSendBulkSms}>
                            <MessageSquare className="mr-2 h-4 w-4"/> Send Message
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
