import express from 'express';

import {
  getExpenses,
  getExpense,
  getNextExpenseNumber,
  createExpense,
  updateExpense,
  voidExpense,
} from '../controllers/expenseController.js';

import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

/* =====================================
   VIEW EXPENSES
===================================== */

router.get('/', protect, requirePermission('expenses.view'), getExpenses);

/* =====================================
   NEXT EXPENSE NUMBER
===================================== */

router.get(
  '/next-number',
  protect,
  requirePermission('expenses.view'),
  getNextExpenseNumber
);

/* =====================================
   VIEW SINGLE EXPENSE
===================================== */

router.get('/:id', protect, requirePermission('expenses.view'), getExpense);

/* =====================================
   CREATE EXPENSE
===================================== */

router.post('/', protect, requirePermission('expenses.create'), createExpense);

/* =====================================
   EDIT EXPENSE
===================================== */

router.put('/:id', protect, requirePermission('expenses.edit'), updateExpense);

/* =====================================
   VOID EXPENSE
===================================== */

router.delete('/:id', protect, requirePermission('expenses.edit'), voidExpense);

export default router;
