
'use client';

import { useState, useEffect } from 'react';
import type { Order, User, DeliveryStatus, InventoryItem, Reseller } from '@/types';
import { DataTable } from '@/components/dashboard/data-table';
import { Button } from '../ui/button';
import { PlusCircle } from 'lucide-react';

type DropshipperOrderTableProps = {
  orders: Order[];
  user: User;
  inventory: InventoryItem[];
  resellers: Reseller[];
};

export default function DropshipperOrderTable({ orders, user, inventory, resellers }: DropshipperOrderTableProps) {
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  return (
      <DataTable 
        orders={orders}
        selectedRows={selectedRows}
        setSelectedRows={setSelectedRows}
        expenses={[]}
        inventory={inventory}
        resellers={resellers}
        user={user}
      />
  );
}
