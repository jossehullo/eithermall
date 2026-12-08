import mongoose from 'mongoose';

/* =====================================
   PAYMENT
===================================== */

const paymentSchema = new mongoose.Schema(
  {
    methodId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentMethod',
      required: true,
    },

    methodName: {
      type: String,
      required: true,
    },

    methodType: {
      type: String,
      default: '',
    },

    amount: {
      type: Number,
      required: true,
      default: 0,
    },

    reference: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

/* =====================================
   COST ALLOCATION
   Records exactly which inventory
   cost layers supplied this sale item.
===================================== */

const costAllocationSchema = new mongoose.Schema(
  {
    layerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryCostLayer',
      default: null,
    },

    quantityBaseUnits: {
      type: Number,
      required: true,
      min: 0,
    },

    costPerBaseUnit: {
      type: Number,
      required: true,
      min: 0,
    },

    priceType: {
      type: String,
      enum: ['NORMAL', 'TEMPORARY', 'PERMANENT', 'LEGACY'],
      default: 'NORMAL',
    },
  },
  { _id: false }
);

/* =====================================
   SALE ITEM
===================================== */

const saleItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },

    productName: {
      type: String,
      default: '',
      trim: true,
    },

    unit: {
      type: String,
      required: true,
    },

    piecesPerUnit: {
      type: Number,
      default: 1,
    },

    quantity: {
      type: Number,
      required: true,
    },

    quantityInBaseUnits: {
      type: Number,
      required: true,
    },

    sellingPrice: {
      type: Number,
      required: true,
    },

    costPerBaseUnit: {
      type: Number,
      default: 0,
    },

    lineCost: {
      type: Number,
      default: 0,
    },

    lineTotal: {
      type: Number,
      required: true,
    },

    discount: {
      type: Number,
      default: 0,
    },

    /* ===============================
       RETURNS
    =============================== */

    returnedQuantity: {
      type: Number,
      default: 0,
    },

    returnedQuantityInBaseUnits: {
      type: Number,
      default: 0,
    },

    /* ===============================
       ACTUAL INVENTORY COST SOURCES
    =============================== */

    costAllocations: {
      type: [costAllocationSchema],
      default: [],
    },
  },
  { _id: true }
);

/* =====================================
   OUTSOURCED ITEM
===================================== */

const outsourcedItemSchema = new mongoose.Schema(
  {
    name: String,

    unit: {
      type: String,
      trim: true,
      default: 'Pcs',
    },

    quantity: Number,
    buyingPrice: Number,
    sellingPrice: Number,
    lineTotal: Number,
  },
  { _id: true }
);

/* =====================================
   SALE
===================================== */

const saleSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
    },

    localSaleId: {
      type: String,
      unique: true,
      sparse: true,
    },

    terminalId: {
      type: String,
      default: '',
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
    },

    saleDate: {
      type: Date,
      default: Date.now,
    },

    items: [saleItemSchema],

    outsourcedItems: [outsourcedItemSchema],

    subtotal: {
      type: Number,
      default: 0,
    },

    discount: {
      type: Number,
      default: 0,
    },

    totalAmount: {
      type: Number,
      default: 0,
    },

    amountPaid: {
      type: Number,
      default: 0,
    },

    balance: {
      type: Number,
      default: 0,
    },

    cashChange: {
      type: Number,
      default: 0,
    },

    cashBack: {
      type: Number,
      default: 0,
    },
    payments: [paymentSchema],

    notes: {
      type: String,
      default: '',
    },

    status: {
      type: String,
      enum: ['COMPLETED', 'VOIDED', 'RETURNED'],
      default: 'COMPLETED',
    },

    cashier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    // Records previous responsible cashiers when a sale is reassigned.
    cashierHistory: [
      {
        cashier: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },

        changedAt: {
          type: Date,
          default: Date.now,
        },

        reason: {
          type: String,
          default: 'SALE_EDIT',
        },
      },
    ],

    editedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    editedAt: Date,
  },
  {
    timestamps: true,
  }
);

const Sale = mongoose.models.Sale || mongoose.model('Sale', saleSchema);

export default Sale;
