'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

import { useAuth } from '@/context/AuthContext';

import { getPurchases } from '@/services/purchaseService';

import { Purchase } from '@/types/purchase';

function getToday() {
  return new Date().toISOString().split('T')[0];
}

function formatMoney(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function DailyPurchasePage() {
  const { user } = useAuth();

  const [selectedDate, setSelectedDate] = useState(getToday());

  const [search, setSearch] = useState('');

  const [purchases, setPurchases] = useState<Purchase[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState('');

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canViewPurchases =
    isAdmin || user?.permissions?.includes('purchases.view') === true;

  const canEditPurchases =
    isAdmin || user?.permissions?.includes('purchases.edit') === true;

  const canReturnPurchases =
    isAdmin || user?.permissions?.includes('purchases.return') === true;

  const canExchangePurchases =
    isAdmin || user?.permissions?.includes('purchases.exchange') === true;
  /*
   * Editing is only allowed for today's purchases.
   *
   * Viewing older daily purchases remains allowed.
   */
  const isToday = selectedDate === getToday();

  const canEditSelectedDate = canEditPurchases && isToday;

  const totalPurchaseValue = useMemo(
    () => purchases.reduce((sum, purchase) => sum + Number(purchase.totalAmount || 0), 0),
    [purchases]
  );

  const totalPaid = useMemo(
    () => purchases.reduce((sum, purchase) => sum + Number(purchase.amountPaid || 0), 0),
    [purchases]
  );

  const totalBalance = useMemo(
    () => purchases.reduce((sum, purchase) => sum + Number(purchase.balance || 0), 0),
    [purchases]
  );

  async function loadDailyPurchases() {
    if (!canViewPurchases) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const data = await getPurchases(1, search, selectedDate);

      setPurchases(data.purchases || []);
    } catch (err: any) {
      console.error(err);

      setPurchases([]);

      setError(err?.response?.data?.message || 'Failed to load daily purchases.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!user || !canViewPurchases) {
      setLoading(false);
      return;
    }

    loadDailyPurchases();
  }, [selectedDate, search, user, canViewPurchases]);

  if (!canViewPurchases) {
    return (
      <div className="rounded-xl border bg-white p-8">
        <h1 className="text-2xl font-bold">Daily Purchase</h1>

        <p className="mt-2 text-gray-600">
          You are not authorized to view daily purchases.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      {/* =====================================
          HEADER
      ===================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Daily Purchase</h1>

          <p className="mt-1 text-sm text-gray-600">
            View and manage supplier purchases for a selected day.
          </p>
        </div>

        {!isToday && (
          <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
            Previous-day purchases are read-only.
          </div>
        )}
      </div>

      {/* =====================================
          FILTERS
      ===================================== */}

      <div className="grid gap-4 md:grid-cols-[220px_1fr]">
        <div>
          <label className="mb-2 block text-sm font-medium">Date</label>

          <input
            type="date"
            value={selectedDate}
            onChange={event => setSelectedDate(event.target.value)}
            className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">Search</label>

          <input
            type="text"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search purchase number or supplier invoice..."
            className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* =====================================
          ERROR
      ===================================== */}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* =====================================
          DAILY SUMMARY
      ===================================== */}

      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Purchase Invoices</div>

          <div className="mt-2 text-2xl font-bold">{purchases.length}</div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Total Purchases</div>

          <div className="mt-2 text-2xl font-bold">
            KSh {formatMoney(totalPurchaseValue)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Paid</div>

          <div className="mt-2 text-2xl font-bold text-blue-600">
            KSh {formatMoney(totalPaid)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Outstanding</div>

          <div
            className={`mt-2 text-2xl font-bold ${
              totalBalance > 0 ? 'text-red-600' : 'text-green-600'
            }`}
          >
            KSh {formatMoney(totalBalance)}
          </div>
        </div>
      </div>

      {/* =====================================
          PURCHASE LIST
      ===================================== */}

      <div className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-col gap-2 border-b px-6 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-semibold">
              Purchases for {formatDate(selectedDate)}
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Purchases received on the selected date.
            </p>
          </div>

          <span className="text-sm text-gray-500">
            {purchases.length} {purchases.length === 1 ? 'purchase' : 'purchases'}
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-gray-500">Loading daily purchases...</div>
        ) : purchases.length === 0 ? (
          <div className="p-10 text-center text-gray-500">
            No purchases found for {formatDate(selectedDate)}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-left">Date</th>

                  <th className="px-5 py-3 text-left">Purchase #</th>

                  <th className="px-5 py-3 text-left">Supplier</th>

                  <th className="px-5 py-3 text-center">Items</th>

                  <th className="px-5 py-3 text-right">Total</th>

                  <th className="px-5 py-3 text-right">Paid</th>

                  <th className="px-5 py-3 text-right">Balance</th>

                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>

              <tbody>
                {purchases.map(purchase => {
                  const unpaid = Number(purchase.balance || 0) > 0;

                  return (
                    <tr key={purchase._id} className="border-t hover:bg-gray-50">
                      <td className="px-5 py-4">
                        {new Date(purchase.purchaseDate).toLocaleDateString('en-GB')}
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-medium">{purchase.purchaseNumber}</div>

                        {purchase.supplierInvoiceNumber && (
                          <div className="mt-1 text-xs text-gray-500">
                            Supplier invoice: {purchase.supplierInvoiceNumber}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">{purchase.supplier?.name || '-'}</td>

                      <td className="px-5 py-4 text-center">
                        {purchase.items?.length || 0}
                      </td>

                      <td className="px-5 py-4 text-right font-medium">
                        KSh {formatMoney(purchase.totalAmount)}
                      </td>

                      <td className="px-5 py-4 text-right text-blue-600">
                        KSh {formatMoney(purchase.amountPaid)}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <span
                          className={
                            unpaid
                              ? 'font-semibold text-red-600'
                              : 'font-semibold text-green-600'
                          }
                        >
                          KSh {formatMoney(purchase.balance)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          {/* VIEW */}
                          <Link
                            href={`/backoffice/purchases/${purchase._id}`}
                            className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-gray-50"
                          >
                            View
                          </Link>
                          {/* EDIT */}
                          {canEditSelectedDate ? (
                            <Link
                              href={`/backoffice/purchases/${purchase._id}/edit`}
                              className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                            >
                              Edit
                            </Link>
                          ) : (
                            <span className="rounded-lg bg-gray-100 px-3 py-2 text-sm text-gray-400">
                              Edit
                            </span>
                          )}
                          {/* RETURN / EXCHANGE */}
                          {unpaid ? (
                            canReturnPurchases ? (
                              <Link
                                href={`/backoffice/purchases/${purchase._id}/adjustment`}
                                className="rounded-lg border border-red-300 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                              >
                                Return
                              </Link>
                            ) : (
                              <span
                                title="You are not authorized to return purchases."
                                className="cursor-not-allowed rounded-lg bg-gray-100 px-3 py-2 text-sm text-gray-400"
                              >
                                Return
                              </span>
                            )
                          ) : canExchangePurchases ? (
                            <Link
                              href={`/backoffice/purchases/${purchase._id}/adjustment`}
                              className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-medium text-amber-700 hover:bg-amber-50"
                            >
                              Exchange
                            </Link>
                          ) : (
                            <span
                              title="You are not authorized to exchange purchases."
                              className="cursor-not-allowed rounded-lg bg-gray-100 px-3 py-2 text-sm text-gray-400"
                            >
                              Exchange
                            </span>
                          )}{' '}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
