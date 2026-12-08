import mongoose from 'mongoose';

import Sale from '../models/Sale.js';
import Purchase from '../models/Purchase.js';
import PurchaseAdjustment from '../models/PurchaseAdjustment.js';
import SupplierPayment from '../models/SupplierPayment.js';
import CustomerReceipt from '../models/CustomerReceipt.js';
import Expense from '../models/Expense.js';
import Product from '../models/Product.js';
import InventoryCostLayer from '../models/InventoryCostLayer.js';
import { getPriceHistoryReport } from './productPriceHistoryController.js';

/* =====================================
   COMMON DATE RANGE
===================================== */

function buildDateRange(from, to) {
  const range = {};

  if (from) {
    const [year, month, day] = String(from).split('-').map(Number);

    const fromDate = new Date(year, month - 1, day);
    fromDate.setHours(0, 0, 0, 0);

    range.$gte = fromDate;
  }

  if (to) {
    const [year, month, day] = String(to).split('-').map(Number);

    const toDate = new Date(year, month - 1, day);
    toDate.setHours(0, 0, 0, 0);
    toDate.setDate(toDate.getDate() + 1);

    range.$lt = toDate;
  }

  return range;
}

function normalizeObjectId(value) {
  if (!value) return null;

  return mongoose.Types.ObjectId.isValid(value)
    ? new mongoose.Types.ObjectId(value)
    : null;
}
/**
 * Execute an existing report controller internally.
 *
 * Product Report combines several existing reports into one response,
 * while keeping each report's existing calculation logic.
 */
const executeReportController = async (controller, req) => {
  let statusCode = 200;
  let responseBody;

  const res = {
    status(code) {
      statusCode = code;
      return this;
    },

    json(data) {
      responseBody = data;
      return this;
    },
  };

  await controller(req, res);

  if (statusCode >= 400) {
    throw new Error(responseBody?.message || 'Failed to generate report.');
  }

  return responseBody;
};
/* =====================================
   EXPENDITURE REPORT
===================================== */

export const getExpenseReport = async (req, res) => {
  try {
    const { from, to, paymentMethodId, status } = req.query;

    const query = {};

    const dateRange = buildDateRange(from, to);

    if (Object.keys(dateRange).length > 0) {
      query.expenseDate = dateRange;
    }

    if (paymentMethodId) {
      const methodId = normalizeObjectId(paymentMethodId);

      if (!methodId) {
        return res.status(400).json({
          message: 'Invalid payment method.',
        });
      }

      query.paymentMethodId = methodId;
    }

    if (status) {
      query.status = status;
    }

    const expenses = await Expense.find(query)
      .populate('createdBy', 'username email')
      .populate('editedBy', 'username email')
      .populate('voidedBy', 'username email')
      .sort({
        expenseDate: 1,
        createdAt: 1,
      });

    const postedExpenses = expenses.filter(expense => expense.status === 'POSTED');

    const voidedExpenses = expenses.filter(expense => expense.status === 'VOIDED');

    const totalPosted = postedExpenses.reduce(
      (sum, expense) => sum + Number(expense.amount || 0),
      0
    );

    const totalVoided = voidedExpenses.reduce(
      (sum, expense) => sum + Number(expense.amount || 0),
      0
    );

    const paymentMethodMap = new Map();

    postedExpenses.forEach(expense => {
      const key = expense.paymentMethodName || 'Unknown';

      const current = paymentMethodMap.get(key) || {
        paymentMethodName: key,
        paymentMethodType: expense.paymentMethodType || '',
        amount: 0,
        count: 0,
      };

      current.amount += Number(expense.amount || 0);
      current.count += 1;

      paymentMethodMap.set(key, current);
    });

    const paymentMethodSummary = Array.from(paymentMethodMap.values()).sort(
      (a, b) => b.amount - a.amount
    );

    const descriptionMap = new Map();

    postedExpenses.forEach(expense => {
      const key = String(expense.description || '').trim() || 'Unspecified';

      const current = descriptionMap.get(key) || {
        description: key,
        amount: 0,
        count: 0,
      };

      current.amount += Number(expense.amount || 0);
      current.count += 1;

      descriptionMap.set(key, current);
    });

    const descriptionSummary = Array.from(descriptionMap.values()).sort(
      (a, b) => b.amount - a.amount
    );

    res.json({
      from: from || null,
      to: to || null,

      summary: {
        transactionCount: expenses.length,
        postedCount: postedExpenses.length,
        voidedCount: voidedExpenses.length,
        totalPosted,
        totalVoided,
      },

      paymentMethodSummary,
      descriptionSummary,
      expenses,
    });
  } catch (err) {
    console.error('Expense report error:', err);

    res.status(500).json({
      message: 'Failed to generate expenditure report.',
    });
  }
};

/* =====================================
   SALES REPORT
===================================== */

