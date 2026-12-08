'use client';

import { Product } from '@/types/product';

interface Props {
  open: boolean;
  product: Product | null;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export default function DeleteProductDialog({
  open,
  product,
  deleting,
  onClose,
  onConfirm,
}: Props) {
  if (!open || !product) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="border-b px-6 py-4">
          <h2 className="text-xl font-bold">Delete Product</h2>
        </div>

        <div className="space-y-3 px-6 py-5">
          <p>Are you sure you want to permanently delete:</p>

          <div className="rounded-lg border bg-gray-50 p-4">
            <p className="font-semibold">{product.name}</p>

            <p className="text-sm text-gray-500">
              Barcode: {product.barcode || 'No barcode'}
            </p>

            <p className="text-sm text-gray-500">Category: {product.category}</p>
          </div>

          <p className="text-sm text-red-600">This action cannot be undone.</p>
        </div>

        <div className="flex justify-end gap-3 border-t px-6 py-4">
          <button
            onClick={onClose}
            disabled={deleting}
            className="rounded-lg border px-4 py-2 hover:bg-gray-100"
          >
            Cancel
          </button>

          <button
            onClick={onConfirm}
            disabled={deleting}
            className="rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:opacity-60"
          >
            {deleting ? 'Deleting...' : 'Delete Product'}
          </button>
        </div>
      </div>
    </div>
  );
}
