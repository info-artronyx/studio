import type { Order } from '@/types';

const calculateDerivedFields = (order: Omit<Order, 'profit' | 'profitRatio' | 'id'>): Pick<Order, 'profit' | 'profitRatio'> => {
  const profit = order.sellPrice - order.purchasePrice - order.deliveryCost - order.adsCost - order.codCharge;
  const profitRatio = order.sellPrice > 0 ? (profit / order.sellPrice) * 100 : 0;
  return { profit, profitRatio };
};

const baseOrders: Omit<Order, 'id' | 'profit' | 'profitRatio'>[] = [
  { date: '2024-05-01', productName: 'QuantumGlow Lamp', orderId: 'WG-101', purchasePrice: 500, sellPrice: 1000, deliveryCost: 100, supplierName: 'Stellar Supplies', orderSource: 'WooCommerce', customerContact: '555-0101', customerName: 'Alice Johnson', adsCost: 50, codCharge: 20 },
  { date: '2024-05-03', productName: 'Nebula-Noise Cans', orderId: 'WG-102', purchasePrice: 1200, sellPrice: 2000, deliveryCost: 150, supplierName: 'Galaxy Gadgets', orderSource: 'Direct', customerContact: '555-0102', customerName: 'Bob Williams', adsCost: 100, codCharge: 40 },
  { date: '2024-05-05', productName: 'Astro-Glide Mouse', orderId: 'WG-103', purchasePrice: 300, sellPrice: 650, deliveryCost: 50, supplierName: 'Cosmic Components', orderSource: 'Other', customerContact: '555-0103', customerName: 'Charlie Brown', adsCost: 30, codCharge: 10 },
  { date: '2024-06-10', productName: 'QuantumGlow Lamp', orderId: 'WG-104', purchasePrice: 500, sellPrice: 1050, deliveryCost: 100, supplierName: 'Stellar Supplies', orderSource: 'WooCommerce', customerContact: '555-0104', customerName: 'Diana Prince', adsCost: 70, codCharge: 20 },
  { date: '2024-06-12', productName: 'Starlight Projector', orderId: 'WG-105', purchasePrice: 800, sellPrice: 1500, deliveryCost: 120, supplierName: 'Galaxy Gadgets', orderSource: 'Direct', customerContact: '555-0105', customerName: 'Eve Adams', adsCost: 150, codCharge: 30 },
  { date: '2024-07-15', productName: 'Astro-Glide Mouse', orderId: 'WG-106', purchasePrice: 320, sellPrice: 700, deliveryCost: 50, supplierName: 'Cosmic Components', orderSource: 'WooCommerce', customerContact: '555-0106', customerName: 'Frank Miller', adsCost: 40, codCharge: 15 },
  { date: '2024-07-20', productName: 'Nebula-Noise Cans', orderId: 'WG-107', purchasePrice: 1250, sellPrice: 2100, deliveryCost: 150, supplierName: 'Galaxy Gadgets', orderSource: 'WooCommerce', customerContact: '555-0107', customerName: 'Grace Lee', adsCost: 120, codCharge: 42 },
  { date: '2024-07-22', productName: 'Starlight Projector', orderId: 'WG-108', purchasePrice: 850, sellPrice: 1600, deliveryCost: 120, supplierName: 'Galaxy Gadgets', orderSource: 'Other', customerContact: '555-0108', customerName: 'Heidi Clark', adsCost: 180, codCharge: 35 },
];

export const initialOrders: Order[] = baseOrders.map((order, index) => ({
  ...order,
  id: `order-${index + 1}`,
  ...calculateDerivedFields(order),
}));
