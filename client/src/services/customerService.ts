import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';

import { Customer, CustomerFormData } from '@/types/customer';

const API = `${API_BASE_URL}/customers`;

const authHeaders = () => {
  const token = localStorage.getItem('token');

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

/* =====================================
   GET ALL CUSTOMERS
===================================== */

export async function getCustomers(page = 1, search = '') {
  const res = await axios.get(API, {
    params: {
      page,
      search,
    },
  });

  return res.data;
}

/* =====================================
   GET SINGLE CUSTOMER
===================================== */

export async function getCustomer(id: string): Promise<Customer> {
  const res = await axios.get(`${API}/${id}`);

  return res.data;
}

/* =====================================
   CREATE CUSTOMER
===================================== */

export async function createCustomer(data: CustomerFormData): Promise<Customer> {
  const res = await axios.post(API, data, authHeaders());

  return res.data;
}

/* =====================================
   UPDATE CUSTOMER
===================================== */

export async function updateCustomer(
  id: string,
  data: CustomerFormData
): Promise<Customer> {
  const res = await axios.put(`${API}/${id}`, data, authHeaders());

  return res.data;
}

/* =====================================
   DELETE CUSTOMER
===================================== */

export async function deleteCustomer(id: string) {
  const res = await axios.delete(`${API}/${id}`, authHeaders());

  return res.data;
}
