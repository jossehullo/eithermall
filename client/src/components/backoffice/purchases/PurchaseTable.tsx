'use client';

import Link from 'next/link';

import { Purchase } from '@/types/purchase';

type Props = {
  purchases: Purchase[];
  loading: boolean;
};

export default function PurchaseTable({ purchases, loading }: Props) {
  if (loading) {
    return (
      <div className="rounded-lg border bg-white p-6 text-gray-500">
        Loading purchases...
      </div>
    );
  }

  if (purchases.length === 0) {
    return (
      <div className="rounded-lg border bg-white p-6 text-gray-500">
        No purchases found.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border bg-white">
      <table className="min-w-full">
        <thead>
          <tr className="border-b bg-gray-50 text-left">
            <th className="px-6 py-4 font-semibold">Date</th>
            <th className="px-6 py-4 font-semibold">Purchase #</th>
            <th className="px-6 py-4 font-semibold">Supplier</th>
            <th className="px-6 py-4 font-semibold">Items</th>
            <th className="px-6 py-4 font-semibold">Total</th>
            <th className="px-6 py-4 font-semibold">Paid</th>
            <th className="px-6 py-4 font-semibold">Balance</th>
            <th className="px-6 py-4 font-semibold">Action</th>
          </tr>
        </thead>

        <tbody>
          {purchases.map(purchase => (
            <tr key={purchase._id} className="border-t hover:bg-gray-50">
              <td className="px-6 py-4 text-sm">
                {new Date(purchase.purchaseDate).toLocaleDateString()}
              </td>

              <td className="px-6 py-4 font-medium">{purchase.purchaseNumber}</td>

              <td className="px-6 py-4">{purchase.supplier?.name || '-'}</td>

              <td className="px-6 py-4">{purchase.items?.length || 0}</td>

              <td className="px-6 py-4 font-medium">
                KSh {Number(purchase.totalAmount || 0).toLocaleString()}
              </td>

              <td className="px-6 py-4">
                KSh {Number(purchase.amountPaid || 0).toLocaleString()}
              </td>

              <td className="px-6 py-4">
                <span
                  className={
                    Number(purchase.balance || 0) > 0
                      ? 'font-medium text-red-600'
                      : 'font-medium text-green-600'
                  }
                >
                  KSh {Number(purchase.balance || 0).toLocaleString()}
                </span>
              </td>

              <td className="px-6 py-4">
                <Link
                  href={`/backoffice/purchases/${purchase._id}/edit`}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
                >
                  Edit
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
