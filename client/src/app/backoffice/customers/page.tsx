'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import { Customer } from '@/types/customer';

import { getCustomers, deleteCustomer } from '@/services/customerService';

import CustomerTable from '@/components/backoffice/customers/CustomerTable';

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetchCustomers = async () => {
      try {
        setLoading(true);

        const data = await getCustomers();

        setCustomers(data.customers);
      } finally {
        setLoading(false);
      }
    };

    fetchCustomers();
  }, [search]);

  async function handleDelete(id: string) {
    const customer = customers.find(c => c._id === id);

    if (!customer) return;

    const confirmed = confirm(`Delete "${customer.name}"?`);

    if (!confirmed) return;

    await deleteCustomer(id);

    setCustomers(current => current.filter(customer => customer._id !== id));
  }

  return (
    <>
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Customers</h1>
        <p className="mt-1 text-gray-500">Manage customers.</p>
      </div>

      {/* Search + Button */}
      <div className="mb-6 flex items-center justify-between gap-4">
        <input
          type="text"
          placeholder="Search customers..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full rounded-lg border px-4 py-3"
        />

        <Link
          href="/backoffice/customers/new"
          className="whitespace-nowrap rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700"
        >
          + New Customer
        </Link>
      </div>

      <CustomerTable customers={customers} loading={loading} onDelete={handleDelete} />
    </>
  );
}
