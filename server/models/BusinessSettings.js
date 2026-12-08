import mongoose from 'mongoose';

const businessSettingsSchema = new mongoose.Schema(
  {
    businessName: {
      type: String,
      required: true,
      default: 'Eithermall',
      trim: true,
    },
    address: {
      type: String,
      default: '',
      trim: true,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    email: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
    },
    kraPin: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
    },
    receiptFooter: {
      type: String,
      default: 'Thank you for shopping with us!',
      trim: true,
    },
    paperSize: {
      type: String,
      enum: ['58mm', '80mm'],
      default: '80mm',
    },
  },
  { timestamps: true }
);

const BusinessSettings =
  mongoose.models.BusinessSettings ||
  mongoose.model('BusinessSettings', businessSettingsSchema);

export default BusinessSettings;
