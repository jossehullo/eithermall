import express from 'express';

import {
  getExpenseReport,
  getSalesReport,
  getPurchaseReport,
  getPaymentReport,
  getStockReport,
  getProfitReport,
  getZReport,
  getProductReport,
} from '../controllers/reportController.js';

import { getCashSessionHistory } from '../controllers/cashSessionController.js';
import { protect } from '../middleware/authMiddleware.js';

/**
 * Reports permission middleware
 *
 * reports.view is the master Reports permission.
 * The individual permission controls access to the specific report.
 *
 * Therefore a staff user needs BOTH:
 *   1. reports.view
 *   2. The individual report permission
 *
 * Admins automatically have access.
 */
const requireReportPermission = permission => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        message: 'Not authorized',
      });
    }

    // Admins automatically have access.
    if (req.user.role === 'admin' || req.user.isAdmin === true) {
      return next();
    }

    // reports.view is the master Reports switch.
    if (!req.user.permissions?.includes('reports.view')) {
      return res.status(403).json({
        message: 'Access denied: Missing permission "reports.view"',
      });
    }

    // Individual report permission.
    if (!req.user.permissions?.includes(permission)) {
      return res.status(403).json({
        message: `Access denied: Missing permission "${permission}"`,
      });
    }

    next();
  };
};

const router = express.Router();

router.get(
  '/expenses',
  protect,
  requireReportPermission('reports.expenditure.view'),
  getExpenseReport
);

router.get(
  '/sales',
  protect,
  requireReportPermission('reports.sales.view'),
  getSalesReport
);

router.get(
  '/purchases',
  protect,
  requireReportPermission('reports.purchases.view'),
  getPurchaseReport
);
router.get(
  '/products',
  protect,
  requireReportPermission('reports.product.view'),
  getProductReport
);
router.get(
  '/payments',
  protect,
  (req, res, next) => {
    const source = String(req.query.source || '').trim();

    if (source === 'SUPPLIER_PAYMENT') {
      return requireReportPermission('reports.supplierPayments.view')(req, res, next);
    }

    return requireReportPermission('reports.customerPayments.view')(req, res, next);
  },
  getPaymentReport
);

router.get(
  '/stock',
  protect,
  requireReportPermission('reports.stock.view'),
  getStockReport
);

router.get(
  '/profit',
  protect,
  requireReportPermission('reports.profit.view'),
  getProfitReport
);

router.get(
  '/z-report',
  protect,
  requireReportPermission('reports.zReport.view'),
  getZReport
);

router.get(
  '/cash-till',
  protect,
  requireReportPermission('reports.cashTill.view'),
  getCashSessionHistory
);

export default router;
