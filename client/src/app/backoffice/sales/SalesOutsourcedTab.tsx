'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';

type Props = {
  items: any[];
};

type OutsourcedRow = {
  key: string;
  saleId: string;
  invoiceNumber: string;
  name: string;
  quantity: number;
  buyingPrice: number;
  sellingPrice: number;
  lineTotal: number;
};

export default function SalesOutsourcedTab({ items }: Props) {
  const [search, setSearch] = useState('');

  const rows = useMemo<OutsourcedRow[]>(() => {
    if (!Array.isArray(items)) {
      return [];
    }

    return items.map((item: any, index: number) => ({
      key: `${item.saleId || 'sale'}-${
        item.invoiceNumber || 'invoice'
      }-${item.name || 'item'}-${index}`,

      saleId: String(item.saleId || ''),

      invoiceNumber: String(item.invoiceNumber || '-'),

      name: String(item.name || '-'),

      quantity: Number(item.quantity || 0),

      buyingPrice: Number(item.buyingPrice || 0),

      sellingPrice: Number(item.sellingPrice || 0),

      lineTotal: Number(item.lineTotal || 0),
    }));
  }, [items]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return rows;
    }

    return rows.filter(row => {
      return (
        row.name.toLowerCase().includes(query) ||
        row.invoiceNumber.toLowerCase().includes(query)
      );
    });
  }, [rows, search]);

  const filteredQuantity = useMemo(() => {
    return filteredRows.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
  }, [filteredRows]);

  const filteredSalesValue = useMemo(() => {
    return filteredRows.reduce((sum, row) => sum + Number(row.lineTotal || 0), 0);
  }, [filteredRows]);

  const filteredBuyingValue = useMemo(() => {
    return filteredRows.reduce(
      (sum, row) => sum + Number(row.quantity || 0) * Number(row.buyingPrice || 0),
      0
    );
  }, [filteredRows]);

  const filteredProfit = filteredSalesValue - filteredBuyingValue;

  if (!rows.length) {
    return (
      <div className="rounded-lg border bg-white">
        <div className="border-b px-6 py-4">
          <h2 className="text-lg font-semibold">Outsourced Items</h2>

          <p className="mt-1 text-sm text-gray-500">
            Outsourced items sold on the selected date.
          </p>
        </div>

        <div className="p-8 text-center text-gray-500">No outsourced items sold.</div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-white">
      {/* HEADER */}

      <div className="border-b px-6 py-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Outsourced Items</h2>

            <p className="mt-1 text-sm text-gray-500">
              Outsourced items sold on the selected date.
            </p>
          </div>

          <div className="w-full md:max-w-sm">
            <input
              type="text"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search item or invoice..."
              className="w-full rounded-lg border px-4 py-2.5 outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* SUMMARY */}

      <div className="grid gap-4 border-b bg-gray-50 px-6 py-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="text-xs text-gray-500">Matching Items</div>

          <div className="mt-1 text-lg font-semibold">{filteredRows.length}</div>
        </div>

        <div>
          <div className="text-xs text-gray-500">Quantity Sold</div>

          <div className="mt-1 text-lg font-semibold">
            {filteredQuantity.toLocaleString('en-KE', {
              maximumFractionDigits: 2,
            })}
          </div>
        </div>

        <div>
          <div className="text-xs text-gray-500">Sales Value</div>

          <div className="mt-1 text-lg font-semibold">
            KSh{' '}
            {filteredSalesValue.toLocaleString('en-KE', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
        </div>

        <div>
          <div className="text-xs text-gray-500">Profit</div>

          <div
            className={`mt-1 text-lg font-semibold ${
              filteredProfit >= 0 ? 'text-green-600' : 'text-red-600'
            }`}
          >
            KSh{' '}
            {filteredProfit.toLocaleString('en-KE', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
        </div>
      </div>

      {/* TABLE */}

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left">Invoice</th>

              <th className="px-4 py-3 text-left">Item</th>

              <th className="px-4 py-3 text-center">Qty</th>

              <th className="px-4 py-3 text-right">Buying Price</th>

              <th className="px-4 py-3 text-right">Selling Price</th>

              <th className="px-4 py-3 text-right">Total</th>

              <th className="px-4 py-3 text-center">Action</th>
            </tr>
          </thead>

          <tbody>
            {filteredRows.length > 0 ? (
              filteredRows.map(row => (
                <tr key={row.key} className="border-t hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">{row.invoiceNumber}</td>

                  <td className="px-4 py-3">{row.name}</td>

                  <td className="px-4 py-3 text-center font-semibold">
                    {row.quantity.toLocaleString('en-KE', {
                      maximumFractionDigits: 2,
                    })}
                  </td>

                  <td className="px-4 py-3 text-right">
                    KSh{' '}
                    {row.buyingPrice.toLocaleString('en-KE', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>

                  <td className="px-4 py-3 text-right">
                    KSh{' '}
                    {row.sellingPrice.toLocaleString('en-KE', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>

                  <td className="px-4 py-3 text-right font-medium">
                    KSh{' '}
                    {row.lineTotal.toLocaleString('en-KE', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>

                  <td className="px-4 py-3 text-center">
                    <Link
                      href={`/backoffice/sales/${row.saleId}`}
                      className="rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-700"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="py-8 text-center text-gray-500">
                  No outsourced items match "{search}".
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
