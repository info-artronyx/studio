'use client'

import { useState, useMemo, useEffect } from 'react';
import type { Order, InventoryItem, User, OrderItem } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where, addDoc, doc, serverTimestamp, getDocs, orderBy, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, Activity, DollarSign, Hash, Package, TrendingUp, Truck, User as UserIcon, X, Send, ExternalLink, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { getStatusInfo } from '@/lib/status-helper';
import { cn } from '@/lib/utils';
import { ProductSearchCombobox } from './product-search-combobox';

type DropshipperOrdersProps = {
  user: User | null;
  initialOrders: Order[];
  inventory: InventoryItem[];
};

export default function DropshipperOrders({ user, initialOrders, inventory }: DropshipperOrdersProps) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  
  const [newOrder, setNewOrder] = useState<{
    customerName: string;
    customerContact: string;
    customerAddress: string;
    items: Partial<OrderItem>[];
    deliveryCost: number;
    advancePayment: number;
    notes: string;
  }>({
    customerName: '',
    customerContact: '',
    customerAddress: '',
    items: [{ name: '', quantity: 1, price: 0 }],
    deliveryCost: 130,
    advancePayment: 200,
    notes: '',
  });

  useEffect(() => {
    if (!user?.id) return;
    const q = query(collection(db, 'orders'), where('resellerId', '==', user.id), orderBy('invoiceId', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      setOrders(fetchedOrders);
    });
    return () => unsubscribe();
  }, [user]);

  const handleItemChange = (index: number, field: keyof OrderItem, value: string | number) => {
    const updatedItems = [...newOrder.items];
    const numericFields = ['quantity', 'price'];
    if (numericFields.includes(field)) {
      updatedItems[index] = { ...updatedItems[index], [field]: Number(value) || 0 };
    } else {
      updatedItems[index] = { ...updatedItems[index], [field]: value };
    }
    setNewOrder(prev => ({ ...prev, items: updatedItems }));
  };

  const handleAddItem = () => {
    setNewOrder(prev => ({
      ...prev,
      items: [...prev.items, { name: '', quantity: 1, price: 0 }]
    }));
  };

  const handleRemoveItem = (index: number) => {
    const updatedItems = newOrder.items.filter((_, i) => i !== index);
    setNewOrder(prev => ({ ...prev, items: updatedItems }));
  };
  
  const resetForm = () => {
      setNewOrder({
        customerName: '',
        customerContact: '',
        customerAddress: '',
        items: [{ name: '', quantity: 1, price: 0 }],
        deliveryCost: 130,
        advancePayment: 200,
        notes: '',
      });
  }

  const handleCreateOrder = async () => {
    if (!user || !user.id) {
        toast({ variant: 'destructive', title: 'Error', description: 'User session not found. Please refresh and try again.' });
        setIsSubmitting(false);
        return;
    }
    if (!newOrder.customerName || !newOrder.customerContact || !newOrder.customerAddress || newOrder.items.some(i => !i.name || !i.price || !i.quantity)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill all required customer and product details.' });
      return;
    }
    setIsSubmitting(true);

    try {
        const ordersRef = collection(db, "orders");
        const q = query(ordersRef, orderBy("invoiceId", "desc"), limit(1));
        const querySnapshot = await getDocs(q);
        let newInvoiceId = 2021; 
        if (!querySnapshot.empty) {
          const lastOrder = querySnapshot.docs[0].data();
          if(lastOrder.invoiceId && !isNaN(Number(lastOrder.invoiceId))) {
            newInvoiceId = Number(lastOrder.invoiceId) + 1;
          }
        }

        const sellPrice = newOrder.items.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0), 0);

        const orderData = {
          date: new Date().toISOString().split('T')[0],
          invoiceId: newInvoiceId,
          customerName: newOrder.customerName,
          customerContact: newOrder.customerContact,
          customerAddress: newOrder.customerAddress,
          items: newOrder.items.map(item => ({
              ...item,
              id: `item-${Date.now()}-${Math.random()}`,
              purchasePrice: 0,
              priceToReseller: 0,
          })),
          deliveryCost: newOrder.deliveryCost,
          advancePayment: newOrder.advancePayment,
          notes: newOrder.notes,
          deliveryStatus: 'Unapproved' as const,
          orderSource: 'Direct' as const,
          type: 'dropship' as const,
          resellerId: user.id,
          sellPrice: sellPrice,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        await addDoc(ordersRef, orderData);

        toast({ title: "Order Created", description: `Your order #${newInvoiceId} has been submitted for approval.` });
        resetForm();
        setIsFormOpen(false);
    } catch (error) {
        console.error("Error creating order:", error);
        toast({ variant: 'destructive', title: "Creation Failed", description: "Could not create the order. Please try again." });
    } finally {
        setIsSubmitting(false);
    }
  };
  
   const tableHeaders: { key: keyof Order | string; label: string, icon?: React.ElementType }[] = [
        { key: 'invoiceId', label: 'Invoice', icon: Hash },
        { key: 'name', label: 'Name', icon: UserIcon },
        { key: 'items', label: 'Items', icon: Package },
        { key: 'sellPrice', label: 'Sell Price', icon: TrendingUp },
        { key: 'resellerProfit', label: 'Your Profit', icon: DollarSign },
        { key: 'trackingId', label: 'Tracking ID', icon: Truck },
        { key: 'deliveryStatus', label: 'Status', icon: Activity },
    ];
    
    const renderCell = (order: Order, field: string) => {
        if (field === 'name') {
            return order.customerName;
        }
        if (field === 'items') {
            return (order.items || []).map(i => `${i.name} (x${i.quantity})`).join(', ');
        }
        if (field === 'resellerProfit') {
            if (order.deliveryStatus !== 'Delivered') {
                return <span className="text-xs text-muted-foreground">N/A</span>;
            }
             const sellTotal = (order.items || []).reduce((s, item) => s + ((item.price || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
             const resellerPriceTotal = (order.items || []).reduce((s, item) => s + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
             return `৳${(sellTotal - resellerPriceTotal).toLocaleString()}`;
        }
        if(field === 'sellPrice') {
             return `৳${(order.sellPrice || 0).toLocaleString()}`;
        }
        if(field === 'trackingId') {
            return order.trackingId || <span className="text-xs text-muted-foreground">N/A</span>
        }
        if (field === 'deliveryStatus') {
            const {color, icon: Icon} = getStatusInfo(order.deliveryStatus);
            let statusText = order.deliveryStatus;
            return (
                <span className={cn('px-2 py-1 text-xs font-medium rounded-full flex items-center gap-1.5 whitespace-nowrap', color)}>
                    <Icon className="h-3.5 w-3.5"/> 
                    {statusText}
                </span>
            );
        }
        
        return String(order[field as keyof Order] || '');
    };


  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
            <CardTitle>Your Orders</CardTitle>
            <CardDescription>Manage and track all your submitted orders.</CardDescription>
        </div>
        <Button onClick={() => setIsFormOpen(true)}><PlusCircle className="mr-2 h-4 w-4" /> Create New Order</Button>
      </CardHeader>
      <CardContent>
         <div className="relative max-h-[65vh] overflow-auto">
            <Table>
                <TableHeader className="sticky top-0 z-10 bg-card/80 backdrop-blur-sm">
                    <TableRow>
                        {tableHeaders.map(h => (
                             <TableHead key={h.key}>
                                <div className="flex items-center gap-2">
                                     {h.icon && <h.icon className="h-4 w-4" />}
                                    {h.label}
                                </div>
                             </TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {orders.map(order => (
                         <TableRow key={order.id}>
                            {tableHeaders.map(h => (
                                <TableCell key={h.key} className="whitespace-nowrap py-3">
                                    {renderCell(order, h.key)}
                                </TableCell>
                            ))}
                         </TableRow>
                    ))}
                </TableBody>
            </Table>
         </div>
      </CardContent>

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create a New Dropship Order</DialogTitle>
            <DialogDescription>Fill in the details below. The order will be submitted for admin approval.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-4">
                <h4 className="font-medium text-sm text-muted-foreground">Customer Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div><Label>Customer Name*</Label><Input value={newOrder.customerName} onChange={(e) => setNewOrder(p => ({...p, customerName: e.target.value}))} /></div>
                    <div><Label>Customer Contact*</Label><Input value={newOrder.customerContact} onChange={(e) => setNewOrder(p => ({...p, customerContact: e.target.value}))} /></div>
                </div>
                <div>
                    <Label>Customer Address*</Label>
                    <Textarea value={newOrder.customerAddress} onChange={(e) => setNewOrder(p => ({...p, customerAddress: e.target.value}))} />
                </div>
                <Separator />
                <div>
                    <Label className="mb-2 block font-medium text-sm text-muted-foreground">Order Items</Label>
                    <div className="space-y-2">
                        {newOrder.items.map((item, index) => (
                            <div key={index} className="grid grid-cols-12 items-end gap-2">
                                <div className="col-span-12 sm:col-span-6">
                                    <Label className="text-xs">Product Name*</Label>
                                    <Input placeholder="e.g., Smart Watch T500" value={item.name || ''} onChange={e => handleItemChange(index, 'name', e.target.value)} className="h-9" />
                                </div>
                                <div className="col-span-4 sm:col-span-2">
                                    <Label className="text-xs">Qty*</Label>
                                    <Input type="number" placeholder="1" value={item.quantity} onChange={e => handleItemChange(index, 'quantity', e.target.value)} className="h-9" />
                                </div>
                                <div className="col-span-5 sm:col-span-3">
                                    <Label className="text-xs">Sell Price (Unit)*</Label>
                                    <Input type="number" placeholder="1200" value={item.price ?? ''} onChange={e => handleItemChange(index, 'price', e.target.value)} className="h-9" />
                                </div>
                                <div className="col-span-3 sm:col-span-1">
                                     <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(index)} className="h-9 w-9" disabled={newOrder.items.length <= 1}><X className="h-4 w-4" /></Button>
                                </div>
                            </div>
                        ))}
                         <Button variant="outline" size="sm" onClick={handleAddItem}><PlusCircle className="mr-2 h-4 w-4" /> Add Item</Button>
                    </div>
                </div>
                <Separator />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div className="space-y-1.5">
                        <Label>Delivery Charge*</Label>
                        <Select value={String(newOrder.deliveryCost)} onValueChange={val => setNewOrder(p => ({...p, deliveryCost: Number(val)}))}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="70">Inside Chittagong (70 Tk)</SelectItem>
                                <SelectItem value="130">Outside Chittagong (130 Tk)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5">
                        <Label>Advance Payment*</Label>
                        <div className="flex gap-2">
                            <Input type="number" value={newOrder.advancePayment} onChange={(e) => setNewOrder(p => ({...p, advancePayment: Number(e.target.value)}))} />
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                         <Button style={{ backgroundColor: 'hsl(var(--chart-2))' }} onClick={() => window.open('https://shop.bkash.com/artronyx01615923340/paymentlink/', '_blank')}>
                                          <ExternalLink className="mr-2 h-4 w-4" /> Pay Advance
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        <p>Open bKash payment link to pay advance</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        </div>
                         <p className="text-xs text-muted-foreground pt-1">কাস্টমার থেকে মিনিমাম ২০০ টাকা বা ফুল এডভান্স না নিলে অর্ডার কনফার্ম করা হবে না।</p>
                    </div>
                </div>
                <div>
                    <Label>Notes</Label>
                    <Textarea placeholder="e.g : Courier / Customize info" value={newOrder.notes} onChange={e => setNewOrder(p => ({...p, notes: e.target.value}))} />
                </div>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="secondary">Cancel</Button></DialogClose>
            <Button type="button" onClick={handleCreateOrder} disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Submit Order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
