
import type { Order, Expense, CashTransaction, InventoryItem, OrderItem } from '@/types';

const calculateDerivedFields = (order: Omit<Order, 'id' | 'profit' | 'profitRatio' | 'codCharge' | 'purchasePrice' | 'sellPrice'> & { items: Omit<OrderItem, 'id'>[] }): Pick<Order, 'profit' | 'profitRatio' | 'codCharge' | 'purchasePrice' | 'sellPrice'> => {
  const purchasePrice = order.items.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
  const sellPrice = order.items.reduce((sum, item) => sum + (item.price * item.quantity) - (item.discount || 0), 0);
  const deliveryCost = order.delivered ? order.deliveryCost : 0;
  const isCodApplicable = order.orderSource !== 'Store' && order.orderSource !== 'Other';
  const codCharge = isCodApplicable ? sellPrice * 0.01 : 0;
  const profit = sellPrice - purchasePrice - deliveryCost - order.adsCost - (order.otherExpenses || 0);
  const profitRatio = sellPrice > 0 ? (profit / sellPrice) * 100 : 0;
  return { profit, profitRatio, codCharge, purchasePrice, sellPrice };
};

const baseOrders: Omit<Order, 'id' | 'profit' | 'profitRatio' | 'codCharge' | 'purchasePrice' | 'sellPrice'>[] = [
  { date: '2024-05-01', items: [{ id: 'item-1', name: 'QuantumGlow Lamp', quantity: 1, price: 1000, purchasePrice: 500, discount: 0 }], orderId: 'WG-101', deliveryCost: 100, delivered: true, supplierName: 'Stellar Supplies', orderSource: 'WooCommerce', customerContact: '555-0101', customerName: 'Alice Johnson', customerAddress: '123 Quantum Lane, Sci-Fi City', adsCost: 50, otherExpenses: 0 },
  { date: '2024-05-03', items: [{ id: 'item-2', name: 'Nebula-Noise Cans', quantity: 1, price: 2000, purchasePrice: 1200, discount: 100 }], orderId: 'WG-102', deliveryCost: 150, delivered: true, supplierName: 'Galaxy Gadgets', orderSource: 'Direct', customerContact: '555-0102', customerName: 'Bob Williams', customerAddress: '456 Nebula Way, Sound Town', adsCost: 100, otherExpenses: 0 },
  { date: '2024-05-05', items: [{ id: 'item-3', name: 'Astro-Glide Mouse', quantity: 2, price: 650, purchasePrice: 300, discount: 0 }], orderId: 'WG-103', deliveryCost: 50, delivered: true, supplierName: 'Cosmic Components', orderSource: 'Store', customerContact: '555-0103', customerName: 'Charlie Brown', customerAddress: '789 Astro Avenue, Tech Village', adsCost: 30, otherExpenses: 0 },
  { date: '2024-06-10', items: [{ id: 'item-4', name: 'QuantumGlow Lamp', quantity: 1, price: 1050, purchasePrice: 500, discount: 0 }], orderId: 'WG-104', deliveryCost: 100, delivered: false, supplierName: 'Stellar Supplies', orderSource: 'WooCommerce', customerContact: '555-0104', customerName: 'Diana Prince', customerAddress: '101 Quantum Lane, Sci-Fi City', adsCost: 70, otherExpenses: 0 },
  { date: '2024-06-12', items: [{ id: 'item-5', name: 'Starlight Projector', quantity: 1, price: 1500, purchasePrice: 800, discount: 50 }], orderId: 'WG-105', deliveryCost: 120, delivered: true, supplierName: 'Facebook', customerContact: '555-0105', customerName: 'Eve Adams', customerAddress: '212 Starlight Road, Light City', adsCost: 150, otherExpenses: 0 },
  { date: '2024-07-15', items: [{ id: 'item-6', name: 'Astro-Glide Mouse', quantity: 1, price: 700, purchasePrice: 320, discount: 0 }], orderId: 'WG-106', deliveryCost: 50, delivered: true, supplierName: 'Cosmic Components', orderSource: 'Instagram', customerContact: '555-0106', customerName: 'Frank Miller', customerAddress: '333 Astro Avenue, Tech Village', adsCost: 40, otherExpenses: 0 },
  { date: '2024-07-20', items: [{ id: 'item-7', name: 'Nebula-Noise Cans', quantity: 1, price: 2100, purchasePrice: 1250, discount: 0 }], orderId: 'WG-107', deliveryCost: 150, delivered: true, supplierName: 'Galaxy Gadgets', orderSource: 'WooCommerce', customerContact: '555-0107', customerName: 'Grace Lee', customerAddress: '444 Nebula Way, Sound Town', adsCost: 120, otherExpenses: 0 },
  { date: '2024-07-22', items: [{ id: 'item-8', name: 'Starlight Projector', quantity: 1, price: 1600, purchasePrice: 850, discount: 100 }], orderId: 'WG-108', deliveryCost: 120, delivered: false, supplierName: 'Galaxy Gadgets', orderSource: 'Other', customerContact: '555-0108', customerName: 'Heidi Clark', customerAddress: '555 Starlight Road, Light City', adsCost: 180, otherExpenses: 0 },
];

