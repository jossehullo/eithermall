'use client';

import { useEffect, useState } from 'react';

import { getPurchaseReport } from '@/services/reportService';
import { useAuth } from '@/context/AuthContext';
import { API_BASE_URL } from '@/lib/api';

type Supplier = {
  _id: string;
  name: string;
  supplierCode?: string;
};

type PaymentMethod = {
  _id: string;
  name: string;
  type: string;
  active: boolean;
};

type PurchaseReport = {
  summary: {
    purchaseCount: number;
    totalPurchases: number;
    totalPaid: number;
    totalOutstanding: number;
    totalReturns: number;
    netPurchases: number;
  };

  paymentSummary: {
    paymentMethodName: string;
    paymentMethodType: string;
    amount: number;
    count: number;
  }[];

  purchasedProducts: {
    productId: string;
    productName: string;
    sku: string;
    barcode: string;
    quantity: number;
    baseQuantity: number;
    purchaseValue: number;
  }[];

  returnAdjustments: any[];

  purchases: any[];
};

function money(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function firstDayOfMonth() {
  const d = new Date();

  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

function dateText(value: string) {
  const [year, month, day] = value.split('-').map(Number);

  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function PurchaseReportPage() {
  const { user } = useAuth();

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canView =
    isAdmin ||
    (user?.permissions?.includes('reports.view') === true &&
      user?.permissions?.includes('reports.purchases.view') === true);
  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(today());

  const [supplierSearch, setSupplierSearch] = useState('');
  const [supplierResults, setSupplierResults] = useState<Supplier[]>([]);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);

  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);

  const [report, setReport] = useState<PurchaseReport | null>(null);

  const [loading, setLoading] = useState(false);
  const [searchingSuppliers, setSearchingSuppliers] = useState(false);
  const [error, setError] = useState('');

  function getHeaders() {
    const token = localStorage.getItem('token');

    return token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : {};
  }

  async function loadPaymentMethods() {
    try {
      const response = await fetch(`${API_BASE_URL}/payment-methods`, {
        headers: getHeaders(),
      });

      if (!response.ok) return;

      const data = await response.json();

      setPaymentMethods(Array.isArray(data) ? data : data.paymentMethods || []);
    } catch (err) {
      console.error(err);
    }
  }

  async function searchSuppliers(value: string) {
    setSupplierSearch(value);

    if (value.trim().length < 2) {
      setSupplierResults([]);
      return;
    }

    try {
      setSearchingSuppliers(true);

      const response = await fetch(
        `${API_BASE_URL}/suppliers?search=${encodeURIComponent(value.trim())}&limit=20`,
        {
          headers: getHeaders(),
        }
      );

      if (!response.ok) {
        setSupplierResults([]);
        return;
      }

      const data = await response.json();

      const suppliers = Array.isArray(data) ? data : data.suppliers || [];

      setSupplierResults(suppliers);
    } catch (err) {
      console.error(err);
      setSupplierResults([]);
    } finally {
      setSearchingSuppliers(false);
    }
  }

  async function generateReport() {
    try {
      setLoading(true);
      setError('');

      const data = await getPurchaseReport({
        from,
        to,
        supplierId: selectedSupplier?._id,
        paymentMethodId: paymentMethodId || undefined,
      });

      setReport(data);
    } catch (err: any) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to generate purchase report.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPaymentMethods();
    generateReport();
  }, []);

  function selectSupplier(supplier: Supplier) {
    setSelectedSupplier(supplier);
    setSupplierSearch(supplier.name);
    setSupplierResults([]);
  }

  function clearSupplier() {
    setSelectedSupplier(null);
    setSupplierSearch('');
    setSupplierResults([]);
  }

  function setTodayRange() {
    const d = today();

    setFrom(d);
    setTo(d);
  }

  function setThisMonth() {
    setFrom(firstDayOfMonth());
    setTo(today());
  }

  function setLast7Days() {
    const end = new Date();
    const start = new Date();

    start.setDate(end.getDate() - 6);

    setFrom(start.toISOString().slice(0, 10));
    setTo(end.toISOString().slice(0, 10));
  }

  function printReport() {
    window.print();
  }

  if (!canView) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center text-red-700">
        You do not have permission to view reports.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold">Purchase Report</h1>

          <p className="mt-1 text-gray-500">
            Purchases and supplier purchasing activity.
          </p>
        </div>

        <button
          type="button"
          onClick={printReport}
          className="rounded-lg bg-gray-900 px-5 py-2.5 font-medium text-white print:hidden"
        >
          Print / Save PDF
        </button>
      </div>

      {/* FILTERS */}

      <div className="rounded-xl border bg-white p-5 shadow-sm print:hidden">
        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={setTodayRange}
            className="rounded-lg border px-4 py-2 text-sm"
          >
            Today
          </button>

          <button
            type="button"
            onClick={setLast7Days}
            className="rounded-lg border px-4 py-2 text-sm"
          >
            Last 7 Days
          </button>

          <button
            type="button"
            onClick={setThisMonth}
            className="rounded-lg border px-4 py-2 text-sm"
          >
            This Month
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-4">
          <div>
            <label className="mb-2 block text-sm font-medium">From</label>

            <input
              type="date"
              value={from}
              onChange={e => setFrom(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">To</label>

            <input
              type="date"
              value={to}
              onChange={e => setTo(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
            />
          </div>

          {/* SUPPLIER SEARCH */}

          <div className="relative">
            <label className="mb-2 block text-sm font-medium">Supplier</label>

            <div className="flex gap-2">
              <input
                type="text"
                value={supplierSearch}
                onChange={e => searchSuppliers(e.target.value)}
                placeholder="Search supplier..."
                className="w-full rounded-lg border px-4 py-3"
              />

              {selectedSupplier && (
                <button
                  type="button"
                  onClick={clearSupplier}
                  className="rounded-lg border px-3 text-sm"
                >
                  Clear
                </button>
              )}
            </div>

            {selectedSupplier && (
              <div className="mt-2 text-xs text-gray-500">
                Selected: <strong>{selectedSupplier.name}</strong>
                {selectedSupplier.supplierCode
                  ? ` (${selectedSupplier.supplierCode})`
                  : ''}
              </div>
            )}

            {supplierSearch.trim().length >= 2 && !selectedSupplier && (
              <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border bg-white shadow-lg">
                {searchingSuppliers ? (
                  <div className="p-3 text-sm text-gray-500">Searching suppliers...</div>
                ) : supplierResults.length > 0 ? (
                  supplierResults.map(supplier => (
                    <button
                      key={supplier._id}
                      type="button"
                      onClick={() => selectSupplier(supplier)}
                      className="block w-full border-b px-4 py-3 text-left text-sm hover:bg-gray-50"
                    >
                      <div className="font-medium">{supplier.name}</div>

                      {supplier.supplierCode && (
                        <div className="text-xs text-gray-500">
                          {supplier.supplierCode}
                        </div>
                      )}
                    </button>
                  ))
                ) : (
                  <div className="p-3 text-sm text-gray-500">No suppliers found.</div>
                )}
              </div>
            )}
          </div>

          {/* PAYMENT */}

          <div>
            <label className="mb-2 block text-sm font-medium">Payment Method</label>

            <select
              value={paymentMethodId}
              onChange={e => setPaymentMethodId(e.target.value)}
              className="w-full rounded-lg border bg-white px-4 py-3"
            >
              <option value="">All Methods</option>

              {paymentMethods.map(method => (
                <option key={method._id} value={method._id}>
                  {method.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={generateReport}
            disabled={loading}
            className="rounded-lg bg-blue-600 px-6 py-2.5 font-medium text-white disabled:opacity-50"
          >
            {loading ? 'Generating...' : 'Generate Report'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700 print:hidden">
          {error}
        </div>
      )}

      {/* REPORT */}

      <div className="rounded-xl border bg-white p-6 shadow-sm print:border-0 print:p-0 print:shadow-none">
        <div className="border-b pb-5 text-center">
          <h2 className="text-2xl font-bold">EITHERMALL</h2>

          <h3 className="mt-1 text-xl font-semibold">Purchase Report</h3>

          <p className="mt-2 text-sm text-gray-600">
            Period: {dateText(from)} — {dateText(to)}
          </p>

          {selectedSupplier && (
            <p className="text-sm text-gray-600">Supplier: {selectedSupplier.name}</p>
          )}
        </div>

        {loading && !report ? (
          <div className="p-10 text-center text-gray-500">Generating report...</div>
        ) : report ? (
          <div className="mt-6 space-y-8">
            {/* SUMMARY */}

            <section>
              <h4 className="mb-3 text-lg font-semibold">Purchase Summary</h4>

              <div className="grid gap-4 md:grid-cols-5">
                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Purchases</div>
                  <div className="mt-1 text-xl font-bold">
                    {report.summary.purchaseCount}
                  </div>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Total Purchases</div>
                  <div className="mt-1 text-xl font-bold">
                    KSh {money(report.summary.totalPurchases)}
                  </div>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Paid</div>
                  <div className="mt-1 text-xl font-bold">
                    KSh {money(report.summary.totalPaid)}
                  </div>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Outstanding</div>
                  <div className="mt-1 text-xl font-bold">
                    KSh {money(report.summary.totalOutstanding)}
                  </div>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Net Purchases</div>
                  <div className="mt-1 text-xl font-bold">
                    KSh {money(report.summary.netPurchases)}
                  </div>
                </div>
              </div>
            </section>

            {/* PURCHASED PRODUCTS */}

            <section>
              <h4 className="mb-3 text-lg font-semibold">Purchased Products</h4>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left">Product</th>
                      <th className="px-4 py-3 text-left">SKU / Barcode</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Base Qty</th>
                      <th className="px-4 py-3 text-right">Purchase Value</th>
                    </tr>
                  </thead>

                  <tbody>
                    {report.purchasedProducts.map(item => (
                      <tr key={String(item.productId)} className="border-t">
                        <td className="px-4 py-3">{item.productName}</td>

                        <td className="px-4 py-3">{item.sku || item.barcode || '—'}</td>

                        <td className="px-4 py-3 text-right">{item.quantity}</td>

                        <td className="px-4 py-3 text-right">{item.baseQuantity}</td>

                        <td className="px-4 py-3 text-right font-semibold">
                          KSh {money(item.purchaseValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* TRANSACTIONS */}

            <section>
              <h4 className="mb-3 text-lg font-semibold">Purchase Transactions</h4>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-3 text-left">Purchase</th>
                      <th className="px-3 py-3 text-left">Date</th>
                      <th className="px-3 py-3 text-left">Supplier</th>
                      <th className="px-3 py-3 text-right">Total</th>
                      <th className="px-3 py-3 text-right">Paid</th>
                      <th className="px-3 py-3 text-right">Balance</th>
                      <th className="px-3 py-3 text-left">Recorded By</th>
                    </tr>
                  </thead>

                  <tbody>
                    {report.purchases.map(purchase => (
                      <tr key={purchase._id} className="border-t">
                        <td className="px-3 py-3">{purchase.purchaseNumber}</td>

                        <td className="px-3 py-3">
                          {new Date(purchase.purchaseDate).toLocaleDateString('en-GB')}
                        </td>

                        <td className="px-3 py-3">{purchase.supplier?.name || '—'}</td>

                        <td className="px-3 py-3 text-right">
                          KSh {money(purchase.totalAmount)}
                        </td>

                        <td className="px-3 py-3 text-right">
                          KSh {money(purchase.amountPaid)}
                        </td>

                        <td className="px-3 py-3 text-right">
                          KSh {money(purchase.balance)}
                        </td>

                        <td className="px-3 py-3">
                          {purchase.createdBy?.username || 'Unknown'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : null}
      </div>
    </div>
  );
}
