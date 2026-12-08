// server/models/Product.js
import mongoose from 'mongoose';

const packagingSchema = new mongoose.Schema(
  {
    // display name e.g. "Pc", "Pkt", "Dozen", "Carton"
    name: { type: String, required: true },

    // multiplier -> how many **pieces** are in 1 unit of this packaging
    // e.g. piece => 1, dozen => 12, carton => 240 (or any number)
    piecesPerUnit: { type: Number, required: true, min: 1 },

    // minimum order quantity in THIS unit (e.g. minQty 1 dozen)
    minQty: { type: Number, default: 1 },

    // step increments in THIS unit (1 = increments of 1 dozen)
    qtyStep: { type: Number, default: 1 },

    // max order quantity in this unit (0 = unlimited)
    maxQty: { type: Number, default: 0 },

    // price for this packaging (optional — admin can set per-pack price)
    buyingPrice: {
      type: Number,
      default: 0,
    },

    sellingPrice: {
      type: Number,
      default: 0,
    },
    price: {
      type: Number,
      default: 0,
    },
    // mark a packaging as default for sales (e.g. "Pkt" default)
    defaultForSale: { type: Boolean, default: false },

    // whether this packaging is available for purchase (sellable)
    sellable: { type: Boolean, default: true },

    // optional custom label
    customName: { type: String, default: '' },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    category: { type: String, required: true },
    description: { type: String, default: '' },

    stock: { type: Number, default: 0 },

    image: { type: String, default: null },

    packagingOptions: { type: [packagingSchema], default: [] },

    baseUnitName: { type: String, default: 'piece' },

    defaultSaleUnit: { type: String, default: null },

    // Website price (keep existing field)
    price: { type: Number, default: 0 },

    /* ===============================
       RETAIL FIELDS
    =============================== */

    buyingPrice: {
      type: Number,
      default: 0,
    },

    minimumSellingPrice: {
      type: Number,
      default: 5,
    },

    retailPrice: {
      type: Number,
      default: 0,
    },

    barcode: {
      type: String,
      sparse: true,
      unique: true,
      trim: true,
    },

    sku: {
      type: String,
      default: '',
    },

    brand: {
      type: String,
      default: '',
    },

    trackInventory: {
      type: Boolean,
      default: true,
    },

    taxable: {
      type: Boolean,
      default: true,
    },

    retailVisible: {
      type: Boolean,
      default: true,
    },

    websiteVisible: {
      type: Boolean,
      default: true,
    },

    sameAsRetailPrice: {
      type: Boolean,
      default: true,
    },

    active: {
      type: Boolean,
      default: true,
    },

    createdFromWebsite: {
      type: Boolean,
      default: false,
    },

    retailSetupComplete: {
      type: Boolean,
      default: false,
    },

    reorderLevel: {
      type: Number,
      default: 5,
    },

    status: {
      type: String,
      enum: ['ACTIVE', 'AWAITING_RETAIL_SETUP', 'DRAFT', 'DISCONTINUED'],
      default: 'AWAITING_RETAIL_SETUP',
    },

    migrationComplete: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);
/* 🚀 ADD THIS */
productSchema.index({ createdAt: -1 });
/**
 * Convert `units` expressed in packaging option `unitName` into base pieces.
 * - If packaging option not found, fallback: treat as pieces (1:1)
 * - Returns integer number of pieces
 */
productSchema.methods.unitsToPieces = function (unitName, units) {
  if (!units || units <= 0) return 0;
  const pkg = (this.packagingOptions || []).find(p => p.name === unitName);
  if (!pkg) {
    return Math.round(units); // assume pieces
  }
  return Math.round(units * pkg.piecesPerUnit);
};

/**
 * Convert pieces -> how many units are available in the packaging `unitName`
 * e.g. stock = 240 pieces, unit = 'carton' with piecesPerUnit=24 => 10 cartons available
 */
productSchema.methods.availableInUnit = function (unitName) {
  const pkg = (this.packagingOptions || []).find(p => p.name === unitName);
  if (!pkg) return Math.floor(this.stock); // pieces available
  return Math.floor(this.stock / pkg.piecesPerUnit);
};

/**
 * Find packaging option by name and return it or null.
 */
productSchema.methods.getPackaging = function (unitName) {
  return (this.packagingOptions || []).find(p => p.name === unitName) || null;
};
/* =====================================
   AUTO CALCULATE MINIMUM SELLING PRICE
===================================== */

/* =====================================
   KEEP BASE UOM PRICES SYNCHRONIZED
===================================== */

productSchema.pre('save', function (next) {
  /*
    The Product stores the base buying/selling prices
    at the top level, while the same base UOM may also
    exist inside packagingOptions.

    These values must remain synchronized so:
      Product page
      Purchase Receiving
      Product Reports
      Price History
    all use the same price.
  */

  const baseUnit = String(this.baseUnitName || '')
    .trim()
    .toLowerCase();

  if (baseUnit && Array.isArray(this.packagingOptions)) {
    const basePackaging = this.packagingOptions.find(
      pkg =>
        String(pkg.name || '')
          .trim()
          .toLowerCase() === baseUnit
    );

    if (basePackaging) {
      basePackaging.buyingPrice = Number(this.buyingPrice || 0);

      basePackaging.sellingPrice = Number(this.retailPrice || 0);

      basePackaging.price = Number(this.retailPrice || 0);

      this.markModified('packagingOptions');
    }
  }

  this.minimumSellingPrice = Number(this.buyingPrice || 0) + 5;

  next();
});
const Product = mongoose.models.Product || mongoose.model('Product', productSchema);
export default Product;
