import express from 'express';

import {
  getProductPriceHistory,
  getPriceHistoryReport,
} from '../controllers/productPriceHistoryController.js';

import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

/* =====================================
   PRODUCT PRICE HISTORY REPORT
===================================== */

router.get(
  '/report',
  protect,
  requirePermission('reports.view'),
  requirePermission('reports.product.view'),
  getPriceHistoryReport
);

/* =====================================
   HISTORY FOR ONE PRODUCT
===================================== */

router.get(
  '/product/:productId',
  protect,
  requirePermission('reports.view'),
  getProductPriceHistory
);

export default router;
