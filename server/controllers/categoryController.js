import Category from '../models/Category.js';
import Product from '../models/Product.js';

/* =====================================
   GET ALL CATEGORIES
===================================== */

export const getCategories = async (req, res) => {
  try {
    const categories = await Category.find().sort({
      sortOrder: 1,
      name: 1,
    });

    res.json(categories);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch categories.',
    });
  }
};

/* =====================================
   GET SINGLE CATEGORY
===================================== */

export const getCategory = async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        message: 'Category not found.',
      });
    }

    res.json(category);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch category.',
    });
  }
};

/* =====================================
   CREATE CATEGORY
===================================== */

export const createCategory = async (req, res) => {
  try {
    const { name } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        message: 'Category name is required.',
      });
    }

    const exists = await Category.findOne({
      name: {
        $regex: `^${name.trim()}$`,
        $options: 'i',
      },
    });

    if (exists) {
      return res.status(400).json({
        message: 'Category already exists.',
      });
    }

    // Find the current highest sort order
    const lastCategory = await Category.findOne().sort({ sortOrder: -1 });

    const nextSortOrder = lastCategory ? lastCategory.sortOrder + 1 : 1;

    const category = await Category.create({
      name: name.trim(),
      sortOrder: nextSortOrder,
      createdBy: req.user?._id || null,
    });

    res.status(201).json(category);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to create category.',
    });
  }
};

/* =====================================
   UPDATE CATEGORY
===================================== */

export const updateCategory = async (req, res) => {
  try {
    const { name, active, sortOrder } = req.body;

    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        message: 'Category not found.',
      });
    }

    /* Prevent duplicate category names */

    if (name) {
      const existing = await Category.findOne({
        _id: { $ne: req.params.id },
        name: {
          $regex: `^${name.trim()}$`,
          $options: 'i',
        },
      });

      if (existing) {
        return res.status(400).json({
          message: 'Another category with that name already exists.',
        });
      }

      category.name = name.trim();
    }

    if (active !== undefined) {
      category.active = active;
    }

    if (sortOrder !== undefined) {
      category.sortOrder = sortOrder;
    }

    await category.save();

    res.json(category);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to update category.',
    });
  }
};

/* =====================================
   DEACTIVATE CATEGORY
===================================== */

export const deactivateCategory = async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        message: 'Category not found.',
      });
    }

    category.active = false;

    await category.save();

    res.json({
      message: 'Category deactivated.',
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to deactivate category.',
    });
  }
};

/* =====================================
   DELETE CATEGORY
===================================== */

export const deleteCategory = async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        message: 'Category not found.',
      });
    }

    const productsUsingCategory = await Product.countDocuments({
      category: category.name,
    });

    if (productsUsingCategory > 0) {
      return res.status(400).json({
        message: 'Cannot delete category because products are using it.',
      });
    }

    await category.deleteOne();

    res.json({
      message: 'Category deleted.',
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to delete category.',
    });
  }
};
