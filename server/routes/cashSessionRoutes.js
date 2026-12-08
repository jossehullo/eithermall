import express from 'express';

import {
  getCashSession,
  openCashSession,
  closeCashSession,
} from '../controllers/cashSessionController.js';

import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get(
  '/',
  protect,
  requirePermission('reports.view'),
  requirePermission('reports.cashTill.view'),
  getCashSession
);

router.post('/open', protect, openCashSession);

router.post('/close', protect, closeCashSession);

export default router;
