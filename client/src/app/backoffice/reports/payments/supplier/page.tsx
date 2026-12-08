'use client';

import { useEffect, useState } from 'react';

import { getPaymentReport } from '@/services/reportService';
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

export default function SupplierPaymentReportPage() {
  const { user } = useAuth();

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canView =
    isAdmin ||
    (user?.permissions?.includes('reports.view') === true &&
      user?.permissions?.includes('reports.supplierPayments.view') === true);

  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(today());

  const [supplierSearch, setSupplierSearch] = useState('');

  const [supplierResults, setSupplierResults] = useState<Supplier[]>([]);

  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);

  const [paymentMethodId, setPaymentMethodId] = useState('');

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);

  const [report, setReport] = useState<any>(null);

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

      const data = await getPaymentReport({
        from,
        to,
        paymentMethodId: paymentMethodId || undefined,
        supplierId: selectedSupplier?._id || undefined,
        source: 'SUPPLIER_PAYMENT',
      });

      setReport(data);
    } catch (err: any) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to generate supplier payment report.'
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
          <h1 className="text-3xl font-bold">Supplier Payment Report</h1>

          <p className="mt-1 text-gray-500">Payments made to suppliers.</p>
        </div>

        <button
          type="button"
          onClick={printReport}
          className="rounded-lg bg-gray-900 px-5 py-2.5 font-medium text-white print:hidden"
        >
          Print / Save PDF
        </button>
      </div>

      <div className="rounded-xl border bg-white p-5 shadow-sm print:hidden">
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

          {/* PAYMENT METHOD */}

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
            className="rounded-lg bg-blue-600 px-6 py-2.5 font-medium text-white"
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

      <div className="rounded-xl border bg-white p-6 shadow-sm print:border-0 print:p-0 print:shadow-none">
        <div className="border-b pb-5 text-center">
          <h2 className="text-2xl font-bold">EITHERMALL</h2>

          <h3 className="mt-1 text-xl font-semibold">Supplier Payment Report</h3>

          <p className="mt-2 text-sm text-gray-600">
            {from} — {to}
          </p>

          {selectedSupplier && (
            <p className="text-sm text-gray-600">Supplier: {selectedSupplier.name}</p>
          )}
        </div>

        {loading && !report ? (
          <div className="p-10 text-center text-gray-500">Generating report...</div>
        ) : report ? (
          <div className="mt-6 space-y-8">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg border p-5">
                <div className="text-sm text-gray-500">Transactions</div>

                <div className="mt-1 text-2xl font-bold">
                  {report.summary.transactionCount}
                </div>
              </div>

              <div className="rounded-lg border p-5">
                <div className="text-sm text-gray-500">Supplier Payments</div>

                <div className="mt-1 text-2xl font-bold">
                  KSh {money(report.summary.moneyOut)}
                </div>
              </div>

              <div className="rounded-lg border p-5">
                <div className="text-sm text-gray-500">Payment Methods</div>

                <div className="mt-1 text-2xl font-bold">{report.byMethod.length}</div>
              </div>
            </div>

            <section>
              <h4 className="mb-3 text-lg font-semibold">Supplier Payments</h4>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-3 text-left">Payment</th>
                      <th className="px-3 py-3 text-left">Date</th>
                      <th className="px-3 py-3 text-left">Supplier</th>
                      <th className="px-3 py-3 text-left">Payment</th>
                      <th className="px-3 py-3 text-left">Reference</th>
                      <th className="px-3 py-3 text-right">Amount</th>
                      <th className="px-3 py-3 text-left">Recorded By</th>
                    </tr>
                  </thead>

                  <tbody>
                    {report.transactions.map((row: any) => (
                      <tr
                        key={`${row.source}-${row.transactionNumber}`}
                        className="border-t"
                      >
                        <td className="px-3 py-3">{row.transactionNumber}</td>

                        <td className="px-3 py-3">
                          {new Date(row.date).toLocaleDateString('en-GB')}
                        </td>

                        <td className="px-3 py-3">{row.party}</td>

                        <td className="px-3 py-3">{row.paymentMethod}</td>

                        <td className="px-3 py-3">{row.reference || '—'}</td>

                        <td className="px-3 py-3 text-right font-semibold">
                          KSh {money(row.amount)}
                        </td>

                        <td className="px-3 py-3">{row.user || 'Unknown'}</td>
                      </tr>
                    ))}

                    {report.transactions.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                          No supplier payments found.
                        </td>
                      </tr>
                    )}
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
