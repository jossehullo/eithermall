import mongoose from 'mongoose';

import Expense from '../models/Expense.js';
import FinancialTransaction from '../models/FinancialTransaction.js';
import PaymentMethod from '../models/PaymentMethod.js';

/* =====================================
   GENERATE EXPENSE NUMBER
===================================== */

async function generateExpenseNumber() {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');

  const prefix = `EXP-${year}${month}${day}-`;

  const lastExpense = await Expense.findOne({
    expenseNumber: {
      $regex: `^${prefix}`,
    },
  }).sort({
    expenseNumber: -1,
  });

  let nextNumber = 1;

  if (lastExpense?.expenseNumber) {
    const lastNumber = Number(lastExpense.expenseNumber.replace(prefix, ''));

    if (Number.isFinite(lastNumber)) {
      nextNumber = lastNumber + 1;
    }
  }

  return `${prefix}${String(nextNumber).padStart(4, '0')}`;
}

/* =====================================
   VALIDATE PAYMENT METHOD
===================================== */

async function getActivePaymentMethod(paymentMethodId) {
  if (!paymentMethodId || !mongoose.Types.ObjectId.isValid(paymentMethodId)) {
    throw new Error('A valid payment method is required.');
  }

  const paymentMethod = await PaymentMethod.findById(paymentMethodId);

  if (!paymentMethod) {
    throw new Error('Payment method not found.');
  }

  if (!paymentMethod.active) {
    throw new Error(`The payment method "${paymentMethod.name}" is inactive.`);
  }

  return paymentMethod;
}

/* =====================================
   GET EXPENSES
   Optional date range + search
===================================== */

export const getExpenses = async (req, res) => {
  try {
    const page = Math.max(Number(req.query.page || 1), 1);
    const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 100);

    const search = String(req.query.search || '').trim();

    const query = {};

    /* ===============================
       DATE RANGE
    =============================== */

    if (req.query.from || req.query.to) {
      const dateQuery = {};

      if (req.query.from) {
        const fromDate = new Date(`${req.query.from}T00:00:00`);

        if (!Number.isNaN(fromDate.getTime())) {
          dateQuery.$gte = fromDate;
        }
      }

      if (req.query.to) {
        const toDate = new Date(`${req.query.to}T00:00:00`);

        if (!Number.isNaN(toDate.getTime())) {
          toDate.setDate(toDate.getDate() + 1);
          dateQuery.$lt = toDate;
        }
      }

      if (Object.keys(dateQuery).length > 0) {
        query.expenseDate = dateQuery;
      }
    }

    /* ===============================
       SEARCH
    =============================== */

    if (search) {
      query.$or = [
        {
          expenseNumber: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          category: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          description: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          reference: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          paymentMethodName: {
            $regex: search,
            $options: 'i',
          },
        },
      ];
    }

    const skip = (page - 1) * limit;

    const expenses = await Expense.find(query)
      .populate('paymentMethodId', 'name type active')
      .populate('createdBy', 'username email')
      .populate('editedBy', 'username email')
      .populate('voidedBy', 'username email')
      .sort({
        expenseDate: -1,
        createdAt: -1,
      })
      .skip(skip)
      .limit(limit);

    const totalExpenses = await Expense.countDocuments(query);

    res.json({
      expenses,
      page,
      totalPages: Math.ceil(totalExpenses / limit),
      totalExpenses,
    });
  } catch (err) {
    console.error('Get expenses error:', err);

    res.status(500).json({
      message: 'Failed to fetch expenses.',
    });
  }
};

/* =====================================
   GET SINGLE EXPENSE
===================================== */

export const getExpense = async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id)
      .populate('paymentMethodId', 'name type active')
      .populate('createdBy', 'username email')
      .populate('editedBy', 'username email')
      .populate('voidedBy', 'username email');

    if (!expense) {
      return res.status(404).json({
        message: 'Expense not found.',
      });
    }

    res.json(expense);
  } catch (err) {
    console.error('Get expense error:', err);

    res.status(500).json({
      message: 'Failed to fetch expense.',
    });
  }
};

/* =====================================
   GET NEXT EXPENSE NUMBER
===================================== */

