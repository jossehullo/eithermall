export type StockAdjustmentType = 'INCREASE' | 'DECREASE';

export type StockAdjustmentReason =
  | 'PHYSICAL_COUNT'
  | 'DAMAGED'
  | 'LOST'
  | 'FOUND'
  | 'OPENING_STOCK'
  | 'OTHER';

export type StockAdjustment = {
  _id: string;

  product: {
    _id: string;
    name: string;
    sku?: string;
    barcode?: string;
    stock: number;
    baseUnitName?: string;
  };

  type: StockAdjustmentType;

  quantity: number;

  unit: string;

  quantityInBaseUnits: number;

  previousStock: number;

  newStock: number;

  reason: StockAdjustmentReason;

  notes: string;

  createdBy: {
    _id: string;
    name?: string;
    email?: string;
  };

  createdAt: string;
  updatedAt: string;
};

export type StockAdjustmentFormData = {
  productId: string;
  type: StockAdjustmentType;
  quantity: number;
  unit: string;
  reason: StockAdjustmentReason;
  notes: string;
};
