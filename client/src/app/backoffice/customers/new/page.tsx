'use client';

import { useRouter } from 'next/navigation';

import CustomerForm from '@/components/backoffice/customers/CustomerForm';

import { createCustomer } from '@/services/customerService';

export default function NewCustomerPage() {
  const router = useRouter();

  async function handleSubmit(data: any) {
    await createCustomer(data);

    router.push('/backoffice/customers');
  }

  return <CustomerForm loading={false} onSubmit={handleSubmit} />;
}
