import Product from '../models/Product.js';
import StockAdjustment from '../models/StockAdjustment.js';

/* =====================================
   GET STOCK ADJUSTMENTS
===================================== */

export const getStockAdjustments = async (req, res) => {
  try {
    const adjustments = await StockAdjustment.find()
      .populate('product', 'name sku barcode stock baseUnitName')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });

    res.json(adjustments);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch stock adjustments.',
    });
  }
};

/* =====================================
   CREATE STOCK ADJUSTMENT
===================================== */

export const createStockAdjustment = async (req, res) => {
  try {
    const { productId, type, quantity, unit, reason, notes } = req.body;

    /* ===============================
       VALIDATION
    =============================== */

    if (!productId) {
      return res.status(400).json({
        message: 'Product is required.',
      });
    }

    if (!type || !['INCREASE', 'DECREASE'].includes(type)) {
      return res.status(400).json({
        message: 'Adjustment type must be INCREASE or DECREASE.',
      });
    }

    const adjustmentQuantity = Number(quantity);

    if (!Number.isFinite(adjustmentQuantity) || adjustmentQuantity <= 0) {
      return res.status(400).json({
        message: 'Adjustment quantity must be greater than zero.',
      });
    }

    if (!unit?.trim()) {
      return res.status(400).json({
        message: 'Unit is required.',
      });
    }

    if (!reason) {
      return res.status(400).json({
        message: 'Adjustment reason is required.',
      });
    }

    /* ===============================
       FIND PRODUCT
    =============================== */

    const product = await Product.findById(productId);

    if (!product) {
      return res.status(404).json({
        message: 'Product not found.',
      });
    }

    /* ===============================
       CONVERT TO BASE UNITS
    =============================== */

    const quantityInBaseUnits = product.unitsToPieces(unit.trim(), adjustmentQuantity);

    if (!quantityInBaseUnits || quantityInBaseUnits <= 0) {
      return res.status(400).json({
        message: 'Invalid adjustment quantity.',
      });
    }

    /* ===============================
       CURRENT STOCK
    =============================== */

    const previousStock = Number(product.stock || 0);

    /* ===============================
       CALCULATE NEW STOCK
    =============================== */

    let newStock;

    if (type === 'INCREASE') {
      newStock = previousStock + quantityInBaseUnits;
    } else {
      newStock = previousStock - quantityInBaseUnits;
    }

    /* ===============================
       PREVENT NEGATIVE STOCK
    =============================== */

    if (newStock < 0) {
      return res.status(400).json({
        message: `Insufficient stock. Current stock is ${previousStock} ${product.baseUnitName}.`,
      });
    }

    /* ===============================
       UPDATE PRODUCT STOCK
    =============================== */

    product.stock = newStock;

    await product.save();

    /* ===============================
       CREATE ADJUSTMENT RECORD
    =============================== */

    const adjustment = await StockAdjustment.create({
      product: product._id,
      type,
      quantity: adjustmentQuantity,
      unit: unit.trim(),
      quantityInBaseUnits,
      previousStock,
      newStock,
      reason,
      notes: notes || '',
      createdBy: req.user._id,
    });

    /* ===============================
       RETURN RESULT
    =============================== */

    const populatedAdjustment = await StockAdjustment.findById(adjustment._id)
      .populate('product', 'name sku barcode stock baseUnitName')
      .populate('createdBy', 'name email');

    res.status(201).json(populatedAdjustment);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to create stock adjustment.',
    });
  }
};
