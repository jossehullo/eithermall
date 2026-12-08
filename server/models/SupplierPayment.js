import mongoose from 'mongoose';

const supplierPaymentSchema = new mongoose.Schema(
  {
    paymentNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
    },

    paymentDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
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

    status: {
      type: String,
      enum: ['POSTED', 'VOIDED'],
      default: 'POSTED',
    },

    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

supplierPaymentSchema.index({
  supplier: 1,
  paymentDate: -1,
});

supplierPaymentSchema.index({
  paymentDate: -1,
});

const SupplierPayment =
  mongoose.models.SupplierPayment ||
  mongoose.model('SupplierPayment', supplierPaymentSchema);

export default SupplierPayment;
