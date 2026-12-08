'use client';

import { useEffect, useState } from 'react';

import { useParams, useRouter } from 'next/navigation';

import { useAuth } from '@/context/AuthContext';

import SupplierForm from '@/components/backoffice/suppliers/SupplierForm';

import { getSupplier, updateSupplier } from '@/services/supplierService';

import { Supplier } from '@/types/supplier';

export default function EditSupplierPage() {
  const router = useRouter();
  const params = useParams();

  const { user } = useAuth();

  const [supplier, setSupplier] = useState<Supplier | null>(null);

  const [loading, setLoading] = useState(true);

  const isAdmin = user?.role === 'admin';

  const canViewSuppliers =
    isAdmin || user?.permissions?.includes('suppliers.view') === true;

  const canEditSuppliers =
    isAdmin || user?.permissions?.includes('suppliers.edit') === true;

  const canEditPage = canViewSuppliers && canEditSuppliers;

  useEffect(() => {
    if (!user || !canEditPage) {
      setLoading(false);
      return;
    }

    async function loadSupplier() {
      try {
        setLoading(true);

        const data = await getSupplier(params.id as string);

        setSupplier(data);
      } catch (err) {
        console.error(err);
        setSupplier(null);
      } finally {
        setLoading(false);
      }
    }

    loadSupplier();
  }, [params.id, user, canEditPage]);

  async function handleSubmit(data: any) {
    await updateSupplier(params.id as string, data);

    router.push('/backoffice/suppliers');
  }

  if (!canEditPage && !loading) {
    return (
      <div className="rounded-xl border bg-white p-8">
        <h1 className="text-2xl font-bold">Edit Supplier</h1>

        <p className="mt-2 text-gray-600">You are not authorized to edit suppliers.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
        Loading supplier...
      </div>
    );
  }

  if (!supplier) {
    return (
      <div className="rounded-xl border bg-white p-8">
        <p className="text-gray-600">Supplier not found.</p>
      </div>
    );
  }

  return (
    <SupplierForm initialValues={supplier} loading={false} onSubmit={handleSubmit} />
  );
}
