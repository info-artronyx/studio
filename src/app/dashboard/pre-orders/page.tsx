'use client'

import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuPortal,
} from '@/components/ui/dropdown-menu';
import { MoreHorizontal, Search, Package, User, Hash, ChevronsRight, Trash2, X, Filter, PlusCircle, CheckCircle, Hourglass, Edit, FileText, Bot, XCircle } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, updateDoc, deleteDoc, addDoc, query, orderBy, getDocs, limit, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { PreOrder, PreOrderStatus, Order, InventoryItem } from '@/types';
import { format } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import { ProductSearchCombobox } from '@/components/dashboard/product-search-combobox';
import { Label } from '@/components/ui/label';
import PreOrderInvoiceDialog from '@/components/dashboard/preorder-invoice-dialog';
import { Checkbox } from '@/components/ui/checkbox';


export default function PreOrdersPage() {
    const [preOrders, setPreOrders] = useState<PreOrder[]>([]);
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<PreOrderStatus | 'all'>('all');
    const [selectedPreOrder, setSelectedPreOrder] = useState<PreOrder | null>(null);
    const { toast } = useToast();
    const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
    const [newPreOrder, setNewPreOrder] = useState({
        productId: '',
        productName: '',
        qty: '1',
        price: '',
        advancePayment: '',
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        customerAddress: '',
        notes: '',
    });
    const [isEditingPreOrder, setIsEditingPreOrder] = useState(false);
    const [editingPreOrderData, setEditingPreOrderData] = useState<PreOrder | null>(null);
    const [invoicePreOrder, setInvoicePreOrder] = useState<PreOrder | null>(null);
    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    
    useEffect(() => {
        const q = query(collection(db, 'preorders'), orderBy('receivedAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            setPreOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PreOrder)));
            setLoading(false);
        });
        
        const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
            setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
        });

        return () => {
            unsubscribe();
            unsubInventory();
        };
    }, []);

    useEffect(() => {
        if (selectedPreOrder) {
            setEditingPreOrderData(JSON.parse(JSON.stringify(selectedPreOrder)));
        } else {
            setEditingPreOrderData(null);
            setIsEditingPreOrder(false);
        }
    }, [selectedPreOrder]);

    const filteredPreOrders = useMemo(() => {
        let filtered = preOrders;
        if (statusFilter !== 'all') {
            filtered = filtered.filter(po => po.status === statusFilter);
        }
        if (searchQuery) {
            const lowercasedQuery = searchQuery.toLowerCase();
            filtered = filtered.filter(po => 
                po.submissionId.toLowerCase().includes(lowercasedQuery) ||
                po.customer.name.toLowerCase().includes(lowercasedQuery) ||
                po.customer.phone.includes(lowercasedQuery) ||
                po.productName.toLowerCase().includes(lowercasedQuery)
            );
        }
        return filtered;
    }, [preOrders, searchQuery, statusFilter]);

    const isAllSelected = useMemo(() => filteredPreOrders.length > 0 && selectedRows.length === filteredPreOrders.length, [filteredPreOrders, selectedRows]);

    const getStatusInfo = (status: PreOrderStatus) => {
        switch (status) {
            case 'new': return { variant: 'default', label: 'New', className: 'bg-blue-500/10 text-blue-600 border-blue-500/20' };
            case 'pending': return { variant: 'secondary', label: 'Pending', className: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20' };
            case 'confirmed': return { variant: 'outline', label: 'Confirmed', className: 'bg-green-500/10 text-green-600 border-green-500/20' };
            case 'converted': return { variant: 'secondary', label: 'Converted', className: 'bg-purple-500/10 text-purple-600 border-purple-500/20' };
            case 'cancelled': return { variant: 'destructive', label: 'Cancelled', className: 'bg-red-500/10 text-red-600 border-red-500/20' };
            default: return { variant: 'outline', label: status, className: '' };
        }
    };

    const handleCreatePreOrder = async () => {
        const { productName, productId, qty, price, customerName, customerPhone, advancePayment } = newPreOrder;
        if (!productName || !qty || !price || !customerName || !customerPhone) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please fill all required fields.' });
            return;
        }

        const newPreOrderData: Omit<PreOrder, 'id'> = {
            submissionId: `manual-${Date.now()}`,
            productId: productId,
            productName: productName,
            qty: parseInt(qty, 10),
            price: parseFloat(price),
            advancePayment: parseFloat(advancePayment) || 0,
            customer: {
                name: customerName,
                phone: newPreOrder.customerPhone,
                email: newPreOrder.customerEmail,
                address: newPreOrder.customerAddress,
            },
            notes: newPreOrder.notes,
            status: 'new',
            source: 'manual',
            createdAt: serverTimestamp() as any,
            receivedAt: new Date().toISOString(),
            rawPayload: newPreOrder,
        };

        try {
            await addDoc(collection(db, 'preorders'), newPreOrderData);
            toast({ title: 'Success', description: 'Pre-order created successfully.' });
            setNewPreOrder({
                productId: '', productName: '', qty: '1', price: '', advancePayment: '', customerName: '', customerPhone: '', customerEmail: '', customerAddress: '', notes: ''
            });
            setIsCreateDialogOpen(false);
        } catch (error) {
            console.error("Error creating pre-order:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to create pre-order.' });
        }
    };
    
    const handleUpdateStatus = async (id: string, status: PreOrderStatus) => {
        const ref = doc(db, 'preorders', id);
        await updateDoc(ref, { status });
        toast({ title: "Status Updated", description: `Pre-order status changed to ${status}.` });
    };

    const handleDelete = async (id: string) => {
        const ref = doc(db, 'preorders', id);
        await deleteDoc(ref);
        toast({ variant: 'destructive', title: "Deleted", description: "Pre-order has been removed." });
    };

    const handleConvertToOrder = async (preOrder: PreOrder) => {
         const ordersRef = collection(db, 'orders');
        const q = query(ordersRef, orderBy("invoiceId", "desc"), limit(1));
        const querySnapshot = await getDocs(q);
        let newInvoiceId = 2021;
        if (!querySnapshot.empty) {
            const lastOrder = querySnapshot.docs[0].data();
            if(lastOrder.invoiceId && !isNaN(Number(lastOrder.invoiceId))) {
                newInvoiceId = Number(lastOrder.invoiceId) + 1;
            }
        }
        
        const newOrder: Omit<Order, 'id'> = {
            date: new Date().toISOString().split('T')[0],
            invoiceId: newInvoiceId,
            customerName: preOrder.customer.name,
            customerContact: preOrder.customer.phone,
            customerAddress: preOrder.customer.address || '',
            customerEmail: preOrder.customer.email || '',
            orderSource: 'Direct',
            items: [{
                id: preOrder.productId,
                name: preOrder.productName,
                quantity: preOrder.qty,
                price: preOrder.price,
                purchasePrice: 0,
                discount: 0
            }],
            purchasePrice: 0,
            sellPrice: preOrder.price * preOrder.qty,
            deliveryCost: 0,
            advancePayment: preOrder.advancePayment || 0,
            deliveryStatus: 'Processing',
            codCharge: 0,
            profit: 0,
            profitRatio: 0,
            supplierName: '',
            notes: `Converted from Pre-Order #${preOrder.submissionId}. Notes: ${preOrder.notes || ''}`,
        };

        const finalSellPrice = newOrder.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        newOrder.sellPrice = finalSellPrice;

        await addDoc(ordersRef, newOrder);
        await handleUpdateStatus(preOrder.id, 'converted');
        
        toast({ title: "Converted to Order!", description: `Pre-order #${preOrder.submissionId} is now a standard order with Invoice ID #${newInvoiceId}.` });
    };

    const handleProductSelect = (product: InventoryItem) => {
        setNewPreOrder(prev => ({
            ...prev,
            productId: product.id,
            productName: product.name,
            price: product.sellPrice.toString(),
        }));
    };
    
    const handleUpdatePreOrder = async () => {
        if (!editingPreOrderData) return;
        const ref = doc(db, 'preorders', editingPreOrderData.id);
        const { id, ...dataToSave } = editingPreOrderData;
        await updateDoc(ref, dataToSave);
        toast({ title: 'Success', description: 'Pre-order updated successfully.' });
        setIsEditingPreOrder(false);
    };
    
    const handleEditingChange = (field: keyof PreOrder | 'customer.name' | 'customer.phone' | 'customer.email' | 'customer.address', value: string | number) => {
        if (!editingPreOrderData) return;
        setEditingPreOrderData(prev => {
            if (!prev) return null;
            const newPreOrderData = JSON.parse(JSON.stringify(prev));
            if (field.startsWith('customer.')) {
                const customerField = field.split('.')[1] as keyof PreOrder['customer'];
                newPreOrderData.customer[customerField] = value;
            } else {
                 (newPreOrderData as any)[field] = value;
            }
            return newPreOrderData;
        });
    };

    const handleSelectAll = (checked: boolean) => {
        if (checked) {
            setSelectedRows(filteredPreOrders.map(po => po.id));
        } else {
            setSelectedRows([]);
        }
    };
    const handleRowSelect = (id: string, checked: boolean) => {
        setSelectedRows(prev => checked ? [...prev, id] : prev.filter(rowId => rowId !== id));
    };

    const handleBulkUpdateStatus = async (status: PreOrderStatus) => {
        const batch = writeBatch(db);
        selectedRows.forEach(id => {
            const ref = doc(db, 'preorders', id);
            batch.update(ref, { status });
        });
        await batch.commit();
        toast({ title: 'Bulk Update Successful', description: `${selectedRows.length} pre-orders updated to ${status}.` });
        setSelectedRows([]);
    };

    const handleBulkDelete = async () => {
        const batch = writeBatch(db);
        selectedRows.forEach(id => {
            const ref = doc(db, 'preorders', id);
            batch.delete(ref);
        });
        await batch.commit();
        toast({ variant: 'destructive', title: 'Bulk Delete Successful', description: `${selectedRows.length} pre-orders have been deleted.` });
        setSelectedRows([]);
    };


    const renderCreateDialog = () => (
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Add New Pre-Order</DialogTitle>
                    <DialogDescription>Manually create a new pre-order entry.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-4">
                    <div className="space-y-2">
                        <label>Product*</label>
                        <ProductSearchCombobox inventory={inventory} onSelect={handleProductSelect} value={newPreOrder.productName} />
                    </div>
                     <div className="grid grid-cols-2 gap-4">
                        <Input type="number" placeholder="Quantity*" value={newPreOrder.qty} onChange={e => setNewPreOrder({...newPreOrder, qty: e.target.value})} />
                        <Input type="number" placeholder="Total Price*" value={newPreOrder.price} onChange={e => setNewPreOrder({...newPreOrder, price: e.target.value})} />
                    </div>
                     <Input type="number" placeholder="Advance Payment (Optional)" value={newPreOrder.advancePayment} onChange={e => setNewPreOrder({...newPreOrder, advancePayment: e.target.value})} />
                    <div className="pt-4 border-t">
                        <h4 className="font-medium text-sm mb-2">Customer Details</h4>
                         <div className="space-y-4">
                            <Input placeholder="Customer Name*" value={newPreOrder.customerName} onChange={e => setNewPreOrder({...newPreOrder, customerName: e.target.value})} />
                            <Input placeholder="Customer Phone*" value={newPreOrder.customerPhone} onChange={e => setNewPreOrder({...newPreOrder, customerPhone: e.target.value})} />
                            <Input placeholder="Customer Email" value={newPreOrder.customerEmail} onChange={e => setNewPreOrder({...newPreOrder, customerEmail: e.target.value})} />
                            <Textarea placeholder="Customer Address" value={newPreOrder.customerAddress} onChange={e => setNewPreOrder({...newPreOrder, customerAddress: e.target.value})} rows={2}/>
                         </div>
                    </div>
                    <Textarea placeholder="Notes (optional)" value={newPreOrder.notes} onChange={e => setNewPreOrder({...newPreOrder, notes: e.target.value})} rows={2}/>
                </div>
                 <DialogFooter>
                    <DialogClose asChild>
                        <Button type="button" variant="secondary">Cancel</Button>
                    </DialogClose>
                    <Button onClick={handleCreatePreOrder}>
                        <PlusCircle className="mr-2 h-4 w-4"/> Add Pre-Order
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

    const renderDetailsDialog = () => (
         <Dialog open={!!selectedPreOrder} onOpenChange={() => setSelectedPreOrder(null)}>
            <DialogContent className="max-w-xl">
                <DialogHeader>
                    <DialogTitle>Pre-Order Details</DialogTitle>
                    <DialogDescription>Submission ID: {selectedPreOrder?.submissionId}</DialogDescription>
                </DialogHeader>
                {isEditingPreOrder && editingPreOrderData ? (
                    <div className="max-h-[60vh] overflow-y-auto space-y-4 p-1">
                        <h4 className="font-semibold">Customer Information</h4>
                        <div className="space-y-2">
                             <Label>Name</Label>
                             <Input value={editingPreOrderData.customer.name} onChange={e => handleEditingChange('customer.name', e.target.value)} />
                             <Label>Phone</Label>
                             <Input value={editingPreOrderData.customer.phone} onChange={e => handleEditingChange('customer.phone', e.target.value)} />
                             <Label>Email</Label>
                             <Input value={editingPreOrderData.customer.email || ''} onChange={e => handleEditingChange('customer.email', e.target.value)} />
                             <Label>Address</Label>
                             <Textarea value={editingPreOrderData.customer.address || ''} onChange={e => handleEditingChange('customer.address', e.target.value)} />
                        </div>
                        
                        <h4 className="font-semibold pt-4 border-t">Product Information</h4>
                         <div className="space-y-2">
                             <Label>Product Name</Label>
                             <Input value={editingPreOrderData.productName} onChange={e => handleEditingChange('productName', e.target.value)} />
                            <div className="grid grid-cols-3 gap-2">
                                <div>
                                <Label>Quantity</Label>
                                <Input type="number" value={editingPreOrderData.qty} onChange={e => handleEditingChange('qty', Number(e.target.value))} />
                                </div>
                                <div>
                                <Label>Price</Label>
                                <Input type="number" value={editingPreOrderData.price} onChange={e => handleEditingChange('price', Number(e.target.value))} />
                                </div>
                                 <div>
                                <Label>Advance</Label>
                                <Input type="number" value={editingPreOrderData.advancePayment || ''} onChange={e => handleEditingChange('advancePayment', Number(e.target.value))} />
                                </div>
                            </div>
                        </div>
                        
                         <h4 className="font-semibold pt-4 border-t">Notes</h4>
                         <Textarea value={editingPreOrderData.notes || ''} onChange={e => handleEditingChange('notes', e.target.value)} />
                    </div>
                ) : (
                    <div className="max-h-[60vh] overflow-y-auto space-y-4 p-1">
                        <h4 className="font-semibold">Customer Information</h4>
                        <p><strong>Name:</strong> {selectedPreOrder?.customer.name}</p>
                        <p><strong>Phone:</strong> {selectedPreOrder?.customer.phone}</p>
                        <p><strong>Email:</strong> {selectedPreOrder?.customer.email}</p>
                        <p><strong>Address:</strong> {selectedPreOrder?.customer.address}</p>
                        
                        <h4 className="font-semibold pt-4 border-t">Product Information</h4>
                        <p><strong>Product:</strong> {selectedPreOrder?.productName} ({selectedPreOrder?.productId})</p>
                        <p><strong>Quantity:</strong> {selectedPreOrder?.qty}</p>
                        <p><strong>Price per item:</strong> BDT {selectedPreOrder?.price.toLocaleString()}</p>
                        {selectedPreOrder?.advancePayment && <p><strong>Advance Paid:</strong> BDT {selectedPreOrder.advancePayment.toLocaleString()}</p>}
                        
                        {selectedPreOrder?.notes && <><h4 className="font-semibold pt-4 border-t">Notes</h4><p>{selectedPreOrder.notes}</p></>}

                        <details className="mt-4">
                            <summary className="cursor-pointer font-semibold text-sm">View Raw Data</summary>
                            <pre className="bg-muted p-2 rounded-md text-xs mt-2 overflow-auto">
                                {JSON.stringify(selectedPreOrder?.rawPayload, null, 2)}
                            </pre>
                        </details>
                    </div>
                )}
                <DialogFooter className="sm:justify-between w-full">
                     <div className="flex-1">
                          <Button variant="secondary" onClick={() => setInvoicePreOrder(selectedPreOrder)}>
                              <FileText className="mr-2 h-4 w-4" /> View Invoice
                          </Button>
                    </div>
                     {isEditingPreOrder ? (
                        <div className="flex gap-2">
                            <Button variant="secondary" onClick={() => setIsEditingPreOrder(false)}>Cancel</Button>
                            <Button onClick={handleUpdatePreOrder}>Save Changes</Button>
                        </div>
                    ) : (
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={() => setIsEditingPreOrder(true)}>Edit</Button>
                            <Button variant="secondary" onClick={() => setSelectedPreOrder(null)}>Close</Button>
                        </div>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                     <h2 className="text-2xl font-bold tracking-tight">Pre-Orders</h2>
                     <CardDescription>View, manage, and convert incoming pre-orders.</CardDescription>
                </div>
                <Button onClick={() => setIsCreateDialogOpen(true)}>
                    <PlusCircle className="mr-2 h-4 w-4"/> Add New Pre-Order
                </Button>
            </div>
            
            {renderCreateDialog()}
            {renderDetailsDialog()}
             {invoicePreOrder && (
                <PreOrderInvoiceDialog
                    isOpen={!!invoicePreOrder}
                    onOpenChange={(open) => !open && setInvoicePreOrder(null)}
                    preOrder={invoicePreOrder}
                />
            )}


            <Card>
                <CardHeader>
                    <CardTitle>Manage Pre-Orders</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col sm:flex-row gap-4 mb-4">
                        <div className="relative w-full flex-1">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by ID, name, phone, product..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-8"
                            />
                        </div>
                        <div className="flex items-center gap-2 rounded-md bg-muted p-1 overflow-x-auto">
                            <Filter className="h-5 w-5 mx-2 text-muted-foreground" />
                            <Button className={cn("h-8 flex-shrink-0", statusFilter === 'all' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} size="sm" onClick={() => setStatusFilter('all')}>All</Button>
                            <Button className={cn("h-8 flex-shrink-0", statusFilter === 'new' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} size="sm" onClick={() => setStatusFilter('new')}>New</Button>
                            <Button className={cn("h-8 flex-shrink-0", statusFilter === 'pending' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} size="sm" onClick={() => setStatusFilter('pending')}>Pending</Button>
                            <Button className={cn("h-8 flex-shrink-0", statusFilter === 'confirmed' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} size="sm" onClick={() => setStatusFilter('confirmed')}>Confirmed</Button>
                            <Button className={cn("h-8 flex-shrink-0", statusFilter === 'converted' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} size="sm" onClick={() => setStatusFilter('converted')}>Converted</Button>
                            <Button className={cn("h-8 flex-shrink-0", statusFilter === 'cancelled' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} size="sm" onClick={() => setStatusFilter('cancelled')}>Cancelled</Button>
                        </div>
                    </div>

                    {selectedRows.length > 0 && (
                        <div className="mb-4 p-2 bg-muted rounded-lg flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium">{selectedRows.length} selected</p>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="sm">Bulk Actions</Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent>
                                    <DropdownMenuSub>
                                        <DropdownMenuSubTrigger>Change Status</DropdownMenuSubTrigger>
                                        <DropdownMenuPortal>
                                            <DropdownMenuSubContent>
                                                <DropdownMenuItem onSelect={() => handleBulkUpdateStatus('new')}>Set as New</DropdownMenuItem>
                                                <DropdownMenuItem onSelect={() => handleBulkUpdateStatus('pending')}>Set as Pending</DropdownMenuItem>
                                                <DropdownMenuItem onSelect={() => handleBulkUpdateStatus('confirmed')}>Set as Confirmed</DropdownMenuItem>
                                                <DropdownMenuItem onSelect={() => handleBulkUpdateStatus('cancelled')}>Set as Cancelled</DropdownMenuItem>
                                            </DropdownMenuSubContent>
                                        </DropdownMenuPortal>
                                    </DropdownMenuSub>
                                    <DropdownMenuSeparator />
                                     <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive focus:text-destructive">Delete Selected</DropdownMenuItem>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                <AlertDialogDescription>This will permanently delete {selectedRows.length} pre-orders.</AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                <AlertDialogAction onClick={handleBulkDelete} className="bg-destructive hover:bg-destructive/90">Yes, delete</AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </DropdownMenuContent>
                            </DropdownMenu>
                            <Button variant="ghost" size="sm" onClick={() => setSelectedRows([])}>Clear selection</Button>
                        </div>
                    )}


                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[50px]">
                                         <Checkbox
                                            checked={isAllSelected}
                                            onCheckedChange={(checked) => handleSelectAll(Boolean(checked))}
                                            aria-label="Select all"
                                        />
                                    </TableHead>
                                    <TableHead><div className="flex items-center gap-2"><Hash className="h-4 w-4"/>ID</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><User className="h-4 w-4"/>Customer</div></TableHead>
                                    <TableHead><div className="flex items-center gap-2"><Package className="h-4 w-4"/>Product</div></TableHead>
                                    <TableHead>Price</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredPreOrders.map((po) => (
                                    <TableRow key={po.id} className="cursor-pointer" data-state={selectedRows.includes(po.id) && "selected"}>
                                        <TableCell onClick={(e) => e.stopPropagation()}>
                                            <Checkbox
                                                checked={selectedRows.includes(po.id)}
                                                onCheckedChange={(checked) => handleRowSelect(po.id, Boolean(checked))}
                                                aria-label="Select row"
                                            />
                                        </TableCell>
                                        <TableCell className="font-mono text-xs" onClick={() => setSelectedPreOrder(po)}>{po.submissionId}</TableCell>
                                        <TableCell onClick={() => setSelectedPreOrder(po)}>{po.customer.name}<br/><span className="text-xs text-muted-foreground">{po.customer.phone}</span></TableCell>
                                        <TableCell onClick={() => setSelectedPreOrder(po)}>{po.productName} (x{po.qty})</TableCell>
                                        <TableCell onClick={() => setSelectedPreOrder(po)}>BDT {(po.price * po.qty).toLocaleString()}</TableCell>
                                        <TableCell onClick={() => setSelectedPreOrder(po)}>
                                            <Badge variant={getStatusInfo(po.status).variant as any} className={cn('whitespace-nowrap', getStatusInfo(po.status).className)}>
                                                {getStatusInfo(po.status).label}
                                            </Badge>
                                        </TableCell>
                                        <TableCell onClick={() => setSelectedPreOrder(po)}>{format(new Date(po.receivedAt), 'PP')}</TableCell>
                                        <TableCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" className="h-8 w-8 p-0" onClick={(e) => e.stopPropagation()}>
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                                     <DropdownMenuItem onSelect={() => setSelectedPreOrder(po)}>
                                                        <Bot className="mr-2 h-4 w-4" /> View/Edit Details
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => setInvoicePreOrder(po)}>
                                                        <FileText className="mr-2 h-4 w-4" /> View Invoice
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    {(po.status === 'new' || po.status === 'confirmed' || po.status === 'pending') && (
                                                        <AlertDialog>
                                                            <AlertDialogTrigger asChild>
                                                                <DropdownMenuItem onSelect={(e) => e.preventDefault()} disabled={po.status === 'converted'}>
                                                                    <ChevronsRight className="mr-2 h-4 w-4" /> Convert to Order
                                                                </DropdownMenuItem>
                                                            </AlertDialogTrigger>
                                                            <AlertDialogContent>
                                                                <AlertDialogHeader>
                                                                    <AlertDialogTitle>Convert to Standard Order?</AlertDialogTitle>
                                                                    <AlertDialogDescription>
                                                                        This will create a new entry in your main orders table and mark this pre-order as 'converted'.
                                                                    </AlertDialogDescription>
                                                                </AlertDialogHeader>
                                                                <AlertDialogFooter>
                                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                    <AlertDialogAction onClick={() => handleConvertToOrder(po)}>Confirm</AlertDialogAction>
                                                                </AlertDialogFooter>
                                                            </AlertDialogContent>
                                                        </AlertDialog>
                                                    )}
                                                     {po.status === 'new' && (
                                                        <>
                                                         <DropdownMenuItem onClick={() => handleUpdateStatus(po.id, 'pending')}>
                                                            <Hourglass className="mr-2 h-4 w-4" /> Mark as Pending
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => handleUpdateStatus(po.id, 'confirmed')}>
                                                            <CheckCircle className="mr-2 h-4 w-4" /> Mark as Confirmed
                                                        </DropdownMenuItem>
                                                        </>
                                                     )}
                                                     {po.status === 'pending' && (
                                                        <>
                                                            <DropdownMenuItem onClick={() => handleUpdateStatus(po.id, 'confirmed')}>
                                                                <CheckCircle className="mr-2 h-4 w-4" /> Mark as Confirmed
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => handleUpdateStatus(po.id, 'cancelled')}>
                                                                <XCircle className="mr-2 h-4 w-4" /> Cancel
                                                            </DropdownMenuItem>
                                                        </>
                                                     )}
                                                     {po.status === 'confirmed' && (
                                                         <DropdownMenuItem onClick={() => handleUpdateStatus(po.id, 'cancelled')}>
                                                                <XCircle className="mr-2 h-4 w-4" /> Cancel
                                                        </DropdownMenuItem>
                                                     )}
                                                     <DropdownMenuSeparator />
                                                     <AlertDialog>
                                                        <AlertDialogTrigger asChild>
                                                            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={(e) => e.preventDefault()}>
                                                                <Trash2 className="mr-2 h-4 w-4" /> Delete
                                                            </DropdownMenuItem>
                                                        </AlertDialogTrigger>
                                                        <AlertDialogContent>
                                                            <AlertDialogHeader>
                                                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                                <AlertDialogDescription>This will permanently delete this pre-order. This action cannot be undone.</AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                <AlertDialogAction onClick={() => handleDelete(po.id)} className="bg-destructive hover:bg-destructive/90">Yes, delete</AlertDialogAction>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                     </AlertDialog>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                         {filteredPreOrders.length === 0 && (
                            <div className="text-center p-8 text-muted-foreground">
                                <p>No pre-orders found matching your criteria.</p>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

        </div>
    );
}
