'use client';

import { useState, useMemo } from 'react';
import type { Order, User, DeliveryStatus, InventoryItem } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { MoreHorizontal, Package, Hash, TrendingUp, DollarSign, Activity, Truck, User as UserIcon, View, Copy, Link as LinkIcon, PlusCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { PackageCheck, Hourglass, PackageX, RotateCcw, ShieldQuestion, Send, AlertCircle } from 'lucide-react';
import { DataTable } from '@/components/dashboard/data-table';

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
  inventory: InventoryItem[];
};

export default function DropshipperOrderTable({ orders, user, inventory }: DropshipperOrderTableProps) {
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  return (
    <DataTable 
        orders={orders}
        selectedRows={selectedRows}
        setSelectedRows={setSelectedRows}
        expenses={[]}
        inventory={inventory}
        user={user}
    />
  );
}
