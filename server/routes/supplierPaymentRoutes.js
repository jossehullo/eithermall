import express from 'express';

import {
  getSupplierPayments,
  getNextSupplierPaymentNumber,
  getSupplierOpenPurchases,
  createSupplierPayment,
} from '../controllers/supplierPaymentController.js';

import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

/* =====================================
   SUPPLIER PAYMENT ROUTES
===================================== */

// Get supplier payment history
router.get('/', protect, requirePermission('supplierPayments.view'), getSupplierPayments);

// Get next supplier payment number
router.get(
  '/next-number',
  protect,
  requirePermission('supplierPayments.view'),
  getNextSupplierPaymentNumber
);

// Get supplier's outstanding purchase invoices
router.get(
  '/supplier/:supplierId/open-purchases',
  protect,
  requirePermission('supplierPayments.view'),
  getSupplierOpenPurchases
);

// Post supplier payment
router.post(
  '/',
  protect,
  requirePermission('supplierPayments.create'),
  createSupplierPayment
);

export default router;
