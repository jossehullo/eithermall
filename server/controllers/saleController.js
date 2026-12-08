import mongoose from 'mongoose';

import Sale from '../models/Sale.js';
import Product from '../models/Product.js';
import Customer from '../models/Customer.js';
import PaymentMethod from '../models/PaymentMethod.js';
import InventoryCostLayer from '../models/InventoryCostLayer.js';
import User from '../models/User.js';

/* =====================================
   CUSTOMER BALANCE
===================================== */

const recalculateCustomerBalance = async customerId => {
  if (!customerId) return;

  const customer = await Customer.findById(customerId);

  if (!customer) return;

  const sales = await Sale.find({
    customer: customerId,
    status: 'COMPLETED',
  });

  const outstandingBalance = sales.reduce(
    (sum, sale) => sum + Number(sale.balance || 0),
    0
  );

  customer.currentBalance = Number(customer.openingBalance || 0) + outstandingBalance;

  await customer.save();
};

/* =====================================
   VALIDATE PAYMENTS
===================================== */

const validatePayments = async (payments, session) => {
  const normalized = Array.isArray(payments)
    ? payments
        .map(payment => ({
          methodId: String(payment?.methodId || '').trim(),
          methodName: String(payment?.methodName || '').trim(),
          methodType: String(payment?.methodType || '').trim(),
          amount: Number(payment?.amount || 0),
          reference: String(payment?.reference || '').trim(),
        }))
        .filter(payment => payment.amount > 0)
    : [];

  const result = [];

  for (const payment of normalized) {
    if (!payment.methodId || !mongoose.Types.ObjectId.isValid(payment.methodId)) {
      throw new Error('Every payment must have a valid payment method.');
    }

    if (!Number.isFinite(payment.amount) || payment.amount <= 0) {
      throw new Error('Every payment must have an amount greater than zero.');
    }

    const paymentMethod = await PaymentMethod.findById(payment.methodId).session(session);

    if (!paymentMethod) {
      throw new Error('Payment method not found.');
    }

    if (!paymentMethod.active) {
      throw new Error(`The payment method "${paymentMethod.name}" is inactive.`);
    }

    result.push({
      methodId: paymentMethod._id,
      methodName: paymentMethod.name,
      methodType: paymentMethod.type,
      amount: payment.amount,
      reference: payment.reference,
    });
  }

  return result;
};

/* =====================================
   CALCULATE CASH CHANGE / CASH BACK
===================================== */

const calculateCashSettlement = (payments, totalAmount) => {
  const paymentList = Array.isArray(payments) ? payments : [];

  const cashPaid = paymentList
    .filter(payment => {
      const methodName = String(payment.methodName || '')
        .trim()
        .toLowerCase();
      const methodType = String(payment.methodType || '')
        .trim()
        .toLowerCase();

      return methodName === 'cash' || methodType === 'cash';
    })
    .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

  const totalPaid = paymentList.reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0
  );

  const overPayment = Math.max(totalPaid - Number(totalAmount || 0), 0);

  /*
    If any cash was actually received, excess payment
    is normal CHANGE from the cashbox.

    If no cash was received and the customer overpaid
    using bank/mobile/etc., the excess is CASH BACK
    supplied by the cashbox.
  */

  const cashChange = cashPaid > 0 ? overPayment : 0;

  const cashBack = cashPaid === 0 && overPayment > 0 ? overPayment : 0;

  return {
    cashChange,
    cashBack,
  };
};

/* =====================================
   CONSUME INVENTORY COST LAYERS
   FIFO
===================================== */

