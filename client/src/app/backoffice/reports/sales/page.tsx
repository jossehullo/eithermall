'use client';

import { useEffect, useMemo, useState } from 'react';

import { getSalesReport } from '@/services/reportService';
import { useAuth } from '@/context/AuthContext';
import { API_BASE_URL } from '@/lib/api';

type PaymentMethod = {
  _id: string;
  name: string;
  type: string;
  active: boolean;
};

type SalesReport = {
  from: string | null;
  to: string | null;

  summary: {
    totalInvoices: number;
    grossSales: number;
    totalDiscounts: number;
    totalSales: number;
    totalReturns: number;
    netSales: number;
    totalReceived: number;
    totalChange: number;
    totalNetPayments: number;
    totalBalance: number;
  };

  paymentSummary: {
    paymentMethodName: string;
    paymentMethodType: string;
    amount: number;
    count: number;
  }[];

  soldProducts: {
    productId: string;
    productName: string;
    sku: string;
    barcode: string;
    quantity: number;
    salesValue: number;
    cost: number;
    profit: number;
  }[];

  returnedProducts: {
    saleId: string;
    invoiceNumber: string;
    saleDate: string;
    productName: string;
    quantity: number;
    sellingPrice: number;
    returnValue: number;
  }[];

  sales: any[];
};