export const getSalesReport = async (req, res) => {
  try {
    const { from, to, paymentMethodId, customerId, cashierId, productId } = req.query;

    const query = {
      status: 'COMPLETED',
    };

    const dateRange = buildDateRange(from, to);

    if (Object.keys(dateRange).length > 0) {
      query.saleDate = dateRange;
    }

    if (customerId) {
      const id = normalizeObjectId(customerId);

      if (!id) {
        return res.status(400).json({
          message: 'Invalid customer.',
        });
      }

      query.customer = id;
    }

    if (cashierId) {
      const id = normalizeObjectId(cashierId);

      if (!id) {
        return res.status(400).json({
          message: 'Invalid cashier.',
        });
      }

      query.cashier = id;
    }

    const sales = await Sale.find(query)
      .populate('customer', 'name customerCode')
      .populate('cashier', 'username email')
      .populate('items.product', 'name sku barcode baseUnitName')
      .sort({
        saleDate: 1,
      });

    let filteredSales = sales;

    /*
      Payment method filtering is done after loading the sale,
      because payments are stored inside each sale.
    */
    if (paymentMethodId) {
      filteredSales = sales.filter(sale =>
        (sale.payments || []).some(
          payment => String(payment.methodId || '') === String(paymentMethodId)
        )
      );
    }

    /*
      Product filtering.
      A sale is included when it contains the selected product.
    */
    if (productId) {
      filteredSales = filteredSales.filter(sale =>
        (sale.items || []).some(
          item => String(item.product?._id || item.product || '') === String(productId)
        )
      );
    }

    const totalInvoices = filteredSales.length;

    const grossSales = filteredSales.reduce(
      (sum, sale) => sum + Number(sale.subtotal || 0),
      0
    );

    const totalDiscounts = filteredSales.reduce(
      (sum, sale) => sum + Number(sale.discount || 0),
      0
    );

    const totalSales = filteredSales.reduce(
      (sum, sale) => sum + Number(sale.totalAmount || 0),
      0
    );

    const totalReceived = filteredSales.reduce(
      (sum, sale) => sum + Number(sale.amountPaid || 0),
      0
    );

    const totalBalance = filteredSales.reduce(
      (sum, sale) => sum + Number(sale.balance || 0),
      0
    );

    const totalChange = filteredSales.reduce((sum, sale) => {
      const received = Number(sale.amountPaid || 0);
      const total = Number(sale.totalAmount || 0);

      return sum + Math.max(received - total, 0);
    }, 0);

    const totalNetPayments = totalReceived - totalChange;

    /* =====================================
       PAYMENT SUMMARY
    ===================================== */

    const paymentMap = new Map();

    filteredSales.forEach(sale => {
      (sale.payments || []).forEach(payment => {
        if (
          paymentMethodId &&
          String(payment.methodId || '') !== String(paymentMethodId)
        ) {
          return;
        }

        const key = payment.methodName || payment.method || 'Unknown';

        const current = paymentMap.get(key) || {
          paymentMethodName: key,
          paymentMethodType: payment.methodType || payment.method || '',
          amount: 0,
          count: 0,
        };

        current.amount += Number(payment.amount || 0);
        current.count += 1;

        paymentMap.set(key, current);
      });
    });

    const paymentSummary = Array.from(paymentMap.values()).sort(
      (a, b) => b.amount - a.amount
    );

    /* =====================================
       SOLD PRODUCTS
    ===================================== */

    const productMap = new Map();

    filteredSales.forEach(sale => {
      (sale.items || []).forEach(item => {
        const product = item.product;

        if (!product) return;

        if (productId && String(product._id) !== String(productId)) {
          return;
        }

        const key = String(product._id);

        const current = productMap.get(key) || {
          productId: product._id,
          productName: product.name,
          sku: product.sku || '',
          barcode: product.barcode || '',
          quantity: 0,
          salesValue: 0,
          cost: 0,
        };

        const quantity = Number(item.quantityInBaseUnits || item.quantity || 0);

        const salesValue = Number(item.lineTotal || 0);

        const lineCost = Number(item.lineCost || 0);

        current.quantity += quantity;
        current.salesValue += salesValue;
        current.cost += lineCost;

        productMap.set(key, current);
      });
    });

    const soldProducts = Array.from(productMap.values()).map(item => ({
      ...item,
      profit: item.salesValue - item.cost,
    }));

    /* =====================================
       RETURNS FROM RETURNED QUANTITIES
    ===================================== */

    const returnedProducts = [];

    filteredSales.forEach(sale => {
      (sale.items || []).forEach(item => {
        const returnedQuantity = Number(item.returnedQuantity || 0);

        if (returnedQuantity <= 0) return;

        returnedProducts.push({
          saleId: sale._id,
          invoiceNumber: sale.invoiceNumber,
          saleDate: sale.saleDate,
          productName: item.product?.name || 'Unknown',
          quantity: returnedQuantity,
          sellingPrice: Number(item.sellingPrice || 0),
          returnValue: returnedQuantity * Number(item.sellingPrice || 0),
        });
      });
    });

    const totalReturns = returnedProducts.reduce(
      (sum, item) => sum + item.returnValue,
      0
    );

    const netSales = totalSales - totalReturns;

    const detailedSales = filteredSales.map(sale => ({
      _id: sale._id,
      invoiceNumber: sale.invoiceNumber,
      saleDate: sale.saleDate,
      customer: sale.customer,
      cashier: sale.cashier,
      subtotal: Number(sale.subtotal || 0),
      discount: Number(sale.discount || 0),
      totalAmount: Number(sale.totalAmount || 0),
      amountPaid: Number(sale.amountPaid || 0),
      balance: Number(sale.balance || 0),
      payments: sale.payments || [],
      items: sale.items || [],
      outsourcedItems: sale.outsourcedItems || [],
      status: sale.status,
    }));

    res.json({
      from: from || null,
      to: to || null,

      summary: {
        totalInvoices,
        grossSales,
        totalDiscounts,
        totalSales,
        totalReturns,
        netSales,
        totalReceived,
        totalChange,
        totalNetPayments,
        totalBalance,
      },

      paymentSummary,
      soldProducts,
      returnedProducts,
      sales: detailedSales,
    });
  } catch (err) {
    console.error('Sales report error:', err);

    res.status(500).json({
      message: 'Failed to generate sales report.',
    });
  }
};

