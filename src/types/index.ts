
export type OrderItem = {
  id: string;
  name: string;
  quantity: number;
  price: number;
};

export type Order = {
  id: string;
  date: string;
  items: OrderItem[];
  orderId: string;
  purchasePrice: number;
  sellPrice: number;
  deliveryCost: number;
  delivered: boolean;
  supplierName: string;
  orderSource: 'WooCommerce' | 'Direct' | 'Other' | 'Excel' | 'Facebook' | 'Instagram' | 'Website' | 'Store';
  customerContact: string;
  customerName: string;
  customerAddress: string;
  adsCost: number;
  codCharge: number;
  profit: number;
  profitRatio: number;
  otherExpenses?: number;
};

