import mongoose from 'mongoose';

import Purchase from '../models/Purchase.js';
import InventoryCostLayer from '../models/InventoryCostLayer.js';
import Product from '../models/Product.js';
import Supplier from '../models/Supplier.js';
import PaymentMethod from '../models/PaymentMethod.js';
import SupplierPaymentAllocation from '../models/SupplierPaymentAllocation.js';

import { recalculateSupplierBalance } from '../utils/supplierBalance.js';

import {
  recalculatePurchasePayments,
  resetLaterSupplierPaymentsForPurchase,
} from '../utils/purchasePayments.js';

import { recordPriceChange } from './productPriceHistoryController.js';

/* =====================================
   GENERATE PURCHASE NUMBER
===================================== */

async function generatePurchaseNumber() {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');

  const prefix = `PUR-${year}${month}${day}-`;

  const lastPurchase = await Purchase.findOne({
    purchaseNumber: {
      $regex: `^${prefix}`,
    },
  }).sort({
    purchaseNumber: -1,
  });

  let nextNumber = 1;

  if (lastPurchase?.purchaseNumber) {
    const lastNumber = Number(lastPurchase.purchaseNumber.replace(prefix, ''));

    if (Number.isFinite(lastNumber)) {
      nextNumber = lastNumber + 1;
    }
  }

  return `${prefix}` + String(nextNumber).padStart(4, '0');
}

/* =====================================
   VALIDATE PURCHASE PAYMENTS
===================================== */

async function validatePurchasePayments(payments, amountPaid, session) {
  const normalizedPayments = Array.isArray(payments)
    ? payments
        .map(payment => ({
          paymentMethodId: String(payment?.paymentMethodId || '').trim(),

          amount: Number(payment?.amount || 0),

          reference: String(payment?.reference || '').trim(),
        }))
        .filter(payment => payment.amount > 0)
    : [];

  const paidAmount = Number(amountPaid || 0);

  if (!Number.isFinite(paidAmount) || paidAmount < 0) {
    throw new Error('Amount paid cannot be negative.');
  }

  if (normalizedPayments.length === 0) {
    if (paidAmount !== 0) {
      throw new Error('Payments are required when an amount is paid.');
    }

    return [];
  }

  let totalPayments = 0;

  const validatedPayments = [];

  for (const payment of normalizedPayments) {
    if (
      !payment.paymentMethodId ||
      !mongoose.Types.ObjectId.isValid(payment.paymentMethodId)
    ) {
      throw new Error('Every payment must have a valid payment method.');
    }

    if (!Number.isFinite(payment.amount) || payment.amount <= 0) {
      throw new Error('Every payment must have an amount greater than zero.');
    }

    const paymentMethod = await PaymentMethod.findById(payment.paymentMethodId).session(
      session
    );

    if (!paymentMethod) {
      throw new Error(`Payment method not found: ${payment.paymentMethodId}`);
    }

    if (!paymentMethod.active) {
      throw new Error(`The payment method "${paymentMethod.name}" is inactive.`);
    }

    totalPayments += payment.amount;

    validatedPayments.push({
      paymentMethodId: paymentMethod._id,

      paymentMethodName: paymentMethod.name,

      paymentMethodType: paymentMethod.type,

      amount: payment.amount,

      reference: payment.reference,
    });
  }

  if (Math.abs(totalPayments - paidAmount) > 0.000001) {
    throw new Error(
      `Payment total (${totalPayments.toFixed(
        2
      )}) must equal amount paid (${paidAmount.toFixed(2)}).`
    );
  }

  return validatedPayments;
}

/* =====================================
   GET PURCHASES
===================================== */

