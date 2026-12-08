'use client';

import { useEffect, useMemo, useState } from 'react';

import { useParams, useRouter } from 'next/navigation';

import { getPurchase } from '@/services/purchaseService';

import { Purchase } from '@/types/purchase';

import { useAuth } from '@/context/AuthContext';

function formatMoney(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString('en-KE', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isToday(value: string) {
  const date = new Date(value);
  const today = new Date();

  return (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  );
}

export default function PurchaseViewPage() {
  const params = useParams();
  const router = useRouter();

  const { user } = useAuth();

  const purchaseId = String(params.id);

  const [purchase, setPurchase] = useState<Purchase | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState('');

  const isAdmin = user?.role === 'admin';

  const hasEditPermission =
    isAdmin || user?.permissions?.includes('purchases.edit') === true;

  const canEditPurchase =
    hasEditPermission && purchase !== null && isToday(purchase.purchaseDate);

  useEffect(() => {
    if (!user || !purchaseId) {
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

  const receivingPayments = purchase?.payments || [];

  const supplierPayments = purchase?.supplierPayments || [];

  const receivingPaymentTotal =
    purchase?.receivingPaymentTotal ??
    receivingPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

  const laterSupplierPaymentTotal =
    purchase?.laterSupplierPaymentTotal ??
    supplierPayments.reduce(
      (sum, payment) => sum + Number(payment.allocatedAmount || 0),
      0
    );

  const calculatedTotalPaid = useMemo(
    () => receivingPaymentTotal + laterSupplierPaymentTotal,
    [receivingPaymentTotal, laterSupplierPaymentTotal]
  );

  if (loading) {
    return (
      <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
        Loading purchase...
      </div>
    );
  }

  if (error || !purchase) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => router.push('/backoffice/daily-purchase')}
          className="rounded-lg border px-4 py-2 hover:bg-gray-50"
        >
          ← Back to Daily Purchase
        </button>

        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
          {error || 'Purchase not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* =====================================
          HEADER
      ===================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <button
            type="button"
            onClick={() => router.push('/backoffice/daily-purchase')}
            className="mb-3 text-sm text-blue-600 hover:underline"
          >
            ← Back to Daily Purchase
          </button>

          <h1 className="text-3xl font-bold text-gray-900">{purchase.purchaseNumber}</h1>

          <p className="mt-1 text-sm text-gray-500">
            {purchase.supplier?.name || 'Unknown supplier'} ·{' '}
            {formatDate(purchase.purchaseDate)}
          </p>
        </div>

        {canEditPurchase && (
          <button
            type="button"
            onClick={() => router.push(`/backoffice/purchases/${purchase._id}/edit`)}
            className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700"
          >
            Edit Purchase
          </button>
        )}
      </div>

      {!isToday(purchase.purchaseDate) && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
          This is a previous-day purchase and is read-only.
        </div>
      )}

      {/* =====================================
          PURCHASE SUMMARY
      ===================================== */}

      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Purchase Total</div>

          <div className="mt-2 text-2xl font-bold">
            KSh {formatMoney(purchase.totalAmount)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Total Paid</div>

          <div className="mt-2 text-2xl font-bold text-blue-600">
            KSh {formatMoney(purchase.amountPaid)}
          </div>

          {Math.abs(calculatedTotalPaid - Number(purchase.amountPaid || 0)) > 0.01 && (
            <div className="mt-2 text-xs text-yellow-700">
              Payment breakdown differs from stored paid total.
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Balance</div>

          <div
            className={`mt-2 text-2xl font-bold ${
              Number(purchase.balance || 0) > 0 ? 'text-red-600' : 'text-green-600'
            }`}
          >
            KSh {formatMoney(purchase.balance)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Supplier Invoice</div>

          <div className="mt-2 font-semibold">
            {purchase.supplierInvoiceNumber || '—'}
          </div>
        </div>
      </div>

      {/* =====================================
          SUPPLIER
      ===================================== */}

      <div className="rounded-xl border bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-xl font-semibold">Supplier</h2>

        <div className="grid gap-4 md:grid-cols-4">
          <div>
            <div className="text-xs text-gray-500">Supplier</div>

            <div className="mt-1 font-medium">{purchase.supplier?.name || '—'}</div>
          </div>

          <div>
            <div className="text-xs text-gray-500">Supplier Code</div>

            <div className="mt-1">{purchase.supplier?.supplierCode || '—'}</div>
          </div>

          <div>
            <div className="text-xs text-gray-500">Phone</div>

            <div className="mt-1">{purchase.supplier?.phone || '—'}</div>
          </div>

          <div>
            <div className="text-xs text-gray-500">Email</div>

            <div className="mt-1">{purchase.supplier?.email || '—'}</div>
          </div>
        </div>
      </div>

      {/* =====================================
          PRODUCTS
      ===================================== */}

      <div className="rounded-xl border bg-white shadow-sm">
        <div className="border-b px-6 py-4">
          <h2 className="text-xl font-semibold">Products Received</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-5 py-3 text-left">Product</th>

                <th className="px-5 py-3 text-left">UOM</th>

                <th className="px-5 py-3 text-right">Quantity</th>

                <th className="px-5 py-3 text-right">Price / UOM</th>

                <th className="px-5 py-3 text-right">Line Total</th>

                <th className="px-5 py-3 text-center">Price Type</th>
              </tr>
            </thead>

            <tbody>
              {purchase.items.map((item, index) => (
                <tr key={item._id || `${purchase._id}-${index}`} className="border-t">
                  <td className="px-5 py-4">
                    <div className="font-medium">
                      {item.product?.name || 'Unknown Product'}
                    </div>

                    {item.product?.sku && (
                      <div className="mt-1 text-xs text-gray-500">
                        SKU: {item.product.sku}
                      </div>
                    )}
                  </td>

                  <td className="px-5 py-4">{item.unit}</td>

                  <td className="px-5 py-4 text-right">{item.quantity}</td>

                  <td className="px-5 py-4 text-right">
                    KSh {formatMoney(item.purchasePrice)}
                  </td>

                  <td className="px-5 py-4 text-right font-medium">
                    KSh {formatMoney(item.lineTotal)}
                  </td>

                  <td className="px-5 py-4 text-center">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        item.priceType === 'PERMANENT'
                          ? 'bg-purple-100 text-purple-700'
                          : item.priceType === 'TEMPORARY'
                            ? 'bg-yellow-100 text-yellow-700'
                            : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {item.priceType}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* =====================================
          PAYMENT SUMMARY
      ===================================== */}

      <div className="rounded-xl border bg-white shadow-sm">
        <div className="border-b px-6 py-4">
          <h2 className="text-xl font-semibold">Payment History</h2>

          <p className="mt-1 text-sm text-gray-500">
            Complete history of payments applied to this purchase.
          </p>
        </div>

        {/* ===============================
            PAYMENTS AT RECEIVING
        =============================== */}

        <div className="border-b">
          <div className="px-6 py-4">
            <h3 className="font-semibold text-gray-900">Payments at Receiving</h3>

            <p className="mt-1 text-xs text-gray-500">
              Payments recorded when the purchase was received.
            </p>
          </div>

          {receivingPayments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-5 py-3 text-left">Method</th>

                    <th className="px-5 py-3 text-left">Type</th>

                    <th className="px-5 py-3 text-right">Amount</th>

                    <th className="px-5 py-3 text-left">Reference</th>
                  </tr>
                </thead>

                <tbody>
                  {receivingPayments.map((payment, index) => (
                    <tr key={payment._id || index} className="border-t">
                      <td className="px-5 py-4 font-medium">
                        {payment.paymentMethodName || 'Payment'}
                      </td>

                      <td className="px-5 py-4">{payment.paymentMethodType || '—'}</td>

                      <td className="px-5 py-4 text-right font-semibold text-green-600">
                        KSh {formatMoney(payment.amount)}
                      </td>

                      <td className="px-5 py-4">{payment.reference || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t bg-gray-50 px-6 py-3 text-right font-semibold">
                Receiving payments total:
                {' KSh '}
                {formatMoney(receivingPaymentTotal)}
              </div>
            </div>
          ) : (
            <div className="px-6 pb-5">
              {purchase.amountPaid > 0 ? (
                <div className="rounded-lg border bg-gray-50 p-4 text-sm text-gray-600">
                  A payment of KSh {formatMoney(purchase.amountPaid)} was recorded, but
                  this older purchase does not contain its receiving payment-method
                  breakdown.
                </div>
              ) : (
                <div className="rounded-lg border bg-gray-50 p-4 text-sm text-gray-600">
                  No payment was made at receiving.
                </div>
              )}
            </div>
          )}
        </div>

        {/* ===============================
            LATER SUPPLIER PAYMENTS
        =============================== */}

        <div>
          <div className="px-6 py-4">
            <h3 className="font-semibold text-gray-900">Later Supplier Payments</h3>

            <p className="mt-1 text-xs text-gray-500">
              Payments made after receiving and allocated to this purchase.
            </p>
          </div>

          {supplierPayments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-5 py-3 text-left">Payment No.</th>

                    <th className="px-5 py-3 text-left">Date</th>

                    <th className="px-5 py-3 text-left">Method</th>

                    <th className="px-5 py-3 text-left">Reference</th>

                    <th className="px-5 py-3 text-right">Payment</th>

                    <th className="px-5 py-3 text-right">Applied Here</th>

                    <th className="px-5 py-3 text-center">Status</th>
                  </tr>
                </thead>

                <tbody>
                  {supplierPayments.map(payment => (
                    <tr key={payment._id} className="border-t">
                      <td className="px-5 py-4 font-medium">{payment.paymentNumber}</td>

                      <td className="px-5 py-4">
                        <div>{formatDate(payment.paymentDate)}</div>

                        <div className="text-xs text-gray-500">
                          {formatTime(payment.paymentDate)}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-medium">
                          {payment.paymentMethodName || '—'}
                        </div>

                        {payment.paymentMethodType && (
                          <div className="text-xs text-gray-500">
                            {payment.paymentMethodType}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">{payment.reference || '—'}</td>

                      <td className="px-5 py-4 text-right">
                        KSh {formatMoney(payment.paymentAmount)}
                      </td>

                      <td className="px-5 py-4 text-right font-semibold text-green-600">
                        KSh {formatMoney(payment.allocatedAmount)}
                      </td>

                      <td className="px-5 py-4 text-center">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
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

              <div className="border-t bg-gray-50 px-6 py-3 text-right font-semibold">
                Later supplier payments total:
                {' KSh '}
                {formatMoney(laterSupplierPaymentTotal)}
              </div>
            </div>
          ) : (
            <div className="px-6 pb-5">
              <div className="rounded-lg border bg-gray-50 p-4 text-sm text-gray-600">
                No later supplier payments have been allocated to this purchase.
              </div>
            </div>
          )}
        </div>

        {/* ===============================
            TOTAL
        =============================== */}

        <div className="border-t bg-gray-100 px-6 py-5">
          <div className="flex justify-between text-base">
            <span className="font-semibold">Payment breakdown total</span>

            <span className="font-bold">KSh {formatMoney(calculatedTotalPaid)}</span>
          </div>

          <div className="mt-2 flex justify-between">
            <span className="text-sm text-gray-600">Purchase balance</span>

            <span
              className={`font-bold ${
                Number(purchase.balance || 0) > 0 ? 'text-red-600' : 'text-green-600'
              }`}
            >
              KSh {formatMoney(purchase.balance)}
            </span>
          </div>
        </div>
      </div>

      {/* =====================================
          NOTES
      ===================================== */}

      {purchase.notes && (
        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="mb-3 text-xl font-semibold">Notes</h2>

          <p className="whitespace-pre-wrap text-sm text-gray-700">{purchase.notes}</p>
        </div>
      )}

      {/* =====================================
          FOOTER
      ===================================== */}

      <div className="flex justify-end pb-6">
        <button
          type="button"
          onClick={() => router.push('/backoffice/daily-purchase')}
          className="rounded-lg border px-6 py-3 font-medium hover:bg-gray-50"
        >
          Back to Daily Purchase
        </button>
      </div>
    </div>
  );
}
