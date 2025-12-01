'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoreHorizontal, PlusCircle, Save, XCircle, Edit, Search, Calendar as CalendarIcon, Package, Hash, User, TrendingUp, Activity, Truck, DollarSign, BadgePercent, Sparkles, Loader2, X, ExternalLink, PackageCheck, Hourglass, PackageX, RotateCcw, ShieldQuestion, Send } from 'lucide-react';
import type { Order, InventoryItem, OrderItem, User as AppUser, DeliveryStatus } from '@/types';
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, setDoc, addDoc, collection, writeBatch, onSnapshot, getDocs, query, where, orderBy, limit, updateDoc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Label } from '@/components/ui/label';
import { ProductSearchCombobox } from '@/components/dashboard/product-search-combobox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { format, subDays } from 'date-fns';
import { AppCalendar } from '@/components/ui/app-calendar';
import { parseAddress } from '@/ai/flows/address-parser-flow';

const calculateDropshipFields = (order: Partial<Order>): { resellerProfit: number; sellPrice: number } => {
    const items = order.items || [];
    const sellTotal = items.reduce((sum, item) => sum + ((item.price || 0) * item.quantity), 0);
    const resellerPriceTotal = items.reduce((sum, item) => sum + ((item.priceToReseller || 0) * item.quantity), 0);
    const resellerProfit = sellTotal - resellerPriceTotal;
    return { resellerProfit, sellPrice: sellTotal };
};


type DropshipperDataTableProps = {
    orders: Order[];
    inventory: InventoryItem[];
    user: AppUser | null;
};

