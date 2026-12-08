'use client';

import { useState } from 'react';

import {
  StockAdjustmentFormData,
  StockAdjustmentReason,
  StockAdjustmentType,
} from '@/types/stockAdjustment';

import { Product } from '@/types/product';

type Props = {
  products: Product[];
  loading: boolean;
  loadingProducts: boolean;
  onSearch: (search: string) => void;
  onSubmit: (data: StockAdjustmentFormData) => void;
};

export default function StockAdjustmentForm({
  products,
  loading,
  loadingProducts,
  onSearch,
  onSubmit,
}: Props) {
  const [productSearch, setProductSearch] = useState('');
  const [productId, setProductId] = useState('');
  const [type, setType] = useState<StockAdjustmentType>('INCREASE');
  const [quantity, setQuantity] = useState<number | ''>('');
  const [unit, setUnit] = useState('');
  const [reason, setReason] = useState<StockAdjustmentReason>('PHYSICAL_COUNT');
  const [notes, setNotes] = useState('');

  const selectedProduct = products.find(product => product._id === productId);

  const availableUnits = selectedProduct
    ? selectedProduct.packagingOptions?.map(pkg => pkg.name) || []
    : [];

  function handleProductChange(id: string) {
    setProductId(id);

    setUnit('');

    const product = products.find(item => item._id === id);

    if (!product) {
      setProductId('');
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!productId) {
      alert('Please select a product.');
      return;
    }

    if (!quantity || quantity <= 0) {
      alert('Adjustment quantity must be greater than zero.');
      return;
    }

    if (!unit) {
      alert('Please select a unit.');
      return;
    }

    onSubmit({
      productId,
      type,
      quantity: Number(quantity),
      unit,
      reason,
      notes,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        {/* Product */}

        <div className="md:col-span-2">
          <label className="mb-2 block font-medium">Product *</label>

          <div className="relative">
            <input
              type="text"
              value={productSearch}
              onChange={e => {
                const value = e.target.value;

                setProductSearch(value);
                setProductId('');

                onSearch(value);
              }}
              placeholder="Search product by name, SKU or barcode..."
              className="w-full rounded-lg border px-4 py-3"
              disabled={loading}
            />

            {productSearch && !selectedProduct && (
              <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border bg-white shadow-lg">
                {loadingProducts ? (
                  <div className="p-4 text-sm text-gray-500">Searching products...</div>
                ) : products.length === 0 ? (
                  <div className="p-4 text-sm text-gray-500">No products found.</div>
                ) : (
                  products.map(product => (
                    <button
                      key={product._id}
                      type="button"
                      onClick={() => {
                        handleProductChange(product._id);
                        setProductSearch(product.name);
                      }}
                      className="block w-full border-b px-4 py-3 text-left hover:bg-gray-50"
                    >
                      <div className="font-medium">{product.name}</div>

                      <div className="text-sm text-gray-500">
                        {product.sku && `SKU: ${product.sku}`}
                        {product.barcode && ` • Barcode: ${product.barcode}`}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Current Stock */}

        {selectedProduct && (
          <div className="md:col-span-2 rounded-lg bg-gray-50 p-4">
            <p className="text-sm text-gray-500">Current Stock</p>

            <p className="mt-1 text-2xl font-bold">
              {selectedProduct.stock} {selectedProduct.baseUnitName || 'piece'}
            </p>
          </div>
        )}

        {/* Adjustment Type */}

        <div>
          <label className="mb-2 block font-medium">Adjustment Type *</label>

          <select
            value={type}
            onChange={e => setType(e.target.value as StockAdjustmentType)}
            className="w-full rounded-lg border px-4 py-3"
          >
            <option value="INCREASE">Increase Stock</option>

            <option value="DECREASE">Decrease Stock</option>
          </select>
        </div>

        {/* Quantity */}

        <div>
          <label className="mb-2 block font-medium">Quantity *</label>

          <input
            type="number"
            min="0"
            step="any"
            value={quantity}
            onChange={e =>
              setQuantity(e.target.value === '' ? '' : Number(e.target.value))
            }
            placeholder="Enter quantity"
            className="w-full rounded-lg border px-4 py-3"
            required
          />
        </div>

        {/* Unit */}

        <div>
          <label className="mb-2 block font-medium">Unit *</label>

          <select
            value={unit}
            onChange={e => setUnit(e.target.value)}
            className="w-full rounded-lg border px-4 py-3"
            disabled={!selectedProduct}
            required
          >
            <option value="" disabled>
              Select unit
            </option>

            {availableUnits.map(packagingUnit => (
              <option key={packagingUnit} value={packagingUnit}>
                {packagingUnit}
              </option>
            ))}
          </select>
        </div>

        {/* Reason */}

        <div>
          <label className="mb-2 block font-medium">Reason *</label>

          <select
            value={reason}
            onChange={e => setReason(e.target.value as StockAdjustmentReason)}
            className="w-full rounded-lg border px-4 py-3"
          >
            <option value="PHYSICAL_COUNT">Physical Count</option>

            <option value="DAMAGED">Damaged</option>

            <option value="LOST">Lost / Missing</option>

            <option value="FOUND">Found</option>

            <option value="OPENING_STOCK">Opening Stock</option>

            <option value="OTHER">Other</option>
          </select>
        </div>

        {/* Notes */}

        <div className="md:col-span-2">
          <label className="mb-2 block font-medium">Notes</label>

          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            rows={4}
            placeholder="Explain the reason for this adjustment..."
            className="w-full rounded-lg border px-4 py-3"
          />
        </div>

        {/* Buttons */}

        <div className="md:col-span-2 flex gap-3">
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Save Adjustment'}
          </button>

          <button
            type="button"
            onClick={() => history.back()}
            className="rounded-lg bg-gray-600 px-6 py-3 text-white hover:bg-gray-700"
          >
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}