export const getPurchases = async (req, res) => {
  try {
    const page = Math.max(Number(req.query.page || 1), 1);

    const limit = Math.min(Math.max(Number(req.query.limit || 10), 1), 100);

    const search = String(req.query.search || '').trim();

    const query = {};

    /* ===============================
         DATE FILTER
      =============================== */

    if (req.query.date) {
      const dateString = String(req.query.date);

      const [year, month, day] = dateString.split('-').map(Number);

      if (Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day)) {
        const startOfDay = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));

        const startOfNextDay = new Date(Date.UTC(year, month - 1, day + 1, 0, 0, 0, 0));

        query.purchaseDate = {
          $gte: startOfDay,
          $lt: startOfNextDay,
        };
      }
    }

    /* ===============================
         SEARCH
      =============================== */

    if (search) {
      query.$or = [
        {
          purchaseNumber: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          supplierInvoiceNumber: {
            $regex: search,
            $options: 'i',
          },
        },
      ];
    }

    /* ===============================
         QUERY
      =============================== */

    const skip = (page - 1) * limit;

    const [purchases, totalPurchases] = await Promise.all([
      Purchase.find(query)
        .populate('supplier', 'supplierCode name phone email')
        .populate('createdBy', 'name username email')
        .populate('editedBy', 'name username email')
        .populate('payments.paymentMethodId', 'name type')
        .populate('items.product', 'name sku barcode baseUnitName')
        .sort({
          purchaseDate: -1,
          createdAt: -1,
        })
        .skip(skip)
        .limit(limit),

      Purchase.countDocuments(query),
    ]);

    res.json({
      purchases,
      page,

      totalPages: totalPurchases === 0 ? 0 : Math.ceil(totalPurchases / limit),

      totalPurchases,
    });
  } catch (err) {
    console.error('Get purchases error:', err);

    res.status(500).json({
      message: 'Failed to fetch purchases.',
    });
  }
};

/* =====================================
   GET SINGLE PURCHASE
===================================== */

export const getPurchase = async (req, res) => {
  try {
    const purchase = await Purchase.findById(req.params.id)
      .populate('supplier', 'supplierCode name phone email address')
      .populate('createdBy', 'name username email')
      .populate('editedBy', 'name username email')
      .populate('payments.paymentMethodId', 'name type')
      .populate(
        'items.product',
        'name sku barcode baseUnitName buyingPrice packagingOptions'
      );

    if (!purchase) {
      return res.status(404).json({
        message: 'Purchase not found.',
      });
    }

    const allocations = await SupplierPaymentAllocation.find({
      purchase: purchase._id,
    })
      .populate({
        path: 'supplierPayment',
        select:
          'paymentNumber paymentDate amount paymentMethodId paymentMethodName paymentMethodType reference notes status receivedBy',
        populate: [
          {
            path: 'paymentMethodId',
            select: 'name type',
          },
          {
            path: 'receivedBy',
            select: 'name username email',
          },
        ],
      })
      .sort({
        createdAt: 1,
      });

    const supplierPayments = allocations
      .filter(allocation => allocation.supplierPayment)
      .map(allocation => {
        const payment = allocation.supplierPayment;

        return {
          _id: payment._id,

          paymentNumber: payment.paymentNumber,

          paymentDate: payment.paymentDate,

          paymentAmount: Number(payment.amount || 0),

          paymentMethodId: payment.paymentMethodId || null,

          paymentMethodName:
            payment.paymentMethodName || payment.paymentMethodId?.name || '',

          paymentMethodType:
            payment.paymentMethodType || payment.paymentMethodId?.type || '',

          reference: payment.reference || '',

          notes: payment.notes || '',

          status: payment.status || 'POSTED',

          receivedBy: payment.receivedBy || null,

          allocatedAmount: Number(allocation.amount || 0),
        };
      });

    const receivingPaymentTotal = (purchase.payments || []).reduce(
      (sum, payment) => sum + Number(payment.amount || 0),
      0
    );

    const laterSupplierPaymentTotal = supplierPayments.reduce(
      (sum, payment) => sum + Number(payment.allocatedAmount || 0),
      0
    );

    const purchaseData = purchase.toObject();

    res.json({
      ...purchaseData,

      supplierPayments,

      receivingPaymentTotal,

      laterSupplierPaymentTotal,
    });
  } catch (err) {
    console.error('Get single purchase error:', err);

    res.status(500).json({
      message: 'Failed to fetch purchase.',
    });
  }
};

/* =====================================
   CREATE / RECEIVE PURCHASE
===================================== */

