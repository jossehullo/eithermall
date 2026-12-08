import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';

const API = `${API_BASE_URL}/expenses`;

const authHeaders = () => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

export type ExpenseStatus = 'POSTED' | 'VOIDED';

export type Expense = {
  _id: string;
  expenseNumber: string;
  expenseDate: string;
  category: string;
  description: string;
  amount: number;

  paymentMethodId:
    | string
    | {
        _id: string;
        name: string;
        type: string;
        active?: boolean;
      };

  paymentMethodName: string;
  paymentMethodType: string;

  reference?: string;
  notes?: string;

  status: ExpenseStatus;

  createdBy?: {
    username?: string;
    email?: string;
  };

  editedBy?: {
    username?: string;
    email?: string;
  };

  editedAt?: string | null;

  voidedBy?: {
    username?: string;
    email?: string;
  };

  voidedAt?: string | null;

  createdAt?: string;
  updatedAt?: string;
};

export type ExpenseFormData = {
  expenseDate?: string;
  category: string;
  description: string;
  amount: number;
  paymentMethodId: string;
  reference?: string;
  notes?: string;
};

export async function getExpenses(params?: {
  page?: number;
  limit?: number;
  search?: string;
  from?: string;
  to?: string;
}) {
  const res = await axios.get(API, {
    ...authHeaders(),
    params,
  });

  return res.data;
}

export async function getExpense(id: string): Promise<Expense> {
  const res = await axios.get(`${API}/${id}`, authHeaders());

  return res.data;
}

export async function getNextExpenseNumber(): Promise<string> {
  const res = await axios.get(`${API}/next-number`, authHeaders());

  return res.data.expenseNumber;
}

export async function createExpense(data: ExpenseFormData): Promise<Expense> {
  const res = await axios.post(API, data, authHeaders());

  return res.data;
}

export async function updateExpense(id: string, data: ExpenseFormData): Promise<Expense> {
  const res = await axios.put(`${API}/${id}`, data, authHeaders());

  return res.data;
}

export async function voidExpense(id: string): Promise<Expense> {
  const res = await axios.delete(`${API}/${id}`, authHeaders());

  return res.data;
}