/* =====================================
   PURCHASE REPORT
===================================== */

export const getPurchaseReport = async (req, res) => {
  try {
    const { from, to, supplierId, paymentMethodId, productId } = req.query;

    const query = {
      status: {
        $nin: ['CANCELLED'],
      },
    };

    const dateRange = buildDateRange(from, to);

    if (Object.keys(dateRange).length > 0) {
      query.purchaseDate = dateRange;
    }

    if (supplierId) {
      const id = normalizeObjectId(supplierId);

      if (!id) {
        return res.status(400).json({
          message: 'Invalid supplier.',
        });
      }

      query.supplier = id;
    }

    const purchases = await Purchase.find(query)
      .populate('supplier', 'supplierCode name phone email')
      .populate('createdBy', 'username email')
      .populate('editedBy', 'username email')
      .populate('items.product', 'name sku barcode baseUnitName')
      .sort({
        purchaseDate: 1,
      });

    let filteredPurchases = purchases;

    if (productId) {
      filteredPurchases = purchases.filter(purchase =>
        (purchase.items || []).some(
          item => String(item.product?._id || item.product || '') === String(productId)
        )
      );
    }

    if (paymentMethodId) {
      filteredPurchases = filteredPurchases.filter(purchase =>
        (purchase.payments || []).some(
          payment => String(payment.paymentMethodId || '') === String(paymentMethodId)
        )
      );
    }

    const totalPurchases = filteredPurchases.reduce(
      (sum, purchase) => sum + Number(purchase.totalAmount || 0),
      0
    );

    const totalPaid = filteredPurchases.reduce(
      (sum, purchase) => sum + Number(purchase.amountPaid || 0),
      0
    );

    const totalOutstanding = filteredPurchases.reduce(
      (sum, purchase) => sum + Number(purchase.balance || 0),
      0
    );

    /* =====================================
       PURCHASED PRODUCTS
    ===================================== */

    const productMap = new Map();

    filteredPurchases.forEach(purchase => {
      (purchase.items || []).forEach(item => {
        const product = item.product;

        if (!product) return;

        const key = String(product._id);

        const current = productMap.get(key) || {
          productId: product._id,
          productName: product.name,
          sku: product.sku || '',
          barcode: product.barcode || '',
          quantity: 0,
          baseQuantity: 0,
          purchaseValue: 0,
        };

        current.quantity += Number(item.quantity || 0);

        current.baseQuantity += Number(item.quantityInBaseUnits || item.quantity || 0);

        current.purchaseValue += Number(item.lineTotal || 0);

        productMap.set(key, current);
      });
    });

    const purchasedProducts = Array.from(productMap.values());

    /* =====================================
       PAYMENT SUMMARY
    ===================================== */

    const paymentMap = new Map();

    filteredPurchases.forEach(purchase => {
      (purchase.payments || []).forEach(payment => {
        if (
          paymentMethodId &&
          String(payment.paymentMethodId || '') !== String(paymentMethodId)
        ) {
          return;
        }

        const key = payment.paymentMethodName || payment.paymentMethodType || 'Unknown';

        const current = paymentMap.get(key) || {
          paymentMethodName: key,
          paymentMethodType: payment.paymentMethodType || '',
          amount: 0,
          count: 0,
        };

        current.amount += Number(payment.amount || 0);
        current.count += 1;

        paymentMap.set(key, current);
      });
    });

    const paymentSummary = Array.from(paymentMap.values()).sort(
      (a, b) => b.amount - a.amount
    );

    /* =====================================
       PURCHASE RETURNS
    ===================================== */

    const purchaseIds = filteredPurchases.map(purchase => purchase._id);

    const adjustments =
      purchaseIds.length > 0
        ? await PurchaseAdjustment.find({
            purchase: {
              $in: purchaseIds,
            },
            type: {
              $in: ['RETURN', 'EXCHANGE'],
            },
          })
            .populate('purchase', 'purchaseNumber supplier purchaseDate')
            .sort({
              createdAt: 1,
            })
        : [];

    const returnAdjustments = adjustments.map(adjustment => ({
      _id: adjustment._id,
      adjustmentNumber: adjustment.adjustmentNumber,
      type: adjustment.type,
      purchase: adjustment.purchase,
      items: adjustment.items || [],
      returnAmount: Number(adjustment.returnAmount || 0),
      replacementAmount: Number(adjustment.replacementAmount || 0),
      reason: adjustment.reason || '',
      notes: adjustment.notes || '',
      status: adjustment.status,
      createdAt: adjustment.createdAt,
    }));

    const totalReturns = returnAdjustments.reduce(
      (sum, adjustment) => sum + Number(adjustment.returnAmount || 0),
      0
    );

    res.json({
      from: from || null,
      to: to || null,

      summary: {
        purchaseCount: filteredPurchases.length,
        totalPurchases,
        totalPaid,
        totalOutstanding,
        totalReturns,
        netPurchases: totalPurchases - totalReturns,
      },

      paymentSummary,
      purchasedProducts,
      returnAdjustments,
      purchases: filteredPurchases,
    });
  } catch (err) {
    console.error('Purchase report error:', err);

    res.status(500).json({
      message: 'Failed to generate purchase report.',
    });
  }
};

