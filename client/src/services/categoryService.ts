import axios from 'axios';
import { API_BASE_URL } from '@/lib/api';
import { Category, CategoryFormData } from '@/types/category';

const API = `${API_BASE_URL}/categories`;

const authHeaders = () => {
  const token = localStorage.getItem('token');

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

/* ==========================================
   GET ALL
========================================== */

export async function getCategories(): Promise<Category[]> {
  const res = await axios.get(API);

  return res.data;
}

/* ==========================================
   GET ONE
========================================== */

export async function getCategory(id: string): Promise<Category> {
  const res = await axios.get(`${API}/${id}`);

  return res.data;
}

/* ==========================================
   CREATE
========================================== */

export async function createCategory(data: CategoryFormData): Promise<Category> {
  const res = await axios.post(API, data, authHeaders());

  return res.data;
}

/* ==========================================
   UPDATE
========================================== */

export async function updateCategory(
  id: string,
  data: CategoryFormData
): Promise<Category> {
  const res = await axios.put(`${API}/${id}`, data, authHeaders());

  return res.data;
}

/* ==========================================
   DELETE
========================================== */

export async function deleteCategory(id: string) {
  const res = await axios.delete(`${API}/${id}`, authHeaders());

  return res.data;
}

/* ==========================================
   DEACTIVATE
========================================== */

export async function deactivateCategory(id: string) {
  const res = await axios.patch(`${API}/${id}/deactivate`, {}, authHeaders());

  return res.data;
}
