import mongoose from 'mongoose';

const customerReceiptAllocationSchema = new mongoose.Schema(
  {
    receipt: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerReceipt',
      required: true,
    },

    sale: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

customerReceiptAllocationSchema.index({ receipt: 1, sale: 1 }, { unique: true });

export default mongoose.model(
  'CustomerReceiptAllocation',
  customerReceiptAllocationSchema
);
