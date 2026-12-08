// server/routes/productRoutes.js

import express from 'express';

import { uploadProduct } from '../middleware/upload.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

import {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../controllers/productController.js';

const router = express.Router();

/* =====================================
   PUBLIC ROUTES
===================================== */

// Get all products
router.get('/', getProducts);

// Get single product
router.get('/:id', getProduct);

/* =====================================
   ADMIN ROUTES
===================================== */

// Create product
router.post('/', protect, adminOnly, uploadProduct.single('image'), createProduct);

// Update product
router.put('/:id', protect, adminOnly, uploadProduct.single('image'), updateProduct);

// Delete product
router.delete('/:id', protect, adminOnly, deleteProduct);

export default router;
