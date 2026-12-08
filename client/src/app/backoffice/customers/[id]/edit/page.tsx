'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import CustomerForm from '@/components/backoffice/customers/CustomerForm';

import { getCustomer, updateCustomer } from '@/services/customerService';

import { Customer } from '@/types/customer';

export default function EditCustomerPage() {
  const router = useRouter();
  const params = useParams();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCustomer() {
      try {
        const data = await getCustomer(params.id as string);
        setCustomer(data);
      } finally {
        setLoading(false);
      }
    }

    fetchCustomer();
  }, [params.id]);

  async function handleSubmit(data: any) {
    await updateCustomer(params.id as string, data);

    router.push('/backoffice/customers');
  }

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!customer) {
    return <div>Customer not found.</div>;
  }

  return (
    <CustomerForm initialValues={customer} loading={false} onSubmit={handleSubmit} />
  );
}
