import mongoose from 'mongoose';

const stockAdjustmentSchema = new mongoose.Schema(
  {
    /* ===============================
       PRODUCT
    =============================== */

    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },

    /* ===============================
       ADJUSTMENT TYPE
    =============================== */

    type: {
      type: String,
      enum: ['INCREASE', 'DECREASE'],
      required: true,
    },

    /* ===============================
       QUANTITY
    =============================== */

    quantity: {
      type: Number,
      required: true,
      min: 0.01,
    },

    unit: {
      type: String,
      required: true,
      trim: true,
    },

    /*
     * Actual quantity added/removed from
     * Product.stock.
     *
     * Product.stock is stored in base pieces.
     */
    quantityInBaseUnits: {
      type: Number,
      required: true,
      min: 0.01,
    },

    /* ===============================
       STOCK SNAPSHOT
    =============================== */

    previousStock: {
      type: Number,
      required: true,
      min: 0,
    },

    newStock: {
      type: Number,
      required: true,
      min: 0,
    },

    /* ===============================
       REASON
    =============================== */

    reason: {
      type: String,
      enum: ['PHYSICAL_COUNT', 'DAMAGED', 'LOST', 'FOUND', 'OPENING_STOCK', 'OTHER'],
      required: true,
    },

    /* ===============================
       NOTES
    =============================== */

    notes: {
      type: String,
      default: '',
      trim: true,
    },

    /* ===============================
       USER WHO MADE THE ADJUSTMENT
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

stockAdjustmentSchema.index({ product: 1, createdAt: -1 });
stockAdjustmentSchema.index({ createdAt: -1 });

const StockAdjustment =
  mongoose.models.StockAdjustment ||
  mongoose.model('StockAdjustment', stockAdjustmentSchema);

export default StockAdjustment;
