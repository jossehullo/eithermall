'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import PurchaseForm from '@/components/backoffice/purchases/PurchaseForm';

import { getPurchase, updatePurchase } from '@/services/purchaseService';

import { Purchase, PurchaseFormData } from '@/types/purchase';

import { useAuth } from '@/context/AuthContext';

export default function EditPurchasePage() {
  const params = useParams();
  const router = useRouter();

  const { user } = useAuth();

  const purchaseId = String(params.id || '');

  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isAdmin = user?.role === 'admin';

  const canEdit = isAdmin || user?.permissions?.includes('purchases.edit') === true;

  /* =====================================
     LOAD PURCHASE
  ===================================== */

  useEffect(() => {
    if (!purchaseId || !user) {
      return;
    }

    async function loadPurchase() {
      try {
        setLoading(true);
        setError('');

        const data = await getPurchase(purchaseId);

        setPurchase(data);
      } catch (err: any) {
        console.error(err);

        setError(err?.response?.data?.message || 'Failed to load purchase.');
      } finally {
        setLoading(false);
      }
    }

    loadPurchase();
  }, [purchaseId, user]);

  /* =====================================
     AUTHORIZATION
  ===================================== */

  if (user && !canEdit) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6">
        <h2 className="text-lg font-semibold text-red-700">Not Authorized</h2>

        <p className="mt-2 text-sm text-red-600">
          You do not have permission to edit purchases.
        </p>

        <button
          type="button"
          onClick={() => router.push('/backoffice/daily-purchase')}
          className="mt-4 rounded-lg border bg-white px-5 py-2 hover:bg-gray-50"
        >
          Back to Daily Purchase
        </button>
      </div>
    );
  }

  /* =====================================
     LOADING
  ===================================== */

  if (loading) {
    return (
      <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
        Loading purchase...
      </div>
    );
  }

  /* =====================================
     ERROR
  ===================================== */

  if (error && !purchase) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => router.push('/backoffice/daily-purchase')}
          className="rounded-lg border px-4 py-2 hover:bg-gray-50"
        >
          ← Back to Daily Purchase
        </button>

        <div className="rounded-xl border border-red-200 bg-red-50 p-6">
          <h2 className="font-semibold text-red-700">Unable to load purchase</h2>

          <p className="mt-2 text-sm text-red-600">{error}</p>
        </div>
      </div>
    );
  }

  if (!purchase) {
    return null;
  }

  /* =====================================
     SAVE EDIT
  ===================================== */

  async function handleSubmit(data: PurchaseFormData) {
    try {
      setSaving(true);
      setError('');

      await updatePurchase(purchaseId, data);

      alert('Purchase updated successfully.');

      router.push('/backoffice/daily-purchase');
      router.refresh();
    } catch (err: any) {
      console.error(err);

      const message = err?.response?.data?.message || 'Failed to update purchase.';

      setError(message);

      throw err;
    } finally {
      setSaving(false);
    }
  }

  /* =====================================
     FORM
  ===================================== */

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <PurchaseForm
        mode="edit"
        initialPurchase={purchase}
        submitting={saving}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
