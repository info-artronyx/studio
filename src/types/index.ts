export type Order = {
  id: string;
  date: string;
  productName: string;
  orderId: string;
  purchasePrice: number;
  sellPrice: number;
  deliveryCost: number;
  supplierName: string;
  orderSource: 'WooCommerce' | 'Direct' | 'Other';
  customerContact: string;
  customerName: string;
  adsCost: number;
  codCharge: number;
  profit: number;
  profitRatio: number;
};
