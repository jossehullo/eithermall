'use client';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

type Props = {
  data: any;
  selectedDate: string;
};

export default function SalesOverview({ data, selectedDate }: Props) {
  const { user } = useAuth();

  const canEditSales =
    user?.role === 'admin' || user?.permissions?.includes('sales.edit');

  if (!data) return null;

  const formatSelectedDate = (dateString: string) => {
    if (!dateString) return '';

    const [year, month, day] = dateString.split('-').map(Number);

    const date = new Date(year, month - 1, day);

    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const displayDate = formatSelectedDate(selectedDate);

  return (
    <div className="space-y-8">
      {/* Summary Cards */}
      <div className="grid grid-cols-5 gap-4">
        <div className="rounded-lg border bg-white p-5">
          <p className="text-sm text-gray-500">Total Invoices</p>
          <h2 className="mt-2 text-3xl font-bold">{data.totalInvoices}</h2>
        </div>

        <div className="rounded-lg border bg-white p-5">
          <p className="text-sm text-gray-500">Total Sales</p>
          <h2 className="mt-2 text-3xl font-bold text-green-600">
            KSh {data.totalSales.toLocaleString()}
          </h2>
        </div>

        <div className="rounded-lg border bg-white p-5">
          <p className="text-sm text-gray-500">Payments</p>
          <h2 className="mt-2 text-3xl font-bold text-blue-600">
            KSh {data.totalNetPayments.toLocaleString()}
          </h2>
        </div>

        <div className="rounded-lg border bg-white p-5">
          <p className="text-sm text-gray-500">Change Given</p>
          <h2 className="mt-2 text-3xl font-bold text-amber-600">
            KSh {data.totalChange.toLocaleString()}
          </h2>
        </div>

        <div className="rounded-lg border bg-white p-5">
          <p className="text-sm text-gray-500">Balance</p>
          <h2 className="mt-2 text-3xl font-bold text-red-600">
            KSh {data.totalBalance.toLocaleString()}
          </h2>
        </div>
      </div>

      {/* Sales for selected date */}
      <div className="rounded-lg border bg-white">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h3 className="text-lg font-semibold">Sales for {displayDate}</h3>

          <span className="text-sm text-gray-500">{data.sales.length} invoice(s)</span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left">Invoice</th>
                <th className="px-4 py-3 text-left">Time</th>
                <th className="px-4 py-3 text-left">Customer</th>
                <th className="px-4 py-3 text-center">Items</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Received</th>
                <th className="px-4 py-3 text-right">Change</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-center">Action</th>
              </tr>
            </thead>

            <tbody>
              {data.sales.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-gray-500">
                    No sales found for {displayDate}.
                  </td>
                </tr>
              ) : (
                data.sales.map((sale: any) => {
                  const change = Math.max(
                    (sale.amountPaid || 0) - (sale.totalAmount || 0),
                    0
                  );

                  return (
                    <tr key={sale._id} className="border-t hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium">{sale.invoiceNumber}</td>

                      <td className="px-4 py-3">
                        {new Date(sale.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>

                      <td className="px-4 py-3">{sale.customer?.name || 'Walk-in'}</td>

                      <td className="px-4 py-3 text-center">{sale.items.length}</td>

                      <td className="px-4 py-3 text-right">
                        KSh {sale.totalAmount.toLocaleString()}
                      </td>

                      <td className="px-4 py-3 text-right text-blue-600">
                        KSh {sale.amountPaid.toLocaleString()}
                      </td>

                      <td className="px-4 py-3 text-right text-amber-600">
                        KSh {change.toLocaleString()}
                      </td>

                      <td className="px-4 py-3 text-right text-red-600">
                        KSh {sale.balance.toLocaleString()}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex justify-center gap-2">
                          <Link
                            href={`/backoffice/sales/${sale._id}`}
                            className="rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-700"
                          >
                            View
                          </Link>

                          {(() => {
                            const isSameDay =
                              selectedDate === new Date().toLocaleDateString('en-CA');

                            const canEditThisSale = canEditSales && isSameDay;

                            return canEditThisSale ? (
                              <Link
                                href={`/backoffice/sales/edit/${sale._id}`}
                                className="rounded bg-amber-500 px-3 py-1 text-white hover:bg-amber-600"
                              >
                                Edit
                              </Link>
                            ) : (
                              <button
                                type="button"
                                disabled
                                title={
                                  !canEditSales
                                    ? 'You do not have permission to edit sales.'
                                    : 'Previous-day sales cannot be edited.'
                                }
                                className="cursor-not-allowed rounded bg-gray-300 px-3 py-1 text-gray-500"
                              >
                                Edit
                              </button>
                            );
                          })()}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
