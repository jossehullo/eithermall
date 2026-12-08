import express from 'express';

import { createPurchaseAdjustment } from '../controllers/purchaseAdjustmentController.js';

import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

/* =====================================
   CREATE PURCHASE RETURN / EXCHANGE

   Return  -> purchases.return
   Exchange -> purchases.return

   The controller itself enforces whether
   the purchase qualifies for Return or
   Exchange.
===================================== */

router.post(
  '/',
  protect,
  requirePermission('purchases.return'),
  createPurchaseAdjustment
);

export default router;
