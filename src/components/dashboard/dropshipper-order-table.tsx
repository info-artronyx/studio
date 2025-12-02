'use client';

import { useState, useMemo } from 'react';
import type { Order, User, DeliveryStatus } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { MoreHorizontal, Package, Hash, TrendingUp, DollarSign, Activity, Truck, User as UserIcon, View, Copy, Link as LinkIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { PackageCheck, Hourglass, PackageX, RotateCcw, ShieldQuestion, Send, AlertCircle } from 'lucide-react';

const getStatusInfo = (status: DeliveryStatus) => {
    switch (status) {
        case 'Delivered': return { color: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300', icon: PackageCheck };
        case 'Processing': return { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300', icon: Hourglass };
        case 'Cancelled': return { color: 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300', icon: PackageX };
        case 'Returned': return { color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300', icon: RotateCcw };
        case 'Unapproved': return { color: 'bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300', icon: ShieldQuestion };
        case 'Sent to Courier': return { color: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-300', icon: Send };
        case 'Failed': return { color: 'bg-slate-100 text-slate-800 dark:bg-slate-900/20 dark:text-slate-300', icon: AlertCircle };
        default: return { color: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300', icon: Package };
    }
};

type DropshipperOrderTableProps = {
  orders: Order[];
  user: User;
};

export default function DropshipperOrderTable({ orders, user }: DropshipperOrderTableProps) {
  const { toast } = useToast();
  const [viewOrderData, setViewOrderData] = useState<Order | null>(null);

  const ordersWithDerivedFields = useMemo(() => {
    return orders.map(order => {
      const sellTotal = (order.items || []).reduce((sum, item) => sum + ((item.price || 0) * (item.quantity || 0)), 0);
      const resellerPriceTotal = (order.items || []).reduce((sum, item) => sum + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
      const resellerProfit = order.deliveryStatus === 'Delivered' ? sellTotal - resellerPriceTotal : 0;
      
      return { ...order, resellerProfit };
    }).sort((a, b) => Number(b.invoiceId) - Number(a.invoiceId));
  }, [orders]);

  const tableHeaders: { key: keyof Order | string; label: string; icon?: React.ElementType }[] = [
    { key: 'invoiceId', label: 'Invoice', icon: Hash },
    { key: 'customerName', label: 'Customer', icon: UserIcon },
    { key: 'items', label: 'Items', icon: Package },
    { key: 'sellPrice', label: 'Sell Price', icon: TrendingUp },
    { key: 'resellerProfit', label: 'Your Profit', icon: DollarSign },
    { key: 'deliveryStatus', label: 'Status', icon: Activity },
    { key: 'trackingId', label: 'Tracking ID', icon: Truck },
  ];

  const renderCell = (order: Order & { resellerProfit?: number }, field: string) => {
    if (field === 'resellerProfit') {
      return order.deliveryStatus === 'Delivered' ? `৳${(order.resellerProfit || 0).toLocaleString()}` : 'N/A';
    }
    if (field === 'items') {
      return (order.items || []).map(item => `${item.name} (x${item.quantity})`).join(', ');
    }
    if (field === 'sellPrice') {
        return `৳${(order.sellPrice || 0).toLocaleString()}`;
    }
    if (field === 'deliveryStatus') {
        const { color, icon: Icon } = getStatusInfo(order.deliveryStatus);
        return (
            <span className={cn('px-2 py-1 text-xs font-medium rounded-full flex items-center gap-1.5 whitespace-nowrap', color)}>
                <Icon className="h-3.5 w-3.5" />
                {order.deliveryStatus}
            </span>
        );
    }
    if (field === 'trackingId') {
      if (!order.trackingId) return 'N/A';
      return (
        <Button
          variant="ghost"
          size="sm"
          className="p-1 h-auto"
          onClick={() => {
            navigator.clipboard.writeText(order.trackingId || '');
            toast({ title: 'Copied!', description: 'Tracking ID copied to clipboard.' });
          }}
        >
          {order.trackingId} <Copy className="ml-2 h-3 w-3" />
        </Button>
      );
    }
    return String(order[field as keyof Order] || '');
  };

  const renderViewOrderDialog = () => {
    if (!viewOrderData) return null;
    const total = viewOrderData.sellPrice + (viewOrderData.deliveryCost || 0);
    const detailsToCopy = [
        `Items: ${(viewOrderData.items || []).map(i => `${i.name} (x${i.quantity})`).join(', ')}`,
        `Name: ${viewOrderData.customerName}`,
        `Contact: ${viewOrderData.customerContact}`,
        `Address: ${viewOrderData.customerAddress}`,
        viewOrderData.notes ? `Note: ${viewOrderData.notes}` : null,
        `Total: ৳${total.toLocaleString()}`
    ].filter(Boolean).join('\n');
    
    return (
        <Dialog open={!!viewOrderData} onOpenChange={() => setViewOrderData(null)}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Order Details: #{viewOrderData.invoiceId}</DialogTitle>
                </DialogHeader>
                <div className="space-y-2 py-4 text-sm">
                    <p><strong>Items:</strong> {(viewOrderData.items || []).map(i => `${i.name} (x${i.quantity})`).join(', ')}</p>
                    <p><strong>Name:</strong> {viewOrderData.customerName}</p>
                    <p><strong>Contact:</strong> {viewOrderData.customerContact}</p>
                    <p><strong>Address:</strong> {viewOrderData.customerAddress}</p>
                    {viewOrderData.notes && <p className="mt-2 pt-2 border-t"><strong>Note:</strong> {viewOrderData.notes}</p>}
                    <p className="font-bold pt-2"><strong>Total Price:</strong> ৳{total.toLocaleString()}</p>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setViewOrderData(null)}>Close</Button>
                    <Button onClick={() => {
                        navigator.clipboard.writeText(detailsToCopy);
                        toast({ title: 'Copied!', description: 'Order details copied to clipboard.' });
                    }}>
                       <Copy className="mr-2 h-4 w-4" /> Copy Details
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Your Orders</CardTitle>
          <CardDescription>Here is a list of all the orders you have placed.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative max-h-[65vh] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {tableHeaders.map(h => <TableHead key={h.key}><div className="flex items-center gap-2">{h.icon && <h.icon className="h-4 w-4" />}{h.label}</div></TableHead>)}
                  <TableHead><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordersWithDerivedFields.map(order => (
                  <TableRow key={order.id}>
                    {tableHeaders.map(h => (
                      <TableCell key={h.key} className="whitespace-nowrap py-3">
                        {renderCell(order, h.key)}
                      </TableCell>
                    ))}
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem onSelect={() => setViewOrderData(order)}><View className="mr-2 h-4 w-4" />View Details</DropdownMenuItem>
                           {order.trackingUrl && (
                                <DropdownMenuItem onSelect={() => window.open(order.trackingUrl, '_blank')}>
                                    <LinkIcon className="mr-2 h-4 w-4" />Track Order
                                </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      {renderViewOrderDialog()}
    </>
  );
}
