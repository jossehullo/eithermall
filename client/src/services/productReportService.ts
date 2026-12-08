import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';

const API = API_BASE_URL;

const authHeaders = () => {
  const token = localStorage.getItem('token');

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

export interface ProductReportParams {
  from?: string;
  to?: string;
  productId?: string;
  search?: string;
}

export async function getProductReport(params: ProductReportParams) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== '')
  );

  const response = await axios.get(`${API}/reports/products`, {
    params: cleanParams,
    ...authHeaders(),
  });

  return response.data;
}