/* =====================================
   PAYMENT REPORT
===================================== */

export const getPaymentReport = async (req, res) => {
  try {
    const { from, to, paymentMethodId, source, customerId, supplierId } = req.query;

    const dateRange = buildDateRange(from, to);

    const customerObjectId = customerId ? normalizeObjectId(customerId) : null;

    const supplierObjectId = supplierId ? normalizeObjectId(supplierId) : null;

    if (customerId && !customerObjectId) {
      return res.status(400).json({
        message: 'Invalid customer.',
      });
    }

    if (supplierId && !supplierObjectId) {
      return res.status(400).json({
        message: 'Invalid supplier.',
      });
    }

    /*
      CUSTOMER PAYMENT REPORT

      Includes:
      1. Payments made during a Sale
      2. Later Customer Receipts
    */

    const saleQuery = {
      status: 'COMPLETED',
      ...(customerObjectId
        ? {
            customer: customerObjectId,
          }
        : {}),
    };

    /*
      SUPPLIER PAYMENT REPORT

      Includes:
      1. Payments made when receiving a Purchase
      2. Later Supplier Payments
    */

    const purchaseQuery = {
      status: {
        $nin: ['CANCELLED'],
      },
      ...(supplierObjectId
        ? {
            supplier: supplierObjectId,
          }
        : {}),
    };

    const receiptQuery = {
      status: 'POSTED',
      ...(customerObjectId
        ? {
            customer: customerObjectId,
          }
        : {}),
    };

    const supplierPaymentQuery = {
      status: 'POSTED',
      ...(supplierObjectId
        ? {
            supplier: supplierObjectId,
          }
        : {}),
    };

    if (Object.keys(dateRange).length > 0) {
      saleQuery.saleDate = dateRange;
      purchaseQuery.purchaseDate = dateRange;
      receiptQuery.receiptDate = dateRange;
      supplierPaymentQuery.paymentDate = dateRange;
    }

    const [sales, purchases, customerReceipts, supplierPayments] = await Promise.all([
      Sale.find(saleQuery)
        .populate('customer', 'name customerCode')
        .populate('cashier', 'username email')
        .sort({
          saleDate: 1,
        }),

      Purchase.find(purchaseQuery)
        .populate('supplier', 'supplierCode name phone email')
        .populate('createdBy', 'username email')
        .sort({
          purchaseDate: 1,
        }),

      CustomerReceipt.find(receiptQuery)
        .populate('customer', 'name customerCode')
        .populate('receivedBy', 'username email')
        .sort({
          receiptDate: 1,
        }),

      SupplierPayment.find(supplierPaymentQuery)
        .populate('supplier', 'supplierCode name')
        .populate('receivedBy', 'username email')
        .sort({
          paymentDate: 1,
        }),
    ]);

    const rows = [];

    /* =====================================
       SALE PAYMENTS
    ===================================== */

    sales.forEach(sale => {
      (sale.payments || []).forEach(payment => {
        if (
          paymentMethodId &&
          String(payment.methodId || '') !== String(paymentMethodId)
        ) {
          return;
        }

        rows.push({
          date: sale.saleDate,

          source: 'SALE_PAYMENT',

          transactionNumber: sale.invoiceNumber,

          party: sale.customer?.name || 'Walk-in Customer',

          paymentMethod: payment.methodName || payment.method || 'Unknown',

          paymentMethodType: payment.methodType || payment.method || '',

          reference: payment.reference || '',

          amount: Number(payment.amount || 0),

          direction: 'IN',

          user: sale.cashier?.username || '',
        });
      });
    });

    /* =====================================
       CUSTOMER RECEIPTS
    ===================================== */

    customerReceipts.forEach(receipt => {
      if (
        paymentMethodId &&
        String(receipt.paymentMethodId || '') !== String(paymentMethodId)
      ) {
        return;
      }

      rows.push({
        date: receipt.receiptDate,

        source: 'CUSTOMER_RECEIPT',

        transactionNumber: receipt.receiptNumber,

        party: receipt.customer?.name || 'Customer',

        paymentMethod: receipt.paymentMethodName || 'Unknown',

        paymentMethodType: receipt.paymentMethodType || '',

        reference: receipt.reference || '',

        amount: Number(receipt.amount || 0),

        direction: 'IN',

        user: receipt.receivedBy?.username || '',
      });
    });

    /* =====================================
       PURCHASE PAYMENTS AT RECEIVING
    ===================================== */

    purchases.forEach(purchase => {
      (purchase.payments || []).forEach(payment => {
        if (
          paymentMethodId &&
          String(payment.paymentMethodId || '') !== String(paymentMethodId)
        ) {
          return;
        }

        rows.push({
          date: purchase.purchaseDate,

          source: 'PURCHASE_PAYMENT',

          transactionNumber: purchase.purchaseNumber,

          party: purchase.supplier?.name || 'Supplier',

          paymentMethod: payment.paymentMethodName || 'Unknown',

          paymentMethodType: payment.paymentMethodType || '',

          reference: payment.reference || '',

          amount: Number(payment.amount || 0),

          direction: 'OUT',

          user: purchase.createdBy?.username || '',
        });
      });
    });

    /* =====================================
       LATER SUPPLIER PAYMENTS
    ===================================== */

    supplierPayments.forEach(payment => {
      if (
        paymentMethodId &&
        String(payment.paymentMethodId || '') !== String(paymentMethodId)
      ) {
        return;
      }

      rows.push({
        date: payment.paymentDate,

        source: 'SUPPLIER_PAYMENT',

        transactionNumber: payment.paymentNumber,

        party: payment.supplier?.name || 'Supplier',

        paymentMethod: payment.paymentMethodName || 'Unknown',

        paymentMethodType: payment.paymentMethodType || '',

        reference: payment.reference || '',

        amount: Number(payment.amount || 0),

        direction: 'OUT',

        user: payment.receivedBy?.username || '',
      });
    });

    /* =====================================
       SOURCE FILTER
    ===================================== */

    let filteredRows = rows;

    /*
      Customer Payment Report:
      SALE payments + CUSTOMER receipts
    */

    if (source === 'CUSTOMER_RECEIPT') {
      filteredRows = rows.filter(
        row => row.source === 'SALE_PAYMENT' || row.source === 'CUSTOMER_RECEIPT'
      );
    }

    /*
      Supplier Payment Report:
      Purchase receiving payments +
      later Supplier Payments
    */

    if (source === 'SUPPLIER_PAYMENT') {
      filteredRows = rows.filter(
        row => row.source === 'PURCHASE_PAYMENT' || row.source === 'SUPPLIER_PAYMENT'
      );
    }

    filteredRows.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    /* =====================================
       MONEY IN / OUT
    ===================================== */

    const moneyIn = filteredRows
      .filter(row => row.direction === 'IN')
      .reduce((sum, row) => sum + Number(row.amount || 0), 0);

    const moneyOut = filteredRows
      .filter(row => row.direction === 'OUT')
      .reduce((sum, row) => sum + Number(row.amount || 0), 0);

    /* =====================================
       PAYMENT METHOD SUMMARY
    ===================================== */

    const byMethodMap = new Map();

    filteredRows.forEach(row => {
      const key = row.paymentMethod;

      const current = byMethodMap.get(key) || {
        paymentMethod: key,
        paymentMethodType: row.paymentMethodType || '',
        moneyIn: 0,
        moneyOut: 0,
        net: 0,
        count: 0,
      };

      if (row.direction === 'IN') {
        current.moneyIn += row.amount;
      } else {
        current.moneyOut += row.amount;
      }

      current.net = current.moneyIn - current.moneyOut;

      current.count += 1;

      byMethodMap.set(key, current);
    });

    const byMethod = Array.from(byMethodMap.values()).sort((a, b) => b.count - a.count);

    res.json({
      from: from || null,
      to: to || null,

      summary: {
        transactionCount: filteredRows.length,

        moneyIn,

        moneyOut,

        netMovement: moneyIn - moneyOut,
      },

      byMethod,

      transactions: filteredRows,
    });
  } catch (err) {
    console.error('Payment report error:', err);

    res.status(500).json({
      message: 'Failed to generate payment report.',
    });
  }
};
/* =====================================
   STOCK REPORT
===================================== */

