'use client';

import { useEffect, useMemo, useState } from 'react';

import { getExpenseReport, type ExpenseReportParams } from '@/services/reportService';

import { API_BASE_URL } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

type PaymentMethod = {
  _id: string;
  name: string;
  type: string;
  active: boolean;
};

type ReportExpense = {
  _id: string;
  expenseNumber: string;
  expenseDate: string;
  description: string;
  amount: number;
  paymentMethodName: string;
  paymentMethodType: string;
  reference?: string;
  notes?: string;
  status: 'POSTED' | 'VOIDED';
  createdBy?: {
    username?: string;
    email?: string;
  };
};

type PaymentMethodSummary = {
  paymentMethodName: string;
  paymentMethodType: string;
  amount: number;
  count: number;
};

type ExpenseReportData = {
  from: string | null;
  to: string | null;

  summary: {
    transactionCount: number;
    postedCount: number;
    voidedCount: number;
    totalPosted: number;
    totalVoided: number;
  };

  paymentMethodSummary: PaymentMethodSummary[];

  descriptionSummary: {
    description: string;
    amount: number;
    count: number;
  }[];

  expenses: ReportExpense[];
};

function formatMoney(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(value: string | null) {
  if (!value) return '—';

  const [year, month, day] = value.split('-').map(Number);

  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getToday() {
  return new Date().toISOString().slice(0, 10);
}

function getFirstDayOfMonth() {
  const date = new Date();

  return new Date(date.getFullYear(), date.getMonth(), 1).toISOString().slice(0, 10);
}

export default function ExpenseReportPage() {
  const { user } = useAuth();

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canView =
    isAdmin ||
    (user?.permissions?.includes('reports.view') === true &&
      user?.permissions?.includes('reports.expenditure.view') === true);

  const [fromDate, setFromDate] = useState(getFirstDayOfMonth());
  const [toDate, setToDate] = useState(getToday());

  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [status, setStatus] = useState('');

  const [descriptionFilter, setDescriptionFilter] = useState('');

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);

  const [report, setReport] = useState<ExpenseReportData | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  /* =====================================
     LOAD ACTIVE PAYMENT METHODS
  ===================================== */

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

      // IMPORTANT:
      // All ever active payment methods will be available
      // for new report filtering.
      setPaymentMethods(methods);
    } catch (err) {
      console.error(err);
    }
  }

  /* =====================================
     LOAD REPORT
  ===================================== */

  async function loadReport() {
    if (!canView) return;

    try {
      setLoading(true);
      setError('');

      const params: ExpenseReportParams = {
        from: fromDate || undefined,
        to: toDate || undefined,
        paymentMethodId: paymentMethodId || undefined,
        status: status || undefined,
      };

      const data = await getExpenseReport(params);

      setReport(data);

      // Clear description selection when
      // a new report period is generated.
      setDescriptionFilter('');
    } catch (err: any) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to generate expenditure report.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPaymentMethods();
  }, []);

  useEffect(() => {
    loadReport();
  }, []);

  /* =====================================
     PRINT
  ===================================== */

  function handlePrint() {
    window.print();
  }

  /* =====================================
     QUICK DATE RANGES
  ===================================== */

  function setTodayRange() {
    const today = getToday();

    setFromDate(today);
    setToDate(today);
  }

  function setThisMonth() {
    setFromDate(getFirstDayOfMonth());
    setToDate(getToday());
  }

  function setLast7Days() {
    const today = new Date();

    const start = new Date();
    start.setDate(today.getDate() - 6);

    setFromDate(start.toISOString().slice(0, 10));
    setToDate(today.toISOString().slice(0, 10));
  }

  function setLast30Days() {
    const today = new Date();

    const start = new Date();
    start.setDate(today.getDate() - 29);

    setFromDate(start.toISOString().slice(0, 10));
    setToDate(today.toISOString().slice(0, 10));
  }

  /* =====================================
     AVAILABLE DESCRIPTIONS
     ===================================== */

  const descriptions = useMemo(() => {
    if (!report) return [];

    return Array.from(
      new Set(report.expenses.map(expense => expense.description?.trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [report]);

  /* =====================================
     SELECTED DESCRIPTION SUMMARY
  ===================================== */

  const selectedDescriptionData = useMemo(() => {
    if (!report || !descriptionFilter) {
      return null;
    }

    const matchingExpenses = report.expenses.filter(
      expense =>
        expense.status === 'POSTED' &&
        expense.description.trim().toLowerCase() ===
          descriptionFilter.trim().toLowerCase()
    );

    const total = matchingExpenses.reduce(
      (sum, expense) => sum + Number(expense.amount || 0),
      0
    );

    return {
      description: descriptionFilter,
      count: matchingExpenses.length,
      total,
      expenses: matchingExpenses,
    };
  }, [report, descriptionFilter]);

  /* =====================================
     SELECTED PAYMENT METHOD SUMMARY
  ===================================== */

  const selectedPaymentMethodSummary = useMemo(() => {
    if (!report || !paymentMethodId) {
      return null;
    }

    return (
      report.paymentMethodSummary.find(item => {
        const selectedMethod = paymentMethods.find(
          method => method._id === paymentMethodId
        );

        return selectedMethod && item.paymentMethodName === selectedMethod.name;
      }) || null
    );
  }, [report, paymentMethodId, paymentMethods]);

  /* =====================================
     AUTHORIZATION
  ===================================== */

  if (!canView) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center text-red-700">
        You do not have permission to view reports.
      </div>
    );
  }

  return (
    <div className="space-y-6 print:space-y-4">
      {/* =====================================
          HEADER
      ===================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between print:block">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Expenditure Report</h1>

          <p className="mt-1 text-gray-500">
            Financial expenditure for the selected period.
          </p>
        </div>

        <div className="flex gap-3 print:hidden">
          <button
            type="button"
            onClick={handlePrint}
            className="rounded-lg bg-gray-900 px-5 py-2.5 font-medium text-white hover:bg-black"
          >
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* =====================================
          FILTER PANEL
      ===================================== */}

      <div className="rounded-xl border bg-white p-5 shadow-sm print:hidden">
        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={setTodayRange}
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

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {/* FROM */}

          <div>
            <label className="mb-2 block text-sm font-medium">From</label>

            <input
              type="date"
              value={fromDate}
              onChange={event => setFromDate(event.target.value)}
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />
          </div>

          {/* TO */}

          <div>
            <label className="mb-2 block text-sm font-medium">To</label>

            <input
              type="date"
              value={toDate}
              onChange={event => setToDate(event.target.value)}
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />
          </div>

          {/* PAYMENT METHOD */}

          <div>
            <label className="mb-2 block text-sm font-medium">Payment Method</label>

            <select
              value={paymentMethodId}
              onChange={event => setPaymentMethodId(event.target.value)}
              className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500"
            >
              <option value="">All Methods</option>

              {paymentMethods.map(method => (
                <option key={method._id} value={method._id}>
                  {method.name}
                </option>
              ))}
            </select>
          </div>

          {/* DESCRIPTION */}

          <div>
            <label className="mb-2 block text-sm font-medium">Description</label>

            <select
              value={descriptionFilter}
              onChange={event => setDescriptionFilter(event.target.value)}
              disabled={!report || descriptions.length === 0}
              className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500 disabled:bg-gray-100"
            >
              <option value="">All Descriptions</option>

              {descriptions.map(description => (
                <option key={description} value={description}>
                  {description}
                </option>
              ))}
            </select>
          </div>

          {/* STATUS */}

          <div>
            <label className="mb-2 block text-sm font-medium">Status</label>

            <select
              value={status}
              onChange={event => setStatus(event.target.value)}
              className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500"
            >
              <option value="">All Statuses</option>
              <option value="POSTED">Posted</option>
              <option value="VOIDED">Voided</option>
            </select>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={loadReport}
            disabled={loading}
            className="rounded-lg bg-blue-600 px-6 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Generating...' : 'Generate Report'}
          </button>
        </div>
      </div>

      {/* =====================================
          ERROR
      ===================================== */}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 print:hidden">
          {error}
        </div>
      )}

      {/* =====================================
          PRINTABLE REPORT
      ===================================== */}

      <div className="report-print-area rounded-xl border bg-white p-6 shadow-sm print:border-0 print:p-0 print:shadow-none">
        {/* REPORT TITLE */}

        <div className="border-b pb-5 text-center">
          <h2 className="text-2xl font-bold">EITHERMALL</h2>

          <h3 className="mt-1 text-xl font-semibold">Expenditure Report</h3>

          <p className="mt-2 text-sm text-gray-600">
            Period: {formatDate(report?.from || fromDate)} —{' '}
            {formatDate(report?.to || toDate)}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            Generated: {new Date().toLocaleString('en-KE')}
          </p>
        </div>

        {loading ? (
          <div className="p-12 text-center text-gray-500 print:hidden">
            Generating report...
          </div>
        ) : report ? (
          <div className="mt-6 space-y-8">
            {/* =====================================
                SUMMARY
            ===================================== */}

            <section>
              <h4 className="mb-3 text-lg font-semibold">Expenditure Summary</h4>

              <div className="grid gap-4 md:grid-cols-4">
                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Transactions</div>

                  <div className="mt-1 text-xl font-bold">
                    {report.summary.transactionCount}
                  </div>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Posted</div>

                  <div className="mt-1 text-xl font-bold text-red-600">
                    KSh {formatMoney(report.summary.totalPosted)}
                  </div>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Voided</div>

                  <div className="mt-1 text-xl font-bold text-gray-500">
                    KSh {formatMoney(report.summary.totalVoided)}
                  </div>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="text-sm text-gray-500">Net Expense</div>

                  <div className="mt-1 text-xl font-bold">
                    KSh {formatMoney(report.summary.totalPosted)}
                  </div>
                </div>
              </div>
            </section>

            {/* =====================================
                SELECTED PAYMENT METHOD
                ONLY APPEARS WHEN FILTERED
            ===================================== */}

            {paymentMethodId && (
              <section>
                <h4 className="mb-3 text-lg font-semibold">Payment Method Summary</h4>

                <div className="rounded-lg border bg-gray-50 p-5">
                  {selectedPaymentMethodSummary ? (
                    <div className="grid gap-4 md:grid-cols-3">
                      <div>
                        <div className="text-sm text-gray-500">Payment Method</div>

                        <div className="mt-1 font-semibold">
                          {selectedPaymentMethodSummary.paymentMethodName}
                        </div>
                      </div>

                      <div>
                        <div className="text-sm text-gray-500">Transactions</div>

                        <div className="mt-1 font-semibold">
                          {selectedPaymentMethodSummary.count}
                        </div>
                      </div>

                      <div>
                        <div className="text-sm text-gray-500">Total</div>

                        <div className="mt-1 font-semibold">
                          KSh {formatMoney(selectedPaymentMethodSummary.amount)}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">
                      No posted expenses were recorded using this payment method during
                      the selected period.
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* =====================================
                SELECTED DESCRIPTION
                ONLY APPEARS WHEN FILTERED
            ===================================== */}

            {selectedDescriptionData && (
              <section>
                <h4 className="mb-3 text-lg font-semibold">
                  Expense Breakdown — {selectedDescriptionData.description}
                </h4>

                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-lg border p-4">
                    <div className="text-sm text-gray-500">Description</div>

                    <div className="mt-1 font-semibold">
                      {selectedDescriptionData.description}
                    </div>
                  </div>

                  <div className="rounded-lg border p-4">
                    <div className="text-sm text-gray-500">Transactions</div>

                    <div className="mt-1 text-xl font-bold">
                      {selectedDescriptionData.count}
                    </div>
                  </div>

                  <div className="rounded-lg border p-4">
                    <div className="text-sm text-gray-500">Total</div>

                    <div className="mt-1 text-xl font-bold">
                      KSh {formatMoney(selectedDescriptionData.total)}
                    </div>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left">Expense No.</th>

                        <th className="px-4 py-3 text-left">Date</th>

                        <th className="px-4 py-3 text-left">Payment</th>

                        <th className="px-4 py-3 text-right">Amount</th>

                        <th className="px-4 py-3 text-left">Recorded By</th>
                      </tr>
                    </thead>

                    <tbody>
                      {selectedDescriptionData.expenses.map(expense => (
                        <tr key={expense._id} className="border-t">
                          <td className="px-4 py-3">{expense.expenseNumber}</td>

                          <td className="px-4 py-3">
                            {new Date(expense.expenseDate).toLocaleDateString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>

                          <td className="px-4 py-3">{expense.paymentMethodName}</td>

                          <td className="px-4 py-3 text-right font-semibold">
                            KSh {formatMoney(expense.amount)}
                          </td>

                          <td className="px-4 py-3">
                            {expense.createdBy?.username || 'Unknown'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* =====================================
                TRANSACTION DETAILS
            ===================================== */}

            <section>
              <h4 className="mb-3 text-lg font-semibold">Expense Transactions</h4>

              {report.expenses.length === 0 ? (
                <div className="rounded-lg border bg-gray-50 p-5 text-sm text-gray-500">
                  No expense transactions found for the selected period.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-3 text-left">Expense No.</th>

                        <th className="px-3 py-3 text-left">Date</th>

                        <th className="px-3 py-3 text-left">Description</th>

                        <th className="px-3 py-3 text-left">Payment</th>

                        <th className="px-3 py-3 text-right">Amount</th>

                        <th className="px-3 py-3 text-left">Recorded By</th>

                        <th className="px-3 py-3 text-center">Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {report.expenses.map(expense => (
                        <tr key={expense._id} className="border-t">
                          <td className="px-3 py-3 font-medium">
                            {expense.expenseNumber}
                          </td>

                          <td className="px-3 py-3">
                            {new Date(expense.expenseDate).toLocaleDateString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>

                          <td className="px-3 py-3">
                            <div className="font-medium">{expense.description}</div>

                            {expense.reference && (
                              <div className="text-xs text-gray-500">
                                Ref: {expense.reference}
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-3">
                            <div>{expense.paymentMethodName}</div>

                            <div className="text-xs text-gray-500">
                              {expense.paymentMethodType}
                            </div>
                          </td>

                          <td className="px-3 py-3 text-right font-semibold">
                            KSh {formatMoney(expense.amount)}
                          </td>

                          <td className="px-3 py-3">
                            {expense.createdBy?.username || 'Unknown'}
                          </td>

                          <td className="px-3 py-3 text-center">
                            {expense.status === 'POSTED' ? (
                              <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700 print:border print:bg-white print:text-black">
                                POSTED
                              </span>
                            ) : (
                              <span className="rounded-full bg-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 print:border print:bg-white print:text-black">
                                VOIDED
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>

                    <tfoot>
                      <tr className="border-t-2 font-bold">
                        <td colSpan={4} className="px-3 py-4 text-right">
                          Posted Expenses
                        </td>

                        <td className="px-3 py-4 text-right">
                          KSh {formatMoney(report.summary.totalPosted)}
                        </td>

                        <td colSpan={2}></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>

            {/* =====================================
                FOOTER
            ===================================== */}

            <div className="border-t pt-5 text-xs text-gray-500">
              <div className="flex justify-between gap-4">
                <span>Eithermall Expenditure Report</span>

                <span>Generated by {user?.username || 'System'}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-10 text-center text-gray-500">
            Select your date range and generate the report.
          </div>
        )}
      </div>

      {/* =====================================
          PRINT STYLES
      ===================================== */}

      <style jsx global>{`
        @media print {
          @page {
            size: A4;
            margin: 12mm;
          }

          body {
            background: white !important;
          }

          .report-print-area {
            width: 100% !important;
          }

          table {
            page-break-inside: auto;
          }

          tr {
            page-break-inside: avoid;
            page-break-after: auto;
          }

          section {
            page-break-inside: avoid;
          }
        }
      `}</style>
    </div>
  );
}
