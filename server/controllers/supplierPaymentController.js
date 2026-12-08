import mongoose from 'mongoose';

import SupplierPayment from '../models/SupplierPayment.js';
import SupplierPaymentAllocation from '../models/SupplierPaymentAllocation.js';
import Supplier from '../models/Supplier.js';
import Purchase from '../models/Purchase.js';
import PaymentMethod from '../models/PaymentMethod.js';
import { recalculateSupplierBalance } from '../utils/supplierBalance.js';
import { recalculatePurchasePayments } from '../utils/purchasePayments.js';

/* =====================================
   GET SUPPLIER PAYMENTS
   Optional date filter
===================================== */

export const getSupplierPayments = async (req, res) => {
  try {
    const query = {};

    if (req.query.date) {
      const [year, month, day] = req.query.date.split('-').map(Number);

      const selectedDate = new Date(year, month - 1, day);
      selectedDate.setHours(0, 0, 0, 0);

      const nextDate = new Date(selectedDate);
      nextDate.setDate(nextDate.getDate() + 1);

      query.paymentDate = {
        $gte: selectedDate,
        $lt: nextDate,
      };
    }
    const payments = await SupplierPayment.find(query)
      .sort({
        paymentDate: -1,
        createdAt: -1,
      })
      .populate('supplier', 'supplierCode name phone email')
      .populate('paymentMethodId', 'name type')
      .populate('receivedBy', 'name username email');

    res.json(payments);
  } catch (err) {
    console.error('Get supplier payments error:', err);

    res.status(500).json({
      message: 'Failed to fetch supplier payments.',
    });
  }
};

/* =====================================
   GET NEXT PAYMENT NUMBER
===================================== */

export const getNextSupplierPaymentNumber = async (req, res) => {
  try {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    const prefix = `SP-${year}${month}${day}-`;

    const lastPayment = await SupplierPayment.findOne({
      paymentNumber: {
        $regex: `^${prefix}`,
      },
    }).sort({
      paymentNumber: -1,
    });

    let nextNumber = 1;

    if (lastPayment?.paymentNumber) {
      const lastNumber = Number(lastPayment.paymentNumber.replace(prefix, ''));

      if (Number.isFinite(lastNumber)) {
        nextNumber = lastNumber + 1;
      }
    }

    const paymentNumber = prefix + String(nextNumber).padStart(4, '0');

    res.json({
      paymentNumber,
    });
  } catch (err) {
    console.error('Get next supplier payment number error:', err);

    res.status(500).json({
      message: 'Failed to generate supplier payment number.',
    });
  }
};

/* =====================================
   GET SUPPLIER OPEN PURCHASES
===================================== */

export const getSupplierOpenPurchases = async (req, res) => {
  try {
    const { supplierId } = req.params;

    if (!supplierId) {
      return res.status(400).json({
        message: 'Supplier is required.',
      });
    }

    const supplier = await Supplier.findById(supplierId);

    if (!supplier) {
      return res.status(404).json({
        message: 'Supplier not found.',
      });
    }

    const purchases = await Purchase.find({
      supplier: supplierId,
      balance: { $gt: 0 },
      status: { $ne: 'CANCELLED' },
    })
      .sort({
        purchaseDate: 1,
        createdAt: 1,
      })
      .select(
        'purchaseNumber supplierInvoiceNumber purchaseDate totalAmount amountPaid balance'
      );

    res.json(purchases);
  } catch (err) {
    console.error('Get supplier open purchases error:', err);

    res.status(500).json({
      message: 'Failed to fetch outstanding supplier purchases.',
    });
  }
};

/* =====================================
   CREATE SUPPLIER PAYMENT
===================================== */

