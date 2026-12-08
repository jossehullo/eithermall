'use client';

import { useEffect, useState } from 'react';

import { getPaymentReport } from '@/services/reportService';
import { useAuth } from '@/context/AuthContext';
import { API_BASE_URL } from '@/lib/api';

type Customer = {
  _id: string;
  name: string;
  customerCode?: string;
  phone?: string;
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

export default function CustomerPaymentReportPage() {
  const { user } = useAuth();

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canView =
    isAdmin ||
    (user?.permissions?.includes('reports.view') === true &&
      user?.permissions?.includes('reports.customerPayments.view') === true);

  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(today());

  const [customerSearch, setCustomerSearch] = useState('');

  const [customerResults, setCustomerResults] = useState<Customer[]>([]);

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  const [paymentMethodId, setPaymentMethodId] = useState('');

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);

  const [report, setReport] = useState<any>(null);

  const [loading, setLoading] = useState(false);
  const [searchingCustomers, setSearchingCustomers] = useState(false);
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

  async function searchCustomers(value: string) {
    setCustomerSearch(value);

    if (value.trim().length < 2) {
      setCustomerResults([]);
      return;
    }

    try {
      setSearchingCustomers(true);

      const response = await fetch(
        `${API_BASE_URL}/customers?search=${encodeURIComponent(value.trim())}&limit=20`,
        {
          headers: getHeaders(),
        }
      );

      if (!response.ok) {
        setCustomerResults([]);
        return;
      }

      const data = await response.json();

      const customers = Array.isArray(data) ? data : data.customers || [];

      setCustomerResults(customers);
    } catch (err) {
      console.error(err);
      setCustomerResults([]);
    } finally {
      setSearchingCustomers(false);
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
        customerId: selectedCustomer?._id || undefined,
        source: 'CUSTOMER_RECEIPT',
      });

      setReport(data);
    } catch (err: any) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to generate customer payment report.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPaymentMethods();
    generateReport();
  }, []);

  function selectCustomer(customer: Customer) {
    setSelectedCustomer(customer);
    setCustomerSearch(customer.name);
    setCustomerResults([]);
  }

  function clearCustomer() {
    setSelectedCustomer(null);
    setCustomerSearch('');
    setCustomerResults([]);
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
          <h1 className="text-3xl font-bold">Customer Payment Report</h1>

          <p className="mt-1 text-gray-500">Customer receipts and payment collections.</p>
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

          {/* CUSTOMER SEARCH */}

          <div className="relative">
            <label className="mb-2 block text-sm font-medium">Customer</label>

            <div className="flex gap-2">
              <input
                type="text"
                value={customerSearch}
                onChange={e => searchCustomers(e.target.value)}
                placeholder="Search customer..."
                className="w-full rounded-lg border px-4 py-3"
              />

              {selectedCustomer && (
                <button
                  type="button"
                  onClick={clearCustomer}
                  className="rounded-lg border px-3 text-sm"
                >
                  Clear
                </button>
              )}
            </div>

            {selectedCustomer && (
              <div className="mt-2 text-xs text-gray-500">
                Selected: <strong>{selectedCustomer.name}</strong>
                {selectedCustomer.customerCode
                  ? ` (${selectedCustomer.customerCode})`
                  : ''}
              </div>
            )}

            {customerSearch.trim().length >= 2 && !selectedCustomer && (
              <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border bg-white shadow-lg">
                {searchingCustomers ? (
                  <div className="p-3 text-sm text-gray-500">Searching customers...</div>
                ) : customerResults.length > 0 ? (
                  customerResults.map(customer => (
                    <button
                      key={customer._id}
                      type="button"
                      onClick={() => selectCustomer(customer)}
                      className="block w-full border-b px-4 py-3 text-left text-sm hover:bg-gray-50"
                    >
                      <div className="font-medium">{customer.name}</div>

                      {customer.customerCode && (
                        <div className="text-xs text-gray-500">
                          {customer.customerCode}
                        </div>
                      )}
                    </button>
                  ))
                ) : (
                  <div className="p-3 text-sm text-gray-500">No customers found.</div>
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

          <h3 className="mt-1 text-xl font-semibold">Customer Payment Report</h3>

          <p className="mt-2 text-sm text-gray-600">
            {from} — {to}
          </p>

          {selectedCustomer && (
            <p className="text-sm text-gray-600">Customer: {selectedCustomer.name}</p>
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
                <div className="text-sm text-gray-500">Customer Receipts</div>

                <div className="mt-1 text-2xl font-bold">
                  KSh {money(report.summary.moneyIn)}
                </div>
              </div>

              <div className="rounded-lg border p-5">
                <div className="text-sm text-gray-500">Payment Methods</div>

                <div className="mt-1 text-2xl font-bold">{report.byMethod.length}</div>
              </div>
            </div>

            <section>
              <h4 className="mb-3 text-lg font-semibold">Customer Receipts</h4>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-3 text-left">Receipt</th>
                      <th className="px-3 py-3 text-left">Date</th>
                      <th className="px-3 py-3 text-left">Customer</th>
                      <th className="px-3 py-3 text-left">Payment</th>
                      <th className="px-3 py-3 text-left">Reference</th>
                      <th className="px-3 py-3 text-right">Amount</th>
                      <th className="px-3 py-3 text-left">Recorded By</th>
                    </tr>
                  </thead>

                  <tbody>
                    {report.transactions.map((row: any, index: number) => (
                      <tr
                        key={`${row.source}-${row.transactionNumber}-${index}`}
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
                          No customer receipts found.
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