const consumeInventoryCostLayers = async (productId, quantityBaseUnits, session) => {
  let remaining = Number(quantityBaseUnits || 0);

  const allocations = [];
  let totalCost = 0;

  if (remaining <= 0) {
    return {
      allocations,
      totalCost,
      costPerBaseUnit: 0,
    };
  }

  const layers = await InventoryCostLayer.find({
    product: productId,
    status: 'OPEN',
    quantityRemaining: {
      $gt: 0,
    },
  })
    .sort({
      createdAt: 1,
      _id: 1,
    })
    .session(session);

  /*
   * COSTING PRIORITY
   *
   * 1. TEMPORARY batches first.
   *    This ensures temporary purchase prices
   *    are exhausted before normal stock.
   *
   * 2. NORMAL / PERMANENT batches next.
   *    These use FIFO.
   */

  layers.sort((a, b) => {
    const aPriority = a.priceType === 'TEMPORARY' ? 0 : 1;

    const bPriority = b.priceType === 'TEMPORARY' ? 0 : 1;

    if (aPriority !== bPriority) {
      return aPriority - bPriority;
    }

    const aDate = new Date(a.createdAt).getTime();

    const bDate = new Date(b.createdAt).getTime();

    if (aDate !== bDate) {
      return aDate - bDate;
    }

    return String(a._id).localeCompare(String(b._id));
  });

  for (const layer of layers) {
    if (remaining <= 0) break;

    const available = Number(layer.quantityRemaining || 0);

    if (available <= 0) continue;

    const used = Math.min(remaining, available);

    const cost = used * Number(layer.costPerBaseUnit || 0);

    layer.quantityRemaining = Number(layer.quantityRemaining || 0) - used;

    if (layer.quantityRemaining <= 0.000001) {
      layer.quantityRemaining = 0;
      layer.status = 'DEPLETED';
    } else {
      layer.status = 'OPEN';
    }

    await layer.save({
      session,
    });

    allocations.push({
      layerId: layer._id,
      quantityBaseUnits: used,
      costPerBaseUnit: Number(layer.costPerBaseUnit || 0),
      priceType: layer.priceType || 'NORMAL',
    });

    totalCost += cost;
    remaining -= used;
  }

  /*
   * Legacy stock fallback.
   *
   * Some stock may have existed before
   * InventoryCostLayer was introduced.
   * Rather than blocking a sale, value
   * that unlayered quantity using the
   * product's current buying price.
   */

  if (remaining > 0) {
    const product = await Product.findById(productId).session(session);

    if (!product) {
      throw new Error('Product not found while calculating inventory cost.');
    }

    const legacyCost = Number(product.buyingPrice || 0);

    const legacyAmount = remaining * legacyCost;

    allocations.push({
      layerId: null,
      quantityBaseUnits: remaining,
      costPerBaseUnit: legacyCost,
      priceType: 'LEGACY',
    });

    totalCost += legacyAmount;
    remaining = 0;
  }

  const totalQuantity = allocations.reduce(
    (sum, allocation) => sum + Number(allocation.quantityBaseUnits || 0),
    0
  );

  const weightedCost = totalQuantity > 0 ? totalCost / totalQuantity : 0;

  return {
    allocations,
    totalCost,
    costPerBaseUnit: weightedCost,
  };
};

/* =====================================
   RESTORE COST ALLOCATIONS
===================================== */

const restoreCostAllocations = async (costAllocations, quantityToRestore, session) => {
  let remaining = Number(quantityToRestore || 0);

  let restoredCost = 0;

  const updatedAllocations = Array.isArray(costAllocations)
    ? costAllocations.map(allocation => ({
        layerId: allocation.layerId || null,
        quantityBaseUnits: Number(allocation.quantityBaseUnits || 0),
        costPerBaseUnit: Number(allocation.costPerBaseUnit || 0),
        priceType: allocation.priceType || 'NORMAL',
      }))
    : [];

  /*
   * Reverse the allocations being restored.
   *
   * This reverses the most recent portion
   * of the sale first.
   */

  for (let i = updatedAllocations.length - 1; i >= 0 && remaining > 0; i--) {
    const allocation = updatedAllocations[i];

    if (allocation.quantityBaseUnits <= 0) {
      continue;
    }

    const restoreAmount = Math.min(remaining, allocation.quantityBaseUnits);

    if (allocation.layerId) {
      const layer = await InventoryCostLayer.findById(allocation.layerId).session(
        session
      );

      if (layer) {
        layer.quantityRemaining = Number(layer.quantityRemaining || 0) + restoreAmount;

        layer.status = 'OPEN';

        await layer.save({
          session,
        });
      }
    }

    restoredCost += restoreAmount * Number(allocation.costPerBaseUnit || 0);

    allocation.quantityBaseUnits -= restoreAmount;

    remaining -= restoreAmount;
  }

  const filteredAllocations = updatedAllocations.filter(
    allocation => allocation.quantityBaseUnits > 0.000001
  );

  return {
    allocations: filteredAllocations,
    restoredCost,
  };
};

/* =====================================
   GET SALES
===================================== */

export const getSales = async (req, res) => {
  try {
    const sales = await Sale.find()
      .sort({
        createdAt: -1,
      })
      .populate('customer', 'name')
      .populate('cashier', 'username email');

    res.json(sales);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: 'Failed to fetch sales',
    });
  }
};

/* =====================================
   GET NEXT INVOICE NUMBER
===================================== */

export const getNextInvoiceNumber = async (req, res) => {
  try {
    const today = new Date();

    const y = today.getFullYear();

    const m = String(today.getMonth() + 1).padStart(2, '0');

    const d = String(today.getDate()).padStart(2, '0');

    const prefix = `SALE-${y}${m}${d}-`;

    const lastSale = await Sale.findOne({
      invoiceNumber: new RegExp(`^${prefix}`),
    }).sort({
      invoiceNumber: -1,
    });

    let nextNumber = 1;

    if (lastSale) {
      const parts = lastSale.invoiceNumber.split('-');

      nextNumber = Number(parts[2]) + 1;
    }

    const invoiceNumber = prefix + String(nextNumber).padStart(4, '0');

    res.json({
      invoiceNumber,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: 'Failed to generate invoice number',
    });
  }
};

/* =====================================
   CREATE SALE
===================================== */