export const createSupplierPayment = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const {
      supplierId,
      paymentDate,
      amount,
      paymentMethodId,
      paymentMethodName,
      paymentMethodType,
      reference,
      notes,
      allocations,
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

    const paymentAmount = Number(amount || 0);

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Payment amount must be greater than zero.',
      });
    }

    if (!paymentMethodId || !mongoose.Types.ObjectId.isValid(paymentMethodId)) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'A valid payment method is required.',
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
       PAYMENT METHOD
    =============================== */

    const paymentMethod = await PaymentMethod.findById(paymentMethodId);

    if (!paymentMethod) {
      await session.abortTransaction();

      return res.status(404).json({
        message: 'Payment method not found.',
      });
    }

    if (!paymentMethod.active) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'The selected payment method is inactive.',
      });
    }

    /* ===============================
       ALLOCATIONS
    =============================== */

    if (!Array.isArray(allocations) || allocations.length === 0) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'At least one purchase allocation is required.',
      });
    }

    let totalAllocated = 0;

    const cleanAllocations = [];

    for (const allocation of allocations) {
      const purchaseId = allocation.purchaseId;

      const allocatedAmount = Number(allocation.amount || 0);

      if (!purchaseId || !mongoose.Types.ObjectId.isValid(purchaseId)) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Every allocation must reference a valid purchase.',
        });
      }

      if (!Number.isFinite(allocatedAmount) || allocatedAmount <= 0) {
        await session.abortTransaction();

        return res.status(400).json({
          message: 'Allocated amount must be greater than zero.',
        });
      }

      const purchase = await Purchase.findById(purchaseId).session(session);

      if (!purchase) {
        await session.abortTransaction();

        return res.status(404).json({
          message: 'One of the selected purchases was not found.',
        });
      }

      if (purchase.supplier.toString() !== supplierId.toString()) {
        await session.abortTransaction();

        return res.status(400).json({
          message:
            'A payment can only be allocated to purchases from the selected supplier.',
        });
      }

      if (allocatedAmount > Number(purchase.balance || 0)) {
        await session.abortTransaction();

        return res.status(400).json({
          message: `Allocation exceeds the outstanding balance of ${purchase.purchaseNumber}.`,
        });
      }

      totalAllocated += allocatedAmount;

      cleanAllocations.push({
        purchase,
        purchaseId,
        amount: allocatedAmount,
      });
    }

    /* ===============================
       PAYMENT MUST BE FULLY ALLOCATED
    =============================== */

    if (Math.abs(totalAllocated - paymentAmount) > 0.01) {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'The full payment amount must be allocated to purchase invoices.',
      });
    }

    /* ===============================
       PAYMENT NUMBER
    =============================== */

    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    const prefix = `SP-${year}${month}${day}-`;

    const lastPayment = await SupplierPayment.findOne({
      paymentNumber: {
        $regex: `^${prefix}`,
      },
    }).sort({
      paymentNumber: -1,
    });

    let nextNumber = 1;

    if (lastPayment?.paymentNumber) {
      const lastNumber = Number(lastPayment.paymentNumber.replace(prefix, ''));

      if (Number.isFinite(lastNumber)) {
        nextNumber = lastNumber + 1;
      }
    }

    const paymentNumber = prefix + String(nextNumber).padStart(4, '0');

    /* ===============================
       CREATE PAYMENT
    =============================== */

    const [supplierPayment] = await SupplierPayment.create(
      [
        {
          paymentNumber,
          supplier: supplier._id,
          paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
          amount: paymentAmount,
          paymentMethodId: paymentMethod._id,
          paymentMethodName: paymentMethod.name,
          paymentMethodType: paymentMethod.type,
          reference: reference?.trim() || '',
          notes: notes?.trim() || '',
          status: 'POSTED',
          receivedBy: req.user._id,
        },
      ],
      { session }
    );

    /* ===============================
       APPLY PURCHASE BALANCES
    =============================== */

    for (const allocation of cleanAllocations) {
      const purchase = allocation.purchase;

      /*
       * Record exactly how much this supplier
       * payment was applied to the purchase.
       */

      await SupplierPaymentAllocation.create(
        [
          {
            supplierPayment: supplierPayment._id,
            purchase: purchase._id,
            amount: allocation.amount,
          },
        ],
        { session }
      );

      /*
       * Recalculate the purchase using:
       *
       * receiving payments
       * +
       * all later supplier-payment allocations
       */

      await recalculatePurchasePayments(purchase._id, session);
    }
    /* ===============================
       COMPLETE
    =============================== */

    await session.commitTransaction();

    await recalculateSupplierBalance(supplier._id);

    const populatedPayment = await SupplierPayment.findById(supplierPayment._id)
      .populate('supplier', 'supplierCode name phone email')
      .populate('paymentMethodId', 'name type')
      .populate('receivedBy', 'name username email');

    res.status(201).json(populatedPayment);
  } catch (err) {
    await session.abortTransaction();

    console.error('Create supplier payment error:', err);

    res.status(500).json({
      message: 'Failed to post supplier payment.',
    });
  } finally {
    session.endSession();
  }
};
