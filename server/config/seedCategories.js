// server/config/seedCategories.js

import Category from '../models/Category.js';

const DEFAULT_CATEGORIES = [
  {
    name: 'Household',
    sortOrder: 1,
  },
  {
    name: 'Accessories',
    sortOrder: 2,
  },
  {
    name: 'Stationery',
    sortOrder: 3,
  },
  {
    name: 'Beauty & Personal Care',
    sortOrder: 4,
  },
  {
    name: 'Electronics',
    sortOrder: 5,
  },
];

export async function seedCategories() {
  try {
    const count = await Category.countDocuments();

    if (count > 0) {
      console.log('📁 Categories already seeded.');
      return;
    }

    await Category.insertMany(DEFAULT_CATEGORIES);

    console.log('✅ Default Categories Seeded');
  } catch (err) {
    console.error('❌ Category Seed Error:', err.message);
  }
}
