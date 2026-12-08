const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,

  getTerminalId: () => {
    return ipcRenderer.invoke('pos:get-terminal-id');
  },

  saveRefreshToken: token => ipcRenderer.invoke('pos:save-refresh-token', token),

  getRefreshToken: () => ipcRenderer.invoke('pos:get-refresh-token'),

  clearRefreshToken: () => ipcRenderer.invoke('pos:clear-refresh-token'),
  getGatewayConfig: () => {
    return ipcRenderer.invoke('pos:get-gateway-config');
  },

  registerTerminal: terminalName => {
    return ipcRenderer.invoke('pos:register-terminal', terminalName);
  },
  checkTerminalStatus: () => {
    return ipcRenderer.invoke('pos:check-terminal-status');
  },
  getDatabaseStatus: () => {
    return ipcRenderer.invoke('pos:get-database-status');
  },

  saveProducts: products => {
    return ipcRenderer.invoke('pos:save-products', products);
  },

  getLocalProducts: () => {
    return ipcRenderer.invoke('pos:get-local-products');
  },

  cacheCustomers: customers => ipcRenderer.invoke('pos:cache-customers', customers),

  getLocalCustomers: search => ipcRenderer.invoke('pos:get-local-customers', search),

  saveOfflineCashier: (cashier, posPassword) => {
    return ipcRenderer.invoke('pos:save-offline-cashier', cashier, posPassword);
  },

  authenticateOfflineCashier: posPassword => {
    return ipcRenderer.invoke('pos:authenticate-offline-cashier', posPassword);
  },

  saveOfflineSyncToken: (cashierId, token) => {
    return ipcRenderer.invoke('pos:save-offline-sync-token', cashierId, token);
  },

  getOfflineSyncToken: cashierId => {
    return ipcRenderer.invoke('pos:get-offline-sync-token', cashierId);
  },

  saveOfflineSale: saleData => {
    return ipcRenderer.invoke('pos:save-offline-sale', saleData);
  },

  updateOfflineSale: saleData => {
    return ipcRenderer.invoke('pos:update-offline-sale', saleData);
  },

  getPendingSyncItems: () => {
    return ipcRenderer.invoke('pos:get-pending-sync-items');
  },

  getLocalSalesHistory: selectedDate => {
    return ipcRenderer.invoke('pos:get-local-sales-history', selectedDate);
  },

  cacheServerSales: serverSales => {
    return ipcRenderer.invoke('pos:cache-server-sales', serverSales);
  },

  cachePaymentMethods: methods => {
    return ipcRenderer.invoke('pos:cache-payment-methods', methods);
  },

  getCachedPaymentMethods: () => {
    return ipcRenderer.invoke('pos:get-cached-payment-methods');
  },

  markSyncItemSyncing: queueId => {
    return ipcRenderer.invoke('pos:mark-sync-item-syncing', queueId);
  },

  markSyncItemSuccess: (queueId, serverSaleId) => {
    return ipcRenderer.invoke('pos:mark-sync-item-success', queueId, serverSaleId);
  },

  markSyncItemFailed: (queueId, errorMessage) => {
    return ipcRenderer.invoke('pos:mark-sync-item-failed', queueId, errorMessage);
  },

  // =========================
  // HELD ORDERS
  // =========================

  saveHeldOrder: order => {
    return ipcRenderer.invoke('pos:save-held-order', order);
  },

  getHeldOrders: () => {
    return ipcRenderer.invoke('pos:get-held-orders');
  },

  deleteHeldOrder: orderId => {
    return ipcRenderer.invoke('pos:delete-held-order', orderId);
  },
  // =========================
  // PRINTER SETTINGS
  // =========================

  getPrinterSettings: () => {
    return ipcRenderer.invoke('pos:get-printer-settings');
  },
  getPrinters: () => {
    return ipcRenderer.invoke('pos:get-printers');
  },
  savePrinterSettings: settings => {
    return ipcRenderer.invoke('pos:save-printer-settings', settings);
  },
  printReceipt: (html, printerName, paperSize = '80mm') => {
    return ipcRenderer.invoke('pos:print-receipt', {
      html,
      printerName,
      paperSize,
    });
  },
});
