'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import { API_BASE_URL } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

type Supplier = {
  _id: string;
  supplierCode: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  active?: boolean;
  currentBalance?: number;
};

type PurchasePayment = {
  _id?: string;
  paymentMethodId?:
    | string
    | {
        _id: string;
        name: string;
        type: string;
      }
    | null;
  paymentMethodName?: string;
  paymentMethodType?: string;
  amount: number;
  reference?: string;
};

type PurchaseItem = {
  _id?: string;
  product: {
    _id: string;
    name: string;
    sku?: string;
    barcode?: string;
  };
  unit: string;
  quantity: number;
  purchasePrice: number;
  lineTotal: number;
};

type Purchase = {
  _id: string;
  purchaseNumber: string;
  supplierInvoiceNumber?: string;
  purchaseDate: string;
  items: PurchaseItem[];
  subtotal: number;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  status?: string;
  payments?: PurchasePayment[];
  createdBy?: {
    username?: string;
    email?: string;
  };
};

type SupplierPaymentAllocation = {
  _id: string;
  amount: number;
  createdAt: string;
  purchase?: {
    _id: string;
    purchaseNumber: string;
    supplierInvoiceNumber?: string;
    purchaseDate: string;
    totalAmount: number;
    amountPaid: number;
    balance: number;
    status?: string;
  } | null;
};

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
  receivedBy?: {
    username?: string;
    email?: string;
  };
  allocations: SupplierPaymentAllocation[];
};

type AccountResponse = {
  supplier: Supplier;
  summary: {
    totalPurchases: number;
    totalPaid: number;
    totalOutstanding: number;
    purchaseCount: number;
    paymentCount: number;
  };
  purchases: Purchase[];
  payments: SupplierPayment[];
};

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

