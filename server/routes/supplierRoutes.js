import express from 'express';

import {
  getSuppliers,
  getSupplier,
  getSupplierAccount,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} from '../controllers/supplierController.js';

import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

/* =====================================
   SUPPLIERS - VIEW
===================================== */

// Supplier list
router.get('/', protect, requirePermission('suppliers.view'), getSuppliers);

// Supplier account / purchases / payments history
router.get(
  '/:id/account',
  protect,
  requirePermission('suppliers.view'),
  getSupplierAccount
);

// Single supplier
router.get('/:id', protect, requirePermission('suppliers.view'), getSupplier);

/* =====================================
   SUPPLIERS - CREATE
===================================== */

// Create supplier
router.post('/', protect, requirePermission('suppliers.create'), createSupplier);

/* =====================================
   SUPPLIERS - EDIT
===================================== */

// Edit supplier
router.put('/:id', protect, requirePermission('suppliers.edit'), updateSupplier);

/* =====================================
   SUPPLIERS - DELETE
===================================== */

// Delete supplier
//
// There is currently no separate
// suppliers.delete permission in our
// permission catalog.
//
// Therefore supplier deletion is treated
// as an administrative edit operation.
router.delete('/:id', protect, requirePermission('suppliers.edit'), deleteSupplier);

export default router;