export const createSale = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    /* ===============================
       INVOICE NUMBER
    =============================== */

    const today = new Date();

    const y = today.getFullYear();

    const m = String(today.getMonth() + 1).padStart(2, '0');

    const d = String(today.getDate()).padStart(2, '0');

    const prefix = `SALE-${y}${m}${d}-`;

    const lastSale = await Sale.findOne({
      invoiceNumber: new RegExp(`^${prefix}`),
    })
      .sort({
        invoiceNumber: -1,
      })
      .session(session);

    let nextNumber = 1;

    if (lastSale) {
      const parts = lastSale.invoiceNumber.split('-');

      nextNumber = Number(parts[2]) + 1;
    }

    const invoiceNumber = prefix + String(nextNumber).padStart(4, '0');

    /* ===============================
       TOTALS
    =============================== */

    const totalAmount = Number(req.body.totalAmount ?? req.body.total ?? 0);

    const amountPaid = Number(req.body.amountPaid ?? 0);

    const balance = Math.max(totalAmount - amountPaid, 0);

    /* ===============================
       CREDIT SALE
    =============================== */

    if (balance > 0) {
      if (!req.body.customer) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'A customer must be selected for credit sales.',
        });
      }

      const customer = await Customer.findById(req.body.customer).session(session);

      if (!customer) {
        await session.abortTransaction();

        return res.status(404).json({
          message: 'Customer not found.',
        });
      }

      if (!customer.creditAllowed) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'This customer is not allowed to buy on credit.',
        });
      }

      if (
        customer.creditLimit > 0 &&
        customer.currentBalance + balance > customer.creditLimit
      ) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Credit limit exceeded. Available credit: KSh ${(
            customer.creditLimit - customer.currentBalance
          ).toLocaleString()}`,
        });
      }
    }

    /* ===============================
       PAYMENTS
    =============================== */

    const validatedPayments = await validatePayments(req.body.payments, session);

    const paymentTotal = validatedPayments.reduce(
      (sum, payment) => sum + Number(payment.amount || 0),
      0
    );

    if (Math.abs(paymentTotal - amountPaid) > 0.000001) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Payment total must equal amount paid.',
      });
    }
    const { cashChange, cashBack } = calculateCashSettlement(
      validatedPayments,
      totalAmount
    );
    /* ===============================
       SALE ITEMS + COSTING
    =============================== */

    const sourceItems = Array.isArray(req.body.items) ? req.body.items : [];

    const saleItems = [];

    const canOverridePrice =
      req.user?.role === 'admin' ||
      req.user?.isAdmin === true ||
      req.user?.permissions?.includes('pos.priceOverride') === true;

    for (const rawItem of sourceItems) {
      const productId = String(rawItem.product?._id || rawItem.product || '').trim();

      if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Invalid product ID for sale item. Received: ${productId || '(missing)'}. Please select a valid product.`,
        });
      }

      const product = await Product.findById(productId).session(session);

      if (!product) {
        await session.abortTransaction();

        return res.status(404).json({
          message: 'Product not found.',
        });
      }

      // =====================================
      // PRICE OVERRIDE PERMISSION VALIDATION
      // =====================================

      const selectedUOM = String(rawItem.unit || '')
        .trim()
        .toLowerCase();

      const packagingOption = product.packagingOptions?.find(
        pkg =>
          String(pkg.name || '')
            .trim()
            .toLowerCase() === selectedUOM
      );

      if (!packagingOption) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Selling price configuration not found for ${product.name} (${rawItem.unit}).`,
        });
      }

      const configuredSellingPrice = Number(
        packagingOption.price ?? packagingOption.sellingPrice
      );

      const enteredSellingPrice = Number(rawItem.sellingPrice);

      if (!Number.isFinite(enteredSellingPrice) || enteredSellingPrice < 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Invalid selling price for ${product.name}.`,
        });
      }

      if (
        !canOverridePrice &&
        Math.abs(enteredSellingPrice - configuredSellingPrice) > 0.000001
      ) {
        await session.abortTransaction();

        return res.status(403).json({
          message: `You do not have permission to override the selling price of ${product.name}.`,
        });
      }
      const quantity = Number(rawItem.quantity || 0);

      const quantityInBaseUnits = Number(rawItem.quantityInBaseUnits || 0);

      if (quantity <= 0 || quantityInBaseUnits <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Invalid quantity for ${product.name}.`,
        });
      }

      /* ===============================
         STOCK CHECK
      =============================== */

      if (product.trackInventory && Number(product.stock || 0) < quantityInBaseUnits) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `${product.name} has only ${product.stock} in stock.`,
        });
      }

      /* ===============================
         COST
      =============================== */

      const costResult = await consumeInventoryCostLayers(
        product._id,
        quantityInBaseUnits,
        session
      );

      const lineCost = Number(costResult.totalCost || 0);

      const costPerBaseUnit = Number(costResult.costPerBaseUnit || 0);

      /* ===============================
         REDUCE STOCK
      =============================== */

      if (product.trackInventory) {
        product.stock = Number(product.stock || 0) - quantityInBaseUnits;

        await product.save({
          session,
        });
      }

      saleItems.push({
        product: product._id,

        unit: rawItem.unit,

        piecesPerUnit: Number(rawItem.piecesPerUnit || 1),

        quantity,

        quantityInBaseUnits,

        sellingPrice: Number(rawItem.sellingPrice || 0),

        costPerBaseUnit,

        lineCost,

        lineTotal: Number(rawItem.lineTotal || 0),

        discount: Number(rawItem.discount || 0),

        returnedQuantity: 0,

        returnedQuantityInBaseUnits: 0,

        costAllocations: costResult.allocations,
      });
    }

    /* ===============================
       OUTSOURCED ITEMS
    =============================== */

    const outsourcedItems = Array.isArray(req.body.outsourcedItems)
      ? req.body.outsourcedItems.map(item => ({
          name: item.name || '',
          unit: String(item.unit || 'Pcs').trim(),
          quantity: Number(item.quantity || 0),
          buyingPrice: Number(item.buyingPrice || 0),
          sellingPrice: Number(item.sellingPrice || 0),
          lineTotal: Number(item.lineTotal || 0),
        }))
      : [];
    /* ===============================
       CREATE SALE
    =============================== */

    const [createdSale] = await Sale.create(
      [
        {
          invoiceNumber,

          ...(req.body.localSaleId
            ? { localSaleId: String(req.body.localSaleId).trim() }
            : {}),
          terminalId: req.body.terminalId || '',
          customer: req.body.customer || null,

          cashier: req.user._id,

          // Only accept cashier history validated by syncOfflineSale.
          cashierHistory: Array.isArray(req.validatedCashierHistory)
            ? req.validatedCashierHistory
            : [],

          items: saleItems,
          outsourcedItems,

          subtotal: Number(req.body.subtotal ?? totalAmount),

          discount: Number(req.body.discount || 0),

          totalAmount,

          amountPaid,

          balance,

          cashChange,

          cashBack,

          payments: validatedPayments,

          notes: req.body.notes || '',

          status: 'COMPLETED',
        },
      ],
      {
        session,
      }
    );

    await session.commitTransaction();

    /* ===============================
       CUSTOMER BALANCE
    =============================== */

    await recalculateCustomerBalance(createdSale.customer);

    /* ===============================
       RECEIPT DATA
    =============================== */

    const populatedSale = await Sale.findById(createdSale._id)
      .populate('customer', 'name')
      .populate('cashier', 'username email')
      .populate('items.product', 'name');

    res.status(201).json({
      success: true,

      message: 'Sale created successfully.',

      data: populatedSale,
    });
  } catch (error) {
    try {
      await session.abortTransaction();
    } catch (abortError) {
      console.error('Create sale transaction abort error:', abortError);
    }

    console.error('Create sale error:', error);

    // Handle a duplicate offline-sale retry safely.
    const isLocalSaleIdDuplicate =
      error?.code === 11000 &&
      (error?.keyPattern?.localSaleId === 1 || error?.keyValue?.localSaleId);

    const localSaleId = req.body?.localSaleId;

    if (isLocalSaleIdDuplicate && localSaleId) {
      try {
        const existingSale = await Sale.findOne({
          localSaleId: String(localSaleId).trim(),
        })
          .populate('customer', 'name')
          .populate('cashier', 'username email')
          .populate('items.product', 'name');

        if (existingSale) {
          return res.status(200).json({
            success: true,
            alreadySynced: true,
            message: 'Offline sale was already synchronized.',
            data: existingSale,
          });
        }
      } catch (lookupError) {
        console.error('Duplicate offline sale lookup error:', lookupError);
      }
    }

    return res.status(500).json({
      message: error.message || 'Failed to save sale',
    });
  } finally {
    session.endSession();
  }
};

/* =====================================
   SYNC OFFLINE SALE
===================================== */

export const syncOfflineSale = async (req, res) => {
  try {
    const {
      localSaleId,
      terminalId,
      items,
      outsourcedItems,
      payments,
      totalAmount,
      amountPaid,
      customer,
      cashierHistory = [],
    } = req.body;

    /* ===============================
       AUTHENTICATED SYNC CASHIER
    =============================== */

    if (!req.user?._id) {
      return res.status(401).json({
        message: 'Authenticated cashier is required for offline sale synchronization.',
      });
    }

    /* ===============================
       VALIDATE CASHIER HANDOVER HISTORY
    =============================== */

    if (!Array.isArray(cashierHistory) || cashierHistory.length > 50) {
      return res.status(400).json({
        message: 'Invalid cashier history supplied for offline sale synchronization.',
      });
    }

    const previousCashierIds = cashierHistory.map(entry =>
      String(entry?.id || '').trim()
    );

    if (previousCashierIds.some(id => !mongoose.Types.ObjectId.isValid(id))) {
      return res.status(400).json({
        message: 'Cashier history contains an invalid cashier ID.',
      });
    }

    const uniqueCashierIds = [...new Set(previousCashierIds)];

    const previousCashiers = uniqueCashierIds.length
      ? await User.find({
          _id: { $in: uniqueCashierIds },
        }).select('_id')
      : [];

    if (previousCashiers.length !== uniqueCashierIds.length) {
      return res.status(400).json({
        message: 'One or more previous cashiers could not be found.',
      });
    }

    const validCashierIds = new Set(previousCashiers.map(user => user._id.toString()));

    req.validatedCashierHistory = cashierHistory
      .map(entry => {
        const cashierId = String(entry.id).trim();
        const changedAt = entry.changedAt ? new Date(entry.changedAt) : new Date();

        return {
          cashier: cashierId,
          changedAt: Number.isNaN(changedAt.getTime()) ? new Date() : changedAt,
          reason: 'SALE_EDIT',
        };
      })
      .filter(entry => validCashierIds.has(entry.cashier));

    /* ===============================
       BASIC IDENTIFIERS
    =============================== */

    if (!localSaleId || !String(localSaleId).trim()) {
      return res.status(400).json({
        message: 'localSaleId is required for offline sale synchronization.',
      });
    }

    if (!terminalId || !String(terminalId).trim()) {
      return res.status(400).json({
        message: 'terminalId is required for offline sale synchronization.',
      });
    }

    /* ===============================
       SALE CONTENT
    =============================== */

    const hasItems = Array.isArray(items) && items.length > 0;

    const hasOutsourcedItems =
      Array.isArray(outsourcedItems) && outsourcedItems.length > 0;

    if (!hasItems && !hasOutsourcedItems) {
      return res.status(400).json({
        message: 'Offline sale must contain at least one product or outsourced item.',
      });
    }

    /* ===============================
       TOTALS
    =============================== */

    const normalizedTotal = Number(totalAmount);
    const normalizedAmountPaid = Number(amountPaid);

    if (!Number.isFinite(normalizedTotal) || normalizedTotal < 0) {
      return res.status(400).json({
        message: 'A valid totalAmount is required for offline sale synchronization.',
      });
    }

    if (!Number.isFinite(normalizedAmountPaid) || normalizedAmountPaid < 0) {
      return res.status(400).json({
        message: 'A valid amountPaid is required for offline sale synchronization.',
      });
    }

    /* ===============================
       PAYMENTS
    =============================== */

    if (!Array.isArray(payments)) {
      return res.status(400).json({
        message: 'Payment information is required for offline sale synchronization.',
      });
    }

    /*
     * A zero-payment sale is allowed only when
     * the sale is genuinely a credit sale.
     *
     * createSale() will perform the final
     * customer-credit validation.
     */
    if (normalizedAmountPaid > 0 && payments.length === 0) {
      return res.status(400).json({
        message: 'Payment details are required when amountPaid is greater than zero.',
      });
    }

    /* ===============================
       DUPLICATE CHECK
    =============================== */

    const existingSale = await Sale.findOne({
      localSaleId: String(localSaleId).trim(),
    })
      .populate('customer', 'name')
      .populate('cashier', 'username email')
      .populate('items.product', 'name');

    if (existingSale) {
      return res.status(200).json({
        success: true,
        alreadySynced: true,
        message: 'Offline sale was already synchronized.',
        data: existingSale,
      });
    }

    /* ===============================
       NORMALIZE TRUSTED SYNC DATA
    =============================== */

    /*
     * The cashier is deliberately taken from
     * req.user, which was established by the
     * authenticated POS sync middleware.
     *
     * We DO NOT accept req.body.cashier.
     *
     * This is what allows Station 5 to act as
     * an Internet gateway for Station 2 while
     * still recording the original cashier.
     */

    req.body.localSaleId = String(localSaleId).trim();
    req.body.terminalId = String(terminalId).trim();
    req.body.cashier = req.user._id;

    req.body.totalAmount = normalizedTotal;
    req.body.amountPaid = normalizedAmountPaid;

    /*
     * Keep the original customer and sale data
     * exactly as supplied by the offline POS.
     *
     * createSale() performs the final validation
     * and inventory/payment/credit processing.
     */

    req.body.customer = customer || null;
    req.body.items = items || [];
    req.body.outsourcedItems = outsourcedItems || [];
    req.body.payments = payments;

    /* ===============================
       CREATE THE REAL SALE
    =============================== */

    return createSale(req, res);
  } catch (error) {
    console.error('Sync offline sale error:', error);

    return res.status(500).json({
      message: error.message || 'Failed to synchronize offline sale.',
    });
  }
}; /* =====================================
   GET DAILY SALES
===================================== */

export const getDailySalesOverview = async (req, res) => {
  try {
    let selectedDate;

    if (req.query.date) {
      const [year, month, day] = req.query.date.split('-').map(Number);

      selectedDate = new Date(year, month - 1, day);
    } else {
      selectedDate = new Date();
    }

    selectedDate.setHours(0, 0, 0, 0);

    const nextDate = new Date(selectedDate);

    nextDate.setDate(nextDate.getDate() + 1);

    const sales = await Sale.find({
      saleDate: {
        $gte: selectedDate,
        $lt: nextDate,
      },

      status: 'COMPLETED',
    })
      .populate('customer', 'name')
      .populate('cashier', 'username')
      .populate('items.product', 'name');

    const totalSales = sales.reduce(
      (sum, sale) => sum + Number(sale.totalAmount || 0),
      0
    );

    const totalReceived = sales.reduce(
      (sum, sale) => sum + Number(sale.amountPaid || 0),
      0
    );

    const totalBalance = sales.reduce((sum, sale) => sum + Number(sale.balance || 0), 0);

    const totalChange = sales.reduce(
      (sum, sale) => sum + Number(sale.cashChange || 0),
      0
    );

    const totalCashBack = sales.reduce(
      (sum, sale) => sum + Number(sale.cashBack || 0),
      0
    );
    const totalNetPayments = totalReceived - totalChange - totalCashBack;

    const payments = [];

    sales.forEach(sale => {
      (sale.payments || []).forEach(payment => {
        payments.push({
          saleId: sale._id,

          invoiceNumber: sale.invoiceNumber,

          saleDate: sale.saleDate,

          customer: sale.customer?.name || 'Walk-in',

          methodName: payment.methodName,

          reference: payment.reference || '',

          amount: payment.amount,
        });
      });
    });

    const outsourcedItems = [];

    sales.forEach(sale => {
      (sale.outsourcedItems || []).forEach(item => {
        outsourcedItems.push({
          saleId: sale._id,

          invoiceNumber: sale.invoiceNumber,

          saleDate: sale.saleDate,

          customer: sale.customer?.name || 'Walk-in',

          name: item.name,
          unit: item.unit || 'Pcs',
          quantity: Number(item.quantity || 0),

          buyingPrice: Number(item.buyingPrice || 0),

          sellingPrice: Number(item.sellingPrice || 0),

          lineTotal: Number(item.lineTotal || 0),
        });
      });
    });

    res.json({
      date: selectedDate,

      totalInvoices: sales.length,

      totalSales,

      totalReceived,

      totalChange,

      totalCashBack,

      totalNetPayments,

      totalBalance,

      sales,

      payments,

      outsourcedItems,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to load daily sales.',
    });
  }
};

/* =====================================
   GET SINGLE SALE
===================================== */

export const getSaleById = async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id)
      .populate('customer', 'name phone')
      .populate('cashier', 'username')
      .populate('editedBy', 'username')
      .populate(
        'items.product',
        'name barcode productCode stock defaultSaleUnit packagingOptions'
      );

    if (!sale) {
      return res.status(404).json({
        message: 'Sale not found.',
      });
    }

    res.json(sale);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch sale.',
    });
  }
};

/* =====================================
   UPDATE SALE
===================================== */

export const updateSale = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const canOverridePrice =
      req.user?.role === 'admin' ||
      req.user?.isAdmin === true ||
      req.user?.permissions?.includes('pos.priceOverride') === true;

    const sale = await Sale.findById(req.params.id).session(session);

    if (!sale) {
      await session.abortTransaction();

      return res.status(404).json({
        message: 'Sale not found.',
      });
    }

    const oldCustomerId = sale.customer?.toString();

    /*
     * Safe restriction:
     *
     * A sale with returned quantities
     * should not be edited because its
     * inventory/cost history has already
     * been partially reversed.
     */

    const hasReturns = sale.items.some(
      item => Number(item.returnedQuantityInBaseUnits || 0) > 0
    );

    if (hasReturns) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Sales with processed returns cannot be edited.',
      });
    }

    /* ===============================
         RESTORE OLD INVENTORY + COST
      =============================== */

    for (const item of sale.items) {
      const quantity = Number(item.quantityInBaseUnits || 0);

      if (quantity > 0) {
        const product = await Product.findById(item.product).session(session);

        if (product && product.trackInventory) {
          product.stock = Number(product.stock || 0) + quantity;

          await product.save({
            session,
          });
        }

        await restoreCostAllocations(item.costAllocations || [], quantity, session);
      }
    }

    /* ===============================
         BASIC FIELDS
      =============================== */

    if (Object.prototype.hasOwnProperty.call(req.body, 'customer')) {
      sale.customer = req.body.customer || null;
    }
    sale.notes = req.body.notes ?? sale.notes;

    sale.status = req.body.status ?? sale.status;

    /* ===============================
         NEW ITEMS
      =============================== */

    if (Array.isArray(req.body.items)) {
      const newItems = [];

      for (const rawItem of req.body.items) {
        const product = await Product.findById(rawItem.product).session(session);

        if (!product) {
          await session.abortTransaction();

          return res.status(404).json({
            message: 'Product not found.',
          });
        }

        // =====================================
        // PRICE OVERRIDE PERMISSION VALIDATION
        // =====================================

        const selectedUOM = String(rawItem.unit || '')
          .trim()
          .toLowerCase();

        const packagingOption = product.packagingOptions?.find(
          pkg =>
            String(pkg.name || '')
              .trim()
              .toLowerCase() === selectedUOM
        );

        if (!packagingOption) {
          await session.abortTransaction();

          return res.status(400).json({
            message: `Selling price configuration not found for ${product.name} (${rawItem.unit}).`,
          });
        }

        const configuredSellingPrice = Number(
          packagingOption.price ?? packagingOption.sellingPrice
        );

        const enteredSellingPrice = Number(rawItem.sellingPrice);

        if (!Number.isFinite(enteredSellingPrice) || enteredSellingPrice < 0) {
          await session.abortTransaction();

          return res.status(400).json({
            message: `Invalid selling price for ${product.name}.`,
          });
        }

        if (
          !canOverridePrice &&
          Math.abs(enteredSellingPrice - configuredSellingPrice) > 0.000001
        ) {
          await session.abortTransaction();

          return res.status(403).json({
            message: `You do not have permission to override the selling price of ${product.name}.`,
          });
        }
        const quantity = Number(rawItem.quantity || 0);

        const quantityInBaseUnits = Number(rawItem.quantityInBaseUnits || 0);

        if (quantity <= 0 || quantityInBaseUnits <= 0) {
          await session.abortTransaction();

          return res.status(400).json({
            message: `Invalid quantity for ${product.name}.`,
          });
        }

        if (product.trackInventory && Number(product.stock || 0) < quantityInBaseUnits) {
          await session.abortTransaction();

          return res.status(400).json({
            message: `${product.name} has only ${product.stock} in stock.`,
          });
        }

        const costResult = await consumeInventoryCostLayers(
          product._id,
          quantityInBaseUnits,
          session
        );

        if (product.trackInventory) {
          product.stock = Number(product.stock || 0) - quantityInBaseUnits;

          await product.save({
            session,
          });
        }

        newItems.push({
          product: product._id,

          unit: rawItem.unit,

          piecesPerUnit: Number(rawItem.piecesPerUnit || 1),

          quantity,

          quantityInBaseUnits,

          sellingPrice: Number(rawItem.sellingPrice || 0),

          costPerBaseUnit: Number(costResult.costPerBaseUnit || 0),

          lineCost: Number(costResult.totalCost || 0),

          lineTotal: Number(rawItem.lineTotal || 0),

          discount: Number(rawItem.discount || 0),

          returnedQuantity: 0,

          returnedQuantityInBaseUnits: 0,

          costAllocations: costResult.allocations,
        });
      }

      sale.items = newItems;
    }

    /* ===============================
         OUTSOURCED
      =============================== */

    if (Array.isArray(req.body.outsourcedItems)) {
      sale.outsourcedItems = req.body.outsourcedItems;
    }

    /* ===============================
         TOTALS
      =============================== */

    const previousBalance = Number(sale.balance || 0);

    sale.totalAmount = Number(req.body.total ?? req.body.totalAmount ?? sale.totalAmount);

    sale.amountPaid = Number(req.body.amountPaid ?? sale.amountPaid);

    sale.balance = Math.max(sale.totalAmount - sale.amountPaid, 0);

    /* ===============================
         CREDIT VALIDATION
      =============================== */

    if (sale.balance > 0) {
      if (!sale.customer) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'A customer must be selected for credit sales.',
        });
      }

      const customer = await Customer.findById(sale.customer).session(session);

      if (!customer) {
        await session.abortTransaction();

        return res.status(404).json({
          message: 'Customer not found.',
        });
      }

      if (!customer.creditAllowed) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'This customer is not allowed to buy on credit.',
        });
      }

      const previousBalanceForCustomer =
        oldCustomerId === sale.customer?.toString() ? previousBalance : 0;

      const newOutstanding =
        Number(customer.currentBalance || 0) - previousBalanceForCustomer + sale.balance;

      if (customer.creditLimit > 0 && newOutstanding > customer.creditLimit) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Credit limit exceeded. Available credit: KSh ${(
            customer.creditLimit -
            (Number(customer.currentBalance || 0) - previousBalance)
          ).toLocaleString()}`,
        });
      }
    }

    /* ===============================
     PAYMENTS
  =============================== */

    if (Array.isArray(req.body.payments)) {
      const validatedPayments = await validatePayments(req.body.payments, session);

      const paymentTotal = validatedPayments.reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      );

      if (Math.abs(paymentTotal - sale.amountPaid) > 0.000001) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Payment total must equal amount paid.',
        });
      }

      sale.payments = validatedPayments;
    }

    /*
     * Recalculate settlement from the payments
     * actually stored on the sale.
     *
     * This also works when the edit request does
     * not replace the payment array.
     */

    const { cashChange, cashBack } = calculateCashSettlement(
      sale.payments || [],
      sale.totalAmount
    );

    sale.cashChange = cashChange;

    sale.cashBack = cashBack;
    // =====================================
    // CASHIER RESPONSIBILITY + EDIT HISTORY
    // =====================================

    const previousCashierId = sale.cashier ? sale.cashier.toString() : null;

    const currentCashierId = req.user?._id ? req.user._id.toString() : null;

    // Record the previous cashier only when responsibility changes.
    if (previousCashierId && currentCashierId && previousCashierId !== currentCashierId) {
      if (!Array.isArray(sale.cashierHistory)) {
        sale.cashierHistory = [];
      }

      sale.cashierHistory.push({
        cashier: sale.cashier,
        changedAt: new Date(),
        reason: 'SALE_EDIT',
      });
    }

    // The cashier who authenticated and saved this edit
    // becomes the current responsible cashier.
    sale.cashier = req.user?._id || sale.cashier;

    sale.editedBy = req.user?._id || null;

    sale.editedAt = new Date();
    await sale.save({
      session,
    });

    await session.commitTransaction();

    /* ===============================
         CUSTOMER BALANCES
      =============================== */

    await recalculateCustomerBalance(oldCustomerId);

    if (sale.customer?.toString() !== oldCustomerId) {
      await recalculateCustomerBalance(sale.customer);
    }

    const updatedSale = await Sale.findById(sale._id)
      .populate('customer', 'name phone')
      .populate('cashier', 'username')
      .populate('editedBy', 'username')
      .populate('items.product', 'name barcode');

    res.json(updatedSale);
  } catch (err) {
    await session.abortTransaction();

    console.error('Update sale error:', err);

    res.status(500).json({
      message: err.message || 'Failed to update sale.',
    });
  } finally {
    session.endSession();
  }
};

