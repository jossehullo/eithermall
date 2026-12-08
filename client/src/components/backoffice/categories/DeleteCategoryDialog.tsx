'use client';

import { Category } from '@/types/category';

interface Props {
  open: boolean;
  category: Category | null;
  deleting: boolean;

  onClose: () => void;
  onConfirm: () => void;
}

export default function DeleteCategoryDialog({
  open,
  category,
  deleting,
  onClose,
  onConfirm,
}: Props) {
  if (!open || !category) return null;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <h2 className="text-xl font-bold text-red-600">Delete Category</h2>

        <p className="mt-4 text-gray-700">Are you sure you want to delete</p>

        <p className="font-bold text-lg mt-1">"{category.name}"?</p>

        <p className="text-sm text-gray-500 mt-3">This action cannot be undone.</p>

        <div className="flex justify-end gap-3 mt-8">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg border hover:bg-gray-100"
          >
            Cancel
          </button>

          <button
            onClick={onConfirm}
            disabled={deleting}
            className="px-5 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
          >
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
