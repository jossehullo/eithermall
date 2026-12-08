import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';
import { Supplier, SupplierFormData } from '@/types/supplier';

const API = `${API_BASE_URL}/suppliers`;

const authHeaders = () => {
  const token = localStorage.getItem('token');

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

/* =====================================
   GET ALL SUPPLIERS
===================================== */

export async function getSuppliers(page = 1, search = '') {
  const res = await axios.get(API, {
    params: {
      page,
      search,
    },
    ...authHeaders(),
  });

  return res.data;
}

/* =====================================
   GET SINGLE SUPPLIER
===================================== */

export async function getSupplier(id: string): Promise<Supplier> {
  const res = await axios.get(`${API}/${id}`, authHeaders());

  return res.data;
}

/* =====================================
   CREATE SUPPLIER
===================================== */

export async function createSupplier(data: SupplierFormData): Promise<Supplier> {
  const res = await axios.post(API, data, authHeaders());

  return res.data;
}

/* =====================================
   UPDATE SUPPLIER
===================================== */

export async function updateSupplier(
  id: string,
  data: SupplierFormData
): Promise<Supplier> {
  const res = await axios.put(`${API}/${id}`, data, authHeaders());

  return res.data;
}

/* =====================================
   DELETE SUPPLIER
===================================== */

export async function deleteSupplier(id: string) {
  const res = await axios.delete(`${API}/${id}`, authHeaders());

  return res.data;
}
