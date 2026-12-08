import mongoose from 'mongoose';

/* =====================================
   PURCHASE ADJUSTMENT ITEM
===================================== */

const purchaseAdjustmentItemSchema = new mongoose.Schema(
  {
    /* ===============================
       ORIGINAL PURCHASE ITEM
    =============================== */

    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },

    purchaseItemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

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

    quantity: {
      type: Number,
      required: true,
      min: 0.01,
    },

    quantityInBaseUnits: {
      type: Number,
      required: true,
      min: 0.01,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    replacementProductId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },

    replacementUnit: {
      type: String,
      trim: true,
      default: '',
    },

    replacementPiecesPerUnit: {
      type: Number,
      min: 1,
      default: 1,
    },

    replacementQuantity: {
      type: Number,
      min: 0,
      default: 0,
    },

    replacementPrice: {
      type: Number,
      min: 0,
      default: 0,
    },

    replacementQuantityInBaseUnits: {
      type: Number,
      min: 0,
      default: 0,
    },

    replacementAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    /* ===============================
       EXCHANGE REPLACEMENT
       Only populated for EXCHANGE
    =============================== */

    replacementProduct: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },

    replacementUnit: {
      type: String,
      default: '',
      trim: true,
    },

    replacementPiecesPerUnit: {
      type: Number,
      default: 1,
      min: 1,
    },

    replacementQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },

    replacementQuantityInBaseUnits: {
      type: Number,
      default: 0,
      min: 0,
    },

    replacementPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    replacementAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: true }
);

/* =====================================
   PURCHASE ADJUSTMENT
===================================== */

const purchaseAdjustmentSchema = new mongoose.Schema(
  {
    adjustmentNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
      required: true,
    },

    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
    },

    type: {
      type: String,
      enum: ['RETURN', 'EXCHANGE'],
      required: true,
    },

    adjustmentDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    items: {
      type: [purchaseAdjustmentItemSchema],
      required: true,
      validate: {
        validator: items => Array.isArray(items) && items.length > 0,
        message: 'Adjustment must contain at least one item.',
      },
    },

    /* =====================================
       RETURN VALUE
    ===================================== */

    returnAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    /* =====================================
       EXCHANGE VALUE
    ===================================== */

    replacementAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    reason: {
      type: String,
      default: '',
      trim: true,
    },

    notes: {
      type: String,
      default: '',
      trim: true,
    },

    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    status: {
      type: String,
      enum: ['POSTED', 'VOIDED'],
      default: 'POSTED',
    },
  },
  {
    timestamps: true,
  }
);

/* =====================================
   INDEXES
===================================== */

purchaseAdjustmentSchema.index({
  purchase: 1,
  adjustmentDate: -1,
});

purchaseAdjustmentSchema.index({
  supplier: 1,
  adjustmentDate: -1,
});

purchaseAdjustmentSchema.index({
  type: 1,
  adjustmentDate: -1,
});

const PurchaseAdjustment =
  mongoose.models.PurchaseAdjustment ||
  mongoose.model('PurchaseAdjustment', purchaseAdjustmentSchema);

export default PurchaseAdjustment;
