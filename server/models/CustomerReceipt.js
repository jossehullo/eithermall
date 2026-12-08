import mongoose from 'mongoose';

const customerReceiptSchema = new mongoose.Schema(
  {
    receiptNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
    },

    receiptDate: {
      type: Date,
      default: Date.now,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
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
      default: '',
      trim: true,
    },

    reference: {
      type: String,
      default: '',
      trim: true,
    },

    notes: {
      type: String,
      default: '',
      trim: true,
    },

    receivedBy: {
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

export default mongoose.model('CustomerReceipt', customerReceiptSchema);
