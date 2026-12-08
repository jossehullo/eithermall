'use client';

import { useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

interface CashSessionUser {
  _id: string;
  username?: string;
  email?: string;
}

interface CashSession {
  _id: string;
  businessDate: string;
  openingFloat: number;
  expectedClosingCash: number | null;
  actualClosingCash: number | null;
  variance: number | null;
  status: 'OPEN' | 'CLOSED';

  openedBy?: CashSessionUser | null;
  closedBy?: CashSessionUser | null;

  openedAt: string;
  closedAt: string | null;

  closingDenominations?: Record<string, number>;
  closingNotes?: string;
}

function formatMoney(value: number | null | undefined) {
  if (value === null || value === undefined) {
    return '—';
  }

  return `KSh ${Number(value).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string) {
  if (!value) return '—';

  const date = new Date(value);

  return date.toLocaleDateString('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(value: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  return date.toLocaleString('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getUserName(user?: CashSessionUser | null) {
  if (!user) return '—';

  return user.username || user.email || 'Unknown';
}

export default function CashTillHistoryPage() {
  const { user, loading: authLoading, hasPermission } = useAuth();

  const [sessions, setSessions] = useState<CashSession[]>([]);

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [selectedSession, setSelectedSession] = useState<CashSession | null>(null);

  const canView =
    user?.role === 'admin' ||
    (hasPermission('reports.view') && hasPermission('reports.cashTill.view'));

  const loadHistory = async () => {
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

      const query = params.toString();

      const response = await fetch(
        `${API_BASE_URL}/reports/cash-till${query ? `?${query}` : ''}`,
        {
          headers: token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {},
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to load Cash/Till History.');
      }

      setSessions(data.sessions || []);
    } catch (err: any) {
      console.error('Cash/Till History error:', err);

      setError(err.message || 'Failed to load Cash/Till History.');

      setSessions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && canView) {
      loadHistory();
    }
  }, [authLoading, canView]);

  if (authLoading) {
    return <div className="p-6">Loading...</div>;
  }

  if (!canView) {
    return (
      <div className="p-6">
        <div className="rounded-lg border border-red-200 bg-red-50 p-6">
          <h2 className="text-lg font-semibold text-red-700">Access Denied</h2>

          <p className="mt-2 text-sm text-red-600">
            You do not have permission to view Cash/Till History.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="cash-till-report space-y-6 pb-10">
      {/* HEADER */}

      <div className="rounded-lg bg-white p-6 shadow">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Cash/Till History</h1>

            <p className="mt-1 text-sm text-gray-500">
              Show me what happened to the till on each day.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || sessions.length === 0}
              className="rounded-md border border-gray-300 bg-white px-5 py-2.5 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Print
            </button>

            <button
              type="button"
              onClick={loadHistory}
              disabled={loading}
              className="rounded-md bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Loading...' : 'Refresh'}
            </button>
          </div>
        </div>
      </div>

      {/* FILTERS */}

      <div className="cash-till-no-print rounded-lg bg-white p-6 shadow">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-600">From</label>

            <input
              type="date"
              value={from}
              onChange={e => setFrom(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-600">To</label>

            <input
              type="date"
              value={to}
              onChange={e => setTo(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={loadHistory}
              disabled={loading}
              className="w-full rounded-md border border-gray-300 bg-gray-50 px-4 py-2 font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              Apply Filter
            </button>
          </div>
        </div>
      </div>

      {/* ERROR */}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* REPORT TABLE */}

      <div className="overflow-x-auto rounded-lg bg-white shadow">
        <div className="p-6 pb-3">
          <h2 className="text-lg font-bold text-gray-800">Till Sessions</h2>

          <p className="mt-1 text-sm text-gray-500">
            {sessions.length} session
            {sessions.length === 1 ? '' : 's'}
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-gray-500">
            Loading Cash/Till History...
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-10 text-center text-gray-500">
            No cash sessions found for the selected period.
          </div>
        ) : (
          <table className="w-full min-w-[1100px] border-collapse">
            <thead>
              <tr className="border-t border-b bg-gray-50 text-left text-sm text-gray-600">
                <th className="px-4 py-3 font-semibold">Date</th>

                <th className="px-4 py-3 font-semibold">Opening Float</th>

                <th className="px-4 py-3 font-semibold">Expected</th>

                <th className="px-4 py-3 font-semibold">Actual</th>

                <th className="px-4 py-3 font-semibold">Variance</th>

                <th className="px-4 py-3 font-semibold">Status</th>

                <th className="px-4 py-3 font-semibold">Opened By</th>

                <th className="px-4 py-3 font-semibold">Closed By</th>

                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>

            <tbody>
              {sessions.map(session => {
                const variance = Number(session.variance || 0);

                return (
                  <tr
                    key={session._id}
                    className="border-b last:border-b-0 hover:bg-gray-50"
                  >
                    <td className="px-4 py-4 font-medium text-gray-900">
                      {formatDate(session.businessDate)}
                    </td>

                    <td className="px-4 py-4 text-gray-700">
                      {formatMoney(session.openingFloat)}
                    </td>

                    <td className="px-4 py-4 text-gray-700">
                      {formatMoney(session.expectedClosingCash)}
                    </td>

                    <td className="px-4 py-4 text-gray-700">
                      {formatMoney(session.actualClosingCash)}
                    </td>

                    <td className="px-4 py-4">
                      {session.variance === null ? (
                        <span className="text-gray-500">—</span>
                      ) : (
                        <span
                          className={
                            variance === 0
                              ? 'font-medium text-green-700'
                              : variance > 0
                                ? 'font-medium text-blue-700'
                                : 'font-medium text-red-700'
                          }
                        >
                          {variance > 0 ? '+' : ''}
                          {formatMoney(variance)}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          session.status === 'CLOSED'
                            ? 'bg-gray-100 text-gray-700'
                            : 'bg-green-100 text-green-700'
                        }`}
                      >
                        {session.status}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-gray-700">
                      {getUserName(session.openedBy)}
                    </td>

                    <td className="px-4 py-4 text-gray-700">
                      {getUserName(session.closedBy)}
                    </td>

                    <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={() => setSelectedSession(session)}
                        className="cash-till-no-print rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* SESSION DETAIL */}

      {selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="sticky top-0 flex items-center justify-between border-b bg-white p-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Till Session Details</h2>

                <p className="mt-1 text-sm text-gray-500">
                  {formatDate(selectedSession.businessDate)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedSession(null)}
                className="rounded-md px-3 py-1 text-2xl text-gray-500 hover:bg-gray-100"
              >
                ×
              </button>
            </div>

            <div className="space-y-6 p-6">
              {/* OPENING */}

              <section>
                <h3 className="mb-3 text-lg font-semibold text-gray-800">Opening</h3>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <DetailItem
                    label="Business Date"
                    value={formatDate(selectedSession.businessDate)}
                  />

                  <DetailItem
                    label="Opening Float"
                    value={formatMoney(selectedSession.openingFloat)}
                  />

                  <DetailItem
                    label="Opened By"
                    value={getUserName(selectedSession.openedBy)}
                  />

                  <DetailItem
                    label="Opened At"
                    value={formatDateTime(selectedSession.openedAt)}
                  />
                </div>
              </section>

              {/* CLOSING */}

              <section>
                <h3 className="mb-3 text-lg font-semibold text-gray-800">Closing</h3>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <DetailItem
                    label="Expected Closing Cash"
                    value={formatMoney(selectedSession.expectedClosingCash)}
                  />

                  <DetailItem
                    label="Actual Physical Cash"
                    value={formatMoney(selectedSession.actualClosingCash)}
                  />

                  <DetailItem
                    label="Variance"
                    value={formatMoney(selectedSession.variance)}
                  />

                  <DetailItem label="Status" value={selectedSession.status} />

                  <DetailItem
                    label="Closed By"
                    value={getUserName(selectedSession.closedBy)}
                  />

                  <DetailItem
                    label="Closed At"
                    value={formatDateTime(selectedSession.closedAt)}
                  />
                </div>
              </section>

              {/* DENOMINATIONS */}

              <section>
                <h3 className="mb-3 text-lg font-semibold text-gray-800">
                  Closing Cash Count
                </h3>

                {selectedSession.closingDenominations &&
                Object.keys(selectedSession.closingDenominations).length > 0 ? (
                  <div className="overflow-hidden rounded-lg border">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-gray-50 text-left text-sm">
                          <th className="px-4 py-3">Denomination</th>

                          <th className="px-4 py-3">Quantity</th>

                          <th className="px-4 py-3 text-right">Total</th>
                        </tr>
                      </thead>

                      <tbody>
                        {Object.entries(selectedSession.closingDenominations)
                          .sort(([a], [b]) => Number(b) - Number(a))
                          .map(([denomination, quantity]) => (
                            <tr key={denomination} className="border-t">
                              <td className="px-4 py-3">
                                {formatMoney(Number(denomination))}
                              </td>

                              <td className="px-4 py-3">{quantity}</td>

                              <td className="px-4 py-3 text-right font-medium">
                                {formatMoney(Number(denomination) * Number(quantity))}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="rounded-lg border bg-gray-50 p-4 text-sm text-gray-500">
                    No denomination count was recorded.
                  </div>
                )}
              </section>

              {/* NOTES */}

              {selectedSession.closingNotes && (
                <section>
                  <h3 className="mb-3 text-lg font-semibold text-gray-800">
                    Closing Notes
                  </h3>

                  <div className="rounded-lg border bg-gray-50 p-4 text-sm text-gray-700">
                    {selectedSession.closingNotes}
                  </div>
                </section>
              )}
            </div>

            <div className="sticky bottom-0 flex justify-end border-t bg-white p-5">
              <button
                type="button"
                onClick={() => setSelectedSession(null)}
                className="rounded-md bg-gray-900 px-5 py-2.5 font-medium text-white hover:bg-gray-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-gray-50 p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
      </div>

      <div className="mt-1 font-semibold text-gray-800">{value}</div>
    </div>
  );
}
<style jsx global>{`
  @media print {
    body * {
      visibility: hidden !important;
    }

    .cash-till-report,
    .cash-till-report * {
      visibility: visible !important;
    }

    .cash-till-report {
      position: absolute !important;
      left: 0 !important;
      top: 0 !important;
      width: 100% !important;
      padding: 20px !important;
      margin: 0 !important;
    }

    .cash-till-no-print {
      display: none !important;
    }

    .cash-till-report button {
      display: none !important;
    }

    .cash-till-report .shadow {
      box-shadow: none !important;
    }

    .cash-till-report .bg-white {
      background: white !important;
    }

    .cash-till-report table {
      width: 100% !important;
      border-collapse: collapse !important;
    }

    .cash-till-report th,
    .cash-till-report td {
      border: 1px solid #d1d5db !important;
      padding: 8px !important;
    }

    .cash-till-report tr {
      break-inside: avoid;
    }
  }
`}</style>;
