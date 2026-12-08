'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import StockAdjustmentTable from '@/components/backoffice/stock-adjustments/StockAdjustmentTable';

import { getStockAdjustments } from '@/services/stockAdjustmentService';

import { StockAdjustment } from '@/types/stockAdjustment';

export default function StockAdjustmentsPage() {
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadAdjustments() {
    try {
      setLoading(true);

      const data = await getStockAdjustments();

      setAdjustments(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAdjustments();
  }, []);

  return (
    <>
      {/* Header */}

      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Stock Adjustments</h1>

          <p className="mt-1 text-gray-500">
            Correct and review inventory stock adjustments.
          </p>
        </div>

        <Link
          href="/backoffice/stock-adjustments/new"
          className="whitespace-nowrap rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700"
        >
          + New Adjustment
        </Link>
      </div>

      {/* Adjustment History */}

      <StockAdjustmentTable adjustments={adjustments} loading={loading} />
    </>
  );
}