export const initialOrders: Order[] = baseOrders.map((order, index) => {
  const itemsWithIds = order.items.map((item, itemIndex) => ({
      ...item,
      id: `item-${index + 1}-${itemIndex + 1}`
  }));
  const orderWithItems = { ...order, items: itemsWithIds };
  return {
      ...orderWithItems,
      id: `order-${index + 1}`,
      ...calculateDerivedFields(orderWithItems as any),
  }
});

export const initialExpenses: Expense[] = [
    { id: 'exp-1', date: '2024-07-01', amount: 5000, description: 'Office Rent', user: 'Admin' },
    { id: 'exp-2', date: '2024-07-05', amount: 1200, description: 'Utilities', user: 'Shafin' },
    { id: 'exp-3', date: '2024-07-15', amount: 800, description: 'Office Supplies', user: 'Rakib' },
];

export const initialCashTransactions: CashTransaction[] = [
    { id: 'ct-1', date: '2024-07-01', amount: 50000, type: 'reserve', memo: 'Initial capital' },
    { id: 'ct-2', date: '2024-07-10', amount: 10000, type: 'withdraw', memo: 'Purchase of new equipment' },
    { id: 'ct-3', date: '2024-07-20', amount: 20000, type: 'reserve', memo: 'From sales' },
];

export const initialInventory: InventoryItem[] = [
    { id: 'inv-1', name: 'QuantumGlow Lamp', sku: 'QGL-001', barcode: '1234567890123', quantity: 50, purchasePrice: 500, sellPrice: 1000, imageUrl: 'https://placehold.co/400x400.png', websiteUrl: 'https://example.com' },
    { id: 'inv-2', name: 'Nebula-Noise Cans', sku: 'NNC-002', barcode: '2345678901234', quantity: 30, purchasePrice: 1200, sellPrice: 2000, imageUrl: 'https://placehold.co/400x400.png', websiteUrl: 'https://example.com' },
    { id: 'inv-3', name: 'Astro-Glide Mouse', sku: 'AGM-003', barcode: '3456789012345', quantity: 75, purchasePrice: 300, sellPrice: 650, imageUrl: 'https://placehold.co/400x400.png', websiteUrl: 'https://example.com' },
    { id: 'inv-4', name: 'Starlight Projector', sku: 'SLP-004', barcode: '4567890123456', quantity: 25, purchasePrice: 800, sellPrice: 1500, imageUrl: 'https://artronyx.com/wp-content/uploads/2023/09/1000048798-scaled.jpg', websiteUrl: 'https://example.com' },
];
