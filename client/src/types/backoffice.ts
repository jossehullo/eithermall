import { ReactNode } from 'react';

export type Permission =
  | 'sales.view'
  | 'sales.create'
  | 'sales.edit'
  | 'sales.return'
  | 'purchases.view'
  | 'purchases.receive'
  | 'purchases.edit'
  | 'customerPayments.view'
  | 'customerPayments.create'
  | 'supplierPayments.view'
  | 'supplierPayments.create'
  | 'customers.view'
  | 'customers.create'
  | 'customers.edit'
  | 'suppliers.view'
  | 'suppliers.create'
  | 'suppliers.edit'
  | 'inventory.view'
  | 'inventory.stockAdjustment'
  | 'inventory.transfer'
  | 'products.view'
  | 'products.create'
  | 'products.edit'
  | 'expenses.view'
  | 'expenses.create'
  | 'expenses.edit'
  | 'settings.view'
  | 'settings.edit'
  | 'branches.view'
  | 'terminals.view'
  | 'pos.priceOverride'
  | 'paymentMethods.view'
  | 'paymentMethods.create'
  | 'paymentMethods.edit'
  | 'paymentMethods.toggleStatus'
  | 'users.view'
  | 'users.create'
  | 'users.edit'
  | 'users.delete'
  | 'users.managePermissions'
  | 'reports.view'
  | 'reports.sales.view'
  | 'reports.purchases.view'
  | 'reports.customerPayments.view'
  | 'reports.supplierPayments.view'
  | 'reports.expenditure.view'
  | 'reports.profit.view'
  | 'reports.stock.view'
  | 'reports.product.view'
  | 'reports.zReport.view'
  | 'reports.cashTill.view';

export interface SidebarMenuItem {
  title: string;
  href?: string;
  icon?: ReactNode;
  permission?: Permission;
  adminOnly?: boolean;
  children?: SidebarMenuItem[];
}
