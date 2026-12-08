import mongoose from 'mongoose';

const financialTransactionSchema = new mongoose.Schema(
  {
    transactionDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    paymentMethodId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentMethod',
      required: true,
    },

    paymentMethodName: {
      type: String,
      required: true,
      trim: true,
    },

    paymentMethodType: {
      type: String,
      required: true,
      trim: true,
    },

    direction: {
      type: String,
      enum: ['IN', 'OUT'],
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },

    sourceType: {
      type: String,
      enum: [
        'SALE',
        'CUSTOMER_RECEIPT',
        'PURCHASE',
        'SUPPLIER_PAYMENT',
        'EXPENSE',
        'SALES_RETURN',
        'PURCHASE_RETURN',
        'STOCK_ADJUSTMENT',
        'TRANSFER',
        'OPENING_BALANCE',
        'REVERSAL',
        'OTHER',
      ],
      required: true,
    },

    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    reversalOf: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FinancialTransaction',
      default: null,
    },

    description: {
      type: String,
      trim: true,
      default: '',
    },

    reference: {
      type: String,
      trim: true,
      default: '',
    },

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

financialTransactionSchema.index({
  paymentMethodId: 1,
  transactionDate: -1,
});

financialTransactionSchema.index({
  sourceType: 1,
  sourceId: 1,
});

financialTransactionSchema.index({
  transactionDate: -1,
});

export default mongoose.model('FinancialTransaction', financialTransactionSchema);
