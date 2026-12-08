import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';

import {
  PurchaseAdjustment,
  PurchaseAdjustmentFormData,
} from '@/types/purchaseAdjustment';

const API = `${API_BASE_URL}/purchase-adjustments`;

function authHeaders() {
  const token = localStorage.getItem('token');

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
}

/* =====================================
   CREATE RETURN / EXCHANGE
===================================== */

export async function createPurchaseAdjustment(
  data: PurchaseAdjustmentFormData
): Promise<PurchaseAdjustment> {
  const res = await axios.post(API, data, authHeaders());

  return res.data;
}
