import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';

const API = `${API_BASE_URL}/reports`;

const authHeaders = () => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  return {
    headers: token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : {},
  };
};

/* =====================================
   EXPENDITURE REPORT
===================================== */

export type ExpenseReportParams = {
  from?: string;
  to?: string;
  paymentMethodId?: string;
  status?: string;
};

export async function getExpenseReport(params: ExpenseReportParams = {}) {
  const response = await axios.get(`${API}/expenses`, {
    ...authHeaders(),
    params,
  });

  return response.data;
}

/* =====================================
   SALES REPORT
===================================== */

export type SalesReportParams = {
  from?: string;
  to?: string;
  paymentMethodId?: string;
  customerId?: string;
  cashierId?: string;
  productId?: string;
};

export async function getSalesReport(params: SalesReportParams = {}) {
  const response = await axios.get(`${API}/sales`, {
    ...authHeaders(),
    params,
  });

  return response.data;
}

/* =====================================
   PURCHASE REPORT
===================================== */
export type PurchaseReportParams = {
  from?: string;
  to?: string;
  supplierId?: string;
  paymentMethodId?: string;
  productId?: string;
};

export async function getPurchaseReport(params: PurchaseReportParams = {}) {
  const response = await axios.get(`${API}/purchases`, {
    ...authHeaders(),
    params,
  });

  return response.data;
}
/* =====================================
   PAYMENT REPORT
===================================== */

export type PaymentReportParams = {
  from?: string;
  to?: string;
  paymentMethodId?: string;
  source?: string;
  customerId?: string;
  supplierId?: string;
};

export async function getPaymentReport(params: PaymentReportParams = {}) {
  const response = await axios.get(`${API}/payments`, {
    ...authHeaders(),
    params,
  });

  return response.data;
}

/* =====================================
   STOCK REPORT
===================================== */

export type StockReportParams = {
  from?: string;
  to?: string;
  productId?: string;
  search?: string;
};

export async function getStockReport(params: StockReportParams = {}) {
  const response = await axios.get(`${API}/stock`, {
    ...authHeaders(),
    params,
  });

  return response.data;
}

/* =====================================
   PROFIT & LOSS REPORT
===================================== */

export type ProfitReportParams = {
  from?: string;
  to?: string;
};

export async function getProfitReport(params: ProfitReportParams = {}) {
  const response = await axios.get(`${API}/profit`, {
    ...authHeaders(),
    params,
  });

  return response.data;
}

/* =====================================
   Z REPORT
===================================== */

export type ZReportParams = {
  date?: string;
};

export async function getZReport(params: ZReportParams = {}) {
  const response = await axios.get(`${API}/z-report`, {
    ...authHeaders(),
    params,
  });

  return response.data;
}
