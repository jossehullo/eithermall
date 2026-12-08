'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import CategoryForm from '@/components/backoffice/categories/CategoryForm';
import { createCategory } from '@/services/categoryService';

export default function NewCategoryPage() {
  const router = useRouter();

  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: { name: string }) {
    try {
      setSaving(true);

      await createCategory(values);

      router.push('/backoffice/categories');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to create category.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-bold mb-2">New Category</h1>

      <p className="text-gray-500 mb-8">Create a product category.</p>

      <CategoryForm
        onSubmit={handleSubmit}
        loading={saving}
        submitLabel="Create Category"
      />
    </div>
  );
}
