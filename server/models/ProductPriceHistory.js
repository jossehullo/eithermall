import mongoose from 'mongoose';

const productPriceHistorySchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },

    /*
        Keep the product identity at the time of the
        change so the report remains useful even if
        the product name/SKU changes later.
      */
    productName: {
      type: String,
      required: true,
      trim: true,
    },

    sku: {
      type: String,
      default: '',
      trim: true,
    },

    /*
        UOM affected by the price change.
        Examples:
        Pcs
        Box
        Carton
        Dozen
      */
    uom: {
      type: String,
      default: '',
      trim: true,
    },

    /*
        What price changed?
      */
    fieldChanged: {
      type: String,
      enum: ['buyingPrice', 'sellingPrice'],
      required: true,
      index: true,
    },

    oldValue: {
      type: Number,
      required: true,
      min: 0,
    },

    newValue: {
      type: Number,
      required: true,
      min: 0,
    },

    /*
        Why / where did the change happen?
      */
    source: {
      type: String,
      enum: ['PRODUCT_EDIT', 'PURCHASE_RECEIVING'],
      required: true,
      index: true,
    },

    /*
        The purchase number or other reference
        that caused the change.
      */
    referenceId: {
      type: String,
      default: '',
      trim: true,
    },

    reason: {
      type: String,
      default: '',
      trim: true,
    },

    /*
        Account responsible for the change.
      */
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    changedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

/*
  Useful for the Product History report.
*/
productPriceHistorySchema.index({
  product: 1,
  changedAt: -1,
});

productPriceHistorySchema.index({
  changedBy: 1,
  changedAt: -1,
});

productPriceHistorySchema.index({
  fieldChanged: 1,
  changedAt: -1,
});

const ProductPriceHistory =
  mongoose.models.ProductPriceHistory ||
  mongoose.model('ProductPriceHistory', productPriceHistorySchema);

export default ProductPriceHistory;
