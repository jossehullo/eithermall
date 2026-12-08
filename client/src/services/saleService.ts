import { API_BASE_URL } from '@/lib/api';

function getAuthHeaders() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  return token
    ? {
        Authorization: `Bearer ${token}`,
      }
    : {};
}

export async function saveSale(data: any) {
  const res = await fetch(`${API_BASE_URL}/sales`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(data),
  });

  const result = await res.json();

  if (!res.ok) {
    throw new Error(result.message || 'Failed to save sale');
  }

  return result;
}

export async function getDailySales(date?: string) {
  const url = date
    ? `${API_BASE_URL}/sales/daily?date=${date}`
    : `${API_BASE_URL}/sales/daily`;

  const res = await fetch(url, {
    headers: {
      ...getAuthHeaders(),
    },
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message || 'Failed to load sales.');
  }

  return data;
}

export async function getSaleById(id: string) {
  const res = await fetch(`${API_BASE_URL}/sales/${id}`, {
    headers: {
      ...getAuthHeaders(),
    },
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message || 'Failed to load sale');
  }

  return data;
}

export async function searchSalesForReturn(invoiceNumber: string) {
  const res = await fetch(
    `${API_BASE_URL}/sales/search-returns?invoice=${encodeURIComponent(invoiceNumber)}`,
    {
      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message || 'Failed to search invoice.');
  }

  return data;
}

export async function processSalesReturn(data: any) {
  const res = await fetch(`${API_BASE_URL}/sales/process-return`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(data),
  });

  const result = await res.json();

  if (!res.ok) {
    throw new Error(result.message || 'Failed to process return.');
  }

  return result;
}

export async function updateSale(id: string, data: any) {
  const res = await fetch(`${API_BASE_URL}/sales/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(data),
  });

  const result = await res.json();

  if (!res.ok) {
    throw new Error(result.message || 'Failed to update sale.');
  }

  return result;
}