export const getStockReport = async (req, res) => {
  try {
    const { from, to, productId, search } = req.query;

    const productQuery = {};

    if (productId) {
      const id = normalizeObjectId(productId);

      if (!id) {
        return res.status(400).json({
          message: 'Invalid product.',
        });
      }

      productQuery._id = id;
    }

    if (search) {
      productQuery.name = {
        $regex: String(search),
        $options: 'i',
      };
    }

    const products = await Product.find(productQuery).sort({
      name: 1,
    });

    const productIds = products.map(product => product._id);

    const dateRange = buildDateRange(from, to);

    const purchaseQuery = {
      status: {
        $nin: ['CANCELLED'],
      },
      'items.product': {
        $in: productIds,
      },
    };

    const saleQuery = {
      status: 'COMPLETED',
      'items.product': {
        $in: productIds,
      },
    };

    if (Object.keys(dateRange).length > 0) {
      purchaseQuery.purchaseDate = dateRange;
      saleQuery.saleDate = dateRange;
    }

    const [purchases, sales] = await Promise.all([
      Purchase.find(purchaseQuery).populate('items.product', 'name sku barcode'),

      Sale.find(saleQuery).populate('items.product', 'name sku barcode'),
    ]);

    const movementMap = new Map();

    productIds.forEach(id => {
      movementMap.set(String(id), {
        productId: id,
        receivedQuantity: 0,
        receivedBaseQuantity: 0,
        soldQuantity: 0,
        soldBaseQuantity: 0,
        purchaseValue: 0,
        salesValue: 0,
      });
    });

    purchases.forEach(purchase => {
      (purchase.items || []).forEach(item => {
        const id = String(item.product?._id || item.product || '');

        const movement = movementMap.get(id);

        if (!movement) return;

        movement.receivedQuantity += Number(item.quantity || 0);

        movement.receivedBaseQuantity += Number(
          item.quantityInBaseUnits || item.quantity || 0
        );

        movement.purchaseValue += Number(item.lineTotal || 0);
      });
    });

    sales.forEach(sale => {
      (sale.items || []).forEach(item => {
        const id = String(item.product?._id || item.product || '');

        const movement = movementMap.get(id);

        if (!movement) return;

        movement.soldQuantity += Number(item.quantity || 0);

        movement.soldBaseQuantity += Number(
          item.quantityInBaseUnits || item.quantity || 0
        );

        movement.salesValue += Number(item.lineTotal || 0);
      });
    });

    const stock = products.map(product => {
      const movement = movementMap.get(String(product._id)) || {
        receivedQuantity: 0,
        receivedBaseQuantity: 0,
        soldQuantity: 0,
        soldBaseQuantity: 0,
        purchaseValue: 0,
        salesValue: 0,
      };

      const quantityOnHand = Number(product.stock || 0);

      const buyingPrice = Number(product.buyingPrice || 0);

      const stockValue = quantityOnHand * buyingPrice;

      return {
        productId: product._id,
        productName: product.name,
        sku: product.sku || '',
        barcode: product.barcode || '',
        baseUnitName: product.baseUnitName || '',
        quantityOnHand,
        buyingPrice,
        stockValue,
        reorderLevel: Number(product.reorderLevel || 0),
        lowStock:
          Number(product.reorderLevel || 0) > 0 &&
          quantityOnHand <= Number(product.reorderLevel || 0),
        ...movement,
      };
    });

    const totalStockValue = stock.reduce(
      (sum, item) => sum + Number(item.stockValue || 0),
      0
    );

    const totalUnits = stock.reduce(
      (sum, item) => sum + Number(item.quantityOnHand || 0),
      0
    );

    res.json({
      from: from || null,
      to: to || null,

      summary: {
        productCount: stock.length,
        totalUnits,
        totalStockValue,
        lowStockCount: stock.filter(item => item.lowStock).length,
      },

      stock,
    });
  } catch (err) {
    console.error('Stock report error:', err);

    res.status(500).json({
      message: 'Failed to generate stock report.',
    });
  }
};
/**
 * =====================================
 * PRODUCT REPORT
 * =====================================
 *
 * Combines the existing Sales, Purchase,
 * Stock and Product Price History reports.
 *
 * Access is controlled by the route using:
 *
 *   reports.view
 *   reports.product.view
 *
 * A user does NOT need the individual
 * Sales, Purchase or Stock report permissions
 * to access Product Report.
 */
