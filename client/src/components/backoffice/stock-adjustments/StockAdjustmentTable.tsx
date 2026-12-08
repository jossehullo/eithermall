import { StockAdjustment } from '@/types/stockAdjustment';

type Props = {
  adjustments: StockAdjustment[];
  loading: boolean;
};

export default function StockAdjustmentTable({ adjustments, loading }: Props) {
  if (loading) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center">
        Loading stock adjustments...
      </div>
    );
  }

  if (adjustments.length === 0) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center text-gray-500">
        No stock adjustments found.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-white">
      <table className="min-w-full">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left">Date</th>
            <th className="px-6 py-3 text-left">Product</th>
            <th className="px-6 py-3 text-left">Type</th>
            <th className="px-6 py-3 text-left">Quantity</th>
            <th className="px-6 py-3 text-left">Stock</th>
            <th className="px-6 py-3 text-left">Reason</th>
            <th className="px-6 py-3 text-left">User</th>
          </tr>
        </thead>

        <tbody>
          {adjustments.map(adjustment => (
            <tr key={adjustment._id} className="border-t">
              <td className="px-6 py-4 text-sm">
                {new Date(adjustment.createdAt).toLocaleString()}
              </td>

              <td className="px-6 py-4 font-medium">{adjustment.product?.name || '-'}</td>

              <td className="px-6 py-4">
                {adjustment.type === 'INCREASE' ? (
                  <span className="rounded-full bg-green-100 px-3 py-1 text-sm text-green-700">
                    Increase
                  </span>
                ) : (
                  <span className="rounded-full bg-red-100 px-3 py-1 text-sm text-red-700">
                    Decrease
                  </span>
                )}
              </td>

              <td className="px-6 py-4">
                {adjustment.quantity} {adjustment.unit}
              </td>

              <td className="px-6 py-4">
                {adjustment.previousStock}
                {' → '}
                {adjustment.newStock}
              </td>

              <td className="px-6 py-4">{adjustment.reason.replaceAll('_', ' ')}</td>

              <td className="px-6 py-4">
                {adjustment.createdBy?.name || adjustment.createdBy?.email || '-'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
