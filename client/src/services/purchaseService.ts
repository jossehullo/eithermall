import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';

import { Purchase, PurchaseFormData } from '@/types/purchase';

const API = `${API_BASE_URL}/purchases`;

const authHeaders = () => {
  const token = localStorage.getItem('token');

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

/* =====================================
   GET PURCHASES
   Supports:
   - page
   - search
   - selected date
===================================== */

export async function getPurchases(page = 1, search = '', date?: string) {
  const res = await axios.get(API, {
    ...authHeaders(),

    params: {
      page,
      search,

      ...(date
        ? {
            date,
          }
        : {}),
    },
  });

  return res.data;
}

/* =====================================
   GET SINGLE PURCHASE
===================================== */

export async function getPurchase(id: string): Promise<Purchase> {
  const res = await axios.get(`${API}/${id}`, authHeaders());

  return res.data;
}

/* =====================================
   CREATE / RECEIVE PURCHASE
===================================== */

export async function createPurchase(data: PurchaseFormData): Promise<Purchase> {
  const res = await axios.post(API, data, authHeaders());

  return res.data;
}

/* =====================================
   UPDATE PURCHASE
===================================== */

export async function updatePurchase(
  id: string,
  data: PurchaseFormData
): Promise<Purchase> {
  const res = await axios.put(`${API}/${id}`, data, authHeaders());

  return res.data;
}