export const getProductReport = async (req, res) => {
  try {
    const [sales, purchases, stock, priceHistory] = await Promise.all([
      executeReportController(getSalesReport, req),
      executeReportController(getPurchaseReport, req),
      executeReportController(getStockReport, req),
      executeReportController(getPriceHistoryReport, req),
    ]);

    return res.json({
      sales,
      purchases,
      stock,
      priceHistory,
    });
  } catch (error) {
    console.error('Product report error:', error);

    return res.status(500).json({
      message: 'Failed to generate product report.',
    });
  }
};
/* =====================================
   PROFIT & LOSS REPORT
===================================== */

export const getProfitReport = async (req, res) => {
  try {
    const { from, to } = req.query;

    const dateRange = buildDateRange(from, to);

    const sales = await Sale.find({
      status: 'COMPLETED',
      ...(Object.keys(dateRange).length > 0
        ? {
            saleDate: dateRange,
          }
        : {}),
    })
      .populate('customer', 'name')
      .populate('cashier', 'username')
      .populate('items.product', 'name sku barcode')
      .sort({
        saleDate: 1,
      });

    const expenses = await Expense.find({
      status: 'POSTED',
      ...(Object.keys(dateRange).length > 0
        ? {
            expenseDate: dateRange,
          }
        : {}),
    })
      .populate('createdBy', 'username')
      .sort({
        expenseDate: 1,
      });

    let netSales = 0;
    let grossSales = 0;
    let discounts = 0;
    let cogs = 0;

    const productProfitMap = new Map();

    sales.forEach(sale => {
      grossSales += Number(sale.subtotal || 0);

      discounts += Number(sale.discount || 0);

      netSales += Number(sale.totalAmount || 0);

      (sale.items || []).forEach(item => {
        const salesValue = Number(item.lineTotal || 0);

        const cost = Number(item.lineCost || 0);

        cogs += cost;

        const product = item.product;

        if (!product) return;

        const key = String(product._id);

        const current = productProfitMap.get(key) || {
          productId: product._id,
          productName: product.name,
          quantity: 0,
          salesValue: 0,
          cost: 0,
        };

        current.quantity += Number(item.quantityInBaseUnits || item.quantity || 0);

        current.salesValue += salesValue;

        current.cost += cost;

        productProfitMap.set(key, current);
      });

      /*
        Outsourced sales have their own buying price
        instead of an InventoryCostLayer.
      */
      /*
       * OUTSOURCED ITEM PROFITABILITY
       *
       * Outsourced items do not use inventory cost layers.
       * Their recorded buying price is their cost per
       * outsourced selling unit.
       */

      (sale.outsourcedItems || []).forEach(item => {
        const quantity = Number(item.quantity || 0);

        const buyingPrice = Number(item.buyingPrice || 0);

        const salesValue = Number(item.lineTotal || 0);

        const cost = quantity * buyingPrice;

        // Include outsourced cost in overall COGS.
        cogs += cost;

        // Keep outsourced products separate from inventory products.
        const key = `OUTSOURCED:${String(item._id || item.name || 'unknown')}`;

        const current = productProfitMap.get(key) || {
          productId: key,
          productName: item.name || 'Unnamed outsourced item',
          itemType: 'OUTSOURCED',
          unit: item.unit || 'Pcs',
          quantity: 0,
          salesValue: 0,
          cost: 0,
        };

        current.quantity += quantity;
        current.salesValue += salesValue;
        current.cost += cost;

        productProfitMap.set(key, current);
      });
    });

    const totalExpenses = expenses.reduce(
      (sum, expense) => sum + Number(expense.amount || 0),
      0
    );

    const grossProfit = netSales - cogs;

    const netProfit = grossProfit - totalExpenses;

    const grossMargin = netSales > 0 ? (grossProfit / netSales) * 100 : 0;

    const netMargin = netSales > 0 ? (netProfit / netSales) * 100 : 0;

    const expenseByDescription = new Map();

    expenses.forEach(expense => {
      const key = expense.description || 'Unspecified';

      const current = expenseByDescription.get(key) || 0;

      expenseByDescription.set(key, current + Number(expense.amount || 0));
    });

    res.json({
      from: from || null,
      to: to || null,

      summary: {
        grossSales,
        discounts,
        netSales,
        cogs,
        grossProfit,
        grossMargin,
        operatingExpenses: totalExpenses,
        netProfit,
        netMargin,
      },

      productProfit: Array.from(productProfitMap.values()).map(item => ({
        ...item,
        profit: item.salesValue - item.cost,
      })),

      expenses: expenses.map(expense => ({
        _id: expense._id,
        expenseNumber: expense.expenseNumber,
        expenseDate: expense.expenseDate,
        description: expense.description,
        amount: Number(expense.amount || 0),
        paymentMethodName: expense.paymentMethodName,
        createdBy: expense.createdBy,
      })),

      expenseSummary: Array.from(expenseByDescription.entries())
        .map(([description, amount]) => ({
          description,
          amount,
        }))
        .sort((a, b) => b.amount - a.amount),
    });
  } catch (err) {
    console.error('Profit report error:', err);

    res.status(500).json({
      message: 'Failed to generate profit report.',
    });
  }
};

