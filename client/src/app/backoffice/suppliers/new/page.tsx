'use client';

import { useRouter } from 'next/navigation';

import { useAuth } from '@/context/AuthContext';

import SupplierForm from '@/components/backoffice/suppliers/SupplierForm';

import { createSupplier } from '@/services/supplierService';

export default function NewSupplierPage() {
  const router = useRouter();

  const { user } = useAuth();

  const isAdmin = user?.role === 'admin';

  const canCreateSuppliers =
    isAdmin || user?.permissions?.includes('suppliers.create') === true;

  async function handleSubmit(data: any) {
    await createSupplier(data);

    router.push('/backoffice/suppliers');
  }

  if (!canCreateSuppliers) {
    return (
      <div className="rounded-xl border bg-white p-8">
        <h1 className="text-2xl font-bold">New Supplier</h1>

        <p className="mt-2 text-gray-600">You are not authorized to create suppliers.</p>
      </div>
    );
  }

  return <SupplierForm loading={false} onSubmit={handleSubmit} />;
}
