export interface Category {
  _id: string;
  name: string;
  active: boolean;
  sortOrder: number;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryFormData {
  name: string;

  // Optional.
  // Backend automatically sets these when creating.
  active?: boolean;
  sortOrder?: number;
}
