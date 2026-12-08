export interface Supplier {
  _id: string;

  supplierCode: string;

  name: string;

  contactPerson: string;

  phone: string;

  email: string;

  address: string;

  notes: string;

  active: boolean;

  createdAt: string;

  updatedAt: string;
}

export interface SupplierFormData {
  name: string;

  contactPerson: string;

  phone: string;

  email: string;

  address: string;

  notes: string;

  active: boolean;
}
