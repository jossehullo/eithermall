import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';

import { StockAdjustment, StockAdjustmentFormData } from '@/types/stockAdjustment';

const API = `${API_BASE_URL}/stock-adjustments`;

const authHeaders = () => {
  const token = localStorage.getItem('token');

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

/* =====================================
   GET STOCK ADJUSTMENTS
===================================== */

export async function getStockAdjustments(): Promise<StockAdjustment[]> {
  const res = await axios.get(API, authHeaders());

  return res.data;
}

/* =====================================
   CREATE STOCK ADJUSTMENT
===================================== */

export async function createStockAdjustment(
  data: StockAdjustmentFormData
): Promise<StockAdjustment> {
  const res = await axios.post(API, data, authHeaders());

  return res.data;
}
