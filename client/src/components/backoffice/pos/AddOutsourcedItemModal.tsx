'use client';

import { useState } from 'react';
import type { InvoiceItem } from '@/types/product';

interface Props {
  open: boolean;
  onClose: () => void;
  onAdd: (item: InvoiceItem) => void;
}

export default function AddOutsourcedItemModal({ open, onClose, onAdd }: Props) {
  const [name, setName] = useState('');
  const [buyingPrice, setBuyingPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [supplierName, setSupplierName] = useState('');

  if (!open) return null;

  const addItem = () => {
    if (!name.trim()) return;

    const bp = Number(buyingPrice) || 0;
    const sp = Number(sellingPrice) || 0;

    const item: InvoiceItem = {
      _id: `OUT-${Date.now()}`,

      productCode: 'OUTSOURCED',

      name,

      stock: 999999,

      sellingPrice: sp,
      buyingPrice: bp,

      priceInput: sp.toString(),

      defaultSaleUnit: 'PCS',
      selectedUOM: 'PCS',

      packagingOptions: [],

      quantity: 1,

      discount: 0,
      discountInput: '',

      lineTotal: sp,

      outsourced: true,

      supplierId: '',
      supplierName,
    };

    onAdd(item);

    setName('');
    setBuyingPrice('');
    setSellingPrice('');
    setSupplierName('');

    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-lg p-6">
        <h2 className="text-lg font-semibold mb-5">Add Outsourced Item</h2>

        <div className="space-y-4">
          <div>
            <label className="block text-sm mb-1">Item Name</label>

            <input
              className="w-full border rounded px-3 py-2"
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-sm mb-1">Supplier</label>

            <input
              className="w-full border rounded px-3 py-2"
              value={supplierName}
              onChange={e => setSupplierName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm mb-1">Buying Price</label>

              <input
                type="number"
                className="w-full border rounded px-3 py-2"
                value={buyingPrice}
                onChange={e => setBuyingPrice(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm mb-1">Selling Price</label>

              <input
                type="number"
                className="w-full border rounded px-3 py-2"
                value={sellingPrice}
                onChange={e => setSellingPrice(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 border rounded">
            Cancel
          </button>

          <button onClick={addItem} className="px-4 py-2 bg-blue-600 text-white rounded">
            Add Item
          </button>
        </div>
      </div>
    </div>
  );
}
