'use client';

import Link from 'next/link';

import { Pencil, Trash2 } from 'lucide-react';

import { Product } from '@/types/product';

interface Props {
  product: Product;
  onDelete: (product: Product) => void;
}

export default function ProductRowActions({ product, onDelete }: Props) {
  return (
    <div className="flex items-center justify-end gap-2">
      <Link
        href={`/backoffice/products/${product._id}/edit`}
        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-gray-300 hover:bg-gray-100"
        title="Edit Product"
      >
        <Pencil size={18} />
      </Link>

      <button
        type="button"
        onClick={() => onDelete(product)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-red-300 text-red-500 hover:bg-red-50"
        title="Delete Product"
      >
        <Trash2 size={18} />
      </button>
    </div>
  );
}
