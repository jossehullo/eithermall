'use client';

type Props = {
  items: any[];
};

export default function SaleItemsTable({ items }: Props) {
  return (
    <div className="rounded-lg border bg-white">
      <div className="border-b px-6 py-4">
        <h2 className="text-lg font-semibold">Products</h2>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left">Product</th>
              <th className="px-4 py-3 text-center">UOM</th>
              <th className="px-4 py-3 text-center">Quantity</th>
              <th className="px-4 py-3 text-right">Unit Price</th>
              <th className="px-4 py-3 text-right">Line Total</th>
            </tr>
          </thead>

          <tbody>
            {items?.map((item: any, index: number) => (
              <tr key={index} className="border-t hover:bg-gray-50">
                <td className="px-4 py-3">{item.product?.name ?? '-'}</td>

                <td className="px-4 py-3 text-center">{item.unit}</td>

                <td className="px-4 py-3 text-center">{item.quantity}</td>

                <td className="px-4 py-3 text-right">
                  KSh {(item.sellingPrice ?? 0).toLocaleString()}
                </td>

                <td className="px-4 py-3 text-right font-medium">
                  KSh {(item.lineTotal ?? 0).toLocaleString()}
                </td>
              </tr>
            ))}

            {(!items || items.length === 0) && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-gray-500">
                  No products found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
