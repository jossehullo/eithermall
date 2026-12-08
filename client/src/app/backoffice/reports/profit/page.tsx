'use client';

import { useEffect, useState } from 'react';

import { getProfitReport } from '@/services/reportService';
import { useAuth } from '@/context/AuthContext';

type ProfitReport = {
  summary: {
    grossSales: number;
    discounts: number;
    netSales: number;
    cogs: number;
    grossProfit: number;
    grossMargin: number;
    operatingExpenses: number;
    netProfit: number;
    netMargin: number;
  };

  productProfit: {
    productId: string;
    productName: string;
    quantity: number;
    salesValue: number;
    cost: number;
    profit: number;
    itemType?: 'PRODUCT' | 'OUTSOURCED';
    unit?: string;
  }[];

  expenses: {
    _id: string;
    expenseNumber: string;
    expenseDate: string;
    description: string;
    amount: number;
    paymentMethodName: string;
    createdBy?: {
      username?: string;
    };
  }[];

  expenseSummary: {
    description: string;
    amount: number;
  }[];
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

export default function ProfitReportPage() {
  const { user } = useAuth();

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canView =
    isAdmin ||
    (user?.permissions?.includes('reports.view') === true &&
      user?.permissions?.includes('reports.profit.view') === true);

  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(today());

  const [report, setReport] = useState<ProfitReport | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function generateReport() {
    try {
      setLoading(true);
      setError('');

      const data = await getProfitReport({
        from,
        to,
      });

      setReport(data);
    } catch (err: any) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to generate profit report.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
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

  if (!canView) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center text-red-700">
        You do not have permission to view reports.
      </div>
    );
  }

  const summary = report?.summary;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold">Profit & Loss Report</h1>

          <p className="mt-1 text-gray-500">
            Revenue, cost of sales and operating expenses.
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

        <div className="grid gap-4 md:grid-cols-2">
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
        <div className="border-b pb-5 text-center">
          <h2 className="text-2xl font-bold">EITHERMALL</h2>

          <h3 className="mt-1 text-xl font-semibold">Profit & Loss Report</h3>

          <p className="mt-2 text-sm text-gray-600">
            Period: {dateText(from)} — {dateText(to)}
          </p>
        </div>

        {loading && !report ? (
          <div className="p-10 text-center text-gray-500">Generating report...</div>
        ) : report ? (
          <div className="mt-6 space-y-8">
            {/* MAIN P&L */}

            <section>
              <h4 className="mb-4 text-lg font-semibold">Profit & Loss</h4>

              <div className="overflow-hidden rounded-lg border">
                <div className="flex justify-between border-b px-5 py-4">
                  <span>Gross Sales</span>

                  <strong>KSh {money(summary?.grossSales || 0)}</strong>
                </div>

                <div className="flex justify-between border-b px-5 py-4">
                  <span>Discounts</span>

                  <strong>KSh {money(summary?.discounts || 0)}</strong>
                </div>

                <div className="flex justify-between border-b bg-gray-50 px-5 py-4 font-semibold">
                  <span>Net Sales</span>

                  <strong>KSh {money(summary?.netSales || 0)}</strong>
                </div>

                <div className="flex justify-between border-b px-5 py-4">
                  <span>Cost of Goods Sold</span>

                  <strong>KSh {money(summary?.cogs || 0)}</strong>
                </div>

                <div className="flex justify-between border-b bg-green-50 px-5 py-4 font-semibold">
                  <span>Gross Profit</span>

                  <strong>KSh {money(summary?.grossProfit || 0)}</strong>
                </div>

                <div className="flex justify-between border-b px-5 py-4">
                  <span>Operating Expenses</span>

                  <strong>KSh {money(summary?.operatingExpenses || 0)}</strong>
                </div>

                <div className="flex justify-between bg-blue-50 px-5 py-5 text-lg font-bold">
                  <span>Net Profit</span>

                  <strong>KSh {money(summary?.netProfit || 0)}</strong>
                </div>
              </div>
            </section>

            {/* MARGINS */}

            <section>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border p-5">
                  <div className="text-sm text-gray-500">Gross Margin</div>

                  <div className="mt-1 text-2xl font-bold">
                    {Number(summary?.grossMargin || 0).toFixed(2)}%
                  </div>
                </div>

                <div className="rounded-lg border p-5">
                  <div className="text-sm text-gray-500">Net Margin</div>

                  <div className="mt-1 text-2xl font-bold">
                    {Number(summary?.netMargin || 0).toFixed(2)}%
                  </div>
                </div>
              </div>
            </section>

            {/* PRODUCT PROFIT */}

            <section>
              <h4 className="mb-3 text-lg font-semibold">Product Profitability</h4>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left">Product</th>

                      <th className="px-4 py-3 text-right">Quantity</th>

                      <th className="px-4 py-3 text-right">Sales</th>

                      <th className="px-4 py-3 text-right">Cost</th>

                      <th className="px-4 py-3 text-right">Profit</th>
                    </tr>
                  </thead>

                  <tbody>
                    {report.productProfit.map(product => (
                      <tr key={String(product.productId)} className="border-t">
                        <td className="px-4 py-3">
                          <div className="font-medium">{product.productName}</div>

                          {product.itemType === 'OUTSOURCED' && (
                            <div className="mt-1 text-xs font-semibold text-orange-600">
                              OUTSOURCED
                            </div>
                          )}

                          {product.unit && (
                            <div className="text-xs text-gray-500">
                              Unit: {product.unit}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right">{product.quantity}</td>

                        <td className="px-4 py-3 text-right">
                          KSh {money(product.salesValue)}
                        </td>

                        <td className="px-4 py-3 text-right">
                          KSh {money(product.cost)}
                        </td>

                        <td className="px-4 py-3 text-right font-semibold">
                          KSh {money(product.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* EXPENSE SUMMARY */}

            <section>
              <h4 className="mb-3 text-lg font-semibold">Operating Expenses</h4>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left">Description</th>

                      <th className="px-4 py-3 text-right">Amount</th>
                    </tr>
                  </thead>

                  <tbody>
                    {report.expenseSummary.map(item => (
                      <tr key={item.description} className="border-t">
                        <td className="px-4 py-3">{item.description}</td>

                        <td className="px-4 py-3 text-right font-semibold">
                          KSh {money(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>

                  <tfoot>
                    <tr className="border-t-2 font-bold">
                      <td className="px-4 py-4 text-right">Total Expenses</td>

                      <td className="px-4 py-4 text-right">
                        KSh {money(summary?.operatingExpenses || 0)}
                      </td>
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
