'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import PurchaseTable from '@/components/backoffice/purchases/PurchaseTable';
import { getPurchases } from '@/services/purchaseService';
import { Purchase } from '@/types/purchase';

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [selectedDate, setSelectedDate] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  });

  const [totalPages, setTotalPages] = useState(1);
  const [totalPurchases, setTotalPurchases] = useState(0);

  async function loadPurchases() {
    try {
      setLoading(true);

      const data = await getPurchases(page, search, selectedDate);

      setPurchases(data.purchases || []);
      setTotalPages(data.totalPages || 1);
      setTotalPurchases(data.totalPurchases || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPurchases();
  }, [page, search, selectedDate]);

  return (
    <>
      {/* Header */}

      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Purchases</h1>

          <p className="mt-1 text-gray-500">Receive and manage supplier purchases.</p>
        </div>

        <Link
          href="/backoffice/purchases/new"
          className="whitespace-nowrap rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700"
        >
          + Receive Purchase
        </Link>
      </div>

      {/* Search */}

      <div className="mb-6">
        <input
          type="text"
          placeholder="Search purchase number or supplier invoice..."
          value={search}
          onChange={event => {
            setSearch(event.target.value);
            setPage(1);
          }}
          className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
        />
      </div>

      {/* Purchase Table */}

      <PurchaseTable purchases={purchases} loading={loading} />

      {/* Footer / Pagination */}

      {!loading && totalPurchases > 0 && (
        <div className="mt-6 flex items-center justify-between">
          <p className="text-sm text-gray-500">
            Showing {purchases.length} of {totalPurchases} purchases
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 1}
              onClick={() => setPage(current => current - 1)}
              className="rounded-lg border px-4 py-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Prev
            </button>

            <span className="rounded-lg border bg-black px-4 py-2 text-white">
              {page}
            </span>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage(current => current + 1)}
              className="rounded-lg border px-4 py-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </>
  );
}
