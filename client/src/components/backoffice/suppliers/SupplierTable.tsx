import Link from 'next/link';

import { Supplier } from '@/types/supplier';

import { deleteSupplier } from '@/services/supplierService';

type Props = {
  suppliers: Supplier[];
  loading: boolean;
  onDelete: (id: string) => void;
};

type SupplierWithBalance = Supplier & {
  currentBalance?: number;
};

function formatMoney(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function SupplierTable({ suppliers, loading, onDelete }: Props) {
  if (loading) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center">
        Loading suppliers...
      </div>
    );
  }

  if (suppliers.length === 0) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center text-gray-500">
        No suppliers found.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-white">
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left">Supplier</th>

              <th className="px-6 py-3 text-left">Contact</th>

              <th className="px-6 py-3 text-left">Phone</th>

              <th className="px-6 py-3 text-right">Outstanding Balance</th>

              <th className="px-6 py-3 text-left">Status</th>

              <th className="px-6 py-3 text-right">Actions</th>
            </tr>
          </thead>

          <tbody>
            {suppliers.map(rawSupplier => {
              const supplier = rawSupplier as SupplierWithBalance;

              const balance = Number(supplier.currentBalance || 0);

              return (
                <tr key={supplier._id} className="border-t">
                  <td className="px-6 py-4">
                    <div className="font-medium">{supplier.name}</div>

                    {supplier.supplierCode && (
                      <div className="mt-1 text-xs text-gray-500">
                        {supplier.supplierCode}
                      </div>
                    )}
                  </td>

                  <td className="px-6 py-4">{supplier.contactPerson || '-'}</td>

                  <td className="px-6 py-4">{supplier.phone || '-'}</td>

                  <td className="px-6 py-4 text-right">
                    {balance > 0 ? (
                      <span className="font-semibold text-red-600">
                        KSh {formatMoney(balance)}
                      </span>
                    ) : (
                      <span className="font-semibold text-green-600">KSh 0.00</span>
                    )}
                  </td>

                  <td className="px-6 py-4">
                    {supplier.active ? (
                      <span className="rounded-full bg-green-100 px-3 py-1 text-sm text-green-700">
                        Active
                      </span>
                    ) : (
                      <span className="rounded-full bg-red-100 px-3 py-1 text-sm text-red-700">
                        Inactive
                      </span>
                    )}
                  </td>

                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <Link
                        href={`/backoffice/suppliers/${supplier._id}/account`}
                        className="rounded border border-blue-600 px-3 py-1 text-blue-600 hover:bg-blue-50"
                      >
                        Account
                      </Link>
                      <Link
                        href={`/backoffice/suppliers/${supplier._id}/edit`}
                        className="rounded border px-3 py-1 hover:bg-gray-100"
                      >
                        Edit
                      </Link>

                      <button
                        type="button"
                        onClick={async () => {
                          const confirmed = window.confirm(`Delete "${supplier.name}"?`);

                          if (!confirmed) return;

                          await deleteSupplier(supplier._id);

                          onDelete(supplier._id);
                        }}
                        className="rounded border border-red-500 px-3 py-1 text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