export const getNextExpenseNumber = async (req, res) => {
  try {
    const expenseNumber = await generateExpenseNumber();

    res.json({
      expenseNumber,
    });
  } catch (err) {
    console.error('Get next expense number error:', err);

    res.status(500).json({
      message: 'Failed to generate expense number.',
    });
  }
};

/* =====================================
   CREATE EXPENSE
===================================== */

export const createExpense = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const {
      expenseDate,
      category,
      description,
      amount,
      paymentMethodId,
      reference,
      notes,
    } = req.body;

    /* ===============================
       VALIDATION
    =============================== */

    if (!category?.trim()) {
      throw new Error('Expense category is required.');
    }

    if (!description?.trim()) {
      throw new Error('Expense description is required.');
    }

    const expenseAmount = Number(amount);

    if (!Number.isFinite(expenseAmount) || expenseAmount <= 0) {
      throw new Error('Expense amount must be greater than zero.');
    }

    /* ===============================
       PAYMENT METHOD
    =============================== */

    const paymentMethod = await getActivePaymentMethod(paymentMethodId);

    /* ===============================
       EXPENSE NUMBER
    =============================== */

    const expenseNumber = await generateExpenseNumber();

    /* ===============================
       CREATE EXPENSE
    =============================== */

    const [expense] = await Expense.create(
      [
        {
          expenseNumber,
          expenseDate: expenseDate ? new Date(expenseDate) : new Date(),

          category: category.trim(),
          description: description.trim(),
          amount: expenseAmount,

          paymentMethodId: paymentMethod._id,
          paymentMethodName: paymentMethod.name,
          paymentMethodType: paymentMethod.type,

          reference: reference?.trim() || '',
          notes: notes?.trim() || '',

          status: 'POSTED',

          createdBy: req.user._id,
        },
      ],
      { session }
    );

    /* ===============================
       FINANCIAL TRANSACTION
       EXPENSE = MONEY OUT
    =============================== */

    await FinancialTransaction.create(
      [
        {
          transactionDate: expense.expenseDate,

          paymentMethodId: paymentMethod._id,
          paymentMethodName: paymentMethod.name,
          paymentMethodType: paymentMethod.type,

          direction: 'OUT',

          amount: expenseAmount,

          sourceType: 'EXPENSE',
          sourceId: expense._id,

          description: description.trim(),
          reference: reference?.trim() || '',

          createdBy: req.user._id,
        },
      ],
      { session }
    );

    await session.commitTransaction();

    const populatedExpense = await Expense.findById(expense._id)
      .populate('paymentMethodId', 'name type active')
      .populate('createdBy', 'username email');

    res.status(201).json(populatedExpense);
  } catch (err) {
    await session.abortTransaction();

    console.error('Create expense error:', err);

    res.status(400).json({
      message: err.message || 'Failed to create expense.',
    });
  } finally {
    session.endSession();
  }
};

/* =====================================
   UPDATE EXPENSE
   Reverse old financial transaction
   then record the new one
===================================== */

