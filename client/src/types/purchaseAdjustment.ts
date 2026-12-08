/* =====================================
   PURCHASE ADJUSTMENT ITEM
===================================== */

export interface PurchaseAdjustmentItem {
  _id?: string;

  product:
    | string
    | {
        _id: string;
        name: string;
        sku?: string;
        barcode?: string;
        baseUnitName?: string;
        buyingPrice?: number;
        packagingOptions?: {
          name: string;
          piecesPerUnit: number;
          buyingPrice?: number;
          sellingPrice?: number;
        }[];
      };

  purchaseItemId: string;

  unit: string;

  piecesPerUnit: number;

  quantity: number;

  quantityInBaseUnits: number;

  amount: number;

  replacementProductId?: string;

  replacementProduct?:
    | string
    | {
        _id: string;
        name: string;
        sku?: string;
        barcode?: string;
        baseUnitName?: string;
        buyingPrice?: number;
        packagingOptions?: {
          name: string;
          piecesPerUnit: number;
          buyingPrice?: number;
          sellingPrice?: number;
        }[];
      }
    | null;

  replacementUnit?: string;

  replacementPiecesPerUnit?: number;

  replacementQuantity?: number;

  replacementPrice?: number;

  replacementQuantityInBaseUnits?: number;

  replacementAmount?: number;
}

/* =====================================
   PURCHASE ADJUSTMENT
===================================== */

export interface PurchaseAdjustment {
  _id: string;

  adjustmentNumber: string;

  purchase:
    | string
    | {
        _id: string;
        purchaseNumber: string;
        purchaseDate: string;
        totalAmount: number;
        amountPaid: number;
        balance: number;
      };

  supplier:
    | string
    | {
        _id: string;
        supplierCode?: string;
        name: string;
        phone?: string;
        email?: string;
      };

  type: 'RETURN' | 'EXCHANGE';

  adjustmentDate: string;

  items: PurchaseAdjustmentItem[];

  returnAmount: number;

  replacementAmount: number;

  reason?: string;

  notes?: string;

  processedBy:
    | string
    | {
        _id: string;
        name?: string;
        username?: string;
        email?: string;
      };

  status: 'POSTED' | 'VOIDED';

  createdAt?: string;

  updatedAt?: string;
}

/* =====================================
   ADJUSTMENT FORM ITEM
===================================== */

export interface PurchaseAdjustmentItemFormData {
  purchaseItemId: string;

  quantity: number;

  replacementProductId?: string;

  replacementUnit?: string;

  replacementQuantity?: number;

  replacementPrice?: number;
}

/* =====================================
   CREATE ADJUSTMENT FORM
===================================== */

export interface PurchaseAdjustmentFormData {
  purchaseId: string;

  type: 'RETURN' | 'EXCHANGE';

  items: PurchaseAdjustmentItemFormData[];

  returnAmount?: number;

  replacementAmount?: number;

  reason?: string;

  notes?: string;
}