export default function DropshipperDataTable({ orders, inventory, user }: DropshipperDataTableProps) {
    const [editingRowId, setEditingRowId] = useState<string | null>(null);
    const [currentRowData, setCurrentRowData] = useState<Partial<Order> | null>(null);
    const { toast } = useToast();
    const [searchQuery, setSearchQuery] = useState('');
    const [dateRangeFilter, setDateRangeFilter] = useState<DateRange | undefined>({
        from: subDays(new Date(), 30),
        to: new Date(),
    });
    const [isParsingAddress, setIsParsingAddress] = useState(false);

    const dropshipInventory = useMemo(() => {
        if (!inventory) return [];
        return inventory;
    }, [inventory]);

    const ordersWithDerivedFields = useMemo(() => {
        return orders.map(order => {
            const derivedFields = calculateDropshipFields(order);
            const totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
            return { ...order, ...derivedFields, totalQuantity };
        });
    }, [orders]);

    const filteredOrders = useMemo(() => {
        let filtered = ordersWithDerivedFields;
        
        if (dateRangeFilter?.from) {
             const toDate = dateRangeFilter.to ? new Date(dateRangeFilter.to) : new Date(dateRangeFilter.from);
             toDate.setHours(23, 59, 59, 999);
             filtered = filtered.filter(order => {
                const orderDate = new Date(order.date);
                return orderDate >= dateRangeFilter.from! && orderDate <= toDate;
             });
        }

        if (searchQuery) {
            const lowercasedQuery = searchQuery.toLowerCase();
            filtered = filtered.filter(order =>
                String(order.invoiceId).toLowerCase().includes(lowercasedQuery) ||
                order.items.some(item => item.name.toLowerCase().includes(lowercasedQuery)) ||
                (order.customerName && order.customerName.toLowerCase().includes(lowercasedQuery))
            );
        }
        
        return filtered.sort((a, b) => Number(b.invoiceId) - Number(a.invoiceId));
    }, [ordersWithDerivedFields, searchQuery, dateRangeFilter]);

    const handleEdit = (order: Order) => {
        setEditingRowId(order.id);
        setCurrentRowData(JSON.parse(JSON.stringify(order)));
    };

    const handleCancel = () => {
        setEditingRowId(null);
        setCurrentRowData(null);
    };

    const handleSave = async () => {
        if (!currentRowData) return;

        let finalData = { ...currentRowData };
        
        finalData = { ...finalData, ...calculateDropshipFields(finalData) } as Order;

        const batch = writeBatch(db);
        
        if (currentRowData.id && currentRowData.id !== 'new_order') {
             const orderRef = doc(db, "orders", currentRowData.id);
             batch.update(orderRef, finalData);
        } else {
             const orderRef = doc(collection(db, 'orders'));
             finalData.id = orderRef.id;
             if (user?.role === 'dropshipper') {
                finalData.resellerId = user.id;
            }
             batch.set(orderRef, finalData);
        }
        
        await batch.commit();

        setEditingRowId(null);
        setCurrentRowData(null);
        toast({ title: "Success", description: "Order saved successfully." });
    };

    const handleChange = (field: keyof Order | 'transactionId', value: any) => {
        if (!currentRowData) return;
        let updatedData = { ...currentRowData, [field]: value };
        
        const numericFields = ['deliveryCost', 'advancePayment'];
        if (numericFields.includes(field as string)) {
             const parsedValue = parseFloat(value);
              updatedData[field as 'deliveryCost' | 'advancePayment'] = isNaN(parsedValue) ? 0 : parsedValue;
        }

        const derivedFields = calculateDropshipFields(updatedData);
        setCurrentRowData({ ...updatedData, ...derivedFields });
    };

     const handleParseAddress = async () => {
        if (!currentRowData?.customerAddress) return;
        setIsParsingAddress(true);
        try {
            const result = await parseAddress({ text: currentRowData.customerAddress });
            const updatedData: Partial<Order> = { ...currentRowData };
            if(result.customerName) updatedData.customerName = result.customerName;
            if(result.customerContact) {
                 let cleaned = result.customerContact.replace(/\D/g, '');
                if (cleaned.startsWith('880')) {
                    cleaned = cleaned.substring(2);
                }
                if (!cleaned.startsWith('0')) {
                    cleaned = '0' + cleaned;
                }
                updatedData.customerContact = cleaned.substring(0, 11);
            }
            if (result.address) updatedData.customerAddress = result.address;
            
            setCurrentRowData(updatedData);
            
            toast({ title: "Address Parsed", description: "Customer details extracted and fields populated." });
        } catch (error) {
            console.error("AI address parsing failed:", error);
            toast({ variant: 'destructive', title: 'Parsing Failed', description: "Could not automatically parse the address." });
        } finally {
            setIsParsingAddress(false);
        }
    };

    const handleItemChange = (itemId: string, field: keyof OrderItem, value: any) => {
        if (!currentRowData || !currentRowData.items) return;
        
        const updatedItems = currentRowData.items.map(item => {
            if (item.id === itemId) {
                const numericFields = ['quantity', 'price', 'priceToReseller'];
                let finalValue = value;
                if(numericFields.includes(field)) {
                    finalValue = parseFloat(value) || 0;
                }
                return { ...item, [field]: finalValue };
            }
            return item;
        });

        const updatedData = { ...currentRowData, items: updatedItems };
        const derivedFields = calculateDropshipFields(updatedData);
        setCurrentRowData({ ...updatedData, ...derivedFields });
    };

    const handleProductSelect = (itemId: string, product: InventoryItem) => {
        if (!currentRowData || !currentRowData.items) return;
        
        const updatedItems = currentRowData.items.map(item => {
            if (item.id === itemId) {
                return {
                    ...item,
                    name: product.name,
                    price: product.sellPrice,
                    purchasePrice: product.purchasePrice,
                    priceToReseller: product.priceToReseller || product.purchasePrice,
                };
            }
            return item;
        });
        
        const updatedData = { ...currentRowData, items: updatedItems };
        const derivedFields = calculateDropshipFields(updatedData);
        setCurrentRowData({ ...updatedData, ...derivedFields });
    };

     const handleAddItem = () => {
        if (!currentRowData || !currentRowData.items) return;
        const newItem: OrderItem = {
            id: `item-${Date.now()}`, name: '', quantity: 1, price: 0, purchasePrice: 0, priceToReseller: 0, discount: 0
        };
        
        setCurrentRowData(prev => ({ ...prev, items: [...(prev?.items || []), newItem] }));
    };

    const handleRemoveItem = (itemId: string) => {
        if (!currentRowData || !currentRowData.items) return;
        const updatedItems = currentRowData.items.filter(item => item.id !== itemId);
        const updatedData = { ...currentRowData, items: updatedItems };
        const derivedFields = calculateDropshipFields(updatedData);
        setCurrentRowData({ ...updatedData, ...derivedFields });
    };

    const handleAddNew = async () => {
        let maxId = 0;
        orders.forEach(order => {
            const idAsNumber = Number(String(order.invoiceId).replace(/[^0-9]/g, ''));
            if (!isNaN(idAsNumber) && idAsNumber > maxId) maxId = idAsNumber;
        });
        const newInvoiceId = maxId > 0 ? maxId + 1 : 2021;

        const newOrderData: Partial<Order> = {
            date: new Date().toISOString().split('T')[0], 
            items: [{id: `item-${Date.now()}`, name: '', quantity: 1, price: 0, purchasePrice: 0, discount: 0, priceToReseller: 0}], 
            invoiceId: newInvoiceId,
            deliveryStatus: 'Unapproved', 
            orderSource: 'Direct',
            type: 'dropship',
            deliveryCost: 130,
            advancePayment: 200,
            resellerId: user?.id,
            notes: 'Carefully handle this dropship order.',
        };

        const derivedFields = calculateDropshipFields(newOrderData);
        
        setCurrentRowData({ ...newOrderData, ...derivedFields });
        setEditingRowId('new_order');
    };

     const getStatusInfo = (status: DeliveryStatus) => {
        switch (status) {
            case 'Delivered': return { color: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300', icon: PackageCheck };
            case 'Processing': return { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300', icon: Hourglass };
            case 'Cancelled': return { color: 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300', icon: PackageX };
            case 'Returned': return { color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300', icon: RotateCcw };
            case 'Confirmed': return { color: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300', icon: PackageCheck };
            case 'Unapproved': return { color: 'bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300', icon: ShieldQuestion };
            case 'Sent to Courier': return { color: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-300', icon: Send };
            default: return { color: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300', icon: Package };
        }
    };
    
    const tableHeaders = [
        { key: 'invoiceId', label: 'Invoice', icon: Hash },
        { key: 'items', label: 'Items', icon: Package },
        { key: 'totalQuantity', label: 'Qty', icon: Package },
        { key: 'customerName', label: 'Customer', icon: User },
        { key: 'sellPrice', label: 'Sell Price', icon: TrendingUp },
        { key: 'resellerProfit', label: 'Your Profit', icon: DollarSign },
        { key: 'trackingId', label: 'Tracking ID', icon: Truck },
        { key: 'deliveryStatus', label: 'Status', icon: Activity },
    ];
    
     const renderCell = (order: Order & { resellerProfit?: number, totalQuantity?: number }, field: string) => {
        switch (field) {
            case 'items':
                return order.items.map(item => item.name).join(', ');
            case 'totalQuantity':
                 return order.totalQuantity;
            case 'trackingId':
                return order.trackingId || 'N/A';
            case 'sellPrice':
            case 'resellerProfit':
                return `৳${(order[field as keyof typeof order] || 0).toLocaleString()}`;
            case 'deliveryStatus':
                const {color, icon: Icon} = getStatusInfo(order.deliveryStatus);
                return (
                    <span className={cn('px-2 py-1 text-xs font-medium rounded-full flex items-center gap-1.5 whitespace-nowrap', color)}>
                        <Icon className="h-3.5 w-3.5"/> 
                        {order.deliveryStatus}
                    </span>
                );
            default:
                return String(order[field as keyof typeof order] || '');
        }
    };

     const renderEditDialog = () => {
        if (!editingRowId || !currentRowData) return null;

        return (
            <Dialog open={!!editingRowId} onOpenChange={(open) => !open && handleCancel()}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{!currentRowData.id || currentRowData.id === 'new_order' ? 'Add New Order' : 'Edit Order'}</DialogTitle>
                        <DialogDescription>Invoice ID: {currentRowData.invoiceId}</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div><Label>Customer Name</Label><Input value={currentRowData.customerName || ''} onChange={(e) => handleChange('customerName', e.target.value)} /></div>
                                <div><Label>Customer Contact</Label><Input value={currentRowData.customerContact || ''} onChange={(e) => handleChange('customerContact', e.target.value)} /></div>
                            </div>
                            <div className="relative">
                                <Label>Customer Address</Label>
                                <Textarea value={currentRowData.customerAddress || ''} onChange={(e) => handleChange('customerAddress', e.target.value)} onBlur={handleParseAddress} />
                                <Button size="icon" variant="ghost" className="absolute right-1 bottom-1 h-8 w-8 rounded-full bg-primary/10 hover:bg-primary/20" onClick={handleParseAddress} disabled={isParsingAddress}>
                                    {isParsingAddress ? <Loader2 className="h-4 w-4 animate-spin"/> : <Sparkles className="h-4 w-4 text-primary" />}
                                </Button>
                            </div>
                            <Separator />
                            <div>
                                <Label className="mb-2 block">Order Items</Label>
                                <div className="space-y-2">
                                    {currentRowData.items?.map((item) => (
                                        <div key={item.id} className="flex flex-wrap items-end gap-2">
                                            <div className="flex-grow min-w-[150px]">
                                                <Label className="text-xs">Product</Label>
                                                <ProductSearchCombobox inventory={dropshipInventory} onSelect={(product) => handleProductSelect(item.id, product)} value={item.name || ''} />
                                            </div>
                                            <div className="w-16">
                                                <Label className="text-xs">Qty</Label>
                                                <Input type="number" placeholder="Qty" value={item.quantity} onChange={e => handleItemChange(item.id, 'quantity', e.target.value)} className="h-9 text-center" />
                                            </div>
                                            <div className="flex-grow">
                                                <Label className="text-xs">Drop Price</Label>
                                                <Input type="number" placeholder="Drop Price" value={item.priceToReseller || ''} disabled className="h-9 bg-muted" />
                                            </div>
                                            <div className="flex-grow">
                                                <Label className="text-xs">Sell Price</Label>
                                                <Input type="number" placeholder="Sell Price" value={item.price} onChange={e => handleItemChange(item.id, 'price', e.target.value)} className="h-9" />
                                            </div>
                                            <div>
                                                <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.id)} className="h-9 w-9" disabled={(currentRowData.items?.length || 0) <= 1}><X className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                    ))}
                                    <Button variant="outline" size="sm" onClick={() => handleAddItem()}><PlusCircle className="mr-2 h-4 w-4" /> Add Item</Button>
                                </div>
                            </div>
                            <Separator />
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                 <div className="space-y-1.5">
                                    <Label>Delivery Charge</Label>
                                    <Select value={String(currentRowData.deliveryCost || 130)} onValueChange={val => handleChange('deliveryCost', Number(val))}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="70">Inside Chittagong (70 Tk)</SelectItem>
                                            <SelectItem value="130">Outside Chittagong (130 Tk)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Advance Payment</Label>
                                    <div className="flex gap-2">
                                        <Input type="number" value={currentRowData.advancePayment || 200} onChange={(e) => handleChange('advancePayment', e.target.value)} />
                                        <Button style={{ backgroundColor: 'hsl(var(--chart-2))' }} onClick={() => window.open('https://shop.bkash.com/artronyx01615923340/paymentlink/', '_blank')}>
                                          <ExternalLink className="mr-2 h-4 w-4" /> Pay Advance
                                        </Button>
                                    </div>
                                     <p className="text-xs text-muted-foreground pt-1">কাস্টমার থেকে মিনিমাম ২০০ টাকা বা ফুল এডভান্স না নিলে অর্ডার কনফার্ম করা হবে না। এডভান্স পেমেন্ট লিংক এ রেফারেন্স হিসেবে এই অর্ডার এর Invoice ID টি দিন। </p>
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Advance Trx ID</Label>
                                    <Input value={(currentRowData as any).transactionId || ''} onChange={(e) => handleChange('transactionId', e.target.value)} />
                                </div>
                            </div>
                            <div>
                                <Label>Notes</Label>
                                <Textarea placeholder="e.g : Courier / Customize info" value={currentRowData.notes || ''} onChange={e => handleChange('notes', e.target.value)} />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="secondary" onClick={handleCancel}>Cancel</Button>
                        <Button type="button" onClick={handleSave}>Save changes</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    }
    
    return (
        <Card>
            <CardHeader>
                <CardTitle>Your Orders</CardTitle>
                <CardDescription>Manage and track all your customer orders.</CardDescription>
            </CardHeader>
            <CardContent>
                 <div className="mb-4 border-b pb-4 flex flex-col sm:flex-row items-center justify-between gap-2">
                    <Button onClick={handleAddNew} className="w-full sm:w-auto">
                        <PlusCircle className="mr-2 h-4 w-4" /> Add New Order
                    </Button>
                    <div className="flex gap-2 w-full sm:w-auto">
                         <div className="relative flex-grow">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                type="search"
                                placeholder="Search orders..."
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                className="pl-8 w-full"
                            />
                        </div>
                        <Popover>
                            <PopoverTrigger asChild>
                              <Button id="date" variant={"outline"} className="w-full sm:w-auto justify-start text-left font-normal">
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {dateRangeFilter?.from ? (
                                  dateRangeFilter.to ? (
                                    <>
                                      {format(dateRangeFilter.from, "LLL dd, y")} -{" "}
                                      {format(dateRangeFilter.to, "LLL dd, y")}
                                    </>
                                  ) : (
                                    format(dateRangeFilter.from, "LLL dd, y")
                                  )
                                ) : (
                                  <span>Filter by date</span>
                                )}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="end">
                              <AppCalendar
                                initialFocus
                                mode="range"
                                defaultMonth={dateRangeFilter?.from}
                                selected={dateRangeFilter}
                                onSelect={(range) => setDateRangeFilter(range)}
                                numberOfMonths={2}
                              />
                            </PopoverContent>
                        </Popover>
                    </div>
                 </div>
                 <div className="relative max-h-[65vh] overflow-auto">
                    <Table>
                        <TableHeader className="sticky top-0 z-10 bg-card/80 backdrop-blur-sm">
                            <TableRow>
                                {tableHeaders.map(h => <TableHead key={h.key}><div className="flex items-center gap-2">{h.icon && <h.icon className="h-4 w-4" />} {h.label}</div></TableHead>)}
                                <TableHead><span className="sr-only">Actions</span></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredOrders.map(order => (
                                <TableRow key={order.id}>
                                    {tableHeaders.map(h => <TableCell key={h.key}>{renderCell(order as Order, h.key)}</TableCell>)}
                                    <TableCell>
                                        <Button variant="ghost" size="icon" onClick={() => handleEdit(order)}><Edit className="h-4 w-4" /></Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                 </div>
            </CardContent>
            {renderEditDialog()}
        </Card>
    )
}
