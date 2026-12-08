import mongoose from 'mongoose';

const supplierPaymentAllocationSchema = new mongoose.Schema(
  {
    supplierPayment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SupplierPayment',
      required: true,
    },

    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
  },
  {
    timestamps: true,
  }
);

supplierPaymentAllocationSchema.index({
  supplierPayment: 1,
});

supplierPaymentAllocationSchema.index({
  purchase: 1,
});

const SupplierPaymentAllocation =
  mongoose.models.SupplierPaymentAllocation ||
  mongoose.model('SupplierPaymentAllocation', supplierPaymentAllocationSchema);

export default SupplierPaymentAllocation;
