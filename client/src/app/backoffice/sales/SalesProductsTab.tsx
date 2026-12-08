'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

type Props = {
  items: any[];
};

type ProductRow = {
  key: string;
  invoice: string;
  product: string;
  sku: string;
  barcode: string;
  unit: string;
  quantity: number;
  sellingPrice: number;
  lineTotal: number;
  saleId: string;
};

export default function SalesProductsTab({ items }: Props) {
  const [search, setSearch] = useState('');

  /*
   * =====================================
   * BUILD PRODUCT ROWS
   * =====================================
   */

  const rows = useMemo<ProductRow[]>(() => {
    if (!Array.isArray(items)) {
      return [];
    }

    const result: ProductRow[] = [];

    items.forEach((sale: any) => {
      (sale.items || []).forEach((item: any, index: number) => {
        const productName = item.product?.name ?? '-';

        const sku = item.product?.sku ?? '';

        const barcode = item.product?.barcode ?? '';

        result.push({
          key: `${sale._id}-${item._id || index}`,
          invoice: sale.invoiceNumber || sale.saleNumber || '-',
          product: productName,
          sku,
          barcode,
          unit: item.unit || '-',
          quantity: Number(item.quantity || 0),
          sellingPrice: Number(item.sellingPrice || 0),
          lineTotal: Number(item.lineTotal || 0),
          saleId: sale._id,
        });
      });
    });

    return result;
  }, [items]);

  /*
   * =====================================
   * FILTER BY PRODUCT / SKU / BARCODE
   * =====================================
   */

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return rows;
    }

    return rows.filter(row => {
      return (
        row.product.toLowerCase().includes(query) ||
        row.sku.toLowerCase().includes(query) ||
        row.barcode.toLowerCase().includes(query)
      );
    });
  }, [rows, search]);

  /*
   * =====================================
   * TOTAL FILTERED QUANTITY
   * =====================================
   */

  const filteredQuantity = useMemo(() => {
    return filteredRows.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
  }, [filteredRows]);

  /*
   * =====================================
   * TOTAL FILTERED VALUE
   * =====================================
   */

  const filteredValue = useMemo(() => {
    return filteredRows.reduce((sum, row) => sum + Number(row.lineTotal || 0), 0);
  }, [filteredRows]);

  return (
    <div className="rounded-lg border bg-white">
      {/* =================================
          HEADER
      ================================= */}

      <div className="border-b px-6 py-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Sold Products</h2>

            <p className="mt-1 text-sm text-gray-500">
              Products sold on the selected date.
            </p>
          </div>

          {/* SEARCH */}

          <div className="w-full md:max-w-sm">
            <label htmlFor="sold-products-search" className="sr-only">
              Search sold products
            </label>

            <input
              id="sold-products-search"
              type="text"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search product, SKU or barcode..."
              className="w-full rounded-lg border px-4 py-2.5 outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* =================================
          FILTER SUMMARY
      ================================= */}

      <div className="grid gap-4 border-b bg-gray-50 px-6 py-4 sm:grid-cols-3">
        <div>
          <div className="text-xs text-gray-500">Matching Lines</div>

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
            {filteredValue.toLocaleString('en-KE', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
        </div>
      </div>

      {/* =================================
          TABLE
      ================================= */}

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left">Invoice</th>

              <th className="px-4 py-3 text-left">Product</th>

              <th className="px-4 py-3 text-center">UOM</th>

              <th className="px-4 py-3 text-center">Qty</th>

              <th className="px-4 py-3 text-right">Price</th>

              <th className="px-4 py-3 text-right">Total</th>

              <th className="px-4 py-3 text-center">Action</th>
            </tr>
          </thead>

          <tbody>
            {filteredRows.length > 0 ? (
              filteredRows.map(row => (
                <tr key={row.key} className="border-t hover:bg-gray-50">
                  <td className="px-4 py-3">{row.invoice}</td>

                  <td className="px-4 py-3">
                    <div className="font-medium">{row.product}</div>

                    {(row.sku || row.barcode) && (
                      <div className="mt-1 text-xs text-gray-500">
                        {row.sku && `SKU: ${row.sku}`}
                        {row.sku && row.barcode && ' · '}
                        {row.barcode && `Barcode: ${row.barcode}`}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 text-center">{row.unit}</td>

                  <td className="px-4 py-3 text-center font-semibold">
                    {row.quantity.toLocaleString('en-KE', {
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
                  {search.trim()
                    ? `No sold products match "${search}".`
                    : 'No products sold.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
