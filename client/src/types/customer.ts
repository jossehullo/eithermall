export interface Customer {
  _id: string;

  customerCode: string;

  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;

  creditAllowed: boolean;
  creditLimit: number;
  openingBalance: number;
  currentBalance: number;

  active: boolean;

  createdAt?: string;
  updatedAt?: string;
}

export interface CustomerFormData {
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;

  creditAllowed: boolean;
  creditLimit: number;
  openingBalance: number;

  active: boolean;
}
