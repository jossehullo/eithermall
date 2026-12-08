import express from 'express';

import {
  getStockAdjustments,
  createStockAdjustment,
} from '../controllers/stockAdjustmentController.js';

import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

/* =====================================
   ADMIN ROUTES
===================================== */

// Get stock adjustment history
router.get('/', protect, adminOnly, getStockAdjustments);

// Create stock adjustment
router.post('/', protect, adminOnly, createStockAdjustment);

export default router;
