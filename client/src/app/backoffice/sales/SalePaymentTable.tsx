'use client';

import { useMemo, useState } from 'react';

type Payment = {
  method?: string;
  methodName?: string;
  reference?: string;
  amount?: number;
};

type Props = {
  payments: Payment[];
};

export default function SalePaymentTable({ payments }: Props) {
  const [selectedMethod, setSelectedMethod] = useState('ALL');

  /*
   * =====================================
   * PAYMENT METHODS
   * =====================================
   *
   * Build the filter from the actual payment
   * records rather than hardcoding Cash, KCB,
   * M-PESA, Equity, etc.
   */

  const paymentMethods = useMemo(() => {
    const methods = new Map<string, string>();

    for (const payment of payments || []) {
      const methodName = String(payment.methodName || payment.method || '').trim();

      if (!methodName) continue;

      const key = methodName.toLowerCase();

      if (!methods.has(key)) {
        methods.set(key, methodName);
      }
    }

    return Array.from(methods.values()).sort((a, b) => a.localeCompare(b));
  }, [payments]);

  /*
   * =====================================
   * FILTER PAYMENTS
   * =====================================
   */

  const filteredPayments = useMemo(() => {
    if (!payments) return [];

    if (selectedMethod === 'ALL') {
      return payments;
    }

    return payments.filter(payment => {
      const methodName = String(payment.methodName || payment.method || '').trim();

      return methodName.toLowerCase() === selectedMethod.toLowerCase();
    });
  }, [payments, selectedMethod]);

  /*
   * =====================================
   * TOTAL
   * =====================================
   */

  const filteredTotal = useMemo(() => {
    return filteredPayments.reduce(
      (sum, payment) => sum + Number(payment.amount || 0),
      0
    );
  }, [filteredPayments]);

  return (
    <div className="rounded-lg border bg-white">
      {/* HEADER */}

      <div className="flex flex-col gap-4 border-b px-6 py-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Payment Breakdown</h2>

          <p className="mt-1 text-sm text-gray-500">
            Payments received at the time of sale.
          </p>
        </div>

        {/* PAYMENT METHOD FILTER */}

        <div className="flex items-center gap-2">
          <label
            htmlFor="payment-method-filter"
            className="text-sm font-medium text-gray-600"
          >
            Payment Method
          </label>

          <select
            id="payment-method-filter"
            value={selectedMethod}
            onChange={event => setSelectedMethod(event.target.value)}
            className="rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
          >
            <option value="ALL">All Payment Methods</option>

            {paymentMethods.map(method => (
              <option key={method.toLowerCase()} value={method}>
                {method}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TABLE */}

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left">Method</th>

              <th className="px-4 py-3 text-left">Account</th>

              <th className="px-4 py-3 text-left">Reference</th>

              <th className="px-4 py-3 text-right">Amount</th>
            </tr>
          </thead>

          <tbody>
            {filteredPayments.map((payment, index) => (
              <tr
                key={`${payment.methodName || payment.method || 'payment'}-${payment.reference || 'no-reference'}-${index}`}
                className="border-t hover:bg-gray-50"
              >
                <td className="px-4 py-3 font-medium">{payment.method || '—'}</td>

                <td className="px-4 py-3">{payment.methodName || '—'}</td>

                <td className="px-4 py-3">{payment.reference || '—'}</td>

                <td className="px-4 py-3 text-right font-medium">
                  KSh{' '}
                  {Number(payment.amount || 0).toLocaleString('en-KE', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            ))}

            {filteredPayments.length === 0 && (
              <tr>
                <td colSpan={4} className="py-8 text-center text-gray-500">
                  {selectedMethod === 'ALL'
                    ? 'No payments recorded.'
                    : `No ${selectedMethod} payments recorded.`}
                </td>
              </tr>
            )}
          </tbody>

          {/* TOTAL */}

          {filteredPayments.length > 0 && (
            <tfoot className="border-t bg-gray-50">
              <tr>
                <td colSpan={3} className="px-4 py-3 text-right font-semibold">
                  Total
                </td>

                <td className="px-4 py-3 text-right font-semibold text-green-600">
                  KSh{' '}
                  {filteredTotal.toLocaleString('en-KE', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
