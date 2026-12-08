'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface Props {
  initialValues?: {
    name: string;
  };

  loading?: boolean;

  submitLabel?: string;

  onSubmit: (values: { name: string }) => void | Promise<void>;
}

export default function CategoryForm({
  initialValues,
  loading = false,
  submitLabel = 'Save Category',
  onSubmit,
}: Props) {
  const router = useRouter();

  const [name, setName] = useState(initialValues?.name || '');

  function submit(e: React.FormEvent) {
    e.preventDefault();

    if (!name.trim()) {
      alert('Category name is required.');
      return;
    }

    onSubmit({
      name: name.trim(),
    });
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-xl shadow p-8 space-y-6">
      <div>
        <label className="block mb-2 font-medium">Category Name</label>

        <input
          value={name}
          onChange={e => setName(e.target.value)}
          className="w-full border rounded-lg px-4 py-3"
          placeholder="Example: Household"
        />
      </div>

      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={() => router.push('/backoffice/categories')}
          className="border border-gray-300 px-6 py-3 rounded-lg hover:bg-gray-100 transition"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={loading}
          className="bg-black text-white px-6 py-3 rounded-lg hover:bg-gray-800 disabled:opacity-50 transition"
        >
          {loading ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
