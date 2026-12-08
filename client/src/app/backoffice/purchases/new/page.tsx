'use client';

import { useRouter } from 'next/navigation';

import PurchaseForm from '@/components/backoffice/purchases/PurchaseForm';
import { createPurchase } from '@/services/purchaseService';
import { PurchaseFormData } from '@/types/purchase';

export default function NewPurchasePage() {
  const router = useRouter();

  async function handleSubmit(data: PurchaseFormData) {
    await createPurchase(data);

    router.push('/backoffice/purchases');
  }

  return <PurchaseForm mode="create" onSubmit={handleSubmit} />;
}
