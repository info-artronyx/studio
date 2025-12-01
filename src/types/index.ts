
export type OrderItem = {
  id: string;
  name: string;
  quantity: number;
  price: number; // This is the Customer Sale Price for dropshipping orders
  purchasePrice: number;
  priceToReseller?: number; // ARTRONYX's price to the dropshipper
  discount?: number;
};

export type OrderType = 'retail' | 'dropship' | 'wholesale';
export type DeliveryStatus = 'Processing' | 'Delivered' | 'Cancelled' | 'Returned' | 'Unapproved' | 'Walk-in Customer' | 'Sent to Courier' | 'Failed' | 'Assigned to Delivery Man' | 'Confirmed';
export type Courier = 'Steadfast';
export type WhatsAppStatus = 'Pending' | 'Sent' | 'Delivered' | 'Read' | 'Failed';

export type FraudCheckResult = {
  status: 'queued' | 'processing' | 'completed' | 'failed';
  totalParcelCount: number;
  successfulParcelCount: number;
  successRate: number;
  indicator: 'green' | 'yellow' | 'red' | 'neutral';
  lastCheckedAt: string; // ISO String
  processId?: string;
  courierDetails?: {
      [key: string]: {
          total_parcels?: number;
          total_delivered?: number;
          total_cancel?: number;
          [key: string]: any;
      }
  }
};

export type Order = {
  id: string;
  date: string;
  items: OrderItem[];
  invoiceId: number | string;
  type?: OrderType;
  storeId?: string; // Link to the new stores collection for dropshippers
  purchasePrice: number;
  sellPrice: number; // This is total customer sale price
  deliveryCost: number;
  deliveryDeducted?: boolean;
  advancePayment?: number;
  deliveryStatus: DeliveryStatus;
  supplierName: string;
  orderSource: 'WooCommerce' | 'Direct' | 'Other' | 'Excel' | 'Facebook' | 'Instagram' | 'Website' | 'Store';
  customerContact: string;
  customerName: string;
  customerAddress: string;
  customerEmail?: string;
  customerId?: string;
  recipientCity?: number;
  recipientZone?: number;
  recipientArea?: number;
  recipientCityName?: string;
  recipientZoneName?: string;
  recipientAreaName?: string;
  distributedAdCost?: number;
  codCharge: number;
  orderProfit: number; // sellTotal - purchaseTotal
  artronyxProfit?: number; // For dropship orders
  resellerProfit?: number; // Kept for potential backward compatibility, but logic moving to store-based profit
  profit: number; // Generic profit, will be superseded by more specific fields
  profitRatio: number;
  otherExpenses?: number;
  notes?: string;
  courier?: Courier;
  trackingId?: string;
  trackingUrl?: string;
  whatsAppStatus?: WhatsAppStatus;
  applyCodCharge?: boolean;
  fraudCheck?: FraudCheckResult;
  isReturn?: boolean;
  returnCharge?: number;
};


export type PreOrderStatus = 'new' | 'imported' | 'cancelled' | 'converted' | 'pending' | 'confirmed';

export type PreOrder = {
  id: string;
  submissionId: string;
  productId: string;
  productName: string;
  qty: number;
  price: number;
  advancePayment?: number;
  customer: {
    name: string;
    email?: string;
    phone: string;
    address?: string;
  };
  notes?: string;
  status: PreOrderStatus;
  source: 'website' | 'manual';
  createdAt: string; // ISO String
  receivedAt: string; // ISO String
  rawPayload: any;
};

export type Expense = {
  id: string;
  date: string;
  amount: number;
  description: string;
  user: string;
  paymentMethod?: 'Cash' | 'Bank' | 'bKash' | 'Nagad' | 'Rocket' | 'Upay' | 'Other';
  transactionId?: string;
  category?: string;
  reference?: string;
  notes?: string;
  proofImageUrl?: string;
  isCOGS?: boolean;
  isSupplierPayment?: boolean;
};

export type AdCampaign = {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    cost: number;
    productIds: string[];
    productNames: string[];
    expenseId: string;
}

export type CashTransaction = {
  id:string;
  date: string;
  amount: number;
  type: 'inflow' | 'outflow' | 'reserve' | 'withdraw' | 'supplier_payment' | 'manual_expense';
  memo: string;
  supplierId?: string;
  orderId?: string;
  expenseId?: string;
  purchaseReceiptId?: string;
  source?: string;
  referenceId?: string;
};

