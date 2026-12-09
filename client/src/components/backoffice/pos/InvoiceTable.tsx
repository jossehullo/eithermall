'use client';

import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';

import { PackagingOption, InvoiceItem } from '@/types/product';
interface InvoiceTableProps {
  selectedProduct: any;
  items: InvoiceItem[];
  setItems: React.Dispatch<React.SetStateAction<InvoiceItem[]>>;

  readOnly?: boolean;
}

export default function InvoiceTable({
  selectedProduct,
  items,
  setItems,
  readOnly = false,
}: InvoiceTableProps) {
  const { hasPermission } = useAuth();

  const canOverridePrice = hasPermission('pos.priceOverride');
  // Add product whenever ProductSearch selects one
  useEffect(() => {
    if (!selectedProduct) return;

    setItems(previous => {
      const existing = previous.find(x => x._id === selectedProduct._id);

      if (existing) {
        const updated = previous.map(item => {
          if (item._id !== selectedProduct._id) return item;

          const qty = item.quantity + 1;

          return {
            ...item,
            quantity: qty,
            lineTotal: qty * item.sellingPrice - item.discount,
          };
        });

        return updated;
      }

      return [
        ...previous,
        {
          _id: selectedProduct._id,
          productCode: selectedProduct.productCode,
          name: selectedProduct.name,

          defaultSaleUnit: selectedProduct.defaultSaleUnit || 'PCS',
          selectedUOM: selectedProduct.defaultSaleUnit || 'PCS',

          packagingOptions: selectedProduct.packagingOptions || [],

          sellingPrice: Number(
            selectedProduct.packagingOptions?.find(
              (p: PackagingOption) =>
                p.name === (selectedProduct.defaultSaleUnit || 'PCS')
            )?.price ??
              selectedProduct.sellingPrice ??
              0
          ),

          priceInput: String(
            Number(
              selectedProduct.packagingOptions?.find(
                (p: PackagingOption) =>
                  p.name === (selectedProduct.defaultSaleUnit || 'PCS')
              )?.price ??
                selectedProduct.sellingPrice ??
                0
            )
          ),
          stock: selectedProduct.stock,

          quantity: 1,
          quantityInput: '1',

          discount: 0,
          discountInput: '0',

          lineTotal: Number(
            selectedProduct.packagingOptions?.find(
              (p: PackagingOption) =>
                p.name === (selectedProduct.defaultSaleUnit || 'PCS')
            )?.price ??
              selectedProduct.sellingPrice ??
              0
          ),
        },
      ];
    });
  }, [selectedProduct]);

  const changeQuantity = (id: string, value: string) => {
    setItems(previous =>
      previous.map(item => {
        if (item._id !== id) return item;

        if (value === '') {
          return {
            ...item,
            quantityInput: '',
          };
        }

        const quantity = Number(value);

        return {
          ...item,
          quantityInput: value,
          quantity,
          lineTotal: quantity * item.sellingPrice - item.discount,
        };
      })
    );
  };

  const finishQuantityEdit = (id: string) => {
    setItems(previous =>
      previous.map(item => {
        if (item._id !== id) return item;

        if (item.quantityInput === '') {
          return {
            ...item,
            quantity: 0,
            quantityInput: '0',
            lineTotal: -item.discount,
          };
        }

        return item;
      })
    );
  };

  const changeDiscount = (id: string, value: string) => {
    setItems(previous =>
      previous.map(item => {
        if (item._id !== id) return item;

        const discount = value === '' ? 0 : Number(value);

        return {
          ...item,
          discountInput: value,
          discount,
          lineTotal: item.quantity * item.sellingPrice - discount,
        };
      })
    );
  };

  const changeUOM = (id: string, uom: string) => {
    setItems(previous =>
      previous.map(item => {
        if (item._id !== id) return item;

        const selected = item.packagingOptions.find(p => p.name === uom);

        const newPrice = selected ? Number(selected.price) : item.sellingPrice;

        return {
          ...item,
          selectedUOM: uom,
          sellingPrice: newPrice,
          priceInput: String(newPrice),
          lineTotal: item.quantity * newPrice - item.discount,
        };
      })
    );
  };

  const changePrice = (id: string, value: string) => {
    setItems(previous =>
      previous.map(item => {
        if (item._id !== id) return item;

        const price = value === '' ? 0 : Number(value);

        return {
          ...item,
          priceInput: value,
          sellingPrice: price,
          lineTotal: item.quantity * price - item.discount,
        };
      })
    );
  };

  const removeItem = (id: string) => {
    setItems(previous => previous.filter(item => item._id !== id));
  };

  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);

  return (
    <div className="bg-white rounded-lg shadow p-3 sm:p-6 mb-6 min-w-0">
      <h2 className="font-semibold text-lg mb-4">Invoice Items</h2>

      <div className="w-full overflow-x-auto overscroll-x-contain">
        <table className="w-full min-w-[850px] border text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="border p-2 text-left">Code</th>
              <th className="border p-2 text-left">Product</th>
              <th className="border p-2 text-center">UOM</th>
              <th className="border p-2 text-center">Qty</th>
              <th className="border p-2 text-right">Price</th>
              <th className="border p-2 text-right">Discount</th>
              <th className="border p-2 text-right">Total</th>
              <th className="border p-2 text-center"></th>
            </tr>
          </thead>

          <tbody>
            {items.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center py-8 text-gray-500">
                  No products selected.
                </td>
              </tr>
            )}

            {items.map(item => (
              <tr key={item._id}>
                <td className="border p-2">{item.productCode}</td>

                <td className="border p-2">{item.name}</td>

                <td className="border p-2">
                  <select
                    value={item.selectedUOM}
                    onChange={e => changeUOM(item._id, e.target.value)}
                    disabled={readOnly}
                    className="border rounded px-2 py-1 w-full"
                  >
                    {item.packagingOptions.map(option => (
                      <option key={option.name} value={option.name}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="border p-2 text-center">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.quantityInput ?? ''}
                    onChange={e => changeQuantity(item._id, e.target.value)}
                    onBlur={() => finishQuantityEdit(item._id)}
                    disabled={readOnly}
                    className="border rounded px-2 py-1 w-20 text-center"
                  />
                </td>

                <td className="border p-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.priceInput ?? ''}
                    onChange={e => changePrice(item._id, e.target.value)}
                    disabled={readOnly || !canOverridePrice}
                    className="border rounded px-2 py-1 w-24 text-right"
                  />
                </td>

                <td className="border p-2 text-right">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.discountInput ?? ''}
                    onChange={e => changeDiscount(item._id, e.target.value)}
                    disabled={readOnly}
                    className="border rounded px-2 py-1 w-24 text-right"
                  />
                </td>

                <td className="border p-2 text-right font-semibold">
                  {item.lineTotal.toLocaleString()}
                </td>

                <td className="border p-2 text-center">
                  <button
                    onClick={() => removeItem(item._id)}
                    disabled={readOnly}
                    className="text-red-600 hover:text-red-800"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end mt-5">
        <div className="text-xl font-bold">Subtotal: KSh {subtotal.toLocaleString()}</div>
      </div>
    </div>
  );
}
