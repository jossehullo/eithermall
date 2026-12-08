'use client';

import { useEffect, useState } from 'react';

import { getDailySales } from '@/services/saleService';

import SalesTabs from './SalesTabs';

function getToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export default function SalesPage() {
  const [loading, setLoading] = useState(true);

  const [selectedDate, setSelectedDate] = useState(getToday());

  const [dailyData, setDailyData] = useState<any>(null);

  const [error, setError] = useState('');

  async function loadData(date: string) {
    try {
      setLoading(true);
      setError('');

      const result = await getDailySales(date);

      setDailyData(result);
    } catch (err: any) {
      console.error(err);

      setError(err?.response?.data?.message || err?.message || 'Failed to load sales.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData(selectedDate);
  }, [selectedDate]);

  return (
    <div className="space-y-6">
      {/* HEADER */}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Sales</h1>

          <p className="text-gray-500">Daily sales monitoring and reconciliation.</p>
        </div>

        <div className="relative">
          <input
            type="date"
            value={selectedDate}
            onChange={event => setSelectedDate(event.target.value)}
            className="rounded-md border px-3 py-2"
          />

          {loading && (
            <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" />
            </div>
          )}
        </div>
      </div>

      {/* ERROR */}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* SALES CONTENT */}

      {dailyData ? (
        <div
          className={
            loading
              ? 'transition-opacity duration-200 opacity-60'
              : 'transition-opacity duration-200 opacity-100'
          }
        >
          <SalesTabs data={dailyData} selectedDate={selectedDate} />
        </div>
      ) : loading ? (
        <div className="rounded-lg border bg-white p-10 text-center text-gray-500">
          Loading sales...
        </div>
      ) : (
        <div className="rounded-lg border bg-white p-10 text-center text-gray-500">
          No sales data available.
        </div>
      )}
    </div>
  );
}