export const createPurchase = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const {
      supplierId,
      supplierInvoiceNumber,
      purchaseDate,
      items,
      amountPaid,
      payments,
      notes,
    } = req.body;

    /* ===============================
         BASIC VALIDATION
      =============================== */

    if (!supplierId) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Supplier is required.',
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'At least one purchase item is required.',
      });
    }

    /* ===============================
         SUPPLIER
      =============================== */

    const supplier = await Supplier.findById(supplierId).session(session);

    if (!supplier) {
      await session.abortTransaction();

      return res.status(404).json({
        message: 'Supplier not found.',
      });
    }

    /* ===============================
         PAYMENT
      =============================== */

    const paidAmount = Number(amountPaid || 0);

    let validatedPayments = [];

    try {
      validatedPayments = await validatePurchasePayments(payments, paidAmount, session);
    } catch (paymentError) {
      await session.abortTransaction();

      return res.status(400).json({
        message: paymentError.message,
      });
    }

    /* ===============================
         PURCHASE NUMBER
      =============================== */

    const purchaseNumber = await generatePurchaseNumber();

    /* ===============================
         PROCESS ITEMS
      =============================== */

    const purchaseItems = [];

    const priceAuditChanges = [];

    let subtotal = 0;

    for (const item of items) {
      const {
        productId,
        unit,
        quantity,
        purchasePrice,
        priceType,
        permanentPriceUpdates,
      } = item;

      if (!productId) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Every purchase item must have a product.',
        });
      }

      if (!unit?.trim()) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Every purchase item must have a unit.',
        });
      }

      const receivedQuantity = Number(quantity);

      const receivedPrice = Number(purchasePrice);

      if (!Number.isFinite(receivedQuantity) || receivedQuantity <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Purchase quantity must be greater than zero.',
        });
      }

      if (!Number.isFinite(receivedPrice) || receivedPrice < 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Purchase price cannot be negative.',
        });
      }

      /* ===============================
           PRODUCT
        =============================== */

      const product = await Product.findById(productId).session(session);

      if (!product) {
        await session.abortTransaction();

        return res.status(404).json({
          message: `Product not found: ${productId}`,
        });
      }

      /* ===============================
           PACKAGING / UOM
        =============================== */

      const packaging = product.getPackaging(unit.trim());

      let piecesPerUnit = 1;

      if (packaging) {
        piecesPerUnit = Number(packaging.piecesPerUnit || 1);
      } else if (
        unit.trim().toLowerCase() !==
        String(product.baseUnitName || 'piece').toLowerCase()
      ) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `${product.name} does not have the receiving unit "${unit}".`,
        });
      }

      /* ===============================
           BASE UNITS
        =============================== */

      const quantityInBaseUnits = Math.round(receivedQuantity * piecesPerUnit);

      if (quantityInBaseUnits <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Invalid quantity for ${product.name}.`,
        });
      }

      /* ===============================
           COST
        =============================== */

      const purchasePricePerBaseUnit = receivedPrice / piecesPerUnit;

      const lineTotal = receivedQuantity * receivedPrice;

      subtotal += lineTotal;

      /* ===============================
           PERMANENT PRICE
           PREPARATION
        =============================== */

      const normalizedPriceType = ['NORMAL', 'TEMPORARY', 'PERMANENT'].includes(priceType)
        ? priceType
        : 'NORMAL';

      const permanentPriceChanges = [];

      if (normalizedPriceType === 'PERMANENT' && Array.isArray(permanentPriceUpdates)) {
        for (const priceUpdate of permanentPriceUpdates) {
          const updateUnit = String(priceUpdate.unit || '').trim();

          const newBuyingPrice = Number(priceUpdate.buyingPrice);

          if (!updateUnit) {
            continue;
          }

          if (!Number.isFinite(newBuyingPrice) || newBuyingPrice < 0) {
            await session.abortTransaction();

            return res.status(400).json({
              message: `Invalid permanent buying price for ${product.name} (${updateUnit}).`,
            });
          }

          const isBaseUnit =
            updateUnit.toLowerCase() ===
            String(product.baseUnitName || 'piece').toLowerCase();

          /* ===============================
               BASE UOM
            =============================== */

          if (isBaseUnit) {
            const oldBuyingPrice = Number(product.buyingPrice || 0);

            permanentPriceChanges.push({
              unit: product.baseUnitName || 'piece',

              oldBuyingPrice,

              newBuyingPrice,
            });

            if (oldBuyingPrice !== newBuyingPrice) {
              priceAuditChanges.push({
                productId: product._id,
                productName: product.name,
                sku: product.sku || '',
                uom: product.baseUnitName || 'piece',
                oldValue: oldBuyingPrice,
                newValue: newBuyingPrice,
              });
            }

            product.buyingPrice = newBuyingPrice;

            continue;
          }

          /* ===============================
               PACKAGING UOM
            =============================== */

          const packagingToUpdate = product.packagingOptions.find(
            pkg => String(pkg.name).trim().toLowerCase() === updateUnit.toLowerCase()
          );

          if (!packagingToUpdate) {
            await session.abortTransaction();

            return res.status(400).json({
              message: `${product.name} does not have the UOM "${updateUnit}".`,
            });
          }

          const oldBuyingPrice = Number(packagingToUpdate.buyingPrice || 0);

          permanentPriceChanges.push({
            unit: packagingToUpdate.name,

            oldBuyingPrice,

            newBuyingPrice,
          });

          if (oldBuyingPrice !== newBuyingPrice) {
            priceAuditChanges.push({
              productId: product._id,
              productName: product.name,
              sku: product.sku || '',
              uom: packagingToUpdate.name,
              oldValue: oldBuyingPrice,
              newValue: newBuyingPrice,
            });
          }

          packagingToUpdate.buyingPrice = newBuyingPrice;
        }

        product.markModified('packagingOptions');
      }

      /* ===============================
           PURCHASE ITEM
        =============================== */

      purchaseItems.push({
        product: product._id,

        unit: unit.trim(),

        piecesPerUnit,

        quantity: receivedQuantity,

        quantityInBaseUnits,

        purchasePrice: receivedPrice,

        purchasePricePerBaseUnit,

        lineTotal,

        priceType: normalizedPriceType,

        permanentPriceChanges,
      });

      /* ===============================
           INCREASE PRODUCT STOCK
        =============================== */

      const previousStock = Number(product.stock || 0);

      product.stock = previousStock + quantityInBaseUnits;

      await product.save({
        session,
      });
    }

    /* ===============================
         TOTAL
      =============================== */

    const totalAmount = subtotal;

    if (paidAmount > totalAmount) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Amount paid cannot exceed the purchase total.',
      });
    }

    const balance = totalAmount - paidAmount;

    /* ===============================
         CREATE PURCHASE
      =============================== */

    const [purchase] = await Purchase.create(
      [
        {
          purchaseNumber,

          supplier: supplier._id,

          supplierInvoiceNumber: supplierInvoiceNumber?.trim() || '',

          purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),

          items: purchaseItems,

          subtotal,

          totalAmount,

          amountPaid: paidAmount,

          payments: validatedPayments,

          balance,

          notes: notes || '',

          createdBy: req.user._id,
        },
      ],
      {
        session,
      }
    );

    /* ===============================
         PRICE AUDIT
      =============================== */

    for (const change of priceAuditChanges) {
      await recordPriceChange({
        ...change,

        fieldChanged: 'buyingPrice',

        source: 'PURCHASE_RECEIVING',

        referenceId: purchaseNumber,

        reason: 'Permanent buying price updated during purchase receiving.',

        changedBy: req.user._id,

        session,
      });
    }

    /* ===============================
         CREATE COST LAYERS
      =============================== */

    for (const item of purchaseItems) {
      await InventoryCostLayer.create(
        [
          {
            product: item.product,

            purchase: purchase._id,

            purchaseItemId: item._id,

            unit: item.unit,

            piecesPerUnit: item.piecesPerUnit,

            quantityReceived: item.quantity,

            quantityInBaseUnits: item.quantityInBaseUnits,

            quantityRemaining: item.quantityInBaseUnits,

            purchasePricePerUnit: item.purchasePrice,

            costPerBaseUnit: item.purchasePricePerBaseUnit,

            totalCost: item.lineTotal,

            priceType: item.priceType,

            status: 'OPEN',

            createdBy: req.user._id,
          },
        ],
        {
          session,
        }
      );
    }

    /* ===============================
         COMPLETE TRANSACTION
      =============================== */

    await recalculateSupplierBalance(supplier._id, session);

    await session.commitTransaction();

    const populatedPurchase = await Purchase.findById(purchase._id)
      .populate('supplier', 'supplierCode name phone email address')
      .populate('createdBy', 'name username email')
      .populate('editedBy', 'name username email')
      .populate('payments.paymentMethodId', 'name type')
      .populate(
        'items.product',
        'name sku barcode baseUnitName buyingPrice packagingOptions'
      );

    res.status(201).json(populatedPurchase);
  } catch (err) {
    await session.abortTransaction();

    console.error('Create purchase error:', err);

    res.status(500).json({
      message: 'Failed to receive purchase.',
    });
  } finally {
    session.endSession();
  }
};

/* =====================================
   UPDATE / EDIT PURCHASE
===================================== */

export const updatePurchase = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const purchase = await Purchase.findById(req.params.id).session(session);

    const oldSupplierId = purchase?.supplier?.toString();

    if (!purchase) {
      await session.abortTransaction();

      return res.status(404).json({
        message: 'Purchase not found.',
      });
    }

    /* ===============================
         PREVIOUS-DAY PURCHASES LOCKED
      =============================== */

    const existingPurchaseDate = new Date(purchase.purchaseDate);

    const today = new Date();

    const sameDay =
      existingPurchaseDate.getFullYear() === today.getFullYear() &&
      existingPurchaseDate.getMonth() === today.getMonth() &&
      existingPurchaseDate.getDate() === today.getDate();

    if (!sameDay) {
      await session.abortTransaction();

      return res.status(403).json({
        message: 'Previous-day purchases are read-only and cannot be edited.',
      });
    }

    const {
      supplierId,
      supplierInvoiceNumber,
      purchaseDate,
      items,
      amountPaid,
      payments,
      notes,
    } = req.body;

    /* ===============================
         CAPTURE CURRENT PRICES
         BEFORE EDIT RECONCILIATION
      =============================== */

    const priceStateBeforeEdit = new Map();

    const oldProductIds = purchase.items.map(item => String(item.product));

    const uniqueOldProductIds = [...new Set(oldProductIds)];

    for (const productId of uniqueOldProductIds) {
      const product = await Product.findById(productId).session(session);

      if (!product) {
        continue;
      }

      priceStateBeforeEdit.set(productId, {
        name: product.name,

        sku: product.sku || '',

        buyingPrice: Number(product.buyingPrice || 0),

        baseUnitName: product.baseUnitName || 'piece',

        packagingOptions: Array.isArray(product.packagingOptions)
          ? product.packagingOptions.map(pkg => ({
              name: pkg.name || '',

              buyingPrice: Number(pkg.buyingPrice || 0),
            }))
          : [],
      });
    }

    /* ===============================
         RESET LATER SUPPLIER PAYMENTS
      =============================== */

    try {
      await resetLaterSupplierPaymentsForPurchase(purchase._id, session);
    } catch (paymentResetError) {
      await session.abortTransaction();

      return res.status(400).json({
        message: paymentResetError.message,
      });
    }

    if (!supplierId) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Supplier is required.',
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'At least one purchase item is required.',
      });
    }

    const supplier = await Supplier.findById(supplierId).session(session);

    if (!supplier) {
      await session.abortTransaction();

      return res.status(404).json({
        message: 'Supplier not found.',
      });
    }

    const paidAmount = Number(amountPaid || 0);

    let validatedPayments = [];

    try {
      validatedPayments = await validatePurchasePayments(payments, paidAmount, session);
    } catch (paymentError) {
      await session.abortTransaction();

      return res.status(400).json({
        message: paymentError.message,
      });
    }

    /* =====================================
         REBUILD NEW PURCHASE ITEMS
      ===================================== */

    const newPurchaseItems = [];

    let newSubtotal = 0;

    for (const item of items) {
      const {
        productId,
        unit,
        quantity,
        purchasePrice,
        priceType,
        permanentPriceUpdates,
      } = item;

      if (!productId) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Every purchase item must have a product.',
        });
      }

      const receivedQuantity = Number(quantity);

      const receivedPrice = Number(purchasePrice);

      if (!Number.isFinite(receivedQuantity) || receivedQuantity <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Purchase quantity must be greater than zero.',
        });
      }

      if (!Number.isFinite(receivedPrice) || receivedPrice < 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Purchase price cannot be negative.',
        });
      }

      const product = await Product.findById(productId).session(session);

      if (!product) {
        await session.abortTransaction();

        return res.status(404).json({
          message: `Product not found: ${productId}`,
        });
      }

      const cleanUnit = String(unit || '').trim();

      if (!cleanUnit) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Every purchase item must have a unit.',
        });
      }

      const packaging = product.getPackaging(cleanUnit);

      let piecesPerUnit = 1;

      if (packaging) {
        piecesPerUnit = Number(packaging.piecesPerUnit || 1);
      } else if (
        cleanUnit.toLowerCase() !== String(product.baseUnitName || 'piece').toLowerCase()
      ) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `${product.name} does not have the receiving unit "${cleanUnit}".`,
        });
      }

      const quantityInBaseUnits = Math.round(receivedQuantity * piecesPerUnit);

      if (quantityInBaseUnits <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Invalid quantity for ${product.name}.`,
        });
      }

      const purchasePricePerBaseUnit = receivedPrice / piecesPerUnit;

      const lineTotal = receivedQuantity * receivedPrice;

      newSubtotal += lineTotal;

      /* ===============================
           PERMANENT PRICE CHANGES
        =============================== */

      const normalizedPriceType = ['NORMAL', 'TEMPORARY', 'PERMANENT'].includes(priceType)
        ? priceType
        : 'NORMAL';

      const permanentPriceChanges = [];

      if (normalizedPriceType === 'PERMANENT' && Array.isArray(permanentPriceUpdates)) {
        for (const priceUpdate of permanentPriceUpdates) {
          const updateUnit = String(priceUpdate.unit || '').trim();

          const newBuyingPrice = Number(priceUpdate.buyingPrice);

          if (!updateUnit) {
            continue;
          }

          if (!Number.isFinite(newBuyingPrice) || newBuyingPrice < 0) {
            await session.abortTransaction();

            return res.status(400).json({
              message: `Invalid permanent buying price for ${product.name} (${updateUnit}).`,
            });
          }

          const isBaseUnit =
            updateUnit.toLowerCase() ===
            String(product.baseUnitName || 'piece').toLowerCase();

          /* ===============================
               BASE UOM
            =============================== */

          if (isBaseUnit) {
            permanentPriceChanges.push({
              unit: product.baseUnitName || 'piece',

              oldBuyingPrice: Number(product.buyingPrice || 0),

              newBuyingPrice,
            });

            continue;
          }

          const packagingToUpdate = product.packagingOptions.find(
            pkg => String(pkg.name).trim().toLowerCase() === updateUnit.toLowerCase()
          );

          if (!packagingToUpdate) {
            await session.abortTransaction();

            return res.status(400).json({
              message: `${product.name} does not have the UOM "${updateUnit}".`,
            });
          }

          permanentPriceChanges.push({
            unit: packagingToUpdate.name,

            oldBuyingPrice: Number(packagingToUpdate.buyingPrice || 0),

            newBuyingPrice,
          });
        }
      }

      newPurchaseItems.push({
        product: product._id,

        unit: cleanUnit,

        piecesPerUnit,

        quantity: receivedQuantity,

        quantityInBaseUnits,

        purchasePrice: receivedPrice,

        purchasePricePerBaseUnit,

        lineTotal,

        priceType: normalizedPriceType,

        permanentPriceChanges,
      });
    }

    const newTotalAmount = newSubtotal;

    if (paidAmount > newTotalAmount) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Amount paid cannot exceed the purchase total.',
      });
    }

    /* =====================================
         INVENTORY VALIDATION
      ===================================== */

    const existingLayers = await InventoryCostLayer.find({
      purchase: purchase._id,
    }).session(session);

    const oldRemainingByProduct = {};

    for (const layer of existingLayers) {
      const key = String(layer.product);

      oldRemainingByProduct[key] =
        (oldRemainingByProduct[key] || 0) + Number(layer.quantityRemaining || 0);
    }

    const oldReceivedByProduct = {};

    for (const item of purchase.items) {
      const key = String(item.product);

      oldReceivedByProduct[key] =
        (oldReceivedByProduct[key] || 0) + Number(item.quantityInBaseUnits || 0);
    }

    /* =====================================
         APPLY STOCK DIFFERENCES
      ===================================== */

    const affectedProductIds = new Set([
      ...purchase.items.map(item => String(item.product)),

      ...newPurchaseItems.map(item => String(item.product)),
    ]);

    for (const productId of affectedProductIds) {
      const product = await Product.findById(productId).session(session);

      if (!product) {
        await session.abortTransaction();

        return res.status(404).json({
          message: `Product not found: ${productId}`,
        });
      }

      const oldQuantity = oldReceivedByProduct[productId] || 0;

      const newQuantity = newPurchaseItems
        .filter(item => String(item.product) === productId)
        .reduce((sum, item) => sum + Number(item.quantityInBaseUnits || 0), 0);

      const difference = newQuantity - oldQuantity;

      if (difference < 0) {
        const availableToRemove = oldRemainingByProduct[productId] || 0;

        const requiredRemoval = Math.abs(difference);

        if (requiredRemoval > availableToRemove) {
          await session.abortTransaction();

          return res.status(400).json({
            message: `${product.name} cannot be reduced by ${requiredRemoval} base units because ${availableToRemove} base units from this purchase remain available. Some of this purchase has already been consumed by sales.`,
          });
        }
      }

      const currentStock = Number(product.stock || 0);

      const newStock = currentStock + difference;

      if (newStock < 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Cannot edit purchase because ${product.name} would result in negative stock.`,
        });
      }

      product.stock = newStock;

      await product.save({
        session,
      });
    }

    /* =====================================
         REMOVE OLD COST LAYERS
      ===================================== */

    await InventoryCostLayer.deleteMany(
      {
        purchase: purchase._id,
      },
      {
        session,
      }
    );

    /* =====================================
         RESTORE OLD PERMANENT PRICES
      ===================================== */

    for (const oldItem of purchase.items) {
      if (
        !Array.isArray(oldItem.permanentPriceChanges) ||
        oldItem.permanentPriceChanges.length === 0
      ) {
        continue;
      }

      const product = await Product.findById(oldItem.product).session(session);

      if (!product) {
        continue;
      }

      for (const change of oldItem.permanentPriceChanges) {
        const unit = String(change.unit).toLowerCase();

        const newPrice = Number(change.newBuyingPrice);

        const oldPrice = Number(change.oldBuyingPrice);

        if (unit === String(product.baseUnitName || 'piece').toLowerCase()) {
          /*
              This restoration is an internal
              edit reconciliation, NOT a new
              user price-change event.
            */

          if (Number(product.buyingPrice || 0) === newPrice) {
            product.buyingPrice = oldPrice;
          }

          continue;
        }

        const packaging = product.packagingOptions.find(
          pkg => String(pkg.name).toLowerCase() === unit
        );

        if (packaging && Number(packaging.buyingPrice || 0) === newPrice) {
          packaging.buyingPrice = oldPrice;
        }
      }

      await product.save({
        session,
      });
    }

    /* =====================================
         APPLY NEW PERMANENT PRICES
      ===================================== */

    for (const item of newPurchaseItems) {
      if (
        !Array.isArray(item.permanentPriceChanges) ||
        item.permanentPriceChanges.length === 0
      ) {
        continue;
      }

      const product = await Product.findById(item.product).session(session);

      if (!product) {
        continue;
      }

      for (const change of item.permanentPriceChanges) {
        const unit = String(change.unit).toLowerCase();

        if (unit === String(product.baseUnitName || 'piece').toLowerCase()) {
          product.buyingPrice = Number(change.newBuyingPrice);

          continue;
        }

        const packaging = product.packagingOptions.find(
          pkg => String(pkg.name).toLowerCase() === unit
        );

        if (packaging) {
          packaging.buyingPrice = Number(change.newBuyingPrice);
        }
      }

      await product.save({
        session,
      });
    }

    /* =====================================
         CAPTURE FINAL PRICE CHANGES
      ===================================== */

    /*
        Compare the final state against the
        state that existed BEFORE this edit.

        This means the audit trail records only
        the real business change, not the internal
        restore/re-apply process.
      */

    const priceAuditChanges = [];

    const finalProductIds = [
      ...new Set(newPurchaseItems.map(item => String(item.product))),
    ];

    for (const productId of finalProductIds) {
      const before = priceStateBeforeEdit.get(productId);

      const product = await Product.findById(productId).session(session);

      if (!product) {
        continue;
      }

      /*
          If this product was not part of the
          old purchase, there is no prior
          purchase-reconciliation price state.
          Its permanent price changes were still
          applied by the edit, so compare against
          the pre-edit database state captured
          from the product itself if available.
        */

      if (!before) {
        continue;
      }

      const oldBaseBuying = Number(before.buyingPrice || 0);

      const finalBaseBuying = Number(product.buyingPrice || 0);

      if (oldBaseBuying !== finalBaseBuying) {
        priceAuditChanges.push({
          productId: product._id,

          productName: product.name,

          sku: product.sku || '',

          uom: before.baseUnitName || product.baseUnitName || 'piece',

          oldValue: oldBaseBuying,

          newValue: finalBaseBuying,

          fieldChanged: 'buyingPrice',
        });
      }

      const beforePackaging = new Map();

      for (const pkg of before.packagingOptions) {
        beforePackaging.set(String(pkg.name).trim().toLowerCase(), pkg);
      }

      for (const pkg of product.packagingOptions || []) {
        const key = String(pkg.name || '')
          .trim()
          .toLowerCase();

        if (!key) {
          continue;
        }

        const previous = beforePackaging.get(key);

        if (!previous) {
          continue;
        }

        const oldPrice = Number(previous.buyingPrice || 0);

        const newPrice = Number(pkg.buyingPrice || 0);

        if (oldPrice !== newPrice) {
          priceAuditChanges.push({
            productId: product._id,

            productName: product.name,

            sku: product.sku || '',

            uom: pkg.name,

            oldValue: oldPrice,

            newValue: newPrice,

            fieldChanged: 'buyingPrice',
          });
        }
      }
    }

    /* =====================================
         UPDATE PURCHASE
      ===================================== */

    purchase.supplier = supplier._id;

    purchase.supplierInvoiceNumber = supplierInvoiceNumber?.trim() || '';

    purchase.purchaseDate = purchaseDate ? new Date(purchaseDate) : purchase.purchaseDate;

    purchase.items = newPurchaseItems;

    purchase.subtotal = newSubtotal;

    purchase.totalAmount = newTotalAmount;

    purchase.amountPaid = paidAmount;

    purchase.payments = validatedPayments;

    purchase.balance = newTotalAmount - paidAmount;

    purchase.notes = notes || '';

    purchase.editedBy = req.user._id;

    purchase.editedAt = new Date();

    purchase.status = 'EDITED';

    await purchase.save({
      session,
    });

    await recalculatePurchasePayments(purchase._id, session);

    /* =====================================
         RECORD PRICE AUDIT
      ===================================== */

    for (const change of priceAuditChanges) {
      await recordPriceChange({
        ...change,

        source: 'PURCHASE_RECEIVING',

        referenceId: purchase.purchaseNumber,

        reason: 'Permanent buying price updated while editing a purchase.',

        changedBy: req.user._id,

        session,
      });
    }

    /* =====================================
         CREATE NEW COST LAYERS
      ===================================== */

    for (const item of purchase.items) {
      await InventoryCostLayer.create(
        [
          {
            product: item.product,

            purchase: purchase._id,

            purchaseItemId: item._id,

            unit: item.unit,

            piecesPerUnit: item.piecesPerUnit,

            quantityReceived: item.quantity,

            quantityInBaseUnits: item.quantityInBaseUnits,

            quantityRemaining: item.quantityInBaseUnits,

            purchasePricePerUnit: item.purchasePrice,

            costPerBaseUnit: item.purchasePricePerBaseUnit,

            totalCost: item.lineTotal,

            priceType: item.priceType,

            status: 'OPEN',

            createdBy: purchase.createdBy,
          },
        ],
        {
          session,
        }
      );
    }

    /* =====================================
         RECALCULATE SUPPLIER BALANCES
      ===================================== */

    await recalculateSupplierBalance(oldSupplierId, session);

    if (String(supplier._id) !== String(oldSupplierId)) {
      await recalculateSupplierBalance(supplier._id, session);
    }

    /* =====================================
         COMMIT TRANSACTION
      ===================================== */

    await session.commitTransaction();

    const populatedPurchase = await Purchase.findById(purchase._id)
      .populate('supplier', 'supplierCode name phone email address')
      .populate('createdBy', 'name username email')
      .populate('editedBy', 'name username email')
      .populate('payments.paymentMethodId', 'name type')
      .populate(
        'items.product',
        'name sku barcode baseUnitName buyingPrice packagingOptions'
      );

    res.json(populatedPurchase);
  } catch (err) {
    await session.abortTransaction();

    console.error('Update purchase error:', err);

    res.status(500).json({
      message: 'Failed to update purchase.',
    });
  } finally {
    session.endSession();
  }
};
