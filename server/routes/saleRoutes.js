import express from 'express';

import {
  getSales,
  createSale,
  getNextInvoiceNumber,
  getDailySalesOverview,
  getSaleById,
  updateSale,
  searchSalesForReturn,
  processSalesReturn,
  syncOfflineSale,
} from '../controllers/saleController.js';
import {
  protect,
  protectPOS,
  protectPOSSync,
  protectSalesAction,
  requirePermission,
} from '../middleware/authMiddleware.js';
const router = express.Router();

/* =====================================
   SALES ROUTES
===================================== */

// Daily sales overview
router.get('/daily', protect, requirePermission('sales.view'), getDailySalesOverview);

// Generate next invoice number
router.get(
  '/next-invoice',
  protect,
  requirePermission('sales.create'),
  getNextInvoiceNumber
);

// Search invoice for return
router.get(
  '/search-returns',
  protect,
  requirePermission('sales.return'),
  searchSalesForReturn
);

// Process sales return
router.post(
  '/process-return',
  protect,
  requirePermission('sales.return'),
  processSalesReturn
);

// Get sales history
router.get('/', protect, requirePermission('sales.view'), getSales);

router.get('/pos-history', protectPOS, requirePermission('sales.view'), getSales);
// Get single sale
router.get('/:id', protect, requirePermission('sales.view'), getSaleById);

// Edit sale
router.put('/:id', protectSalesAction, requirePermission('sales.edit'), updateSale);

// Create sale - Web Backoffice POS
router.post('/', protectSalesAction, requirePermission('sales.create'), createSale);

// Sync offline POS sale
router.post(
  '/sync-offline',
  protectPOSSync,
  requirePermission('sales.create'),
  syncOfflineSale
);
export default router;
