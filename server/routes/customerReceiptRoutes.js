import express from 'express';

import {
  getNextReceiptNumber,
  getCustomerOpenInvoices,
  getCustomerReceipts,
  getCustomerReceiptById,
  createCustomerReceipt,
  voidCustomerReceipt,
} from '../controllers/customerReceiptController.js';

const router = express.Router();

// Next receipt number
router.get('/next-number', getNextReceiptNumber);

// Open invoices belonging to a customer
router.get('/customer/:customerId/open-invoices', getCustomerOpenInvoices);

// All customer receipts
router.get('/', getCustomerReceipts);

// Single customer receipt
router.get('/:id', getCustomerReceiptById);

// Create/post customer receipt
router.post('/', createCustomerReceipt);

// Void customer receipt
router.put('/:id/void', voidCustomerReceipt);

export default router;
