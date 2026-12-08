'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';

type Props = {
  data: any;
};

export default function SalesInvoicesTab({ data }: Props) {
  const [search, setSearch] = useState('');

  const { user } = useAuth();

  const canEditSales =
    user?.role === 'admin' || user?.permissions?.includes('sales.edit') === true;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const sales = Array.isArray(data?.sales) ? data.sales : [];

  const filteredSales = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return sales;
    }

    return sales.filter((sale: any) => {
      const invoiceNumber = String(sale.invoiceNumber || '').toLowerCase();

      const customerName = String(sale.customer?.name || 'Walk-in').toLowerCase();

      return invoiceNumber.includes(query) || customerName.includes(query);
    });
  }, [sales, search]);

  return (
    <div className="rounded-lg border bg-white">
      {/* HEADER */}

      <div className="border-b px-6 py-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Sales Invoices</h2>

            <p className="mt-1 text-sm text-gray-500">Invoices for the selected date.</p>
          </div>

          <div className="w-full md:max-w-sm">
            <label htmlFor="sales-invoice-search" className="sr-only">
              Search invoices
            </label>

            <input
              id="sales-invoice-search"
              type="text"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search invoice or customer..."
              className="w-full rounded-lg border px-4 py-2.5 outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* SUMMARY */}

      <div className="border-b bg-gray-50 px-6 py-4">
        <div className="text-sm text-gray-500">Matching Invoices</div>

        <div className="mt-1 text-xl font-semibold">{filteredSales.length}</div>
      </div>

      {/* TABLE */}

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left">Invoice</th>

              <th className="px-6 py-3 text-left">Customer</th>

              <th className="px-6 py-3 text-center">Items</th>

              <th className="px-6 py-3 text-right">Total</th>

              <th className="px-6 py-3 text-right">Paid</th>

              <th className="px-6 py-3 text-right">Balance</th>

              <th className="px-6 py-3 text-center">Action</th>
            </tr>
          </thead>

          <tbody>
            {filteredSales.length > 0 ? (
              filteredSales.map((sale: any) => (
                <tr key={sale._id} className="border-t hover:bg-gray-50">
                  <td className="px-6 py-3 font-medium">{sale.invoiceNumber}</td>

                  <td className="px-6 py-3">{sale.customer?.name || 'Walk-in'}</td>

                  <td className="px-6 py-3 text-center">{sale.items?.length || 0}</td>

                  <td className="px-6 py-3 text-right">
                    KSh{' '}
                    {Number(sale.totalAmount || 0).toLocaleString('en-KE', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>

                  <td className="px-6 py-3 text-right text-green-600">
                    KSh{' '}
                    {Number(sale.amountPaid || 0).toLocaleString('en-KE', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>

                  <td className="px-6 py-3 text-right text-red-600">
                    KSh{' '}
                    {Number(sale.balance || 0).toLocaleString('en-KE', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>

                  <td className="px-6 py-3">
                    <div className="flex justify-center gap-2">
                      <Link
                        href={`/backoffice/sales/${sale._id}`}
                        className="rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-700"
                      >
                        View
                      </Link>

                      {(() => {
                        console.log('Invoice date fields:', {
                          invoice: sale.invoiceNumber,
                          saleDate: sale.saleDate,
                          createdAt: sale.createdAt,
                        });
                        const rawDate = sale.saleDate ?? sale.createdAt;
                        const saleDate = rawDate ? new Date(rawDate) : null;

                        if (saleDate) {
                          saleDate.setHours(0, 0, 0, 0);
                        }

                        const isSameDay =
                          saleDate !== null &&
                          !Number.isNaN(saleDate.getTime()) &&
                          saleDate.getTime() === today.getTime();

                        const canEditThisSale = canEditSales && isSameDay;

                        return canEditThisSale ? (
                          <button
                            type="button"
                            disabled={!canEditThisSale}
                            onClick={() => {
                              if (canEditThisSale) {
                                window.location.href = `/backoffice/sales/edit/${sale._id}`;
                              }
                            }}
                            title={
                              !canEditSales
                                ? 'You do not have permission to edit sales.'
                                : !isSameDay
                                  ? 'Previous-day sales cannot be edited.'
                                  : 'Edit sale'
                            }
                            className={
                              canEditThisSale
                                ? 'rounded bg-amber-500 px-3 py-1 text-white hover:bg-amber-600'
                                : 'cursor-not-allowed rounded bg-gray-300 px-3 py-1 text-gray-500'
                            }
                          >
                            Edit
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            title={
                              !canEditSales
                                ? 'You do not have permission to edit sales.'
                                : 'Previous-day sales cannot be edited.'
                            }
                            className="cursor-not-allowed rounded bg-gray-300 px-3 py-1 text-gray-500"
                          >
                            Edit
                          </button>
                        );
                      })()}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="py-8 text-center text-gray-500">
                  {search.trim()
                    ? `No invoices match "${search}".`
                    : 'No invoices found.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
