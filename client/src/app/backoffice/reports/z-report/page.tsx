'use client';

import { useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

interface ZReportSummary {
  totalSales: number;
  totalSalesPayments: number;
  totalCustomerReceipts: number;
  totalPurchasePayments: number;
  totalSupplierPayments: number;
  totalExpenses: number;
  totalMoneyIn: number;
  totalMoneyOut: number;
  netMovement: number;

  openingBalance: number | null;
  expectedClosingBalance: number | null;
  actualClosingBalance: number | null;
  variance: number | null;
}
interface CashSummary {
  cashSales: number;
  cashBack: number;
  cashCustomerReceipts: number;
  cashPurchasePayments: number;
  cashSupplierPayments: number;
  cashExpenses: number;
}

interface ZReportData {
  date: string;
  summary: ZReportSummary;
  cashSummary?: CashSummary;
  cashReconciliation?: {
    openingBalance: number | null;
    expectedClosingBalance: number | null;
  };
}

const DENOMINATIONS = [1000, 500, 200, 100, 50, 40, 20, 10, 5, 1];

function formatMoney(value: number) {
  return `KSh ${Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDeduction(value: number) {
  const amount = Number(value || 0);

  if (amount === 0) {
    return formatMoney(0);
  }

  return `- ${formatMoney(amount)}`;
}

export default function ZReportPage() {
  const { user, loading: authLoading, hasPermission } = useAuth();

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const [report, setReport] = useState<ZReportData | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  /*
   * Physical cash count
   *
   * Blank means the cashier has not counted that denomination yet.
   */
  const [startingFloat, setStartingFloat] = useState('');

  const [cashSessionOpen, setCashSessionOpen] = useState(false);

  const [cashSessionStatus, setCashSessionStatus] = useState<'NONE' | 'OPEN' | 'CLOSED'>(
    'NONE'
  );

  const [cashSessionExists, setCashSessionExists] = useState(false);

  const [denominationQty, setDenominationQty] = useState<Record<number, string>>({});

  /*
   * Manual closing amount can be used as an alternative
   * to the denomination count if required later.
   */
  const [manualClosing, setManualClosing] = useState('');

  const canViewZReport =
    user?.role === 'admin' ||
    (hasPermission('reports.view') && hasPermission('reports.zReport.view'));
  /*
   * ============================================================
   * LOAD Z REPORT
   * ============================================================
   */

  const loadCashSession = async () => {
    try {
      const token = localStorage.getItem('token');

      const res = await fetch(
        `${API_BASE_URL}/cash-sessions?date=${encodeURIComponent(date)}`,
        {
          headers: token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {},
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Failed to load cash session.');
      }

      /*
       * ==========================================
       * NO SESSION FOR THIS DATE
       * ==========================================
       */

      if (!data.session) {
        setStartingFloat('');
        setCashSessionOpen(false);
        setCashSessionStatus('NONE');
        setCashSessionExists(false);

        setDenominationQty({});
        setManualClosing('');

        return;
      }

      const session = data.session;

      setCashSessionExists(true);
      /*
       * ==========================================
       * OPENING FLOAT
       * ==========================================
       */

      setStartingFloat(String(session.openingFloat ?? 0));

      /*
       * ==========================================
       * SESSION STATUS
       * ==========================================
       */

      if (session.status === 'OPEN') {
        setCashSessionOpen(true);
        setCashSessionStatus('OPEN');

        /*
         * An open till has no closing count yet.
         */
        setDenominationQty({});
        setManualClosing('');

        return;
      }

      /*
       * ==========================================
       * CLOSED SESSION
       * ==========================================
       */

      if (session.status === 'CLOSED') {
        setCashSessionOpen(false);
        setCashSessionStatus('CLOSED');

        /*
         * Restore the denomination count saved
         * when the till was closed.
         */

        if (session.closingDenominations) {
          const restoredDenominations: Record<number, string> = {};

          Object.entries(session.closingDenominations).forEach(
            ([denomination, quantity]) => {
              restoredDenominations[Number(denomination)] = String(quantity);
            }
          );

          setDenominationQty(restoredDenominations);
        } else {
          setDenominationQty({});
        }

        /*
         * If there was no denomination count,
         * fall back to the stored actual closing cash.
         */

        if (
          !session.closingDenominations ||
          Object.keys(session.closingDenominations).length === 0
        ) {
          if (
            session.actualClosingCash !== null &&
            session.actualClosingCash !== undefined
          ) {
            setManualClosing(String(session.actualClosingCash));
          } else {
            setManualClosing('');
          }
        } else {
          setManualClosing('');
        }

        return;
      }
    } catch (err) {
      console.error('Cash session error:', err);

      setStartingFloat('');
      setCashSessionOpen(false);
      setCashSessionStatus('NONE');
      setDenominationQty({});
      setManualClosing('');
    }
  };

  const openCashSession = async () => {
    const amount = Number(startingFloat);

    if (!Number.isFinite(amount) || amount < 0) {
      alert('Please enter a valid opening float.');
      return;
    }

    try {
      const token = localStorage.getItem('token');

      const res = await fetch(`${API_BASE_URL}/cash-sessions/open`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {}),
        },
        body: JSON.stringify({
          date,
          openingFloat: amount,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Failed to open cash session.');
      }

      setStartingFloat(String(data.session.openingFloat));
      setCashSessionOpen(true);
      setCashSessionStatus('OPEN');
      setCashSessionExists(true);

      alert('Cash session opened successfully.');
    } catch (err: any) {
      console.error('Open cash session error:', err);

      alert(err.message || 'Failed to open cash session.');
    }
  };

  const loadReport = async () => {
    try {
      setLoading(true);
      setError('');

      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

      const res = await fetch(
        `${API_BASE_URL}/reports/z-report?date=${encodeURIComponent(date)}`,
        {
          headers: token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {},
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Failed to load Z Report.');
      }

      setReport(data);
    } catch (err: any) {
      console.error('Z Report error:', err);

      setError(err.message || 'Failed to load Z Report.');

      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && canViewZReport) {
      loadReport();
      loadCashSession();
    }
  }, [date, authLoading]);
  /*
   * ============================================================
   * CASH SUMMARY
   * ============================================================
   *
   * This is deliberately based on cash movements only.
   *
   * Bank/mobile payments do NOT enter the physical cashbox.
   *
   * Cashback DOES reduce the physical cashbox even when
   * the original payment was Equity/KCB/mobile/card.
   */

  const cash = report?.cashSummary;

  const cashSales = Number(cash?.cashSales || 0);

  const cashCustomerReceipts = Number(cash?.cashCustomerReceipts || 0);

  const cashBack = Number(cash?.cashBack || 0);

  const cashPurchasePayments = Number(cash?.cashPurchasePayments || 0);

  const cashSupplierPayments = Number(cash?.cashSupplierPayments || 0);

  const cashExpenses = Number(cash?.cashExpenses || 0);

  /*
   * ============================================================
   * EXPECTED CASH
   * ============================================================
   */

  const openingFloat = Number(startingFloat || 0);

  const expectedCash = useMemo(() => {
    return (
      openingFloat +
      cashSales +
      cashCustomerReceipts -
      cashBack -
      cashPurchasePayments -
      cashSupplierPayments -
      cashExpenses
    );
  }, [
    openingFloat,
    cashSales,
    cashCustomerReceipts,
    cashBack,
    cashPurchasePayments,
    cashSupplierPayments,
    cashExpenses,
  ]);

  /*
   * ============================================================
   * PHYSICAL CASH
   * ============================================================
   */

  const physicalCash = useMemo(() => {
    const denominationTotal = DENOMINATIONS.reduce((sum, denomination) => {
      const qty = Number(denominationQty[denomination] || 0);

      return sum + denomination * qty;
    }, 0);

    const hasDenominationCount = Object.values(denominationQty).some(
      value => value !== ''
    );

    /*
     * If denominations have been entered, they are the
     * authoritative physical count.
     *
     * Otherwise use the manual closing amount.
     */
    if (hasDenominationCount) {
      return denominationTotal;
    }

    return Number(manualClosing || 0);
  }, [denominationQty, manualClosing]);

  /*
   * ============================================================
   * VARIANCE
   * ============================================================
   */

  const variance = physicalCash - expectedCash;

  const varianceStatus = useMemo(() => {
    if (!startingFloat && physicalCash === 0 && expectedCash === 0) {
      return 'UNCOUNTED';
    }

    if (Math.abs(variance) < 0.01) {
      return 'BALANCED';
    }

    if (variance > 0) {
      return 'EXCESS';
    }

    return 'SHORTAGE';
  }, [startingFloat, physicalCash, expectedCash, variance]);

  const handleCloseAccounts = async () => {
    try {
      if (!cashSessionOpen) {
        alert('The till is not open.');
        return;
      }

      if (varianceStatus === 'UNCOUNTED') {
        alert('Please count the physical cash before closing.');
        return;
      }

      if (physicalCash < 0 || !Number.isFinite(physicalCash)) {
        alert('Please enter a valid physical cash amount.');
        return;
      }

      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

      const res = await fetch(`${API_BASE_URL}/cash-sessions/close`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {}),
        },
        body: JSON.stringify({
          date,
          expectedClosingCash: expectedCash,
          actualClosingCash: physicalCash,
          closingDenominations: denominationQty,
          closingNotes: '',
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Failed to close cash session.');
      }

      alert(
        varianceStatus === 'BALANCED'
          ? 'Cash session closed successfully.'
          : `Cash session closed successfully with ${varianceStatus.toLowerCase()} of ${formatMoney(
              Math.abs(variance)
            )}.`
      );

      /*
       * Refresh both the report and the cash-session status.
       */
      await loadReport();
      await loadCashSession();
    } catch (err: any) {
      console.error('Close cash session error:', err);

      alert(err.message || 'Failed to close cash session.');
    }
  };
  /*
   * ============================================================
   * PERMISSION
   * ============================================================
   */

  if (authLoading) {
    return <div className="p-6">Loading...</div>;
  }

  if (!canViewZReport) {
    return (
      <div className="p-6">
        <div className="rounded-lg border border-red-200 bg-red-50 p-6">
          <h2 className="text-lg font-semibold text-red-700">Access Denied</h2>

          <p className="mt-2 text-sm text-red-600">
            You do not have permission to view the Z Report.
          </p>
        </div>
      </div>
    );
  }

  /*
   * ============================================================
   * UI
   * ============================================================
   */

  return (
    <div className="space-y-6 pb-10">
      {/* ======================================================
          HEADER
      ======================================================= */}

      <div className="rounded-lg bg-white p-6 shadow">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Z Report</h1>

            <p className="mt-1 text-sm text-gray-500">
              Daily cash reconciliation and account closing.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="z-report-date" className="text-sm font-medium text-gray-600">
              Date
            </label>

            <input
              id="z-report-date"
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2"
            />
          </div>
        </div>
      </div>

      {/* ======================================================
          ERROR
      ======================================================= */}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-lg bg-white p-6 text-center text-gray-500 shadow">
          Loading Z Report...
        </div>
      )}

      {report && !loading && (
        <>
          {/* ==================================================
              DAILY SALES SUMMARY
          =================================================== */}

          <div className="rounded-lg bg-white p-6 shadow">
            <h2 className="mb-5 text-lg font-bold text-gray-800">Daily Summary</h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-lg border bg-gray-50 p-4">
                <div className="text-sm text-gray-500">Total Sales</div>

                <div className="mt-1 text-xl font-semibold">
                  {formatMoney(report.summary.totalSales)}
                </div>
              </div>

              <div className="rounded-lg border bg-gray-50 p-4">
                <div className="text-sm text-gray-500">Customer Receipts</div>

                <div className="mt-1 text-xl font-semibold">
                  {formatMoney(report.summary.totalCustomerReceipts)}
                </div>
              </div>

              <div className="rounded-lg border bg-gray-50 p-4">
                <div className="text-sm text-gray-500">Expenses</div>

                <div className="mt-1 text-xl font-semibold">
                  {formatMoney(report.summary.totalExpenses)}
                </div>
              </div>
            </div>
          </div>

          {/* ==================================================
              CASH RECONCILIATION
          =================================================== */}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* EXPECTED CASH */}

            <div className="rounded-lg bg-white p-6 shadow">
              <h2 className="mb-5 text-lg font-bold text-gray-800">Expected Cash</h2>

              <div className="space-y-0">
                <CashRow label="Starting Float" amount={openingFloat} />

                <CashRow label="Cash Payments (Sales)" amount={cashSales} />

                <CashRow label="Cash Customer Receipts" amount={cashCustomerReceipts} />

                <CashRow label="Cash Back" amount={cashBack} deduction />

                <CashRow
                  label="Cash Payments (Purchases)"
                  amount={cashPurchasePayments}
                  deduction
                />

                <CashRow
                  label="Cash Supplier Payments"
                  amount={cashSupplierPayments}
                  deduction
                />

                <CashRow label="Cash Expenses" amount={cashExpenses} deduction />

                <div className="mt-4 flex items-center justify-between border-t-2 pt-4">
                  <span className="text-lg font-bold text-gray-800">Expected Cash</span>

                  <span className="text-xl font-bold text-gray-900">
                    {formatMoney(expectedCash)}
                  </span>
                </div>
              </div>
            </div>

            {/* PHYSICAL CASH */}

            <div className="rounded-lg bg-white p-6 shadow">
              <h2 className="mb-5 text-lg font-bold text-gray-800">
                Physical Cash Count
              </h2>

              <div className="mb-5">
                <label className="mb-2 block text-sm font-medium text-gray-600">
                  Starting Float
                </label>

                {cashSessionStatus === 'NONE' ? (
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={startingFloat}
                      onChange={e => setStartingFloat(e.target.value)}
                      placeholder="Enter starting float"
                      className="flex-1 rounded-md border border-gray-300 px-3 py-3 focus:border-blue-500 focus:outline-none"
                    />

                    <button
                      type="button"
                      onClick={openCashSession}
                      className="rounded-md bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
                    >
                      Open Till
                    </button>
                  </div>
                ) : cashSessionStatus === 'OPEN' ? (
                  <div className="rounded-md border border-green-200 bg-green-50 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-medium uppercase text-green-700">
                          Opening Float
                        </div>

                        <div className="mt-1 text-xl font-bold text-green-800">
                          {formatMoney(Number(startingFloat || 0))}
                        </div>
                      </div>
                      <div
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          cashSessionStatus === 'OPEN'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {cashSessionStatus === 'OPEN' ? 'TILL OPEN' : 'TILL CLOSED'}
                      </div>{' '}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-md border border-gray-200 bg-gray-50 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-medium uppercase text-gray-500">
                          Opening Float
                        </div>

                        <div className="mt-1 text-xl font-bold text-gray-700">
                          {formatMoney(Number(startingFloat || 0))}
                        </div>
                      </div>

                      <div className="rounded-full bg-gray-200 px-3 py-1 text-xs font-semibold text-gray-600">
                        TILL CLOSED
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-lg border">
                <div className="grid grid-cols-3 bg-gray-50 px-4 py-3 text-sm font-semibold text-gray-700">
                  <div>Denomination</div>
                  <div>Qty</div>
                  <div className="text-right">Total</div>
                </div>

                {DENOMINATIONS.map(denomination => {
                  const qty = Number(denominationQty[denomination] || 0);

                  const total = denomination * qty;

                  return (
                    <div
                      key={denomination}
                      className="grid grid-cols-3 items-center border-t px-4 py-3"
                    >
                      <div className="font-medium text-gray-700">
                        KSh {denomination.toLocaleString()}
                      </div>

                      <div>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          disabled={cashSessionStatus === 'CLOSED'}
                          value={denominationQty[denomination] ?? ''}
                          onChange={e =>
                            setDenominationQty(prev => ({
                              ...prev,
                              [denomination]: e.target.value,
                            }))
                          }
                          placeholder="Qty"
                          className={`w-24 rounded-md border px-3 py-2 ${
                            cashSessionStatus === 'CLOSED'
                              ? 'cursor-not-allowed bg-gray-100 text-gray-600'
                              : 'border-gray-300'
                          }`}
                        />
                      </div>

                      <div className="text-right font-medium">{formatMoney(total)}</div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 border-t pt-5">
                <label className="mb-2 block text-sm font-medium text-gray-600">
                  Manual Closing Amount
                </label>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={cashSessionStatus === 'CLOSED'}
                  value={manualClosing}
                  onChange={e => setManualClosing(e.target.value)}
                  placeholder="Optional manual total"
                  className="w-full rounded-md border border-gray-300 px-3 py-3"
                />

                <p className="mt-2 text-xs text-gray-500">
                  If denomination quantities are entered, the denomination count takes
                  priority.
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t-2 pt-4">
                <span className="text-lg font-bold text-gray-800">Physical Cash</span>

                <span className="text-xl font-bold text-gray-900">
                  {formatMoney(physicalCash)}
                </span>
              </div>
            </div>
          </div>

          {/* ==================================================
              RECONCILIATION RESULT
          =================================================== */}

          <div className="rounded-lg bg-white p-6 shadow">
            <h2 className="mb-5 text-lg font-bold text-gray-800">Cash Reconciliation</h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-lg border bg-gray-50 p-5">
                <div className="text-sm text-gray-500">Expected Cash</div>

                <div className="mt-2 text-2xl font-bold">{formatMoney(expectedCash)}</div>
              </div>

              <div className="rounded-lg border bg-gray-50 p-5">
                <div className="text-sm text-gray-500">Physical Cash</div>

                <div className="mt-2 text-2xl font-bold">{formatMoney(physicalCash)}</div>
              </div>

              <div
                className={`rounded-lg border p-5 ${
                  varianceStatus === 'BALANCED'
                    ? 'border-green-200 bg-green-50'
                    : varianceStatus === 'EXCESS'
                      ? 'border-blue-200 bg-blue-50'
                      : varianceStatus === 'SHORTAGE'
                        ? 'border-red-200 bg-red-50'
                        : 'bg-gray-50'
                }`}
              >
                <div className="text-sm text-gray-500">Variance</div>

                <div className="mt-2 text-2xl font-bold">
                  {formatMoney(Math.abs(variance))}
                </div>

                <div
                  className={`mt-1 text-sm font-semibold ${
                    varianceStatus === 'BALANCED'
                      ? 'text-green-700'
                      : varianceStatus === 'EXCESS'
                        ? 'text-blue-700'
                        : varianceStatus === 'SHORTAGE'
                          ? 'text-red-700'
                          : 'text-gray-500'
                  }`}
                >
                  {varianceStatus === 'BALANCED' && 'BALANCED'}

                  {varianceStatus === 'EXCESS' && 'EXCESS CASH'}

                  {varianceStatus === 'SHORTAGE' && 'CASH SHORTAGE'}

                  {varianceStatus === 'UNCOUNTED' && 'AWAITING CASH COUNT'}
                </div>
              </div>
            </div>
          </div>

          {/* ==================================================
              CLOSING
          =================================================== */}

          <div className="rounded-lg bg-white p-6 shadow">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-800">Daily Closing</h2>

                <p className="mt-1 text-sm text-gray-500">
                  Close the till after counting the physical cash. Any shortage or excess
                  will be recorded as part of the day's closing.
                </p>
              </div>

              <button
                type="button"
                disabled={!cashSessionOpen || varianceStatus === 'UNCOUNTED'}
                onClick={handleCloseAccounts}
                className={`rounded-md px-6 py-3 font-semibold text-white ${
                  cashSessionOpen && varianceStatus !== 'UNCOUNTED'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'cursor-not-allowed bg-gray-400'
                }`}
              >
                Close Accounts
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/*
 * ============================================================
 * CASH ROW
 * ============================================================
 */

function CashRow({
  label,
  amount,
  deduction = false,
}: {
  label: string;
  amount: number;
  deduction?: boolean;
}) {
  const value = Number(amount || 0);

  return (
    <div className="flex items-center justify-between border-b py-3">
      <span className="text-gray-700">{label}</span>

      <span
        className={
          deduction && value > 0
            ? 'font-medium text-red-600'
            : 'font-medium text-gray-900'
        }
      >
        {deduction ? formatDeduction(value) : formatMoney(value)}
      </span>
    </div>
  );
}
