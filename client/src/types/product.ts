export interface PackagingOption {
  name: string;
  piecesPerUnit: number;

  minQty: number;
  qtyStep: number;
  maxQty: number;

  buyingPrice: number;
  sellingPrice: number;
  price: number;

  defaultForSale: boolean;
  sellable: boolean;

  customName: string;
}

export interface Product {
  _id: string;

  /* =========================
     BASIC
  ========================= */

  name: string;
  category: string;
  description: string;

  image: string | null;

  /* =========================
     STOCK
  ========================= */

  stock: number;
  reorderLevel: number;

  trackInventory: boolean;

  /* =========================
     WEBSITE
  ========================= */

  price: number;
  websiteVisible: boolean;
  sameAsRetailPrice: boolean;
  /* =========================
     RETAIL
  ========================= */

  buyingPrice: number;

  minimumSellingPrice: number;

  retailPrice: number;
  // POS compatibility
  sellingPrice: number;
  barcode: string;

  sku: string;

  // POS compatibility
  productCode: string;

  brand: string;

  taxable: boolean;

  retailVisible: boolean;

  active: boolean;

  /* =========================
     PACKAGING
  ========================= */

  baseUnitName: string;

  defaultSaleUnit: string | null;

  packagingOptions: PackagingOption[];

  /* =========================
     STATUS
  ========================= */

  createdFromWebsite: boolean;

  retailSetupComplete: boolean;

  status: 'ACTIVE' | 'AWAITING_RETAIL_SETUP' | 'DRAFT' | 'DISCONTINUED';

  createdAt: string;
  updatedAt: string;
}

export interface ProductFormData {
  /* Basic */

  name: string;
  category: string;
  description: string;

  /* Inventory */

  stock: number;
  reorderLevel: number;

  trackInventory: boolean;

  /* Website */

  price: number;
  websiteVisible: boolean;
  sameAsRetailPrice: boolean;
  /* Retail */

  buyingPrice: number;
  retailPrice: number;

  barcode: string;
  sku: string;
  brand: string;

  taxable: boolean;

  retailVisible: boolean;

  active: boolean;

  /* Packaging */

  baseUnitName: string;
  defaultSaleUnit: string | null;

  packagingOptions: PackagingOption[];

  /* Image */

  image?: File | null;
}
export interface InvoiceItem {
  _id: string;

  productCode: string;
  name: string;

  stock: number;

  sellingPrice: number;

  // Used so the cashier can erase the price field
  priceInput: string;

  defaultSaleUnit: string;
  selectedUOM: string;

  packagingOptions: PackagingOption[];

  quantity: number;

  quantityInput?: string;

  discount: number;

  // Used so the cashier can erase the discount field
  discountInput: string;

  lineTotal: number;

  /* =========================
     OUTSOURCED ITEM
  ========================= */

  outsourced?: boolean;

  buyingPrice?: number;
  supplierName?: string;
  supplierId?: string;
}
