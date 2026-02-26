
export type OrderItem = {
  id: string;
  name: string;
  quantity: number;
  price: number; // This is the Customer Sale Price for dropshipping orders
  purchasePrice: number;
  priceToReseller?: number; // ARTRONYX's price to the dropshipper
  color?: string;
  supplierName?: string;
  sku?: string;
};

export type OrderType = 'retail' | 'dropship' | 'wholesale';
export type DeliveryStatus = 'Processing' | 'Delivered' | 'Cancelled' | 'Returned' | 'Unapproved' | 'Walk-in Customer' | 'Booked' | 'Failed' | 'Sent to Courier' | 'pending' | 'shipped' | 'Partial Delivered' | 'Delivered (Pending Verification)' | 'Partial Delivered (Pending Verification)' | 'Cancelled (Pending Verification)' | 'Assigned to Delivery Man' | 'In Transit' | 'Hold' | 'In Review' | 'Unknown';

export type Courier = 'Steadfast';
export type SMSStatus = 'Pending' | 'Sent' | 'Failed';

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
  orderBy: string; // dropshipperUserId
  dropshipPrice?: number;
  
  type?: OrderType;
  purchasePrice: number;
  sellPrice: number; 
  deliveryCost: number;
  deductDeliveryCost?: boolean;
  advancePayment?: number;
  transactionId?: string; // New field for advance payment transaction ID
  deliveryStatus: DeliveryStatus;
  supplierName?: string;
  orderSource: 'WooCommerce' | 'Direct' | 'Other' | 'Excel' | 'Facebook' | 'Instagram' | 'Website' | 'Store';
  customerContact: string;
  customerName: string;
  customerAddress: string;
  customerEmail?: string;
  customerId?: string;
  resellerId?: string;
  distributedAdCost?: number;
  codCharge: number;
  profit: number; 
  profitRatio: number;
  otherExpenses?: number;
  notes?: string;
  courier?: Courier;
  trackingId?: string;
  trackingCode?: string; // New field for the actual tracking code
  trackingUrl?: string;
  smsStatus?: SMSStatus;
  applyCodCharge?: boolean;
  fraudCheck?: FraudCheckResult;
  isReturn?: boolean;
  isExchange?: boolean;
  returnCharge?: number;
  createdAt: any;
  updatedAt: any;
  courierStatus?: string;
  lastCourierUpdate?: any;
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

export type AppNotification = {
  id: string;
  notificationId: string;
  source: 'steadfast' | 'system' | 'order' | 'ticket';
  orderId?: string;
  ticketId?: string;
  invoice: string;
  consignmentId: number | string | null;
  trackingCode: string | null;
  customerName: string;
  customerPhone: string;
  deliveryStatus: string;
  steadfastNote: string;
  read: boolean;
  createdAt: any;
  updatedAt: any;
  metadata?: {
    apiResponseSummary?: any;
    detectedBy?: string;
    notificationType?: 'delivery_status' | 'tracking_update';
    senderName?: string;
    messageText?: string;
  };
};

export type TicketStatus = 'open' | 'closed' | 'replied';

export type TicketMessage = {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: any;
};

export type Ticket = {
  id: string;
  subject: string;
  resellerId: string;
  resellerName: string;
  status: TicketStatus;
  lastMessage?: string;
  createdAt: any;
  updatedAt: any;
  messages: TicketMessage[];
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
  isAdvance?: boolean;
};

export type InventoryItem = {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  quantity: number;
  purchasePrice: number;
  sellPrice: number;
  priceToReseller?: number;
  isDropship?: boolean;
  imageUrl?: string;
  websiteUrl?: string;
  notes?: string; // Product description
};

export type UserRole = 'Admin' | 'Staff' | 'dropshipper';

export type User = {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    avatarUrl?: string;
    createdAt?: any;
    phone?: string;
    status?: 'pending' | 'approved' | 'suspended';
};

export type Supplier = {
  id: string;
  name: string;
  contactNumber?: string;
  address?: string;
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

export type DropshipperWithdrawal = {
    id: string;
    resellerId: string;
    resellerName: string;
    date: string; // ISO String
    amount: number;
    notes?: string;
    transactionId?: string;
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
};

export type NotificationSettings = {
    newOrder: NotificationPreferences;
    statusUpdate: {
        Processing: NotificationPreferences;
        Booked: NotificationPreferences;
        SentToCourier: NotificationPreferences;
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
    paymentStatus: 'paid' | 'unpaid';
    notes?: string;
    attachmentUrl?: string;
    createdBy: string;
    createdAt: string; // ISO String
};

export type Reseller = {
  id: string;
  userId: string;
  dropshipperId?: string;
  storeName: string;
  address: string;
  phone: string;
  nidNumber: string;
  nidImageUrl: string;
  joinedAt: any;
  notice?: string;
  status: 'pending' | 'approved' | 'suspended';
}

export type CombinedReseller = Reseller & Partial<Pick<User, 'name' | 'email' | 'phone'>> & {
    totalOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    totalEarnings: number;
    totalPenalties: number;
    totalWithdrawn: number;
    currentBalance: number;
};
