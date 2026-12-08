'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import CategoryTable from '@/components/backoffice/categories/CategoryTable';
import DeleteCategoryDialog from '@/components/backoffice/categories/DeleteCategoryDialog';

import { getCategories, deleteCategory } from '@/services/categoryService';

import { Category } from '@/types/category';

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function loadCategories() {
    try {
      setLoading(true);

      const data = await getCategories();

      setCategories(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCategories();
  }, []);

  function handleDelete(category: Category) {
    setSelectedCategory(category);
    setDeleteOpen(true);
  }

  async function confirmDelete() {
    if (!selectedCategory) return;

    try {
      setDeleting(true);

      await deleteCategory(selectedCategory._id);

      setDeleteOpen(false);
      setSelectedCategory(null);

      loadCategories();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete category.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Categories</h1>

          <p className="text-gray-500 mt-1">Manage product categories.</p>
        </div>
      </div>

      <CategoryTable categories={categories} loading={loading} onDeleted={handleDelete} />

      <DeleteCategoryDialog
        open={deleteOpen}
        category={selectedCategory}
        deleting={deleting}
        onClose={() => {
          setDeleteOpen(false);
          setSelectedCategory(null);
        }}
        onConfirm={confirmDelete}
      />
    </>
  );
}
