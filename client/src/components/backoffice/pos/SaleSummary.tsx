'use client';

import { InvoiceItem } from '@/types/product';

interface SaleSummaryProps {
  items: InvoiceItem[];
}

export default function SaleSummary({ items }: SaleSummaryProps) {
  const totalItems = items.length;

  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  const grossTotal = items.reduce(
    (sum, item) => sum + item.quantity * item.sellingPrice,
    0
  );

  const totalDiscount = items.reduce((sum, item) => sum + item.discount, 0);

  const netTotal = grossTotal - totalDiscount;

  return (
    <div className="w-full min-w-0 bg-white rounded-lg shadow p-3 sm:p-6">
      <h2 className="text-lg font-semibold mb-4">Sale Summary</h2>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
        <div className="border rounded-lg p-3 sm:p-4 min-w-0">
          <div className="text-sm text-gray-500">Products</div>
          <div className="text-2xl font-bold">{totalItems}</div>
        </div>

        <div className="border rounded-lg p-3 sm:p-4 min-w-0">
          <div className="text-sm text-gray-500">Quantity</div>
          <div className="text-2xl font-bold">{totalQuantity}</div>
        </div>

        <div className="border rounded-lg p-3 sm:p-4 min-w-0">
          <div className="text-sm text-gray-500">Gross</div>
          <div className="text-xl font-bold">KSh {grossTotal.toLocaleString()}</div>
        </div>

        <div className="border rounded-lg p-3 sm:p-4 min-w-0">
          <div className="text-sm text-gray-500">Discount</div>
          <div className="text-xl font-bold text-red-600">
            KSh {totalDiscount.toLocaleString()}
          </div>
        </div>

        <div className="border rounded-lg p-3 sm:p-4 bg-green-50 min-w-0">
          <div className="text-sm text-gray-500">Net Total</div>
          <div className="text-2xl font-bold text-green-700">
            KSh {netTotal.toLocaleString()}
          </div>
        </div>
      </div>
    </div>
  );
}