/* =====================================
   Z REPORT
===================================== */

export const getZReport = async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);

    const dateRange = buildDateRange(date, date);

    const [sales, purchases, customerReceipts, supplierPayments, expenses] =
      await Promise.all([
        Sale.find({
          status: 'COMPLETED',
          saleDate: dateRange,
        }),

        Purchase.find({
          purchaseDate: dateRange,
          status: {
            $nin: ['CANCELLED'],
          },
        }),

        CustomerReceipt.find({
          receiptDate: dateRange,
          status: 'POSTED',
        }),

        SupplierPayment.find({
          paymentDate: dateRange,
          status: 'POSTED',
        }),

        Expense.find({
          expenseDate: dateRange,
          status: 'POSTED',
        }),
      ]);

    const moneyByMethod = new Map();

    function addMovement(methodName, methodType, direction, amount, source) {
      const key = methodName || 'Unknown';

      const current = moneyByMethod.get(key) || {
        paymentMethodName: key,
        paymentMethodType: methodType || '',
        moneyIn: 0,
        moneyOut: 0,
        net: 0,
        sources: {},
      };

      if (direction === 'IN') {
        current.moneyIn += Number(amount || 0);
      } else {
        current.moneyOut += Number(amount || 0);
      }

      current.net = current.moneyIn - current.moneyOut;

      current.sources[source] =
        Number(current.sources[source] || 0) + Number(amount || 0);

      moneyByMethod.set(key, current);
    }

    /* Sales money in */

    sales.forEach(sale => {
      (sale.payments || []).forEach(payment => {
        addMovement(
          payment.methodName || payment.method,
          payment.methodType || payment.method,
          'IN',
          payment.amount,
          'Sales'
        );
      });
    });

    /* Customer receipts */

    customerReceipts.forEach(receipt => {
      addMovement(
        receipt.paymentMethodName,
        receipt.paymentMethodType,
        'IN',
        receipt.amount,
        'Customer Receipts'
      );
    });

    /* Purchase payments */

    purchases.forEach(purchase => {
      (purchase.payments || []).forEach(payment => {
        addMovement(
          payment.paymentMethodName,
          payment.paymentMethodType,
          'OUT',
          payment.amount,
          'Purchase Payments'
        );
      });
    });

    /* Supplier payments */

    supplierPayments.forEach(payment => {
      addMovement(
        payment.paymentMethodName,
        payment.paymentMethodType,
        'OUT',
        payment.amount,
        'Supplier Payments'
      );
    });

    /* Expenses */

    expenses.forEach(expense => {
      addMovement(
        expense.paymentMethodName,
        expense.paymentMethodType,
        'OUT',
        expense.amount,
        'Expenses'
      );
    });

    /* =====================================
       PHYSICAL CASH SUMMARY
    ===================================== */

    let cashSales = 0;
    let cashChange = 0;
    let cashBack = 0;
    let cashCustomerReceipts = 0;
    let cashPurchasePayments = 0;
    let cashSupplierPayments = 0;
    let cashExpenses = 0;

    /*
     * SALES
     *
     * Cash payment itself increases the cashbox.
     *
     * Cash change reduces the cashbox.
     *
     * Cash back reduces the cashbox when the
     * original payment was non-cash.
     */

    sales.forEach(sale => {
      (sale.payments || []).forEach(payment => {
        const methodName = String(payment.methodName || payment.method || '')
          .trim()
          .toLowerCase();

        const methodType = String(payment.methodType || payment.method || '')
          .trim()
          .toLowerCase();

        const isCash = methodName === 'cash' || methodType === 'cash';

        if (isCash) {
          cashSales += Number(payment.amount || 0);
        }
      });

      cashChange += Number(sale.cashChange || 0);

      cashBack += Number(sale.cashBack || 0);
    });

    /*
     * CUSTOMER RECEIPTS
     *
     * Only receipts made through a cash payment
     * method enter the physical cashbox.
     */

    customerReceipts.forEach(receipt => {
      const methodName = String(receipt.paymentMethodName || '')
        .trim()
        .toLowerCase();

      const methodType = String(receipt.paymentMethodType || '')
        .trim()
        .toLowerCase();

      const isCash = methodName === 'cash' || methodType === 'cash';

      if (isCash) {
        cashCustomerReceipts += Number(receipt.amount || 0);
      }
    });

    /*
     * PURCHASE PAYMENTS
     *
     * Only cash purchase payments leave the
     * physical cashbox.
     */

    purchases.forEach(purchase => {
      (purchase.payments || []).forEach(payment => {
        const methodName = String(payment.paymentMethodName || '')
          .trim()
          .toLowerCase();

        const methodType = String(payment.paymentMethodType || '')
          .trim()
          .toLowerCase();

        const isCash = methodName === 'cash' || methodType === 'cash';

        if (isCash) {
          cashPurchasePayments += Number(payment.amount || 0);
        }
      });
    });

    /*
     * SUPPLIER PAYMENTS
     */

    supplierPayments.forEach(payment => {
      const methodName = String(payment.paymentMethodName || '')
        .trim()
        .toLowerCase();

      const methodType = String(payment.paymentMethodType || '')
        .trim()
        .toLowerCase();

      const isCash = methodName === 'cash' || methodType === 'cash';

      if (isCash) {
        cashSupplierPayments += Number(payment.amount || 0);
      }
    });

    /*
     * EXPENSES
     */

    expenses.forEach(expense => {
      const methodName = String(expense.paymentMethodName || '')
        .trim()
        .toLowerCase();

      const methodType = String(expense.paymentMethodType || '')
        .trim()
        .toLowerCase();

      const isCash = methodName === 'cash' || methodType === 'cash';

      if (isCash) {
        cashExpenses += Number(expense.amount || 0);
      }
    });

    const methods = Array.from(moneyByMethod.values()).map(item => ({
      ...item,
      net: Number((item.moneyIn - item.moneyOut).toFixed(2)),
    }));

    const totalMoneyIn = methods.reduce((sum, item) => sum + item.moneyIn, 0);

    const totalMoneyOut = methods.reduce((sum, item) => sum + item.moneyOut, 0);

    /*
      Opening balance and physical closing are deliberately
      returned as null until Eithermall's account-closing
      system is completed.
    */

    res.json({
      date,

      summary: {
        totalSales: sales.reduce((sum, sale) => sum + Number(sale.totalAmount || 0), 0),

        totalSalesPayments: sales.reduce(
          (sum, sale) =>
            sum +
            (sale.payments || []).reduce(
              (paymentSum, payment) => paymentSum + Number(payment.amount || 0),
              0
            ),
          0
        ),

        totalCustomerReceipts: customerReceipts.reduce(
          (sum, receipt) => sum + Number(receipt.amount || 0),
          0
        ),

        totalPurchasePayments: purchases.reduce(
          (sum, purchase) =>
            sum +
            (purchase.payments || []).reduce(
              (paymentSum, payment) => paymentSum + Number(payment.amount || 0),
              0
            ),
          0
        ),

        totalSupplierPayments: supplierPayments.reduce(
          (sum, payment) => sum + Number(payment.amount || 0),
          0
        ),

        totalExpenses: expenses.reduce(
          (sum, expense) => sum + Number(expense.amount || 0),
          0
        ),

        totalMoneyIn,
        totalMoneyOut,
        netMovement: totalMoneyIn - totalMoneyOut,

        openingBalance: null,
        expectedClosingBalance: null,
        actualClosingBalance: null,
        variance: null,
      },
      cashSummary: {
        cashSales,
        cashChange,
        cashBack,
        cashCustomerReceipts,
        cashPurchasePayments,
        cashSupplierPayments,
        cashExpenses,
      },
      paymentMethods: methods,

      sales,
      purchases,
      customerReceipts,
      supplierPayments,
      expenses,
    });
  } catch (err) {
    console.error('Z report error:', err);

    res.status(500).json({
      message: 'Failed to generate Z report.',
    });
  }
};
