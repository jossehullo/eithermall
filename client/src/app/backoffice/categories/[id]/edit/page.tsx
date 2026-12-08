'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import CategoryForm from '@/components/backoffice/categories/CategoryForm';

import { getCategory, updateCategory } from '@/services/categoryService';

export default function EditCategoryPage() {
  const params = useParams();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [category, setCategory] = useState<{
    name: string;
  } | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const data = await getCategory(params.id as string);

        setCategory({
          name: data.name,
        });
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [params.id]);

  async function handleSubmit(values: { name: string }) {
    try {
      setSaving(true);

      await updateCategory(params.id as string, values);

      router.push('/backoffice/categories');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update category.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="p-10">Loading category...</div>;

  if (!category) return <div className="p-10">Category not found.</div>;

  return (
    <div className="max-w-2xl mx-auto py-8">
      <h1 className="text-3xl font-bold mb-6">Edit Category</h1>

      <CategoryForm
        initialValues={category}
        loading={saving}
        onSubmit={handleSubmit}
        submitLabel="Save Changes"
      />
    </div>
  );
}
