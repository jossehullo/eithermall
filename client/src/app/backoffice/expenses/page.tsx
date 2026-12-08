'use client';

import { useEffect, useMemo, useState } from 'react';

import {
  createExpense,
  getExpenses,
  getNextExpenseNumber,
  updateExpense,
  voidExpense,
  type Expense,
  type ExpenseFormData,
} from '@/services/expenseService';

import { API_BASE_URL } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

type PaymentMethod = {
  _id: string;
  name: string;
  type: string;
  active: boolean;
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

function getToday() {
  return new Date().toISOString().slice(0, 10);
}

const emptyForm: ExpenseFormData = {
  expenseDate: getToday(),
  category: 'Expense',
  description: '',
  amount: 0,
  paymentMethodId: '',
  reference: '',
  notes: '',
};

export default function ExpensesPage() {
  const { user } = useAuth();

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canView = isAdmin || user?.permissions?.includes('expenses.view') === true;

  const canCreate = isAdmin || user?.permissions?.includes('expenses.create') === true;

  const canEdit = isAdmin || user?.permissions?.includes('expenses.edit') === true;

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('POSTED');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [form, setForm] = useState<ExpenseFormData>({
    ...emptyForm,
  });

  const [expenseNumber, setExpenseNumber] = useState('');
  const [formError, setFormError] = useState('');

  /* =====================================
     LOAD PAYMENT METHODS
  ===================================== */

  async function loadPaymentMethods() {
    try {
      const token = localStorage.getItem('token');

      const response = await fetch(`${API_BASE_URL}/payment-methods`, {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      });

      if (!response.ok) {
        throw new Error('Failed to load payment methods.');
      }

      const data = await response.json();

      const methods = Array.isArray(data) ? data : data.paymentMethods || [];

      setPaymentMethods(methods.filter((method: PaymentMethod) => method.active));
    } catch (err) {
      console.error(err);
      setError('Failed to load payment methods.');
    }
  }

  /* =====================================
     LOAD TODAY'S EXPENSES
  ===================================== */

  async function loadExpenses() {
    if (!canView) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const today = getToday();

      const data = await getExpenses({
        page,
        limit: 20,
        search: search.trim(),
        from: today,
        to: today,
      });

      setExpenses(data.expenses || []);
      setTotalPages(data.totalPages || 1);
    } catch (err: any) {
      console.error(err);

      setError(
        err?.response?.data?.message || err?.message || 'Failed to load today’s expenses.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPaymentMethods();
  }, []);

  useEffect(() => {
    loadExpenses();
  }, [page]);

  /* =====================================
     FILTERING
  ===================================== */

  const displayedExpenses = useMemo(() => {
    return expenses.filter(expense => {
      const matchesStatus = !statusFilter || expense.status === statusFilter;

      const matchesPayment =
        !paymentMethodFilter ||
        (() => {
          const methodId =
            typeof expense.paymentMethodId === 'string'
              ? expense.paymentMethodId
              : expense.paymentMethodId?._id;

          return methodId === paymentMethodFilter;
        })();

      return matchesStatus && matchesPayment;
    });
  }, [expenses, statusFilter, paymentMethodFilter]);

  /* =====================================
     TOTALS
  ===================================== */

  const totalPosted = useMemo(() => {
    return displayedExpenses
      .filter(expense => expense.status === 'POSTED')
      .reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  }, [displayedExpenses]);

  const totalVoided = useMemo(() => {
    return displayedExpenses
      .filter(expense => expense.status === 'VOIDED')
      .reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  }, [displayedExpenses]);

  const totalAll = useMemo(() => {
    return displayedExpenses.reduce(
      (sum, expense) => sum + Number(expense.amount || 0),
      0
    );
  }, [displayedExpenses]);

  /* =====================================
     FORM HELPERS
  ===================================== */

  function resetForm() {
    setForm({
      ...emptyForm,
      expenseDate: getToday(),
      category: 'Expense',
    });

    setExpenseNumber('');
    setEditingExpense(null);
    setFormError('');
  }

  async function openCreateForm() {
    try {
      setError('');
      setSuccess('');
      setFormError('');

      const nextNumber = await getNextExpenseNumber();

      setExpenseNumber(nextNumber);

      setForm({
        ...emptyForm,
        expenseDate: getToday(),
        category: 'Expense',
      });

      setEditingExpense(null);
      setShowForm(true);
    } catch (err: any) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to generate expense number.'
      );
    }
  }

  function openEditForm(expense: Expense) {
    setError('');
    setSuccess('');
    setFormError('');

    const paymentMethodId =
      typeof expense.paymentMethodId === 'string'
        ? expense.paymentMethodId
        : expense.paymentMethodId?._id || '';

    setExpenseNumber(expense.expenseNumber);

    setForm({
      expenseDate: expense.expenseDate
        ? new Date(expense.expenseDate).toISOString().slice(0, 10)
        : getToday(),
      category: 'Expense',
      description: expense.description,
      amount: Number(expense.amount || 0),
      paymentMethodId,
      reference: expense.reference || '',
      notes: expense.notes || '',
    });

    setEditingExpense(expense);
    setShowForm(true);
  }

  function updateForm<K extends keyof ExpenseFormData>(
    field: K,
    value: ExpenseFormData[K]
  ) {
    setForm(prev => ({
      ...prev,
      [field]: value,
    }));
  }

  /* =====================================
     SAVE
  ===================================== */

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setFormError('');

    if (!form.description?.trim()) {
      setFormError('Please enter the expense description.');
      return;
    }

    if (!Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0) {
      setFormError('Enter an expense amount greater than zero.');
      return;
    }

    if (!form.paymentMethodId) {
      setFormError('Please select a payment method.');
      return;
    }

    try {
      setSaving(true);

      const payload: ExpenseFormData = {
        ...form,
        category: 'Expense',
        amount: Number(form.amount),
        description: form.description.trim(),
        reference: form.reference?.trim() || '',
        notes: form.notes?.trim() || '',
      };

      if (editingExpense) {
        await updateExpense(editingExpense._id, payload);

        setSuccess(`${editingExpense.expenseNumber} updated successfully.`);
      } else {
        const created = await createExpense(payload);

        setSuccess(`${created.expenseNumber} created successfully.`);
      }

      setShowForm(false);
      resetForm();

      setPage(1);

      await loadExpenses();
    } catch (err: any) {
      console.error(err);

      setFormError(
        err?.response?.data?.message || err?.message || 'Failed to save expense.'
      );
    } finally {
      setSaving(false);
    }
  }

  /* =====================================
     VOID
  ===================================== */

  async function handleVoid(expense: Expense) {
    if (!canEdit) return;

    const confirmed = window.confirm(
      `Void ${expense.expenseNumber} for KSh ${formatMoney(
        expense.amount
      )}?\n\nThis will reverse its financial effect.`
    );

    if (!confirmed) return;

    try {
      setError('');
      setSuccess('');

      await voidExpense(expense._id);

      setSuccess(
        `${expense.expenseNumber} has been voided and its financial effect reversed.`
      );

      await loadExpenses();
    } catch (err: any) {
      console.error(err);

      setError(err?.response?.data?.message || err?.message || 'Failed to void expense.');
    }
  }

  /* =====================================
     SEARCH
  ===================================== */

  function handleSearch() {
    setPage(1);
    loadExpenses();
  }
  /* =====================================
     AUTHORIZATION
  ===================================== */

  if (!canView) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center text-red-700">
        You do not have permission to view expenses.
      </div>
    );
  }

  return (
    <div className="space-y-6 print:bg-white">
      {/* =====================================
          HEADER
      ===================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Expenditure</h1>

          <p className="mt-1 text-gray-500">
            Today&apos;s business expenses — {formatDate(getToday())}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 print:hidden">
          {canCreate && (
            <button
              type="button"
              onClick={openCreateForm}
              className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700"
            >
              + New Expense
            </button>
          )}
        </div>
      </div>

      {/* =====================================
          PAGE MESSAGES
      ===================================== */}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 print:hidden">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 print:hidden">
          {success}
        </div>
      )}

      {/* =====================================
          TODAY FILTERS
      ===================================== */}

      <div className="rounded-xl border bg-white p-5 shadow-sm print:hidden">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <label className="mb-2 block text-sm font-medium">
              Search Today&apos;s Expenses
            </label>

            <input
              type="text"
              value={search}
              onChange={event => setSearch(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  handleSearch();
                }
              }}
              placeholder="Expense no., description, reference..."
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">Payment Method</label>

            <select
              value={paymentMethodFilter}
              onChange={event => setPaymentMethodFilter(event.target.value)}
              className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500"
            >
              <option value="">All Methods</option>

              {paymentMethods.map(method => (
                <option key={method._id} value={method._id}>
                  {method.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter('POSTED')}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                statusFilter === 'POSTED'
                  ? 'bg-gray-900 text-white'
                  : 'border bg-white text-gray-700'
              }`}
            >
              Posted
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('VOIDED')}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                statusFilter === 'VOIDED'
                  ? 'bg-gray-900 text-white'
                  : 'border bg-white text-gray-700'
              }`}
            >
              Voided
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('')}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                statusFilter === ''
                  ? 'bg-gray-900 text-white'
                  : 'border bg-white text-gray-700'
              }`}
            >
              All
            </button>
          </div>

          <button
            type="button"
            onClick={handleSearch}
            className="rounded-lg bg-gray-900 px-5 py-2.5 font-medium text-white hover:bg-black"
          >
            Search
          </button>
        </div>
      </div>

      {/* =====================================
          SUMMARY
      ===================================== */}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Posted Expenses Today</div>

          <div className="mt-2 text-2xl font-bold text-red-600">
            KSh {formatMoney(totalPosted)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Voided Expenses Today</div>

          <div className="mt-2 text-2xl font-bold text-gray-500">
            KSh {formatMoney(totalVoided)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Today&apos;s Displayed Total</div>

          <div className="mt-2 text-2xl font-bold">KSh {formatMoney(totalAll)}</div>
        </div>
      </div>

      {/* =====================================
          EXPENSE TABLE
      ===================================== */}

      <div className="rounded-xl border bg-white shadow-sm">
        <div className="border-b px-6 py-4">
          <h2 className="text-xl font-semibold">Today&apos;s Expense Transactions</h2>

          <p className="mt-1 text-sm text-gray-500">
            {displayedExpenses.length} transaction
            {displayedExpenses.length === 1 ? '' : 's'} shown.
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-gray-500">
            Loading today&apos;s expenses...
          </div>
        ) : displayedExpenses.length === 0 ? (
          <div className="p-10 text-center text-gray-500">
            No expenses recorded today.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-left">Expense</th>

                  <th className="px-5 py-3 text-left">Date</th>
                  <th className="px-5 py-3 text-left">Description</th>

                  <th className="px-5 py-3 text-left">Payment Method</th>

                  <th className="px-5 py-3 text-right">Amount</th>

                  <th className="px-5 py-3 text-left">Recorded By</th>

                  <th className="px-5 py-3 text-center">Status</th>

                  <th className="px-5 py-3 text-center print:hidden">Actions</th>
                </tr>
              </thead>

              <tbody>
                {displayedExpenses.map(expense => (
                  <tr key={expense._id} className="border-t hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <div className="font-medium">{expense.expenseNumber}</div>

                      {expense.reference && (
                        <div className="text-xs text-gray-500">
                          Ref: {expense.reference}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-4">{formatDate(expense.expenseDate)}</td>
                    <td className="px-5 py-4">
                      <div className="font-medium">{expense.description}</div>

                      {expense.notes && (
                        <div className="mt-1 text-xs text-gray-500">{expense.notes}</div>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      <div className="font-medium">{expense.paymentMethodName}</div>

                      <div className="text-xs text-gray-500">
                        {expense.paymentMethodType}
                      </div>
                    </td>

                    <td className="px-5 py-4 text-right font-semibold text-red-600">
                      KSh {formatMoney(expense.amount)}
                    </td>

                    <td className="px-5 py-4">
                      <div className="font-medium">
                        {expense.createdBy?.username || 'Unknown'}
                      </div>

                      {expense.createdBy?.email && (
                        <div className="text-xs text-gray-500">
                          {expense.createdBy.email}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-4 text-center">
                      {expense.status === 'POSTED' ? (
                        <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                          POSTED
                        </span>
                      ) : (
                        <span className="rounded-full bg-gray-200 px-3 py-1 text-xs font-medium text-gray-700">
                          VOIDED
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4 print:hidden">
                      <div className="flex justify-center gap-2">
                        {canEdit && expense.status === 'POSTED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditForm(expense)}
                              className="rounded-lg border border-blue-300 px-3 py-1.5 text-blue-600 hover:bg-blue-50"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => handleVoid(expense)}
                              className="rounded-lg border border-red-300 px-3 py-1.5 text-red-600 hover:bg-red-50"
                            >
                              Void
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* =====================================
            PAGINATION
        ===================================== */}

        <div className="flex items-center justify-between border-t px-6 py-4 print:hidden">
          <div className="text-sm text-gray-500">
            Page {page} of {totalPages}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(current => Math.max(current - 1, 1))}
              className="rounded-lg border px-4 py-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage(current => Math.min(current + 1, totalPages))}
              className="rounded-lg border px-4 py-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* =====================================
          CREATE / EDIT MODAL
      ===================================== */}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-xl font-semibold">
                  {editingExpense ? 'Edit Expense' : 'New Expense'}
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  {expenseNumber || 'Generating expense number...'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
                className="rounded-lg px-3 py-2 text-gray-500 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <form onSubmit={handleSubmit} className="space-y-5 p-6">
                {formError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {formError}
                  </div>
                )}

                <div>
                  <label className="mb-2 block text-sm font-medium">Expense Number</label>

                  <input
                    type="text"
                    value={expenseNumber}
                    readOnly
                    className="w-full rounded-lg border bg-gray-50 px-4 py-3 text-gray-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">Expense Date</label>

                  <input
                    type="date"
                    value={form.expenseDate || ''}
                    onChange={event => updateForm('expenseDate', event.target.value)}
                    className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Expense Description
                  </label>

                  <input
                    type="text"
                    value={form.description}
                    onChange={event => {
                      updateForm('description', event.target.value);

                      if (formError) {
                        setFormError('');
                      }
                    }}
                    placeholder="e.g. Electricity bill, transport, lunch..."
                    className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
                  />

                  <p className="mt-1 text-xs text-gray-500">
                    Describe what the money was spent on.
                  </p>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium">Amount</label>

                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={form.amount || ''}
                      onChange={event => {
                        updateForm('amount', Number(event.target.value));

                        if (formError) {
                          setFormError('');
                        }
                      }}
                      placeholder="0.00"
                      className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Payment Method
                    </label>

                    <select
                      value={form.paymentMethodId}
                      onChange={event => {
                        updateForm('paymentMethodId', event.target.value);

                        if (formError) {
                          setFormError('');
                        }
                      }}
                      className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500"
                    >
                      <option value="">Select payment method</option>

                      {paymentMethods.map(method => (
                        <option key={method._id} value={method._id}>
                          {method.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">Reference</label>

                  <input
                    type="text"
                    value={form.reference || ''}
                    onChange={event => updateForm('reference', event.target.value)}
                    placeholder="Receipt, transaction or reference number"
                    className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">Notes</label>

                  <textarea
                    value={form.notes || ''}
                    onChange={event => updateForm('notes', event.target.value)}
                    rows={4}
                    placeholder="Additional notes..."
                    className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
                  />
                </div>

                {editingExpense && (
                  <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">
                    Saving this edit will reverse the original financial transaction and
                    record the new amount/payment method.
                  </div>
                )}

                <div className="flex justify-end gap-3 border-t pt-5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      resetForm();
                    }}
                    className="rounded-lg border px-5 py-2.5 hover:bg-gray-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving
                      ? 'Saving...'
                      : editingExpense
                        ? 'Save Changes'
                        : 'Create Expense'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