export const updateExpense = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const expense = await Expense.findById(req.params.id).session(session);

    if (!expense) {
      await session.abortTransaction();

      return res.status(404).json({
        message: 'Expense not found.',
      });
    }

    if (expense.status === 'VOIDED') {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'A voided expense cannot be edited.',
      });
    }

    const {
      expenseDate,
      category,
      description,
      amount,
      paymentMethodId,
      reference,
      notes,
    } = req.body;

    if (!category?.trim()) {
      throw new Error('Expense category is required.');
    }

    if (!description?.trim()) {
      throw new Error('Expense description is required.');
    }

    const expenseAmount = Number(amount);

    if (!Number.isFinite(expenseAmount) || expenseAmount <= 0) {
      throw new Error('Expense amount must be greater than zero.');
    }

    const paymentMethod = await getActivePaymentMethod(paymentMethodId);

    /* ===============================
       FIND ORIGINAL TRANSACTION
    =============================== */

    const originalTransaction = await FinancialTransaction.findOne({
      sourceType: 'EXPENSE',
      sourceId: expense._id,
      direction: 'OUT',
      reversalOf: null,
    }).session(session);

    /* ===============================
       REVERSE OLD EXPENSE
    =============================== */

    if (originalTransaction) {
      await FinancialTransaction.create(
        [
          {
            transactionDate: new Date(),

            paymentMethodId: originalTransaction.paymentMethodId,
            paymentMethodName: originalTransaction.paymentMethodName,
            paymentMethodType: originalTransaction.paymentMethodType,

            direction: 'IN',

            amount: originalTransaction.amount,

            sourceType: 'REVERSAL',
            sourceId: expense._id,

            reversalOf: originalTransaction._id,

            description: `Reversal of ${expense.expenseNumber}`,
            reference: expense.reference || '',

            createdBy: req.user._id,
          },
        ],
        { session }
      );
    }

    /* ===============================
       UPDATE EXPENSE
    =============================== */

    expense.expenseDate = expenseDate ? new Date(expenseDate) : expense.expenseDate;

    expense.category = category.trim();
    expense.description = description.trim();
    expense.amount = expenseAmount;

    expense.paymentMethodId = paymentMethod._id;
    expense.paymentMethodName = paymentMethod.name;
    expense.paymentMethodType = paymentMethod.type;

    expense.reference = reference?.trim() || '';
    expense.notes = notes?.trim() || '';

    expense.editedBy = req.user._id;
    expense.editedAt = new Date();

    await expense.save({ session });

    /* ===============================
       NEW FINANCIAL TRANSACTION
    =============================== */

    await FinancialTransaction.create(
      [
        {
          transactionDate: expense.expenseDate,

          paymentMethodId: paymentMethod._id,
          paymentMethodName: paymentMethod.name,
          paymentMethodType: paymentMethod.type,

          direction: 'OUT',

          amount: expenseAmount,

          sourceType: 'EXPENSE',
          sourceId: expense._id,

          description: expense.description,
          reference: expense.reference,

          createdBy: req.user._id,
        },
      ],
      { session }
    );

    await session.commitTransaction();

    const populatedExpense = await Expense.findById(expense._id)
      .populate('paymentMethodId', 'name type active')
      .populate('createdBy', 'username email')
      .populate('editedBy', 'username email');

    res.json(populatedExpense);
  } catch (err) {
    await session.abortTransaction();

    console.error('Update expense error:', err);

    res.status(400).json({
      message: err.message || 'Failed to update expense.',
    });
  } finally {
    session.endSession();
  }
};

/* =====================================
   VOID EXPENSE
===================================== */

export const voidExpense = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const expense = await Expense.findById(req.params.id).session(session);

    if (!expense) {
      await session.abortTransaction();

      return res.status(404).json({
        message: 'Expense not found.',
      });
    }

    if (expense.status === 'VOIDED') {
      await session.abortTransaction();

      return res.status(400).json({
        message: 'Expense is already voided.',
      });
    }

    const originalTransaction = await FinancialTransaction.findOne({
      sourceType: 'EXPENSE',
      sourceId: expense._id,
      direction: 'OUT',
      reversalOf: null,
    }).session(session);

    if (originalTransaction) {
      await FinancialTransaction.create(
        [
          {
            transactionDate: new Date(),

            paymentMethodId: originalTransaction.paymentMethodId,
            paymentMethodName: originalTransaction.paymentMethodName,
            paymentMethodType: originalTransaction.paymentMethodType,

            direction: 'IN',

            amount: originalTransaction.amount,

            sourceType: 'REVERSAL',
            sourceId: expense._id,

            reversalOf: originalTransaction._id,

            description: `Void reversal of ${expense.expenseNumber}`,
            reference: expense.reference || '',

            createdBy: req.user._id,
          },
        ],
        { session }
      );
    }

    expense.status = 'VOIDED';
    expense.voidedBy = req.user._id;
    expense.voidedAt = new Date();

    await expense.save({ session });

    await session.commitTransaction();

    const populatedExpense = await Expense.findById(expense._id)
      .populate('paymentMethodId', 'name type active')
      .populate('createdBy', 'username email')
      .populate('voidedBy', 'username email');

    res.json(populatedExpense);
  } catch (err) {
    await session.abortTransaction();

    console.error('Void expense error:', err);

    res.status(400).json({
      message: err.message || 'Failed to void expense.',
    });
  } finally {
    session.endSession();
  }
};