function money(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function dateText(value: string | null) {
  if (!value) return '—';

  const [year, month, day] = value.split('-').map(Number);

  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function firstDayOfMonth() {
  const d = new Date();

  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

export default function SalesReportPage() {
  const { user } = useAuth();

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canView =
    isAdmin ||
    (user?.permissions?.includes('reports.view') === true &&
      user?.permissions?.includes('reports.sales.view') === true);

  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(today());

  const [paymentMethodId, setPaymentMethodId] = useState('');

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);

  const [report, setReport] = useState<SalesReport | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function loadPaymentMethods() {
    try {
      const token = localStorage.getItem('token');

      const response = await fetch(`${API_BASE_URL}/payment-methods`, {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      });

      if (!response.ok) {
        throw new Error('Failed to load payment methods.');
      }

      const data = await response.json();

      const methods = Array.isArray(data) ? data : data.paymentMethods || [];

      // Historical report:
      // include active and inactive methods.
      setPaymentMethods(methods);
    } catch (err) {
      console.error(err);
    }
  }

  async function generateReport() {
    try {
      setLoading(true);
      setError('');

      const data = await getSalesReport({
        from,
        to,
        paymentMethodId: paymentMethodId || undefined,
      });

      setReport(data);
    } catch (err: any) {
      console.error(err);

      setError(
        err?.response?.data?.message || err?.message || 'Failed to generate sales report.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPaymentMethods();
    generateReport();
  }, []);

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

  function setLast30Days() {
    const end = new Date();
    const start = new Date();

    start.setDate(end.getDate() - 29);

    setFrom(start.toISOString().slice(0, 10));
    setTo(end.toISOString().slice(0, 10));
  }

  function printReport() {
    window.print();
  }

  const selectedPaymentName = useMemo(() => {
    return paymentMethods.find(method => method._id === paymentMethodId)?.name;
  }, [paymentMethods, paymentMethodId]);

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
          <h1 className="text-3xl font-bold">Sales Report</h1>

          <p className="mt-1 text-gray-500">Sales performance for the selected period.</p>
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
            onClick={setLast30Days}
            className="rounded-lg border px-4 py-2 text-sm"
          >
            Last 30 Days
          </button>

          <button
            type="button"
            onClick={setThisMonth}
            className="rounded-lg border px-4 py-2 text-sm"
          >
            This Month
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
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

      <div className="rounded-xl border bg-white p-6 shadow-sm print:border-0 print:p-0 print:shadow-none">
        {/* PRINT HEADER */}

        <div className="border-b pb-5 text-center">
          <h2 className="text-2xl font-bold">EITHERMALL</h2>

          <h3 className="mt-1 text-xl font-semibold">Sales Report</h3>

          <p className="mt-2 text-sm text-gray-600">
            Period: {dateText(from)} — {dateText(to)}
          </p>

          {selectedPaymentName && (
            <p className="text-sm text-gray-600">Payment Method: {selectedPaymentName}</p>
          )}
        </div>

        {loading && !report ? (
          <div className="p-10 text-center text-gray-500">Generating report...</div>
        ) : report ? (
          <div className="mt-6 space-y-8">
            {/* SUMMARY */}

            <section>
              <h4 className="mb-3 text-lg font-semibold">Sales Summary</h4>

              <div className="grid gap-4 md:grid-cols-4">
                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Invoices</div>

                  <div className="mt-1 text-xl font-bold">
                    {report.summary.totalInvoices}
                  </div>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Gross Sales</div>

                  <div className="mt-1 text-xl font-bold">
                    KSh {money(report.summary.grossSales)}
                  </div>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Net Sales</div>

                  <div className="mt-1 text-xl font-bold">
                    KSh {money(report.summary.netSales)}
                  </div>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Outstanding</div>

                  <div className="mt-1 text-xl font-bold">
                    KSh {money(report.summary.totalBalance)}
                  </div>
                </div>
              </div>
            </section>

            {/* PAYMENT SUMMARY */}

            {report.paymentSummary.length > 0 && (
              <section>
                <h4 className="mb-3 text-lg font-semibold">Payment Summary</h4>

                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left">Payment Method</th>

                        <th className="px-4 py-3 text-left">Type</th>

                        <th className="px-4 py-3 text-right">Transactions</th>

                        <th className="px-4 py-3 text-right">Amount</th>
                      </tr>
                    </thead>

                    <tbody>
                      {report.paymentSummary.map(item => (
                        <tr key={item.paymentMethodName} className="border-t">
                          <td className="px-4 py-3">{item.paymentMethodName}</td>

                          <td className="px-4 py-3">{item.paymentMethodType}</td>

                          <td className="px-4 py-3 text-right">{item.count}</td>

                          <td className="px-4 py-3 text-right font-semibold">
                            KSh {money(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* SOLD PRODUCTS */}

            <section>
              <h4 className="mb-3 text-lg font-semibold">Sold Products</h4>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left">Product</th>

                      <th className="px-4 py-3 text-left">SKU / Barcode</th>

                      <th className="px-4 py-3 text-right">Quantity</th>

                      <th className="px-4 py-3 text-right">Sales Value</th>

                      <th className="px-4 py-3 text-right">Profit</th>
                    </tr>
                  </thead>

                  <tbody>
                    {report.soldProducts.map(product => (
                      <tr key={String(product.productId)} className="border-t">
                        <td className="px-4 py-3">{product.productName}</td>

                        <td className="px-4 py-3">
                          {product.sku || product.barcode || '—'}
                        </td>

                        <td className="px-4 py-3 text-right">{product.quantity}</td>

                        <td className="px-4 py-3 text-right">
                          KSh {money(product.salesValue)}
                        </td>

                        <td className="px-4 py-3 text-right font-semibold">
                          KSh {money(product.profit)}
                        </td>
                      </tr>
                    ))}

                    {report.soldProducts.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                          No sold products found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* RETURNS */}

            {report.returnedProducts.length > 0 && (
              <section>
                <h4 className="mb-3 text-lg font-semibold">Sales Returns</h4>

                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left">Invoice</th>

                        <th className="px-4 py-3 text-left">Date</th>

                        <th className="px-4 py-3 text-left">Product</th>

                        <th className="px-4 py-3 text-right">Quantity</th>

                        <th className="px-4 py-3 text-right">Return Value</th>
                      </tr>
                    </thead>

                    <tbody>
                      {report.returnedProducts.map(item => (
                        <tr
                          key={`${item.saleId}-${item.productName}`}
                          className="border-t"
                        >
                          <td className="px-4 py-3">{item.invoiceNumber}</td>

                          <td className="px-4 py-3">
                            {new Date(item.saleDate).toLocaleDateString('en-GB')}
                          </td>

                          <td className="px-4 py-3">{item.productName}</td>

                          <td className="px-4 py-3 text-right">{item.quantity}</td>

                          <td className="px-4 py-3 text-right">
                            KSh {money(item.returnValue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* INVOICES */}

            <section>
              <h4 className="mb-3 text-lg font-semibold">Sales Transactions</h4>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-3 text-left">Invoice</th>

                      <th className="px-3 py-3 text-left">Date</th>

                      <th className="px-3 py-3 text-left">Customer</th>

                      <th className="px-3 py-3 text-left">Cashier</th>

                      <th className="px-3 py-3 text-right">Total</th>

                      <th className="px-3 py-3 text-right">Paid</th>

                      <th className="px-3 py-3 text-right">Balance</th>
                    </tr>
                  </thead>

                  <tbody>
                    {report.sales.map(sale => (
                      <tr key={sale._id} className="border-t">
                        <td className="px-3 py-3">{sale.invoiceNumber}</td>

                        <td className="px-3 py-3">
                          {new Date(sale.saleDate).toLocaleDateString('en-GB')}
                        </td>

                        <td className="px-3 py-3">{sale.customer?.name || 'Walk-in'}</td>

                        <td className="px-3 py-3">{sale.cashier?.username || '—'}</td>

                        <td className="px-3 py-3 text-right">
                          KSh {money(sale.totalAmount)}
                        </td>

                        <td className="px-3 py-3 text-right">
                          KSh {money(sale.amountPaid)}
                        </td>

                        <td className="px-3 py-3 text-right">
                          KSh {money(sale.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>

                  <tfoot>
                    <tr className="border-t-2 font-bold">
                      <td colSpan={4} className="px-3 py-4 text-right">
                        Net Sales
                      </td>

                      <td className="px-3 py-4 text-right">
                        KSh {money(report.summary.netSales)}
                      </td>

                      <td colSpan={2} className="px-3 py-4" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </div>
        ) : null}
      </div>
    </div>
  );
}
