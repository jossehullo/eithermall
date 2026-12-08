import mongoose from 'mongoose';

const cashSessionSchema = new mongoose.Schema(
  {
    businessDate: {
      type: Date,
      required: true,
    },

    openingFloat: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    expectedClosingCash: {
      type: Number,
      default: null,
    },

    actualClosingCash: {
      type: Number,
      default: null,
    },

    closingDenominations: {
      type: Map,
      of: Number,
      default: {},
    },

    variance: {
      type: Number,
      default: null,
    },

    status: {
      type: String,
      enum: ['OPEN', 'CLOSED'],
      default: 'OPEN',
    },

    openedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    openedAt: {
      type: Date,
      default: Date.now,
    },

    closedAt: {
      type: Date,
      default: null,
    },

    closingNotes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

cashSessionSchema.index({ businessDate: 1 }, { unique: true });

export default mongoose.model('CashSession', cashSessionSchema);