/* =====================================
   SEARCH SALES FOR RETURNS
===================================== */

export const searchSalesForReturn = async (req, res) => {
  try {
    const { invoice } = req.query;

    if (!invoice) {
      return res.status(400).json({
        message: 'Invoice number is required.',
      });
    }

    const sale = await Sale.findOne({
      invoiceNumber: invoice,

      status: 'COMPLETED',
    })
      .populate('customer', 'name')
      .populate('cashier', 'username')
      .populate('items.product', 'name barcode');

    if (!sale) {
      return res.status(404).json({
        message: 'Sale not found.',
      });
    }

    res.json(sale);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to search sale.',
    });
  }
};

/* =====================================
   PROCESS SALES RETURN
===================================== */

export const processSalesReturn = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const { saleId, items } = req.body;

    const sale = await Sale.findById(saleId).session(session);

    if (!sale) {
      await session.abortTransaction();

      return res.status(404).json({
        message: 'Sale not found.',
      });
    }

    if (!items || items.length === 0) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'No return items selected.',
      });
    }

    for (const returned of items) {
      const saleItem = sale.items[returned.index];

      if (!saleItem) continue;

      const alreadyReturned = Number(saleItem.returnedQuantity || 0);

      const remainingQty = Number(saleItem.quantity || 0) - alreadyReturned;

      if (remainingQty <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'This item has already been fully returned.',
        });
      }

      const returnedQuantity = Number(returned.quantity || 0);

      if (returnedQuantity <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Return quantity must be greater than zero.',
        });
      }

      if (returnedQuantity > remainingQty) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Only ${remainingQty} item(s) remaining to return.`,
        });
      }

      const returnedBaseUnits = Number(returned.quantityInBaseUnits || 0);

      if (returnedBaseUnits <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Returned base quantity is invalid.',
        });
      }

      /* ===============================
           RESTORE STOCK
        =============================== */

      const product = await Product.findById(saleItem.product).session(session);

      if (product) {
        product.stock = Number(product.stock || 0) + returnedBaseUnits;

        await product.save({
          session,
        });
      }

      /* ===============================
           RESTORE COST LAYERS
        =============================== */

      const restored = await restoreCostAllocations(
        saleItem.costAllocations || [],
        returnedBaseUnits,
        session
      );

      saleItem.costAllocations = restored.allocations;

      saleItem.returnedQuantity = alreadyReturned + returnedQuantity;

      saleItem.returnedQuantityInBaseUnits =
        Number(saleItem.returnedQuantityInBaseUnits || 0) + returnedBaseUnits;

      /*
       * Reduce the cost remaining on the
       * sale item to reflect the actual
       * net quantity still sold.
       */

      saleItem.lineCost = saleItem.costAllocations.reduce(
        (sum, allocation) =>
          sum +
          Number(allocation.quantityBaseUnits || 0) *
            Number(allocation.costPerBaseUnit || 0),
        0
      );

      const netSoldBaseUnits = Math.max(
        Number(saleItem.quantityInBaseUnits || 0) -
          Number(saleItem.returnedQuantityInBaseUnits || 0),
        0
      );

      saleItem.costPerBaseUnit =
        netSoldBaseUnits > 0 ? saleItem.lineCost / netSoldBaseUnits : 0;
    }

    const allReturned = sale.items.every(
      item => Number(item.returnedQuantity || 0) >= Number(item.quantity || 0)
    );

    if (allReturned) {
      sale.status = 'RETURNED';
    }

    await sale.save({
      session,
    });

    await session.commitTransaction();

    await recalculateCustomerBalance(sale.customer);

    res.json({
      success: true,

      message: 'Return processed successfully.',
    });
  } catch (err) {
    await session.abortTransaction();

    console.error('Process sales return error:', err);

    res.status(500).json({
      message: err.message || 'Failed to process sale return.',
    });
  } finally {
    session.endSession();
  }
};
