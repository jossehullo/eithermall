import mongoose from 'mongoose';

import Purchase from '../models/Purchase.js';
import PurchaseAdjustment from '../models/PurchaseAdjustment.js';
import InventoryCostLayer from '../models/InventoryCostLayer.js';
import Product from '../models/Product.js';
import Supplier from '../models/Supplier.js';
import { recalculateSupplierBalance } from '../utils/supplierBalance.js';

/* =====================================
   GENERATE ADJUSTMENT NUMBER
===================================== */

async function generateAdjustmentNumber(type) {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');

  const prefix = `${type === 'RETURN' ? 'PRT' : 'PEX'}-${year}${month}${day}-`;

  const lastAdjustment = await PurchaseAdjustment.findOne({
    adjustmentNumber: {
      $regex: `^${prefix}`,
    },
  }).sort({
    adjustmentNumber: -1,
  });

  let nextNumber = 1;

  if (lastAdjustment?.adjustmentNumber) {
    const lastNumber = Number(lastAdjustment.adjustmentNumber.replace(prefix, ''));

    if (Number.isFinite(lastNumber)) {
      nextNumber = lastNumber + 1;
    }
  }

  return `${prefix}${String(nextNumber).padStart(4, '0')}`;
}

/* =====================================
   CREATE RETURN / EXCHANGE
===================================== */