export default function SupplierAccountPage() {
  const params = useParams();
  const router = useRouter();

  const { user } = useAuth();

  const supplierId = params.id as string;

  /*
   * =====================================
   * AUTHORIZATION
   * =====================================
   */

  const isAdmin = user?.role === 'admin';

  const canViewSuppliers =
    isAdmin || user?.permissions?.includes('suppliers.view') === true;

  const canEditSupplier =
    isAdmin || user?.permissions?.includes('suppliers.edit') === true;

  const canViewSupplierPayments =
    isAdmin || user?.permissions?.includes('supplierPayments.view') === true;

  const [account, setAccount] = useState<AccountResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [expandedPurchase, setExpandedPurchase] = useState<string | null>(null);

  const [expandedPayment, setExpandedPayment] = useState<string | null>(null);

  /*
   * =====================================
   * LOAD ACCOUNT
   * =====================================
   */

  useEffect(() => {
    if (!user || !canViewSuppliers) {
      setLoading(false);
      return;
    }

    loadAccount();
  }, [supplierId, user, canViewSuppliers]);

  async function loadAccount() {
    try {
      setLoading(true);
      setError('');

      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

      const response = await fetch(`${API_BASE_URL}/suppliers/${supplierId}/account`, {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to load supplier account.');
      }

      setAccount(data);
    } catch (err: any) {
      console.error(err);

      setError(err?.message || 'Failed to load supplier account.');
    } finally {
      setLoading(false);
    }
  }

  /*
   * =====================================
   * PURCHASE FILTERS
   * =====================================
   */

  const paidPurchases = useMemo(
    () => account?.purchases.filter(purchase => Number(purchase.balance || 0) <= 0) || [],
    [account]
  );

  const outstandingPurchases = useMemo(
    () => account?.purchases.filter(purchase => Number(purchase.balance || 0) > 0) || [],
    [account]
  );

  /*
   * =====================================
   * UNAUTHORIZED SUPPLIER VIEW
   * =====================================
   */

  if (!canViewSuppliers) {
    return (
      <div className="rounded-xl border bg-white p-8">
        <h1 className="text-2xl font-bold">Supplier Account</h1>

        <p className="mt-2 text-gray-600">
          You are not authorized to view supplier accounts.
        </p>
      </div>
    );
  }

  /*
   * =====================================
   * LOADING
   * =====================================
   */

  if (loading) {
    return (
      <div className="rounded-xl border bg-white p-8 text-center">
        Loading supplier account...
      </div>
    );
  }

  /*
   * =====================================
   * ERROR
   * =====================================
   */

  if (error || !account) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => router.push('/backoffice/suppliers')}
          className="rounded-lg border px-4 py-2 hover:bg-gray-50"
        >
          ← Back to Suppliers
        </button>

        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
          {error || 'Supplier account not found.'}
        </div>
      </div>
    );
  }

  const { supplier, summary, purchases, payments } = account;

  return (
    <div className="space-y-6">
      {/* =====================================
          HEADER
      ===================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <button
            type="button"
            onClick={() => router.push('/backoffice/suppliers')}
            className="mb-3 text-sm text-blue-600 hover:underline"
          >
            ← Back to Suppliers
          </button>

          <h1 className="text-3xl font-bold text-gray-900">{supplier.name}</h1>

          <p className="mt-1 text-sm text-gray-500">
            {supplier.supplierCode}
            {supplier.phone ? ` · ${supplier.phone}` : ''}
          </p>
        </div>

        {canEditSupplier && (
          <button
            type="button"
            onClick={() => router.push(`/backoffice/suppliers/${supplier._id}/edit`)}
            className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700"
          >
            Edit Supplier
          </button>
        )}
      </div>

      {/* =====================================
          SUMMARY
      ===================================== */}

      <div
        className={`grid gap-4 ${
          canViewSupplierPayments ? 'md:grid-cols-4' : 'md:grid-cols-3'
        }`}
      >
        <div className="rounded-xl border bg-white p-5">
          <div className="text-sm text-gray-500">Total Purchases</div>

          <div className="mt-2 text-2xl font-bold">
            KSh {formatMoney(summary.totalPurchases)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <div className="text-sm text-gray-500">Total Paid</div>

          <div className="mt-2 text-2xl font-bold text-green-600">
            KSh {formatMoney(summary.totalPaid)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <div className="text-sm text-gray-500">Outstanding</div>

          <div className="mt-2 text-2xl font-bold text-red-600">
            KSh {formatMoney(summary.totalOutstanding)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <div className="text-sm text-gray-500">Purchase Invoices</div>

          <div className="mt-2 text-2xl font-bold">{summary.purchaseCount}</div>

          {canViewSupplierPayments && (
            <div className="mt-1 text-xs text-gray-500">
              {summary.paymentCount} supplier payment
              {summary.paymentCount === 1 ? '' : 's'}
            </div>
          )}
        </div>
      </div>

      {/* =====================================
          OUTSTANDING INVOICES
      ===================================== */}

      <div className="rounded-xl border bg-white shadow-sm">
        <div className="border-b px-6 py-4">
          <h2 className="text-xl font-semibold">Outstanding Purchase Invoices</h2>

          <p className="mt-1 text-sm text-gray-500">
            Invoices that still have money owed.
          </p>
        </div>

        {outstandingPurchases.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            This supplier has no outstanding invoices.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-left">Purchase</th>

                  <th className="px-5 py-3 text-left">Date</th>

                  <th className="px-5 py-3 text-right">Total</th>

                  <th className="px-5 py-3 text-right">Paid</th>

                  <th className="px-5 py-3 text-right">Balance</th>
                </tr>
              </thead>

              <tbody>
                {outstandingPurchases.map(purchase => (
                  <Fragment key={purchase._id}>
                    <tr
                      className="border-t hover:bg-gray-50"
                      onClick={() =>
                        setExpandedPurchase(
                          expandedPurchase === purchase._id ? null : purchase._id
                        )
                      }
                    >
                      <td className="px-5 py-4">
                        <div className="font-medium">{purchase.purchaseNumber}</div>

                        {purchase.supplierInvoiceNumber && (
                          <div className="text-xs text-gray-500">
                            Supplier invoice: {purchase.supplierInvoiceNumber}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">{formatDate(purchase.purchaseDate)}</td>

                      <td className="px-5 py-4 text-right">
                        KSh {formatMoney(purchase.totalAmount)}
                      </td>

                      <td className="px-5 py-4 text-right text-blue-600">
                        KSh {formatMoney(purchase.amountPaid)}
                      </td>

                      <td className="px-5 py-4 text-right font-semibold text-red-600">
                        KSh {formatMoney(purchase.balance)}
                      </td>
                    </tr>

                    {expandedPurchase === purchase._id && (
                      <tr className="border-t bg-gray-50">
                        <td colSpan={5} className="px-5 py-5">
                          <div
                            className={`grid gap-5 ${
                              canViewSupplierPayments
                                ? 'md:grid-cols-2'
                                : 'md:grid-cols-1'
                            }`}
                          >
                            {/* PRODUCTS */}

                            <div>
                              <h3 className="mb-3 font-semibold">Products Received</h3>

                              <div className="space-y-2">
                                {purchase.items.map(item => (
                                  <div
                                    key={
                                      item._id || `${purchase._id}-${item.product._id}`
                                    }
                                    className="flex justify-between border-b pb-2 text-sm"
                                  >
                                    <div>
                                      <div className="font-medium">
                                        {item.product.name}
                                      </div>

                                      <div className="text-xs text-gray-500">
                                        {item.quantity} {item.unit} × KSh{' '}
                                        {formatMoney(item.purchasePrice)}
                                      </div>
                                    </div>

                                    <div className="font-medium">
                                      KSh {formatMoney(item.lineTotal)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* RECEIVING PAYMENTS */}

                            {canViewSupplierPayments && (
                              <div>
                                <h3 className="mb-3 font-semibold">
                                  Payments Recorded on Receipt
                                </h3>

                                {purchase.payments?.length ? (
                                  <div className="space-y-2">
                                    {purchase.payments.map((payment, index) => (
                                      <div
                                        key={payment._id || index}
                                        className="rounded-lg border bg-white p-3"
                                      >
                                        <div className="flex justify-between">
                                          <span className="font-medium">
                                            {payment.paymentMethodName || 'Payment'}
                                          </span>

                                          <span className="font-semibold text-green-600">
                                            KSh {formatMoney(payment.amount)}
                                          </span>
                                        </div>

                                        {payment.paymentMethodType && (
                                          <div className="mt-1 text-xs text-gray-500">
                                            Type: {payment.paymentMethodType}
                                          </div>
                                        )}

                                        {payment.reference && (
                                          <div className="mt-1 text-xs text-gray-500">
                                            Reference: {payment.reference}
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="text-sm text-gray-500">
                                    No payment was made at receiving.
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =====================================
          PAID INVOICES
      ===================================== */}

      <div className="rounded-xl border bg-white shadow-sm">
        <div className="border-b px-6 py-4">
          <h2 className="text-xl font-semibold">Paid Purchase Invoices</h2>

          <p className="mt-1 text-sm text-gray-500">
            Completed supplier invoices with zero outstanding balance.
          </p>
        </div>

        {paidPurchases.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            No fully paid purchase invoices yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-left">Purchase</th>

                  <th className="px-5 py-3 text-left">Date</th>

                  <th className="px-5 py-3 text-right">Total</th>

                  <th className="px-5 py-3 text-right">Paid</th>

                  <th className="px-5 py-3 text-center">Status</th>
                </tr>
              </thead>

              <tbody>
                {paidPurchases.map(purchase => (
                  <tr key={purchase._id} className="border-t hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <div className="font-medium">{purchase.purchaseNumber}</div>

                      {purchase.supplierInvoiceNumber && (
                        <div className="text-xs text-gray-500">
                          Supplier invoice: {purchase.supplierInvoiceNumber}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-4">{formatDate(purchase.purchaseDate)}</td>

                    <td className="px-5 py-4 text-right">
                      KSh {formatMoney(purchase.totalAmount)}
                    </td>

                    <td className="px-5 py-4 text-right font-semibold text-green-600">
                      KSh {formatMoney(purchase.amountPaid)}
                    </td>

                    <td className="px-5 py-4 text-center">
                      <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                        PAID
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =====================================
          SUPPLIER PAYMENT HISTORY
      ===================================== */}

      {canViewSupplierPayments && (
        <div className="rounded-xl border bg-white shadow-sm">
          <div className="border-b px-6 py-4">
            <h2 className="text-xl font-semibold">Supplier Payment History</h2>

            <p className="mt-1 text-sm text-gray-500">
              Payments made after purchases were received.
            </p>
          </div>

          {payments.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              No supplier payments recorded yet.
            </div>
          ) : (
            <div className="divide-y">
              {payments.map(payment => (
                <div key={payment._id}>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedPayment(
                        expandedPayment === payment._id ? null : payment._id
                      )
                    }
                    className="w-full px-6 py-4 text-left hover:bg-gray-50"
                  >
                    <div className="grid gap-3 md:grid-cols-5 md:items-center">
                      <div>
                        <div className="font-medium">{payment.paymentNumber}</div>

                        <div className="text-xs text-gray-500">
                          {formatDate(payment.paymentDate)}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-gray-500">Method</div>

                        <div className="font-medium">{payment.paymentMethodName}</div>

                        {payment.paymentMethodType && (
                          <div className="text-xs text-gray-500">
                            {payment.paymentMethodType}
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="text-xs text-gray-500">Reference</div>

                        <div>{payment.reference || '—'}</div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs text-gray-500">Amount</div>

                        <div className="font-semibold text-red-600">
                          KSh {formatMoney(payment.amount)}
                        </div>
                      </div>

                      <div className="text-right">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            payment.status === 'POSTED'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-gray-200 text-gray-700'
                          }`}
                        >
                          {payment.status}
                        </span>
                      </div>
                    </div>
                  </button>

                  {expandedPayment === payment._id && (
                    <div className="border-t bg-gray-50 px-6 py-5">
                      <h3 className="mb-3 font-semibold">
                        Allocated to Purchase Invoices
                      </h3>

                      {payment.allocations.length === 0 ? (
                        <div className="text-sm text-gray-500">
                          No purchase allocations found.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {payment.allocations.map(allocation => (
                            <div
                              key={allocation._id}
                              className="flex flex-col gap-2 rounded-lg border bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div>
                                <div className="font-medium">
                                  {allocation.purchase?.purchaseNumber ||
                                    'Unknown Purchase'}
                                </div>

                                {allocation.purchase?.supplierInvoiceNumber && (
                                  <div className="text-xs text-gray-500">
                                    Supplier invoice:{' '}
                                    {allocation.purchase.supplierInvoiceNumber}
                                  </div>
                                )}
                              </div>

                              <div className="text-right">
                                <div className="font-semibold">
                                  KSh {formatMoney(allocation.amount)}
                                </div>

                                <div className="text-xs text-gray-500">
                                  Invoice balance: KSh{' '}
                                  {formatMoney(Number(allocation.purchase?.balance || 0))}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {payment.notes && (
                        <div className="mt-4 rounded-lg border bg-white p-4 text-sm">
                          <span className="font-medium">Notes:</span> {payment.notes}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
