import mongoose from 'mongoose';

const inventoryCostLayerSchema = new mongoose.Schema(
  {
    /* ===============================
       PRODUCT
    =============================== */

    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },

    /* ===============================
       SOURCE PURCHASE
    =============================== */

    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
      required: true,
      index: true,
    },

    /* ===============================
       SOURCE PURCHASE ITEM

       Links this cost layer to the exact
       purchase line that created it.
    =============================== */

    purchaseItemId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },

    /* ===============================
       RECEIVING UOM
    =============================== */

    unit: {
      type: String,
      required: true,
      trim: true,
    },

    piecesPerUnit: {
      type: Number,
      required: true,
      min: 1,
    },

    /* ===============================
       QUANTITY RECEIVED
    =============================== */

    quantityReceived: {
      type: Number,
      required: true,
      min: 0.01,
    },

    /* ===============================
       BASE-UNIT QUANTITY
    =============================== */

    quantityInBaseUnits: {
      type: Number,
      required: true,
      min: 0.01,
    },

    /* ===============================
       REMAINING QUANTITY

       Quantity still available from
       this cost layer.
    =============================== */

    quantityRemaining: {
      type: Number,
      required: true,
      min: 0,
    },

    /* ===============================
       COST
    =============================== */

    purchasePricePerUnit: {
      type: Number,
      required: true,
      min: 0,
    },

    costPerBaseUnit: {
      type: Number,
      required: true,
      min: 0,
    },

    totalCost: {
      type: Number,
      required: true,
      min: 0,
    },

    /* ===============================
       PRICE TYPE
    =============================== */

    priceType: {
      type: String,
      enum: ['NORMAL', 'TEMPORARY', 'PERMANENT'],
      default: 'NORMAL',
    },

    /* ===============================
       STATUS
    =============================== */

    status: {
      type: String,
      enum: ['OPEN', 'DEPLETED'],
      default: 'OPEN',
      index: true,
    },

    /* ===============================
       CREATED BY
    =============================== */

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

/* ===============================
   INDEXES
================================= */

inventoryCostLayerSchema.index({
  product: 1,
  status: 1,
  createdAt: 1,
});

inventoryCostLayerSchema.index({
  product: 1,
  createdAt: 1,
});

inventoryCostLayerSchema.index({
  purchase: 1,
  purchaseItemId: 1,
});

const InventoryCostLayer =
  mongoose.models.InventoryCostLayer ||
  mongoose.model('InventoryCostLayer', inventoryCostLayerSchema);

export default InventoryCostLayer;
