'use client';

import Link from 'next/link';
import { Pencil, Trash2 } from 'lucide-react';

import { Category } from '@/types/category';

interface Props {
  category: Category;
  onDelete: (category: Category) => void;
}

export default function CategoryRowActions({ category, onDelete }: Props) {
  return (
    <div className="flex items-center justify-end gap-2">
      <Link
        href={`/backoffice/categories/${category._id}/edit`}
        className="inline-flex items-center justify-center rounded-md border border-gray-300 p-2 hover:bg-gray-100 transition"
        title="Edit Category"
      >
        <Pencil className="h-4 w-4" />
      </Link>

      <button
        type="button"
        onClick={() => onDelete(category)}
        className="inline-flex items-center justify-center rounded-md border border-red-300 bg-red-50 p-2 text-red-600 hover:bg-red-100 transition"
        title="Delete Category"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}
