import express from 'express';

import {
  getPurchases,
  getPurchase,
  createPurchase,
  updatePurchase,
} from '../controllers/purchaseController.js';

import { createPurchaseAdjustment } from '../controllers/purchaseAdjustmentController.js';

import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

/* =====================================
   PURCHASE ROUTES
===================================== */

// Get purchase history
router.get('/', protect, requirePermission('purchases.view'), getPurchases);

// Get single purchase
router.get('/:id', protect, requirePermission('purchases.view'), getPurchase);

// Receive new purchase
router.post('/', protect, requirePermission('purchases.receive'), createPurchase);

// Edit today's purchase
router.put('/:id', protect, requirePermission('purchases.edit'), updatePurchase);

/* =====================================
   PURCHASE RETURN / EXCHANGE
===================================== */

// Return an item from a supplier purchase
router.post(
  '/:id/return',
  protect,
  requirePermission('purchases.return'),
  async (req, res, next) => {
    req.body.purchaseId = req.params.id;
    req.body.type = 'RETURN';

    return createPurchaseAdjustment(req, res, next);
  }
);

// Exchange an item from a supplier purchase
router.post(
  '/:id/exchange',
  protect,
  requirePermission('purchases.exchange'),
  async (req, res, next) => {
    req.body.purchaseId = req.params.id;
    req.body.type = 'EXCHANGE';

    return createPurchaseAdjustment(req, res, next);
  }
);

export default router;
