import express from 'express';

import {
  getPaymentMethods,
  createPaymentMethod,
  updatePaymentMethod,
  togglePaymentMethod,
} from '../controllers/paymentMethodController.js';

const router = express.Router();

router.get('/', getPaymentMethods);

router.post('/', createPaymentMethod);

router.put('/:id', updatePaymentMethod);

router.patch('/:id/status', togglePaymentMethod);

export default router;
