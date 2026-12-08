'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import { API_BASE_URL } from '@/lib/api';

type Props = {
  data: any;
  selectedDate: string;
};

interface CustomerReceipt {
  _id: string;
  receiptNumber: string;
  customer?: {
    _id?: string;
    name?: string;
    customerCode?: string;
  };
  receiptDate: string;
  amount: number;
  paymentMethodName: string;
  paymentMethodType: string;
  reference: string;
  status: string;
}

interface PaymentMethod {
  _id: string;
  name: string;
  type: string;
  active?: boolean;
}

interface SalePaymentRow {
  key: string;
  invoice: string;
  customer: string;
  method: string;
  account: string;
  reference: string;
  amount: number;
  saleId: string;
}

export default function SalesPaymentsTab({ data, selectedDate }: Props) {
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('ALL');

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);

  const [customerReceipts, setCustomerReceipts] = useState<CustomerReceipt[]>([]);

  const [loadingReceipts, setLoadingReceipts] = useState(false);

  const [loadingPaymentMethods, setLoadingPaymentMethods] = useState(false);

  /* =================================
     AUTH HEADERS
  ================================= */

  function authHeaders() {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

    return token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : {};
  }

  /* =================================
     LOAD ACTIVE PAYMENT METHODS
  ================================= */

  useEffect(() => {
    async function loadPaymentMethods() {
      try {
        setLoadingPaymentMethods(true);

        const res = await fetch(`${API_BASE_URL}/payment-methods`, {
          headers: authHeaders(),
        });

        if (!res.ok) {
          throw new Error('Failed to load payment methods.');
        }

        const result = await res.json();

        const list = Array.isArray(result) ? result : result.paymentMethods || [];

        setPaymentMethods(
          list.filter((method: PaymentMethod) => method.active !== false)
        );
      } catch (err) {
        console.error('Payment method loading error:', err);

        setPaymentMethods([]);
      } finally {
        setLoadingPaymentMethods(false);
      }
    }

    loadPaymentMethods();
  }, []);

  /* =================================
     SALES PAYMENTS
  ================================= */

  const salePaymentRows = useMemo<SalePaymentRow[]>(() => {
    if (!data?.sales) {
      return [];
    }

    const rows: SalePaymentRow[] = [];

    data.sales.forEach((sale: any) => {
      (sale.payments || []).forEach((payment: any, index: number) => {
        const method = String(payment.method || '').trim();

        const account = String(payment.methodName || payment.method || '').trim();

        rows.push({
          key: `${sale._id}-${index}`,
          invoice: sale.invoiceNumber || sale.saleNumber || '—',
          customer: sale.customer?.name || 'Walk-in',
          method: method || '—',
          account: account || 'Unknown',
          reference: payment.reference || '-',
          amount: Number(payment.amount || 0),
          saleId: sale._id,
        });
      });
    });

    return rows;
  }, [data]);

  /* =================================
     CUSTOMER RECEIPTS
  ================================= */

  useEffect(() => {
    async function loadCustomerReceipts() {
      try {
        setLoadingReceipts(true);

        const res = await fetch(
          `${API_BASE_URL}/customer-receipts?date=${encodeURIComponent(selectedDate)}`,
          {
            headers: authHeaders(),
          }
        );

        if (!res.ok) {
          throw new Error('Failed to load customer receipts.');
        }

        const result = await res.json();

        setCustomerReceipts(Array.isArray(result) ? result : []);
      } catch (err) {
        console.error('Customer receipt loading error:', err);

        setCustomerReceipts([]);
      } finally {
        setLoadingReceipts(false);
      }
    }

    loadCustomerReceipts();
  }, [selectedDate]);

  /* =================================
     PAYMENT METHOD OPTIONS
  ================================= */

  const availablePaymentMethods = useMemo(() => {
    /*
     * Prefer active configured payment methods.
     *
     * We also include methods already present in
     * today's payment records so older payment
     * records remain filterable even if a method
     * has since been disabled.
     */

    const map = new Map<string, string>();

    paymentMethods.forEach(method => {
      const name = String(method.name || '').trim();

      if (!name) return;

      map.set(name.toLowerCase(), name);
    });

    salePaymentRows.forEach(row => {
      const name = String(row.account || '').trim();

      if (!name) return;

      if (!map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), name);
      }
    });

    customerReceipts.forEach(receipt => {
      const name = String(receipt.paymentMethodName || '').trim();

      if (!name) return;

      if (!map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), name);
      }
    });

    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [paymentMethods, salePaymentRows, customerReceipts]);

  /* =================================
     SALES PAYMENT TOTALS
  ================================= */

  const filteredSalePaymentRows = useMemo(() => {
    if (paymentMethodFilter === 'ALL') {
      return salePaymentRows;
    }

    return salePaymentRows.filter(
      row => row.account.toLowerCase() === paymentMethodFilter.toLowerCase()
    );
  }, [salePaymentRows, paymentMethodFilter]);

  /* =================================
     CUSTOMER RECEIPT FILTER
  ================================= */

  const filteredCustomerReceipts = useMemo(() => {
    if (paymentMethodFilter === 'ALL') {
      return customerReceipts;
    }

    return customerReceipts.filter(
      receipt =>
        String(receipt.paymentMethodName || '')
          .trim()
          .toLowerCase() === paymentMethodFilter.toLowerCase()
    );
  }, [customerReceipts, paymentMethodFilter]);

  /* =================================
     FILTERED TOTALS
  ================================= */

  const filteredSalesTotal = useMemo(() => {
    return filteredSalePaymentRows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  }, [filteredSalePaymentRows]);

  const filteredReceiptsTotal = useMemo(() => {
    return filteredCustomerReceipts.reduce(
      (sum, receipt) => sum + Number(receipt.amount || 0),
      0
    );
  }, [filteredCustomerReceipts]);

  const combinedTotal = filteredSalesTotal + filteredReceiptsTotal;

  return (
    <div className="space-y-8">
      {/* =================================
          FILTER
      ================================= */}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
        <label
          htmlFor="sales-payment-method-filter"
          className="text-sm font-medium text-gray-600"
        >
          Payment Method
        </label>

        <select
          id="sales-payment-method-filter"
          value={paymentMethodFilter}
          onChange={event => setPaymentMethodFilter(event.target.value)}
          disabled={loadingPaymentMethods}
          className="rounded-md border bg-white px-3 py-2 outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:bg-gray-100"
        >
          <option value="ALL">All Payment Methods</option>

          {availablePaymentMethods.map(method => (
            <option key={method.toLowerCase()} value={method}>
              {method}
            </option>
          ))}
        </select>
      </div>

      {/* =================================
          COMBINED SUMMARY
      ================================= */}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-lg border bg-white p-4 shadow-sm">
          <p className="text-sm text-gray-500">Sales Payments</p>

          <p className="mt-2 text-2xl font-bold">
            KSh{' '}
            {filteredSalesTotal.toLocaleString('en-KE', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
        </div>

        <div className="rounded-lg border bg-white p-4 shadow-sm">
          <p className="text-sm text-gray-500">Customer Receipts</p>

          <p className="mt-2 text-2xl font-bold">
            KSh{' '}
            {filteredReceiptsTotal.toLocaleString('en-KE', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
        </div>

        <div className="rounded-lg border bg-white p-4 shadow-sm">
          <p className="text-sm text-gray-500">Total Money Received</p>

          <p className="mt-2 text-2xl font-bold text-green-600">
            KSh{' '}
            {combinedTotal.toLocaleString('en-KE', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
      </div>

      {/* =================================
          SALES PAYMENTS
      ================================= */}

      <div className="rounded-lg border bg-white">
        <div className="border-b px-6 py-4">
          <h2 className="text-lg font-semibold">Sales Payments</h2>

          <p className="text-sm text-gray-500">Payments received at the time of sale.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left">Invoice</th>

                <th className="px-4 py-3 text-left">Customer</th>

                <th className="px-4 py-3 text-left">Method</th>

                <th className="px-4 py-3 text-left">Account</th>

                <th className="px-4 py-3 text-left">Reference</th>

                <th className="px-4 py-3 text-right">Amount</th>

                <th className="px-4 py-3 text-center">Action</th>
              </tr>
            </thead>

            <tbody>
              {filteredSalePaymentRows.length > 0 ? (
                filteredSalePaymentRows.map(row => (
                  <tr key={row.key} className="border-t hover:bg-gray-50">
                    <td className="px-4 py-3">{row.invoice}</td>

                    <td className="px-4 py-3">{row.customer}</td>

                    <td className="px-4 py-3">{row.method}</td>

                    <td className="px-4 py-3 font-medium">{row.account}</td>

                    <td className="px-4 py-3">{row.reference}</td>

                    <td className="px-4 py-3 text-right font-medium">
                      KSh{' '}
                      {Number(row.amount).toLocaleString('en-KE', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex justify-center gap-2">
                        <Link
                          href={`/backoffice/sales/${row.saleId}`}
                          className="rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-700"
                        >
                          View
                        </Link>

                        <Link
                          href={`/backoffice/sales/edit/${row.saleId}`}
                          className="rounded bg-amber-500 px-3 py-1 text-white hover:bg-amber-600"
                        >
                          Edit
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-500">
                    {paymentMethodFilter === 'ALL'
                      ? 'No sales payments recorded.'
                      : `No ${paymentMethodFilter} sales payments recorded.`}
                  </td>
                </tr>
              )}
            </tbody>

            {filteredSalePaymentRows.length > 0 && (
              <tfoot className="border-t bg-gray-50">
                <tr>
                  <td colSpan={5} className="px-4 py-3 text-right font-semibold">
                    Sales Payments Total
                  </td>

                  <td className="px-4 py-3 text-right font-semibold text-green-600">
                    KSh{' '}
                    {filteredSalesTotal.toLocaleString('en-KE', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>

                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* =================================
          CUSTOMER RECEIPTS
      ================================= */}

      <div className="rounded-lg border bg-white">
        <div className="border-b px-6 py-4">
          <h2 className="text-lg font-semibold">Customer Receipts</h2>

          <p className="text-sm text-gray-500">
            Payments collected later against outstanding customer invoices.
          </p>
        </div>

        {loadingReceipts ? (
          <div className="p-8 text-center text-gray-500">
            Loading customer receipts...
          </div>
        ) : filteredCustomerReceipts.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left">Receipt</th>

                  <th className="px-4 py-3 text-left">Customer</th>

                  <th className="px-4 py-3 text-left">Method</th>

                  <th className="px-4 py-3 text-left">Reference</th>

                  <th className="px-4 py-3 text-right">Amount</th>

                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>

              <tbody>
                {filteredCustomerReceipts.map(receipt => (
                  <tr key={receipt._id} className="border-t hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium">{receipt.receiptNumber}</td>

                    <td className="px-4 py-3">
                      <div>{receipt.customer?.name || 'Unknown'}</div>

                      {receipt.customer?.customerCode && (
                        <div className="text-xs text-gray-500">
                          {receipt.customer.customerCode}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3">{receipt.paymentMethodName}</td>

                    <td className="px-4 py-3">{receipt.reference || '—'}</td>

                    <td className="px-4 py-3 text-right font-medium">
                      KSh{' '}
                      {Number(receipt.amount || 0).toLocaleString('en-KE', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>

                    <td className="px-4 py-3 text-center">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          receipt.status === 'POSTED'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {receipt.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot className="border-t bg-gray-50">
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-right font-semibold">
                    Customer Receipts Total
                  </td>

                  <td className="px-4 py-3 text-right font-semibold text-green-600">
                    KSh{' '}
                    {filteredReceiptsTotal.toLocaleString('en-KE', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>

                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-gray-500">
            {paymentMethodFilter === 'ALL'
              ? 'No customer receipts recorded.'
              : `No ${paymentMethodFilter} customer receipts recorded.`}
          </div>
        )}
      </div>
    </div>
  );
}
