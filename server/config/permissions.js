export const PERMISSIONS = {
  SALES: {
    VIEW: 'sales.view',
    CREATE: 'sales.create',
    EDIT: 'sales.edit',
    RETURN: 'sales.return',
    PRICE_OVERRIDE: 'pos.priceOverride',
  },

  PURCHASES: {
    VIEW: 'purchases.view',
    RECEIVE: 'purchases.receive',
    EDIT: 'purchases.edit',
    RETURN: 'purchases.return',
    EXCHANGE: 'purchases.exchange',
  },

  CUSTOMER_PAYMENTS: {
    VIEW: 'customerPayments.view',
    CREATE: 'customerPayments.create',
  },

  SUPPLIER_PAYMENTS: {
    VIEW: 'supplierPayments.view',
    CREATE: 'supplierPayments.create',
  },

  CUSTOMERS: {
    VIEW: 'customers.view',
    CREATE: 'customers.create',
    EDIT: 'customers.edit',
  },

  SUPPLIERS: {
    VIEW: 'suppliers.view',
    CREATE: 'suppliers.create',
    EDIT: 'suppliers.edit',
  },

  INVENTORY: {
    VIEW: 'inventory.view',
    STOCK_ADJUSTMENT: 'inventory.stockAdjustment',
    TRANSFER: 'inventory.transfer',
  },

  PRODUCTS: {
    VIEW: 'products.view',
    CREATE: 'products.create',
    EDIT: 'products.edit',
  },

  EXPENSES: {
    VIEW: 'expenses.view',
    CREATE: 'expenses.create',
    EDIT: 'expenses.edit',
  },

  REPORTS: {
    VIEW: 'reports.view',
    SALES_VIEW: 'reports.sales.view',
    PURCHASES_VIEW: 'reports.purchases.view',
    CUSTOMER_PAYMENTS_VIEW: 'reports.customerPayments.view',
    SUPPLIER_PAYMENTS_VIEW: 'reports.supplierPayments.view',
    EXPENDITURE_VIEW: 'reports.expenditure.view',
    PROFIT_VIEW: 'reports.profit.view',
    STOCK_VIEW: 'reports.stock.view',
    PRODUCT_VIEW: 'reports.product.view',
    Z_REPORT_VIEW: 'reports.zReport.view',
    CASH_TILL_VIEW: 'reports.cashTill.view',
  },

  SETUP: {
    BRANCHES_VIEW: 'branches.view',

    USERS_VIEW: 'users.view',
    USERS_CREATE: 'users.create',
    USERS_EDIT: 'users.edit',
    USERS_DELETE: 'users.delete',
    USERS_MANAGE_PERMISSIONS: 'users.managePermissions',

    TERMINALS_VIEW: 'terminals.view',

    PAYMENT_METHODS_VIEW: 'paymentMethods.view',
    PAYMENT_METHODS_CREATE: 'paymentMethods.create',
    PAYMENT_METHODS_EDIT: 'paymentMethods.edit',
    PAYMENT_METHODS_TOGGLE_STATUS: 'paymentMethods.toggleStatus',

    BUSINESS_SETTINGS_VIEW: 'settings.view',
    BUSINESS_SETTINGS_EDIT: 'settings.edit',
  },
};
