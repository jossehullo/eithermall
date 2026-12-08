import mongoose from 'mongoose';

const expenseSchema = new mongoose.Schema(
  {
    expenseNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    expenseDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    category: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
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
      required: true,
      trim: true,
    },

    reference: {
      type: String,
      trim: true,
      default: '',
    },

    notes: {
      type: String,
      trim: true,
      default: '',
    },

    status: {
      type: String,
      enum: ['POSTED', 'VOIDED'],
      default: 'POSTED',
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    editedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    editedAt: {
      type: Date,
      default: null,
    },

    voidedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    voidedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

expenseSchema.index({
  expenseDate: -1,
});

expenseSchema.index({
  category: 1,
  expenseDate: -1,
});

expenseSchema.index({
  status: 1,
  expenseDate: -1,
});

export default mongoose.model('Expense', expenseSchema);
