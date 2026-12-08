import { SidebarMenuItem } from '@/types/backoffice';

export const sidebarMenu: SidebarMenuItem[] = [
  {
    title: 'Dashboard',
    href: '/backoffice',
  },

  {
    title: 'POS',
    href: '/backoffice/pos',
    permission: 'sales.create',
  },

  {
    title: 'Purchasing',
    permission: 'purchases.view',
    children: [
      {
        title: 'Receive Purchases',
        href: '/backoffice/purchases',
        permission: 'purchases.receive',
      },
      {
        title: 'Suppliers',
        href: '/backoffice/suppliers',
        permission: 'suppliers.view',
      },
      {
        title: 'Customers',
        href: '/backoffice/customers',
        permission: 'customers.view',
      },
      {
        title: 'Daily Purchase',
        href: '/backoffice/daily-purchase',
        permission: 'purchases.view',
      },
    ],
  },

  {
    title: 'Inventory',
    permission: 'inventory.view',
    children: [
      {
        title: 'Products',
        href: '/backoffice/products',
        permission: 'products.view',
      },
      {
        title: 'Categories',
        href: '/backoffice/categories',
        permission: 'products.view',
      },
      {
        title: 'Stock Adjustments',
        href: '/backoffice/stock-adjustments',
        permission: 'inventory.stockAdjustment',
      },
    ],
  },

  {
    title: 'Sales',
    permission: 'sales.view',
    children: [
      {
        title: 'Sales',
        href: '/backoffice/sales',
        permission: 'sales.view',
      },
      {
        title: 'Returns',
        href: '/backoffice/returns',
        permission: 'sales.return',
      },
    ],
  },

  {
    title: 'Finance',
    permission: 'expenses.view',
    children: [
      {
        title: 'Expenses',
        href: '/backoffice/expenses',
        permission: 'expenses.view',
      },
      {
        title: 'Supplier Payments',
        href: '/backoffice/supplier-payments',
        permission: 'supplierPayments.view',
      },
      {
        title: 'Customer Receipts',
        href: '/backoffice/customer-receipts',
        permission: 'customerPayments.view',
      },
    ],
  },

  {
    title: 'Reports',
    permission: 'reports.view',
    children: [
      {
        title: 'Sales Report',
        href: '/backoffice/reports/sales',
        permission: 'reports.sales.view',
      },

      {
        title: 'Purchase Report',
        href: '/backoffice/reports/purchases',
        permission: 'reports.purchases.view',
      },

      {
        title: 'Customer Payment Report',
        href: '/backoffice/reports/payments/customer',
        permission: 'reports.customerPayments.view',
      },

      {
        title: 'Supplier Payment Report',
        href: '/backoffice/reports/payments/supplier',
        permission: 'reports.supplierPayments.view',
      },

      {
        title: 'Expenditure Report',
        href: '/backoffice/reports/expenses',
        permission: 'reports.expenditure.view',
      },

      {
        title: 'Profit Report',
        href: '/backoffice/reports/profit',
        permission: 'reports.profit.view',
      },

      {
        title: 'Stock Report',
        href: '/backoffice/reports/stock',
        permission: 'reports.stock.view',
      },

      {
        title: 'Product Report',
        href: '/backoffice/reports/products',
        permission: 'reports.product.view',
      },

      {
        title: 'Z Report',
        href: '/backoffice/reports/z-report',
        permission: 'reports.zReport.view',
      },

      {
        title: 'Cash/Till History',
        href: '/backoffice/reports/cash-till',
        permission: 'reports.cashTill.view',
      },
    ],
  },
  {
    title: 'Setup',
    children: [
      {
        title: 'Branches',
        href: '/backoffice/branches',
        permission: 'branches.view',
      },
      {
        title: 'Users',
        href: '/backoffice/users',
        permission: 'users.view',
      },
      {
        title: 'POS Terminals',
        href: '/backoffice/pos-terminals',
        permission: 'terminals.view',
      },
      {
        title: 'Payment Methods',
        href: '/backoffice/payment-methods',
        permission: 'paymentMethods.view',
      },
      {
        title: 'Business Settings',
        href: '/backoffice/business-settings',
        permission: 'settings.view',
      },
    ],
  },
];
