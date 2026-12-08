'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import { useAuth } from '@/context/AuthContext';

import { Supplier } from '@/types/supplier';
import { getSuppliers } from '@/services/supplierService';

import SupplierTable from '@/components/backoffice/suppliers/SupplierTable';

export default function SuppliersPage() {
  const { user } = useAuth();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const isAdmin = user?.role === 'admin';

  const canViewSuppliers =
    isAdmin || user?.permissions?.includes('suppliers.view') === true;

  const canCreateSuppliers =
    isAdmin || user?.permissions?.includes('suppliers.create') === true;

  useEffect(() => {
    if (!user || !canViewSuppliers) {
      setLoading(false);
      return;
    }

    const fetchSuppliers = async () => {
      try {
        setLoading(true);

        const data = await getSuppliers();

        setSuppliers(data.suppliers || []);
      } catch (err) {
        console.error(err);

        setSuppliers([]);
      } finally {
        setLoading(false);
      }
    };

    fetchSuppliers();
  }, [user, canViewSuppliers, search]);

  function handleDelete(id: string) {
    setSuppliers(current => current.filter(supplier => supplier._id !== id));
  }

  if (!canViewSuppliers) {
    return (
      <div className="rounded-xl border bg-white p-8">
        <h1 className="text-2xl font-bold">Suppliers</h1>

        <p className="mt-2 text-gray-600">You are not authorized to view suppliers.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* HEADER */}

      <div className="mb-6">
        <h1 className="text-3xl font-bold">Suppliers</h1>

        <p className="mt-1 text-gray-500">Manage suppliers.</p>
      </div>

      {/* SEARCH + NEW */}

      <div className="mb-6 flex items-center justify-between gap-4">
        <input
          type="text"
          placeholder="Search suppliers..."
          value={search}
          onChange={event => setSearch(event.target.value)}
          className="w-full rounded-lg border px-4 py-3"
        />

        {canCreateSuppliers && (
          <Link
            href="/backoffice/suppliers/new"
            className="whitespace-nowrap rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700"
          >
            + New Supplier
          </Link>
        )}
      </div>

      {/* SUPPLIER TABLE */}

      <SupplierTable suppliers={suppliers} loading={loading} onDelete={handleDelete} />
    </div>
  );
}
