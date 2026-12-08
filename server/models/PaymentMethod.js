import mongoose from 'mongoose';

const paymentMethodSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    type: {
      type: String,
      enum: ['Cash', 'Bank', 'Mobile Money', 'Card', 'Other'],
      required: true,
    },

    active: {
      type: Boolean,
      default: true,
    },

    displayOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('PaymentMethod', paymentMethodSchema);
