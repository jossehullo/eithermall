'use client';

import { useEffect, useState } from 'react';

import { API_BASE_URL } from '@/lib/api';

import { useAuth } from '@/context/AuthContext';

import SupplierPaymentForm from './SupplierPaymentForm';

type SupplierPayment = {
  _id: string;
  paymentNumber: string;
  paymentDate: string;
  amount: number;
  paymentMethodName: string;
  paymentMethodType?: string;
  reference?: string;
  notes?: string;
  status: 'POSTED' | 'VOIDED';
  supplier?: {
    supplierCode?: string;
    name?: string;
    phone?: string;
    email?: string;
  };
  receivedBy?: {
    username?: string;
    email?: string;
  };
};

export default function SupplierPaymentsPage() {
  const { user } = useAuth();

  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split('T')[0]
  );

  const [payments, setPayments] = useState<SupplierPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');

  const isAdmin = user?.role === 'admin';

  const canViewPayments =
    isAdmin || user?.permissions?.includes('supplierPayments.view') === true;

  const canCreatePayments =
    isAdmin || user?.permissions?.includes('supplierPayments.create') === true;

  useEffect(() => {
    if (!user || !canViewPayments) {
      setLoading(false);
      return;
    }

    loadPayments();
  }, [selectedDate, user, canViewPayments]);

  async function loadPayments() {
    try {
      setLoading(true);
      setError('');

      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

      const res = await fetch(`${API_BASE_URL}/supplier-payments?date=${selectedDate}`, {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Failed to load supplier payments.');
      }

      setPayments(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error(err);
      setPayments([]);
      setError(err.message || 'Failed to load supplier payments.');
    } finally {
      setLoading(false);
    }
  }

  function handleSaved() {
    setShowForm(false);
    loadPayments();
  }

  if (!canViewPayments) {
    return (
      <div className="rounded-lg border bg-white p-8">
        <h1 className="text-2xl font-bold text-gray-900">Supplier Payments</h1>

        <p className="mt-2 text-gray-600">
          You are not authorized to view supplier payments.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Supplier Payments</h1>

          <p className="mt-1 text-sm text-gray-600">
            Record and monitor payments made to suppliers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            value={selectedDate}
            onChange={event => setSelectedDate(event.target.value)}
            className="rounded-md border px-3 py-2"
          />

          {canCreatePayments && !showForm && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
            >
              + New Supplier Payment
            </button>
          )}
        </div>
      </div>

      {/* Form */}
      {showForm && canCreatePayments && (
        <SupplierPaymentForm onSaved={handleSaved} onCancel={() => setShowForm(false)} />
      )}

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Payment History */}
      <div className="rounded-lg border bg-white shadow-sm">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Supplier Payment History
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Payments recorded for{' '}
              {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </p>
          </div>

          <span className="rounded-full bg-gray-900 px-3 py-1 text-sm font-medium text-white">
            {payments.length} payment
            {payments.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">
            Loading supplier payments...
          </div>
        ) : payments.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            No supplier payments found for the selected date.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-left">Payment No.</th>

                  <th className="px-5 py-3 text-left">Date</th>

                  <th className="px-5 py-3 text-left">Supplier</th>

                  <th className="px-5 py-3 text-right">Amount</th>

                  <th className="px-5 py-3 text-left">Method</th>

                  <th className="px-5 py-3 text-left">Reference</th>

                  <th className="px-5 py-3 text-center">Status</th>
                </tr>
              </thead>

              <tbody>
                {payments.map(payment => (
                  <tr key={payment._id} className="border-t">
                    <td className="px-5 py-3 font-medium">{payment.paymentNumber}</td>

                    <td className="px-5 py-3">
                      {new Date(payment.paymentDate).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>

                    <td className="px-5 py-3">
                      <div className="font-medium">
                        {payment.supplier?.name || 'Unknown Supplier'}
                      </div>

                      {payment.supplier?.supplierCode && (
                        <div className="text-xs text-gray-500">
                          {payment.supplier.supplierCode}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-3 text-right font-medium text-red-600">
                      KSh {Number(payment.amount).toLocaleString()}
                    </td>

                    <td className="px-5 py-3">{payment.paymentMethodName}</td>

                    <td className="px-5 py-3">{payment.reference || '—'}</td>

                    <td className="px-5 py-3 text-center">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                          payment.status === 'POSTED'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {payment.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