export type InventoryItem = {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  quantity: number;
  purchasePrice: number;
  sellPrice: number;
  imageUrl?: string;
  websiteUrl?: string;
};

export type UserRole = 'Admin' | 'Staff' | 'Viewer' | 'dropshipper';

export type User = {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    avatarUrl?: string;
};

export type Supplier = {
  id: string;
  name: string;
  contactNumber?: string;
  address?: string;
  whatsappLink?: string;
  notes?: string;
  sourceType?: 'B2B Credit/Debit' | 'Wholesale' | 'Retail';
};

export type Customer = {
    id: string;
    name: string;
    phone: string;
    address: string;
    email?: string;
    tags?: string[];
    orderHistory?: string[]; // Array of order IDs
};

export type SupplierPayment = {
  id: string;
  supplierId: string;
  supplierName: string;
  date: string;
  amount: number;
  method: 'Cash' | 'Bank' | 'bKash' | 'Nagad' | 'Rocket' | 'Upay' | 'Other';
  transactionId?: string;
  notes?: string;
  proofImageUrl?: string;
  expenseId?: string;
}

export type Partner = {
    id: string;
    fullName: string;
    phone?: string;
    nid?: string;
    address?: string;
    email?: string;
    equity: number; // Percentage
    joinDate: string; // ISO String
};

export type Investor = {
    id: string;
    fullName: string;
    phone?: string;
    nid?: string;
    address?: string;
    email?: string;
    investment?: number;
    equityGranted: number; // Percentage
    investmentDate: string; // ISO String
};

export type PartnerWithdrawal = {
    id: string;
    partnerId: string;
    date: string;
    amount: number;
    notes?: string;
};

export type Task = {
    id: string;
    name: string;
    date: string;
    time: string;
    priority: 'Low' | 'Medium' | 'High';
    notes: string;
    status: 'Pending' | 'Completed';
    createdAt: string;
};

export type NotificationPreferences = {
    email: boolean;
    push: boolean;
    whatsapp: boolean;
};

export type NotificationSettings = {
    newOrder: NotificationPreferences;
    statusUpdate: {
        Confirmed: NotificationPreferences;
        Processing: NotificationPreferences;
        RiderAssigned: NotificationPreferences;
        Delivered: NotificationPreferences;
        Cancelled: NotificationPreferences;
        Returned: NotificationPreferences;
    };
};

export type PurchaseReceiptItem = {
    productId: string;
    name: string;
    sku?: string;
    quantity: number;
    purchasePrice: number;
    sellPrice?: number;
};

export type PurchaseReceipt = {
    id: string;
    receiptId: string;
    supplierId: string;
    invoiceNo?: string;
    date: string;
    items: PurchaseReceiptItem[];
    status: 'draft' | 'confirmed' | 'cancelled';
    notes?: string;
    attachmentUrl?: string;
    createdBy: string;
    createdAt: string; // ISO String
};

export type Store = {
    id: string; // Same as owner's UID
    ownerId: string;
    storeName: string;
    phone: string;
    address: string;
    nidNumber: string;
    nidImageUrl: string;
    deliveryArea?: string;
    codPreference: boolean;
    createdAt: string; // ISO string
    role: 'dropshipper';
    plan: 'free' | 'paid';
    status: 'active' | 'pending_verification' | 'suspended';
    balance: number;
    metrics: {
        totalOrders: number;
        totalSales: number;
        totalProfit: number;
    };
};

export type Dropshipper = {
    uid: string;
    storeId: string;
    storeName: string;
    phone: string;
    status: 'active' | 'pending_verification' | 'suspended';
    createdAt: string; // ISO string
};

// Deprecated, use Store or Dropshipper instead
export type Reseller = {
    id: string;
    storeName: string;
    contactName: string;
    contactInfo: string;
    address?: string;
    storeLogoFile?: string;
    vatTin?: string;
    payoutSettings?: any;
    balance: number;
    metrics: {
        totalProfit: number;
        delivered: number;
        cancelled: number;
        pending: number;
    };
    createdAt: string; // ISO String
};


export type WholesaleClient = {
    id: string;
    companyName: string;
    contactName: string;
    contactInfo: string;
    address: string;
    vatTin?: string;
    balance: number;
    createdAt: string; // ISO String
};
