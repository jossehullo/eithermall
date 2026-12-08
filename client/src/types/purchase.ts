export type PurchasePriceType = 'NORMAL' | 'TEMPORARY' | 'PERMANENT';

/* =====================================
   PERMANENT UOM PRICE UPDATE
===================================== */

export interface PermanentPriceUpdate {
  unit: string;
  buyingPrice: number;
}

/* =====================================
   PRODUCT PACKAGING OPTION
===================================== */

export interface PurchaseProductPackagingOption {
  name: string;
  piecesPerUnit: number;
  minQty?: number;
  qtyStep?: number;
  maxQty?: number;
  buyingPrice?: number;
  sellingPrice?: number;
  price?: number;
  defaultForSale?: boolean;
  sellable?: boolean;
  customName?: string;
}

/* =====================================
   PURCHASE PAYMENT
===================================== */

export interface PurchasePayment {
  _id?: string;

  paymentMethodId?:
    | string
    | {
        _id: string;
        name: string;
        type: string;
      }
    | null;

  paymentMethodName?: string;
  paymentMethodType?: string;

  amount: number;

  reference?: string;
}

/* =====================================
   PURCHASE PAYMENT FORM
===================================== */

export interface PurchasePaymentFormData {
  paymentMethodId: string;
  amount: number;
  reference?: string;
}

/* =====================================
   PURCHASE ITEM
===================================== */

export interface PurchaseItem {
  _id?: string;

  product: {
    _id: string;
    name: string;
    sku?: string;
    barcode?: string;
    baseUnitName?: string;
    buyingPrice?: number;
    packagingOptions?: PurchaseProductPackagingOption[];
  };

  unit: string;

  piecesPerUnit: number;

  quantity: number;

  quantityInBaseUnits: number;

  purchasePrice: number;

  purchasePricePerBaseUnit: number;

  lineTotal: number;

  priceType: PurchasePriceType;

  /*
   * This is retained for frontend compatibility.
   * Backend purchase records store permanentPriceChanges.
   */
  permanentPriceUpdates?: PermanentPriceUpdate[];

  /*
   * Historical permanent price changes stored
   * on the actual purchase.
   */
  permanentPriceChanges?: Array<{
    unit: string;
    oldBuyingPrice: number;
    newBuyingPrice: number;
  }>;
}

/* =====================================
   PURCHASE
===================================== */

export interface Purchase {
  _id: string;

  purchaseNumber: string;

  supplier: {
    _id: string;
    supplierCode?: string;
    name: string;
    phone?: string;
    email?: string;
    address?: string;
  };

  supplierInvoiceNumber: string;

  purchaseDate: string;

  items: PurchaseItem[];

  subtotal: number;

  totalAmount: number;

  amountPaid: number;

  /*
   * Payments made when the purchase
   * was originally received.
   *
   * Supports split payments such as:
   */
  payments?: PurchasePayment[];
  supplierPayments?: Array<{
    _id: string;
    paymentNumber: string;
    paymentDate: string;
    paymentAmount: number;

    paymentMethodId?:
      | string
      | {
          _id: string;
          name: string;
          type: string;
        }
      | null;

    paymentMethodName?: string;
    paymentMethodType?: string;

    reference?: string;
    notes?: string;

    status: 'POSTED' | 'VOIDED';

    receivedBy?: {
      _id?: string;
      name?: string;
      username?: string;
      email?: string;
    } | null;

    allocatedAmount: number;
  }>;

  receivingPaymentTotal?: number;

  laterSupplierPaymentTotal?: number;

  balance: number;

  notes: string;

  createdBy: {
    _id: string;
    name?: string;
    username?: string;
    email?: string;
  };

  editedBy?: {
    _id: string;
    name?: string;
    username?: string;
    email?: string;
  };

  editedAt?: string;

  status?: 'ACTIVE' | 'EDITED' | 'CANCELLED';

  createdAt: string;

  updatedAt: string;
}

/* =====================================
   PURCHASE ITEM FORM
===================================== */

export interface PurchaseItemFormData {
  productId: string;

  unit: string;

  quantity: number;

  purchasePrice: number;

  priceType: PurchasePriceType;

  permanentPriceUpdates?: PermanentPriceUpdate[];
}

/* =====================================
   PURCHASE FORM
===================================== */

export interface PurchaseFormData {
  supplierId: string;

  supplierInvoiceNumber: string;

  purchaseDate?: string;

  items: PurchaseItemFormData[];

  amountPaid: number;

  /*
   * Split payments during receiving.
   */
  payments?: PurchasePaymentFormData[];

  notes: string;
}
