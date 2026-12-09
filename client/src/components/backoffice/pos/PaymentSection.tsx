'use client';

import { useEffect, useMemo, useState } from 'react';

import { API_BASE_URL } from '@/lib/api';

interface PaymentMethod {
  _id: string;
  name: string;
  type: string;
  active?: boolean;
  displayOrder?: number;
}

export interface PaymentEntry {
  methodId: string;
  methodName: string;
  methodType: string;
  amount: number;
}

interface Props {
  total: number;
  resetKey?: number;
  initialPayments?: PaymentEntry[];
  onPaymentsChange?: (payments: PaymentEntry[]) => void;
}

export default function PaymentSection({
  total,
  resetKey = 0,
  initialPayments,
  onPaymentsChange,
}: Props) {
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [payments, setPayments] = useState<PaymentEntry[]>([]);

  /* =====================================
     LOAD PAYMENT METHODS

     Only ACTIVE methods are shown.
     No payment method is hardcoded.
  ===================================== */

  useEffect(() => {
    const loadMethods = async () => {
      try {
        const token = localStorage.getItem('token');

        const res = await fetch(`${API_BASE_URL}/payment-methods`, {
          headers: token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {},
        });

        if (!res.ok) {
          console.error('Failed to load payment methods.');
          return;
        }

        const data: PaymentMethod[] = await res.json();

        const activeMethods = data
          .filter(method => method.active !== false)
          .sort((a, b) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0));

        setMethods(activeMethods);
      } catch (err) {
        console.error('Payment method loading error:', err);
      }
    };

    loadMethods();
  }, []);

  /* =====================================
     INITIALIZE / RESET PAYMENTS

     resetKey = 0
       -> use initialPayments when supplied

     resetKey > 0
       -> completely clear all amounts
  ===================================== */

  useEffect(() => {
    if (methods.length === 0) return;

    const nextPayments: PaymentEntry[] = methods.map(method => {
      const existing = initialPayments?.find(payment => payment.methodId === method._id);

      return {
        methodId: method._id,
        methodName: method.name,
        methodType: method.type,
        amount: existing?.amount ?? 0,
      };
    });

    setPayments(previous => {
      const same =
        previous.length === nextPayments.length &&
        previous.every((payment, index) => {
          const next = nextPayments[index];

          return (
            payment.methodId === next.methodId &&
            payment.methodName === next.methodName &&
            payment.methodType === next.methodType &&
            payment.amount === next.amount
          );
        });

      return same ? previous : nextPayments;
    });
  }, [methods, resetKey, initialPayments]);

  /* =====================================
     SEND PAYMENTS TO PARENT
  ===================================== */

  useEffect(() => {
    onPaymentsChange?.(payments);
  }, [payments, onPaymentsChange]);

  /* =====================================
     UPDATE PAYMENT AMOUNT
  ===================================== */

  const updateAmount = (methodId: string, value: string) => {
    const amount = value.trim() === '' ? 0 : Number(value);

    setPayments(previous =>
      previous.map(payment =>
        payment.methodId === methodId
          ? {
              ...payment,
              amount: Number.isFinite(amount) ? amount : 0,
            }
          : payment
      )
    );
  };

  /* =====================================
     TOTALS
  ===================================== */

  const totalPaid = useMemo(() => {
    return payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  }, [payments]);

  const balance = Math.max(total - totalPaid, 0);

  const overPayment = Math.max(totalPaid - total, 0);

  /*
   * Determine whether CASH was actually
   * received as part of the payment.
   *
   * Use both methodName and methodType,
   * matching the backend logic.
   */

  const cashPaid = payments
    .filter(payment => {
      const methodName = String(payment.methodName || '')
        .trim()
        .toLowerCase();

      const methodType = String(payment.methodType || '')
        .trim()
        .toLowerCase();

      return methodName === 'cash' || methodType === 'cash';
    })
    .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

  /*
   * CASH SETTLEMENT
   *
   * Cash present + overpayment:
   *     -> CHANGE
   *
   * No cash + overpayment:
   *     -> CASH BACK
   *
   * This exactly matches the backend.
   */

  const cashChange = cashPaid > 0 ? overPayment : 0;

  const cashBack = cashPaid === 0 && overPayment > 0 ? overPayment : 0;

  /* =====================================
     UI
  ===================================== */

  return (
    <div className="w-full min-w-0 bg-white rounded-lg shadow p-3 sm:p-4">
      <h2 className="text-lg font-semibold mb-3">Payments</h2>

      <div className="w-full max-w-sm">
        {methods.map(method => {
          const payment = payments.find(item => item.methodId === method._id);

          return (
            <div
              key={method._id}
              className="flex items-center justify-between gap-3 mb-2"
            >
              <span className="font-medium text-sm w-24">{method.name}</span>

              <input
                type="number"
                min="0"
                step="0.01"
                value={payment && payment.amount !== 0 ? payment.amount : ''}
                onChange={event => updateAmount(method._id, event.target.value)}
                className="w-28 border rounded px-2 py-1 text-right"
              />
            </div>
          );
        })}
      </div>

      <div className="mt-4 border-t pt-3 text-sm">
        <div className="flex justify-between mb-1">
          <span>Bill</span>

          <strong>KSh {total.toLocaleString()}</strong>
        </div>

        <div className="flex justify-between mb-1">
          <span>Paid</span>

          <strong>KSh {totalPaid.toLocaleString()}</strong>
        </div>

        <div className="flex justify-between">
          <span>Balance</span>

          <strong className="text-red-600">KSh {balance.toLocaleString()}</strong>
        </div>

        {cashChange > 0 && (
          <div className="flex justify-between text-green-600 mt-2">
            <span>Change</span>

            <strong>KSh {cashChange.toLocaleString()}</strong>
          </div>
        )}

        {cashBack > 0 && (
          <div className="flex justify-between text-blue-600 mt-2">
            <span>Cash Back</span>

            <strong>KSh {cashBack.toLocaleString()}</strong>
          </div>
        )}
      </div>
    </div>
  );
}
