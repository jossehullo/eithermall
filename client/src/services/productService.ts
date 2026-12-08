import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';

import { Product, ProductFormData } from '@/types/product';

const API = `${API_BASE_URL}/products`;

const authHeaders = () => {
  const token = localStorage.getItem('token');

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

/* =====================================
   GET ALL PRODUCTS
===================================== */

export async function getProducts(page = 1, search = '', category = '') {
  const res = await axios.get(API, {
    params: {
      page,
      search,
      category,
    },
  });

  return res.data;
}

/* =====================================
   GET SINGLE PRODUCT
===================================== */

export async function getProduct(id: string): Promise<Product> {
  const res = await axios.get(`${API}/${id}`);

  return res.data;
}

/* =====================================
   CREATE PRODUCT
===================================== */

export async function createProduct(data: ProductFormData): Promise<Product> {
  const formData = new FormData();

  Object.entries(data).forEach(([key, value]) => {
    if (key === 'image' || key === 'packagingOptions') return;

    formData.append(key, String(value));
  });

  formData.append('packagingOptions', JSON.stringify(data.packagingOptions || []));

  if (data.image) {
    formData.append('image', data.image);
  }

  const res = await axios.post(API, formData, authHeaders());

  return res.data;
}

/* =====================================
   UPDATE PRODUCT
===================================== */

export async function updateProduct(id: string, data: ProductFormData): Promise<Product> {
  const formData = new FormData();

  Object.entries(data).forEach(([key, value]) => {
    if (key === 'image' || key === 'packagingOptions') return;

    formData.append(key, String(value));
  });

  formData.append('packagingOptions', JSON.stringify(data.packagingOptions || []));

  if (data.image) {
    formData.append('image', data.image);
  }

  const res = await axios.put(`${API}/${id}`, formData, authHeaders());

  return res.data;
}

/* =====================================
   DELETE PRODUCT
===================================== */

export async function deleteProduct(id: string) {
  const res = await axios.delete(`${API}/${id}`, authHeaders());

  return res.data;
}
