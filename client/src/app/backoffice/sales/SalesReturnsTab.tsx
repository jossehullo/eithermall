'use client';

import { useState } from 'react';
import { searchSalesForReturn, processSalesReturn } from '@/services/saleService';

export default function SalesReturnsTab() {
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [sale, setSale] = useState<any>(null);
  const [error, setError] = useState('');
  const [selectedItems, setSelectedItems] = useState<any>({});
  async function handleSearch() {
    if (!search.trim()) return;

    try {
      setLoading(true);
      setError('');

      const result = await searchSalesForReturn(search);

      console.log(result);

      setSale(result);
    } catch (err: any) {
      setSale(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function toggleItem(index: number) {
    setSelectedItems((prev: any) => {
      const copy = { ...prev };

      if (copy[index]) {
        delete copy[index];
      } else {
        copy[index] = {
          selected: true,
          quantity: 1,
        };
      }

      return copy;
    });
  }

  function updateQuantity(index: number, quantity: number) {
    setSelectedItems((prev: any) => ({
      ...prev,
      [index]: {
        ...prev[index],
        quantity,
      },
    }));
  }

  async function handleProcessReturn() {
    try {
      const items = Object.entries(selectedItems).map(([index, value]: any) => {
        const saleItem = sale.items[Number(index)];

        return {
          index: Number(index),
          quantity: value.quantity,
          quantityInBaseUnits: value.quantity * (saleItem.piecesPerUnit || 1),
        };
      });

      await processSalesReturn({
        saleId: sale._id,
        items,
      });

      alert('Return processed successfully.');

      setSale(null);
      setSearch('');
      setSelectedItems({});
    } catch (err: any) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-6">
      {/* Search Card */}
      <div className="rounded-lg border bg-white p-6">
        <div className="mb-4">
          <h2 className="text-xl font-semibold">Sales Returns</h2>

          <p className="text-sm text-gray-500">
            Search an invoice to begin processing a return.
          </p>
        </div>

        <div className="flex gap-3">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Invoice Number..."
            className="flex-1 rounded-md border px-4 py-2"
          />

          <button
            onClick={handleSearch}
            disabled={loading}
            className="rounded-md bg-blue-600 px-6 py-2 text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {loading ? 'Searching...' : 'Search'}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-red-600">
            {error}
          </div>
        )}
      </div>
      {/* Results */}
      {!sale ? (
        <div className="rounded-lg border bg-white p-10 text-center text-gray-500">
          Search an invoice to display returnable items.
        </div>
      ) : (
        <div className="rounded-lg border bg-white">
          <div className="border-b px-6 py-4">
            <h3 className="text-lg font-semibold">Invoice {sale.invoiceNumber}</h3>

            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <strong>Customer:</strong> {sale.customer?.name || 'Walk-in'}
              </div>

              <div>
                <strong>Cashier:</strong> {sale.cashier?.username || '-'}
              </div>

              <div>
                <strong>Date:</strong> {new Date(sale.saleDate).toLocaleString()}
              </div>

              <div>
                <strong>Total:</strong> KSh {(sale.totalAmount ?? 0).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-center">Return</th>

                  <th className="px-4 py-3 text-left">Product</th>

                  <th className="px-4 py-3 text-center">UOM</th>

                  <th className="px-4 py-3 text-center">Sold Qty</th>

                  <th className="px-4 py-3 text-right">Unit Price</th>

                  <th className="px-4 py-3 text-center">Return Qty</th>
                </tr>
              </thead>

              <tbody>
                {sale.items?.map((item: any, index: number) => (
                  <tr key={index} className="border-t hover:bg-gray-50">
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={!!selectedItems[index]}
                        onChange={() => toggleItem(index)}
                      />
                    </td>

                    <td className="px-4 py-3">{item.product?.name}</td>

                    <td className="px-4 py-3 text-center">{item.unit}</td>

                    <td className="px-4 py-3 text-center">{item.quantity}</td>

                    <td className="px-4 py-3 text-right">
                      KSh {item.sellingPrice.toLocaleString()}
                    </td>

                    <td className="px-4 py-3 text-center">
                      <input
                        type="number"
                        min={1}
                        max={item.quantity}
                        value={selectedItems[index]?.quantity ?? ''}
                        disabled={!selectedItems[index]}
                        onChange={e => updateQuantity(index, Number(e.target.value))}
                        className="w-20 rounded border px-2 py-1 text-center disabled:bg-gray-100"
                      />
                    </td>
                  </tr>
                ))}

                {sale.items?.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-500">
                      No items found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t px-6 py-4 flex justify-end">
            <button
              onClick={handleProcessReturn}
              disabled={Object.keys(selectedItems).length === 0}
              className="rounded-md bg-red-600 px-6 py-2 text-white hover:bg-red-700 disabled:opacity-50"
            >
              Process Return
            </button>
          </div>
        </div>
      )}{' '}
    </div>
  );
}