export const createPurchaseAdjustment = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const { purchaseId, type, items, returnAmount, replacementAmount, reason, notes } =
      req.body;

    /* =====================================
       BASIC VALIDATION
    ===================================== */

    if (!purchaseId || !mongoose.Types.ObjectId.isValid(purchaseId)) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'A valid purchase is required.',
      });
    }

    if (!['RETURN', 'EXCHANGE'].includes(type)) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Adjustment type must be RETURN or EXCHANGE.',
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'At least one purchase item is required.',
      });
    }

    /* =====================================
       PURCHASE
    ===================================== */

    const purchase = await Purchase.findById(purchaseId).session(session);

    if (!purchase) {
      await session.abortTransaction();

      return res.status(404).json({
        message: 'Purchase not found.',
      });
    }

    if (purchase.status === 'CANCELLED') {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Cancelled purchases cannot be returned or exchanged.',
      });
    }

    /* =====================================
       PAYMENT RULE
    ===================================== */

    const purchaseBalance = Number(purchase.balance || 0);
    const amountPaid = Number(purchase.amountPaid || 0);

    /*
     * RETURN:
     * Only allowed for unpaid / partially paid
     * purchases.
     */
    if (type === 'RETURN' && purchaseBalance <= 0.01) {
      await session.abortTransaction();

      return res.status(400).json({
        message:
          'This purchase is fully paid. A return is not allowed. Use Exchange instead.',
      });
    }

    /*
     * EXCHANGE:
     * Only allowed for fully paid purchases.
     */
    if (type === 'EXCHANGE' && purchaseBalance > 0.01) {
      await session.abortTransaction();

      return res.status(400).json({
        message:
          'This purchase still has an outstanding balance. Use Return instead. Exchange is only available for fully paid purchases.',
      });
    }

    /* =====================================
       EXISTING ADJUSTMENTS
    ===================================== */

    const previousAdjustments = await PurchaseAdjustment.find({
      purchase: purchase._id,
      status: 'POSTED',
    }).session(session);

    const alreadyAdjustedByPurchaseItem = {};

    for (const adjustment of previousAdjustments) {
      for (const item of adjustment.items) {
        const key = String(item.purchaseItemId);

        alreadyAdjustedByPurchaseItem[key] =
          (alreadyAdjustedByPurchaseItem[key] || 0) +
          Number(item.quantityInBaseUnits || 0);
      }
    }

    /* =====================================
       PROCESS ITEMS
    ===================================== */

    const adjustmentItems = [];

    let calculatedReturnAmount = 0;
    let calculatedReplacementAmount = 0;

    for (const requestedItem of items) {
      const {
        purchaseItemId,
        replacementProductId,
        replacementUnit,
        replacementQuantity,
        replacementPrice,
      } = requestedItem;

      /* =====================================
         PURCHASE ITEM
      ===================================== */

      if (!purchaseItemId || !mongoose.Types.ObjectId.isValid(purchaseItemId)) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Every adjustment item must reference a valid purchase item.',
        });
      }

      const purchaseItem = purchase.items.id(purchaseItemId);

      if (!purchaseItem) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'One of the selected purchase items was not found.',
        });
      }

      /* =====================================
         RETURN QUANTITY
      ===================================== */

      const returnQuantity = Number(
        requestedItem.quantity || requestedItem.returnQuantity || 0
      );

      if (!Number.isFinite(returnQuantity) || returnQuantity <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Return quantity must be greater than zero.',
        });
      }

      const piecesPerUnit = Number(purchaseItem.piecesPerUnit || 1);

      const originalQuantityInBaseUnits = Number(purchaseItem.quantityInBaseUnits || 0);

      const previousAdjusted = alreadyAdjustedByPurchaseItem[purchaseItemId] || 0;

      const requestedBaseQuantity = Math.round(returnQuantity * piecesPerUnit);

      const availableToAdjust = originalQuantityInBaseUnits - previousAdjusted;

      if (requestedBaseQuantity > availableToAdjust) {
        await session.abortTransaction();

        return res.status(400).json({
          message:
            `Cannot process ${returnQuantity} ${purchaseItem.unit} ` +
            `because only ${availableToAdjust} base units remain available ` +
            `from this purchase.`,
        });
      }

      if (requestedBaseQuantity <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Invalid return quantity.',
        });
      }

      /* =====================================
         ORIGINAL PURCHASE VALUE
      ===================================== */

      const returnLineAmount = returnQuantity * Number(purchaseItem.purchasePrice || 0);

      calculatedReturnAmount += returnLineAmount;

      /* =====================================
         EXCHANGE REPLACEMENT
      ===================================== */

      let replacementProduct = null;

      let replacementPiecesPerUnit = 1;

      let replacementBaseQuantity = 0;

      let replacementLineAmount = 0;

      if (type === 'EXCHANGE') {
        if (
          !replacementProductId ||
          !mongoose.Types.ObjectId.isValid(replacementProductId)
        ) {
          await session.abortTransaction();

          return res.status(400).json({
            message: 'A replacement product is required for every exchange item.',
          });
        }

        const cleanReplacementUnit = String(replacementUnit || '').trim();

        if (!cleanReplacementUnit) {
          await session.abortTransaction();

          return res.status(400).json({
            message: 'A replacement UOM is required for every exchange item.',
          });
        }

        const replacementQty = Number(replacementQuantity);

        const replacementPriceValue = Number(replacementPrice);

        if (!Number.isFinite(replacementQty) || replacementQty <= 0) {
          await session.abortTransaction();

          return res.status(400).json({
            message: 'Replacement quantity must be greater than zero.',
          });
        }

        if (!Number.isFinite(replacementPriceValue) || replacementPriceValue < 0) {
          await session.abortTransaction();

          return res.status(400).json({
            message: 'Replacement price cannot be negative.',
          });
        }

        replacementProduct =
          await Product.findById(replacementProductId).session(session);

        if (!replacementProduct) {
          await session.abortTransaction();

          return res.status(404).json({
            message: 'Replacement product not found.',
          });
        }

        const replacementPackaging =
          replacementProduct.getPackaging(cleanReplacementUnit);

        if (replacementPackaging) {
          replacementPiecesPerUnit = Number(replacementPackaging.piecesPerUnit || 1);
        } else if (
          cleanReplacementUnit.toLowerCase() !==
          String(replacementProduct.baseUnitName || 'piece').toLowerCase()
        ) {
          await session.abortTransaction();

          return res.status(400).json({
            message:
              `${replacementProduct.name} does not have the replacement ` +
              `UOM "${cleanReplacementUnit}".`,
          });
        }

        replacementBaseQuantity = Math.round(replacementQty * replacementPiecesPerUnit);

        if (replacementBaseQuantity <= 0) {
          await session.abortTransaction();

          return res.status(400).json({
            message: 'Invalid replacement quantity.',
          });
        }

        replacementLineAmount = replacementQty * replacementPriceValue;

        calculatedReplacementAmount += replacementLineAmount;

        /*
         * Exchange must be equal value at item level.
         */
        if (Math.abs(replacementLineAmount - returnLineAmount) > 0.01) {
          await session.abortTransaction();

          return res.status(400).json({
            message:
              `Exchange value for ${purchaseItem.unit} ` +
              `must equal the returned item value. ` +
              `Returned: KSh ${returnLineAmount.toFixed(2)}, ` +
              `replacement: KSh ${replacementLineAmount.toFixed(2)}.`,
          });
        }
      }

      /* =====================================
         REMOVE ORIGINAL STOCK
      ===================================== */

      const originalProduct = await Product.findById(purchaseItem.product).session(
        session
      );

      if (!originalProduct) {
        await session.abortTransaction();

        return res.status(404).json({
          message: 'The original purchase product could not be found.',
        });
      }

      const currentStock = Number(originalProduct.stock || 0);

      if (currentStock < requestedBaseQuantity) {
        await session.abortTransaction();

        return res.status(400).json({
          message:
            `${originalProduct.name} cannot be processed because ` +
            `current stock is only ${currentStock} base units.`,
        });
      }

      originalProduct.stock = currentStock - requestedBaseQuantity;

      await originalProduct.save({
        session,
      });

      /* =====================================
         ADD REPLACEMENT STOCK
      ===================================== */

      if (type === 'EXCHANGE' && replacementProduct) {
        replacementProduct.stock =
          Number(replacementProduct.stock || 0) + replacementBaseQuantity;

        await replacementProduct.save({
          session,
        });
      }

      /* =====================================
         STORE ADJUSTMENT ITEM
      ===================================== */

      adjustmentItems.push({
        product: purchaseItem.product,
        purchaseItemId: purchaseItem._id,

        unit: purchaseItem.unit,
        piecesPerUnit,

        quantity: returnQuantity,
        quantityInBaseUnits: requestedBaseQuantity,

        amount: returnLineAmount,

        replacementProductId:
          type === 'EXCHANGE' ? replacementProduct?._id || null : null,

        replacementUnit: type === 'EXCHANGE' ? String(replacementUnit || '').trim() : '',

        replacementPiecesPerUnit: type === 'EXCHANGE' ? replacementPiecesPerUnit : 1,

        replacementQuantity: type === 'EXCHANGE' ? Number(replacementQuantity) : 0,

        replacementQuantityInBaseUnits: type === 'EXCHANGE' ? replacementBaseQuantity : 0,

        replacementPrice: type === 'EXCHANGE' ? Number(replacementPrice) : 0,

        replacementAmount: type === 'EXCHANGE' ? replacementLineAmount : 0,
      });
    }

    /* =====================================
       AMOUNT VALIDATION
    ===================================== */

    const suppliedReturnAmount =
      returnAmount === undefined ? calculatedReturnAmount : Number(returnAmount);

    const suppliedReplacementAmount =
      replacementAmount === undefined
        ? calculatedReplacementAmount
        : Number(replacementAmount);

    if (!Number.isFinite(suppliedReturnAmount) || suppliedReturnAmount < 0) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Invalid return amount.',
      });
    }

    if (!Number.isFinite(suppliedReplacementAmount) || suppliedReplacementAmount < 0) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Invalid replacement amount.',
      });
    }

    /*
     * Never trust the client total.
     */

    if (Math.abs(suppliedReturnAmount - calculatedReturnAmount) > 0.01) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Return amount does not match the selected purchase items.',
      });
    }

    /* =====================================
       RETURN RULE
    ===================================== */

    if (type === 'RETURN') {
      if (suppliedReturnAmount > purchaseBalance + 0.01) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Return amount cannot exceed the outstanding purchase balance.',
        });
      }
    }

    /* =====================================
       EXCHANGE RULE
    ===================================== */

    if (type === 'EXCHANGE') {
      /*
       * Exchange must be fully paid.
       */
      if (purchaseBalance > 0.01) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Only fully paid purchases can be exchanged.',
        });
      }

      /*
       * Exchange total must equal returned total.
       */
      if (Math.abs(suppliedReplacementAmount - suppliedReturnAmount) > 0.01) {
        await session.abortTransaction();

        return res.status(400).json({
          message:
            'Exchange value must remain exactly the same. ' +
            `Returned value: KSh ${suppliedReturnAmount.toFixed(2)}, ` +
            `replacement value: KSh ${suppliedReplacementAmount.toFixed(2)}.`,
        });
      }
    }

    /* =====================================
       CREATE ADJUSTMENT
    ===================================== */

    const adjustmentNumber = await generateAdjustmentNumber(type);

    const [adjustment] = await PurchaseAdjustment.create(
      [
        {
          adjustmentNumber,
          purchase: purchase._id,
          supplier: purchase.supplier,

          type,
          adjustmentDate: new Date(),

          items: adjustmentItems,

          returnAmount: suppliedReturnAmount,
          replacementAmount: suppliedReplacementAmount,

          reason: reason?.trim() || '',
          notes: notes?.trim() || '',

          processedBy: req.user._id,

          status: 'POSTED',
        },
      ],
      { session }
    );

    /* =====================================
       UPDATE PURCHASE
    ===================================== */

    if (type === 'RETURN') {
      /*
       * Return reduces the supplier debt.
       *
       * Example:
       *
       * Purchase = 1,000
       * Paid = 400
       * Balance = 600
       *
       * Return = 200
       *
       * New total = 800
       * Paid remains = 400
       * New balance = 400
       */

      purchase.totalAmount = Math.max(
        Number(purchase.totalAmount || 0) - suppliedReturnAmount,
        0
      );

      purchase.subtotal = purchase.totalAmount;

      purchase.amountPaid = Math.min(amountPaid, purchase.totalAmount);

      purchase.balance = Math.max(purchase.totalAmount - purchase.amountPaid, 0);

      await purchase.save({
        session,
      });
    }

    /*
     * Exchange does NOT change:
     *
     * totalAmount
     * amountPaid
     * balance
     *
     * because the replacement is equal value.
     */

    /* =====================================
       SUPPLIER BALANCE
    ===================================== */

    await recalculateSupplierBalance(purchase.supplier, session);

    /* =====================================
       COMMIT
    ===================================== */

    await session.commitTransaction();

    const populatedAdjustment = await PurchaseAdjustment.findById(adjustment._id)
      .populate('purchase', 'purchaseNumber purchaseDate totalAmount amountPaid balance')
      .populate('supplier', 'supplierCode name phone email')
      .populate('processedBy', 'name username email')
      .populate('items.product', 'name sku barcode baseUnitName packagingOptions')
      .populate(
        'items.replacementProductId',
        'name sku barcode baseUnitName packagingOptions'
      );
    return res.status(201).json(populatedAdjustment);
  } catch (err) {
    await session.abortTransaction();

    console.error('Create purchase adjustment error:', err);

    return res.status(500).json({
      message: 'Failed to process purchase adjustment.',
    });
  } finally {
    session.endSession();
  }
};
