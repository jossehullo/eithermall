import Link from 'next/link';

import { Customer } from '@/types/customer';

type Props = {
  customers: Customer[];
  loading: boolean;
  onDelete: (id: string) => void;
};

export default function CustomerTable({ customers, loading, onDelete }: Props) {
  if (loading) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center">
        Loading customers...
      </div>
    );
  }

  if (customers.length === 0) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center text-gray-500">
        No customers found.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-white">
      <table className="min-w-full">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left">Customer</th>
            <th className="px-6 py-3 text-left">Contact</th>
            <th className="px-6 py-3 text-left">Phone</th>
            <th className="px-6 py-3 text-left">Credit</th>
            <th className="px-6 py-3 text-left">Status</th>
            <th className="px-6 py-3 text-right">Actions</th>
          </tr>
        </thead>

        <tbody>
          {customers.map(customer => (
            <tr key={customer._id} className="border-t">
              <td className="px-6 py-4 font-medium">{customer.name}</td>

              <td className="px-6 py-4">{customer.contactPerson || '-'}</td>

              <td className="px-6 py-4">{customer.phone || '-'}</td>

              <td className="px-6 py-4">
                {customer.creditAllowed ? (
                  <span className="rounded-full bg-yellow-100 px-3 py-1 text-sm text-yellow-700">
                    Allowed
                  </span>
                ) : (
                  <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
                    Cash
                  </span>
                )}
              </td>

              <td className="px-6 py-4">
                {customer.active ? (
                  <span className="rounded-full bg-green-100 px-3 py-1 text-sm text-green-700">
                    Active
                  </span>
                ) : (
                  <span className="rounded-full bg-red-100 px-3 py-1 text-sm text-red-700">
                    Inactive
                  </span>
                )}
              </td>

              <td className="px-6 py-4 text-right space-x-2">
                <Link
                  href={`/backoffice/customers/${customer._id}/edit`}
                  className="rounded border px-3 py-1 hover:bg-gray-100"
                >
                  Edit
                </Link>

                <button
                  onClick={() => onDelete(customer._id)}
                  className="rounded border border-red-500 px-3 py-1 text-red-600 hover:bg-red-50"
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
