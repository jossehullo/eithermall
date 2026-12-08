'use client';

import { useEffect, useMemo, useState } from 'react';

import { API_BASE_URL } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

/* ============================================================
   TYPES
============================================================ */

interface StockRow {
  productId: string;
  productName: string;
  sku?: string;
  barcode?: string;
  baseUnitName?: string;

  quantityOnHand: number;
  buyingPrice: number;
  stockValue: number;
  reorderLevel: number;
  lowStock: boolean;

  receivedQuantity: number;
  receivedBaseQuantity: number;

  soldQuantity: number;
  soldBaseQuantity: number;

  purchaseValue: number;
  salesValue: number;
}

interface StockSummary {
  productCount: number;
  totalUnits: number;
  totalStockValue: number;
  lowStockCount: number;
}

interface StockReport {
  from: string | null;
  to: string | null;
  summary: StockSummary;
  stock: StockRow[];
}

/* ============================================================
   HELPERS
============================================================ */

function getLocalDateString() {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function formatMoney(value: number) {
  return `KSh ${Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    maximumFractionDigits: 2,
  });
}

function formatDate(value?: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/* ============================================================
   PAGE
============================================================ */

export default function StockReportPage() {
  const { user, loading: authLoading, hasPermission } = useAuth();

  /* ============================================================
     PERMISSION
  ============================================================ */

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canView =
    isAdmin || (hasPermission('reports.view') && hasPermission('reports.stock.view'));
  /* ============================================================
     STATE
  ============================================================ */

  const [from, setFrom] = useState(getLocalDateString());
  const [to, setTo] = useState(getLocalDateString());

  const [search, setSearch] = useState('');

  const [report, setReport] = useState<StockReport | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  /* ============================================================
     LOAD REPORT
  ============================================================ */

  async function generateReport() {
    try {
      setLoading(true);
      setError('');

      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

      const params = new URLSearchParams();

      if (from) {
        params.set('from', from);
      }

      if (to) {
        params.set('to', to);
      }

      if (search.trim()) {
        params.set('search', search.trim());
      }

      const response = await fetch(`${API_BASE_URL}/reports/stock?${params.toString()}`, {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message || 'Failed to generate stock report.');
      }

      setReport(data);
    } catch (err: any) {
      console.error('Stock report error:', err);

      setError(err?.message || 'Failed to generate stock report.');

      setReport(null);
    } finally {
      setLoading(false);
    }
  }

  /* ============================================================
     INITIAL LOAD
  ============================================================ */

  useEffect(() => {
    if (!authLoading && canView) {
      generateReport();
    }
  }, [authLoading, canView]);

  /* ============================================================
     DATE PRESETS
  ============================================================ */

  function setToday() {
    const date = getLocalDateString();

    setFrom(date);
    setTo(date);
  }

  function setLast7Days() {
    const end = new Date();
    const start = new Date();

    start.setDate(end.getDate() - 6);

    setFrom(
      `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(start.getDate()).padStart(2, '0')}`
    );

    setTo(
      `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(end.getDate()).padStart(2, '0')}`
    );
  }

  function setLast30Days() {
    const end = new Date();
    const start = new Date();

    start.setDate(end.getDate() - 29);

    setFrom(
      `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(start.getDate()).padStart(2, '0')}`
    );

    setTo(
      `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(end.getDate()).padStart(2, '0')}`
    );
  }

  function setThisMonth() {
    const now = new Date();

    const start = new Date(now.getFullYear(), now.getMonth(), 1);

    setFrom(
      `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(start.getDate()).padStart(2, '0')}`
    );

    setTo(getLocalDateString());
  }

  /* ============================================================
     PRINT
  ============================================================ */

  function printReport() {
    window.print();
  }

  /* ============================================================
     FILTERED STOCK
  ============================================================ */

  const filteredStock = useMemo(() => {
    if (!report?.stock) {
      return [];
    }

    const value = search.trim().toLowerCase();

    if (!value) {
      return report.stock;
    }

    return report.stock.filter(item => {
      return (
        item.productName?.toLowerCase().includes(value) ||
        item.sku?.toLowerCase().includes(value) ||
        item.barcode?.toLowerCase().includes(value)
      );
    });
  }, [report, search]);

  /* ============================================================
     SUMMARY
  ============================================================ */

  const summary = report?.summary;

  /* ============================================================
     PERMISSION CHECK
  ============================================================ */

  if (authLoading) {
    return <div className="rounded-xl border bg-white p-8 text-center">Loading...</div>;
  }

  if (!canView) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center text-red-700">
        <h2 className="text-lg font-semibold">Access denied</h2>

        <p className="mt-2 text-sm">
          You do not have permission to view the stock report.
        </p>
      </div>
    );
  }

  /* ============================================================
     RENDER
  ============================================================ */

  return (
    <div className="space-y-6">
      {/* ========================================================
          HEADER
      ======================================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Stock Report</h1>

          <p className="mt-1 text-gray-500">
            Current inventory position and stock movement for the selected period.
          </p>
        </div>

        <button
          type="button"
          onClick={printReport}
          className="rounded-lg bg-gray-900 px-5 py-2.5 font-medium text-white hover:bg-gray-800 print:hidden"
        >
          Print / Save PDF
        </button>
      </div>

      {/* ========================================================
          FILTERS
      ======================================================== */}

      <div className="rounded-xl border bg-white p-5 shadow-sm print:hidden">
        {/* PRESETS */}

        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={setToday}
            className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
          >
            Today
          </button>

          <button
            type="button"
            onClick={setLast7Days}
            className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
          >
            Last 7 Days
          </button>

          <button
            type="button"
            onClick={setLast30Days}
            className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
          >
            Last 30 Days
          </button>

          <button
            type="button"
            onClick={setThisMonth}
            className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
          >
            This Month
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {/* FROM */}

          <div>
            <label className="mb-2 block text-sm font-medium">From</label>

            <input
              type="date"
              value={from}
              onChange={e => setFrom(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
            />
          </div>

          {/* TO */}

          <div>
            <label className="mb-2 block text-sm font-medium">To</label>

            <input
              type="date"
              value={to}
              onChange={e => setTo(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
            />
          </div>

          {/* SEARCH */}

          <div>
            <label className="mb-2 block text-sm font-medium">Product</label>

            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search product, SKU or barcode..."
              className="w-full rounded-lg border px-4 py-3"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={generateReport}
            disabled={loading}
            className="rounded-lg bg-black px-6 py-3 font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Generating...' : 'Generate Report'}
          </button>
        </div>
      </div>

      {/* ========================================================
          ERROR
      ======================================================== */}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* ========================================================
          REPORT HEADER / PERIOD
      ======================================================== */}

      {report && (
        <>
          <div className="hidden print:block">
            <h1 className="text-2xl font-bold">Stock Report</h1>

            <p className="mt-1 text-sm text-gray-600">
              Period: {formatDate(report.from)} — {formatDate(report.to)}
            </p>
          </div>

          {/* ====================================================
              SUMMARY CARDS
          ==================================================== */}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* PRODUCTS */}

            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Products</p>

              <p className="mt-2 text-2xl font-bold">
                {formatNumber(summary?.productCount || 0)}
              </p>

              <p className="mt-1 text-xs text-gray-500">Products in report</p>
            </div>

            {/* UNITS */}

            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Units On Hand</p>

              <p className="mt-2 text-2xl font-bold">
                {formatNumber(summary?.totalUnits || 0)}
              </p>

              <p className="mt-1 text-xs text-gray-500">Base units currently in stock</p>
            </div>

            {/* STOCK VALUE */}

            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Stock Value</p>

              <p className="mt-2 text-2xl font-bold">
                {formatMoney(summary?.totalStockValue || 0)}
              </p>

              <p className="mt-1 text-xs text-gray-500">Based on current buying price</p>
            </div>

            {/* LOW STOCK */}

            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Low Stock</p>

              <p className="mt-2 text-2xl font-bold">
                {formatNumber(summary?.lowStockCount || 0)}
              </p>

              <p className="mt-1 text-xs text-gray-500">
                Products at or below reorder level
              </p>
            </div>
          </div>

          {/* ====================================================
              STOCK TABLE
          ==================================================== */}

          <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b p-5 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold">Inventory Position</h2>

                <p className="text-sm text-gray-500">
                  {filteredStock.length} product
                  {filteredStock.length === 1 ? '' : 's'}
                </p>
              </div>

              <div className="text-sm text-gray-500">
                {formatDate(report.from)} — {formatDate(report.to)}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-[1400px] w-full text-sm">
                <thead className="bg-gray-50 text-left">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Product</th>

                    <th className="px-4 py-3 font-semibold">SKU</th>

                    <th className="px-4 py-3 font-semibold">Unit</th>

                    <th className="px-4 py-3 text-right font-semibold">On Hand</th>

                    <th className="px-4 py-3 text-right font-semibold">Buying Price</th>

                    <th className="px-4 py-3 text-right font-semibold">Stock Value</th>

                    <th className="px-4 py-3 text-right font-semibold">Reorder</th>

                    <th className="px-4 py-3 text-right font-semibold">Received</th>

                    <th className="px-4 py-3 text-right font-semibold">Sold</th>

                    <th className="px-4 py-3 text-right font-semibold">Purchase Value</th>

                    <th className="px-4 py-3 text-right font-semibold">Sales Value</th>

                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {loading ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-12 text-center text-gray-500">
                        Loading stock report...
                      </td>
                    </tr>
                  ) : filteredStock.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-12 text-center text-gray-500">
                        No stock records found.
                      </td>
                    </tr>
                  ) : (
                    filteredStock.map(item => (
                      <tr key={item.productId} className="hover:bg-gray-50">
                        {/* PRODUCT */}

                        <td className="px-4 py-3">
                          <div className="font-medium">{item.productName}</div>

                          {item.barcode && (
                            <div className="text-xs text-gray-500">
                              Barcode: {item.barcode}
                            </div>
                          )}
                        </td>

                        {/* SKU */}

                        <td className="px-4 py-3 text-gray-600">{item.sku || '—'}</td>

                        {/* BASE UNIT */}

                        <td className="px-4 py-3">{item.baseUnitName || '—'}</td>

                        {/* ON HAND */}

                        <td className="px-4 py-3 text-right font-semibold">
                          {formatNumber(item.quantityOnHand)}
                        </td>

                        {/* BUYING PRICE */}

                        <td className="px-4 py-3 text-right">
                          {formatMoney(item.buyingPrice)}
                        </td>

                        {/* STOCK VALUE */}

                        <td className="px-4 py-3 text-right font-medium">
                          {formatMoney(item.stockValue)}
                        </td>

                        {/* REORDER */}

                        <td className="px-4 py-3 text-right">
                          {item.reorderLevel > 0 ? formatNumber(item.reorderLevel) : '—'}
                        </td>

                        {/* RECEIVED */}

                        <td className="px-4 py-3 text-right">
                          <div>{formatNumber(item.receivedQuantity)}</div>

                          {item.receivedBaseQuantity !== item.receivedQuantity && (
                            <div className="text-xs text-gray-500">
                              Base: {formatNumber(item.receivedBaseQuantity)}
                            </div>
                          )}
                        </td>

                        {/* SOLD */}

                        <td className="px-4 py-3 text-right">
                          <div>{formatNumber(item.soldQuantity)}</div>

                          {item.soldBaseQuantity !== item.soldQuantity && (
                            <div className="text-xs text-gray-500">
                              Base: {formatNumber(item.soldBaseQuantity)}
                            </div>
                          )}
                        </td>

                        {/* PURCHASE VALUE */}

                        <td className="px-4 py-3 text-right">
                          {formatMoney(item.purchaseValue)}
                        </td>

                        {/* SALES VALUE */}

                        <td className="px-4 py-3 text-right">
                          {formatMoney(item.salesValue)}
                        </td>

                        {/* STATUS */}

                        <td className="px-4 py-3">
                          {item.lowStock ? (
                            <span className="inline-flex rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700">
                              Low Stock
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                              Normal
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>

                {/* TABLE TOTAL */}

                {filteredStock.length > 0 && (
                  <tfoot className="border-t bg-gray-50 font-semibold">
                    <tr>
                      <td colSpan={3} className="px-4 py-3">
                        Total
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatNumber(
                          filteredStock.reduce(
                            (sum, item) => sum + Number(item.quantityOnHand || 0),
                            0
                          )
                        )}
                      </td>

                      <td />

                      <td className="px-4 py-3 text-right">
                        {formatMoney(
                          filteredStock.reduce(
                            (sum, item) => sum + Number(item.stockValue || 0),
                            0
                          )
                        )}
                      </td>

                      <td />

                      <td className="px-4 py-3 text-right">
                        {formatNumber(
                          filteredStock.reduce(
                            (sum, item) =>
                              sum +
                              Number(
                                item.receivedBaseQuantity || item.receivedQuantity || 0
                              ),
                            0
                          )
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatNumber(
                          filteredStock.reduce(
                            (sum, item) =>
                              sum +
                              Number(item.soldBaseQuantity || item.soldQuantity || 0),
                            0
                          )
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatMoney(
                          filteredStock.reduce(
                            (sum, item) => sum + Number(item.purchaseValue || 0),
                            0
                          )
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatMoney(
                          filteredStock.reduce(
                            (sum, item) => sum + Number(item.salesValue || 0),
                            0
                          )
                        )}
                      </td>

                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* ====================================================
              REPORT FOOTER
          ==================================================== */}

          <div className="hidden print:block">
            <div className="mt-6 border-t pt-4 text-xs text-gray-500">
              <p>Stock Report generated on {new Date().toLocaleString('en-GB')}</p>

              <p className="mt-1">
                Stock value is calculated using the current product buying price.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
