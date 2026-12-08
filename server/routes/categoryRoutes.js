import express from 'express';

import {
  getCategories,
  getCategory,
  createCategory,
  updateCategory,
  deleteCategory,
  deactivateCategory,
} from '../controllers/categoryController.js';

import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

/* =========================================
   PUBLIC
========================================= */

// Get all categories
router.get('/', getCategories);

// Get single category
router.get('/:id', getCategory);

/* =========================================
   ADMIN
========================================= */

// Create category
router.post('/', protect, adminOnly, createCategory);

// Update category
router.put('/:id', protect, adminOnly, updateCategory);

// Deactivate category
router.patch('/:id/deactivate', protect, adminOnly, deactivateCategory);

// Delete category
router.delete('/:id', protect, adminOnly, deleteCategory);

export default router;
