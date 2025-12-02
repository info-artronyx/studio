'use client';

import { useState } from 'react';
import type { Order, User, DeliveryStatus, InventoryItem, Reseller } from '@/types';
import { DataTable } from '@/components/dashboard/data-table';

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
        orderTypeFilter="dropship"
    />
  );
}
