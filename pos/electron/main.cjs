const { app, BrowserWindow, ipcMain, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const { startGateway, stopGateway } = require('./gateway/gatewayServer.cjs');
const { loadGatewayConfig } = require('./gatewayConfig.cjs');

const {
  initializeDatabase,
  getTerminalId,
  closeDatabase,
  upsertProducts,
  getLocalProducts,
  getLocalSalesHistory,
  cacheCustomers,
  getLocalCustomers,
  saveOfflineCashier,
  saveOfflineSyncToken,
  getOfflineSyncToken,
  cacheServerSales,
  cachePaymentMethods,
  getCachedPaymentMethods,
  getPendingSyncItems,
  authenticateOfflineCashier,
  saveOfflineSale,
  updateOfflineSale,

  markSyncItemSuccess,
  markSyncItemFailed,
  markSyncItemSyncing,
  saveHeldOrder,
  getHeldOrders,
  deleteHeldOrder,
  getPendingHeldOrders,
  markHeldOrderSynced,
  mergeGatewayHeldOrders,
} = require('./database/posDatabase.cjs');

const isDev = !app.isPackaged;
let gatewayConfig = null;
// =========================================================
// SHARED HELD ORDERS — GATEWAY SYNCHRONIZATION
// =========================================================

let heldOrdersSyncInProgress = false;

async function syncHeldOrders() {
  if (heldOrdersSyncInProgress) {
    return { success: false, message: 'Synchronization already in progress.' };
  }

  if (!gatewayConfig) {
    return { success: false, message: 'Gateway configuration is unavailable.' };
  }

  const terminalId = getTerminalId();

  if (!terminalId) {
    return { success: false, message: 'Terminal ID is unavailable.' };
  }

  const gatewayAddress = gatewayConfig.runGateway
    ? 'http://127.0.0.1:4875'
    : (gatewayConfig.gatewayAddress || '').replace(/\/+$/, '');

  if (!gatewayAddress) {
    return { success: false, message: 'Gateway address is not configured.' };
  }

  heldOrdersSyncInProgress = true;

  try {
    // First, download and merge the Gateway's shared orders.
    const downloadResponse = await fetch(
      `${gatewayAddress}/gateway/held-orders?terminalId=${encodeURIComponent(terminalId)}`,
      { signal: AbortSignal.timeout(5000) }
    );

    const downloadResult = await downloadResponse.json();

    if (!downloadResponse.ok || downloadResult.success !== true) {
      throw new Error(downloadResult.message || 'Could not download shared held orders.');
    }

    mergeGatewayHeldOrders(downloadResult.orders || []);

    // Publish local pending changes.
    const pendingOrders = getPendingHeldOrders();

    for (const order of pendingOrders) {
      if (order.status === 'DELETED' || order.deletedAt) {
        const deleteUrl =
          `${gatewayAddress}/gateway/held-orders` +
          `?terminalId=${encodeURIComponent(terminalId)}` +
          `&orderId=${encodeURIComponent(order.id)}`;

        const deleteResponse = await fetch(deleteUrl, {
          method: 'DELETE',
          signal: AbortSignal.timeout(5000),
        });

        if (!deleteResponse.ok) {
          const deleteResult = await deleteResponse.json().catch(() => ({}));
          throw new Error(
            deleteResult.message || `Could not synchronize deletion of ${order.id}.`
          );
        }

        markHeldOrderSynced(order.id, order.version);
        continue;
      }

      const expectedVersion = Number(order.version) || 0;

      const publishResponse = await fetch(`${gatewayAddress}/gateway/held-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          terminalId,
          order,
          expectedVersion,
        }),
        signal: AbortSignal.timeout(5000),
      });

      const publishResult = await publishResponse.json();

      if (!publishResponse.ok || publishResult.success !== true) {
        if (publishResponse.status === 409) {
          console.warn('[Held Orders] Synchronization conflict:', publishResult.message);
        }

        throw new Error(
          publishResult.message || `Could not publish held order ${order.id}.`
        );
      }

      markHeldOrderSynced(order.id, publishResult.order.version);
    }

    // Download again so this terminal receives the latest shared versions.
    const refreshResponse = await fetch(
      `${gatewayAddress}/gateway/held-orders?terminalId=${encodeURIComponent(terminalId)}`,
      { signal: AbortSignal.timeout(5000) }
    );

    const refreshResult = await refreshResponse.json();

    if (!refreshResponse.ok || refreshResult.success !== true) {
      throw new Error('Could not refresh shared held orders.');
    }

    mergeGatewayHeldOrders(refreshResult.orders || []);

    return { success: true };
  } catch (error) {
    console.warn('[Held Orders] Gateway synchronization failed:', error);

    return {
      success: false,
      message: error.message || 'Gateway synchronization failed.',
    };
  } finally {
    heldOrdersSyncInProgress = false;
  }
}

/* =========================================================
   ELECTRON IPC HANDLERS
   ========================================================= */

// =========================================================
// SECURE POS REFRESH TOKEN STORAGE
// =========================================================

const posRefreshTokenPath = path.join(app.getPath('userData'), 'pos-refresh-token.bin');

// Save an encrypted refresh credential.
ipcMain.handle('pos:save-refresh-token', async (_event, refreshToken) => {
  try {
    if (typeof refreshToken !== 'string' || !refreshToken.trim()) {
      return {
        success: false,
        message: 'A valid refresh credential is required.',
      };
    }

    if (!safeStorage.isEncryptionAvailable()) {
      return {
        success: false,
        message: 'Secure storage is not available on this workstation.',
      };
    }

    const encryptedToken = safeStorage.encryptString(refreshToken);

    fs.writeFileSync(posRefreshTokenPath, encryptedToken);

    return { success: true };
  } catch (error) {
    console.error(
      '[POS Secure Storage] Could not save refresh credential:',
      error.message
    );

    return {
      success: false,
      message: 'Could not securely save the refresh credential.',
    };
  }
});

// Retrieve and decrypt the stored refresh credential.
ipcMain.handle('pos:get-refresh-token', async () => {
  try {
    if (!fs.existsSync(posRefreshTokenPath)) {
      return null;
    }

    if (!safeStorage.isEncryptionAvailable()) {
      console.warn('[POS Secure Storage] Encryption is unavailable.');
      return null;
    }

    const encryptedToken = fs.readFileSync(posRefreshTokenPath);

    return safeStorage.decryptString(encryptedToken);
  } catch (error) {
    console.error(
      '[POS Secure Storage] Could not retrieve refresh credential:',
      error.message
    );
    return null;
  }
});

// Delete the stored refresh credential.
ipcMain.handle('pos:clear-refresh-token', async () => {
  try {
    if (fs.existsSync(posRefreshTokenPath)) {
      fs.unlinkSync(posRefreshTokenPath);
    }

    return { success: true };
  } catch (error) {
    console.error(
      '[POS Secure Storage] Could not clear refresh credential:',
      error.message
    );

    return {
      success: false,
      message: 'Could not clear the stored refresh credential.',
    };
  }
});

ipcMain.handle('pos:get-terminal-id', () => {
  return getTerminalId();
});

ipcMain.handle('pos:get-database-status', () => {
  const terminalId = getTerminalId();

  return {
    ready: Boolean(terminalId),
    terminalId,
  };
});

ipcMain.handle('pos:get-gateway-config', () => {
  return gatewayConfig
    ? {
        runGateway: gatewayConfig.runGateway,
        gatewayAddress: gatewayConfig.gatewayAddress,
      }
    : {
        runGateway: false,
        gatewayAddress: '',
      };
});

ipcMain.handle('pos:register-terminal', async (_event, terminalName, force = false) => {
  try {
    if (!gatewayConfig || gatewayConfig.runGateway) {
      return {
        success: false,
        message: 'This terminal is the gateway host or its configuration is unavailable.',
      };
    }

    const terminalId = getTerminalId();
    const gatewayAddress = gatewayConfig.gatewayAddress.replace(/\/+$/, '');

    if (!terminalId || !gatewayAddress) {
      return {
        success: false,
        message: 'Terminal ID or gateway address is missing.',
      };
    }

    const response = await fetch(`${gatewayAddress}/gateway/terminals/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        terminalId,
        terminalName:
          typeof terminalName === 'string' && terminalName.trim()
            ? terminalName.trim().slice(0, 100)
            : `POS ${terminalId.slice(0, 8)}`,
        force: force === true,
      }),
    });

    const result = await response.json();

    return {
      success: response.ok && result.success === true,
      status: result.status || null,
      requestId: result.requestId || null,
      message: result.message || `Gateway returned HTTP ${response.status}.`,
    };
  } catch (error) {
    console.warn('[Eithermall POS] Terminal registration failed:', error);

    return {
      success: false,
      message: 'Gateway unavailable or registration request failed. Will retry.',
    };
  }
});

ipcMain.handle('pos:check-terminal-status', async () => {
  try {
    if (!gatewayConfig || gatewayConfig.runGateway) {
      return {
        success: false,
        status: null,
        message: 'This terminal is the gateway host or its configuration is unavailable.',
      };
    }

    const terminalId = getTerminalId();
    const gatewayAddress = gatewayConfig.gatewayAddress.replace(/\/+$/, '');

    if (!terminalId || !gatewayAddress) {
      return {
        success: false,
        status: null,
        message: 'Terminal ID or gateway address is missing.',
      };
    }

    const response = await fetch(
      `${gatewayAddress}/gateway/terminals/status?terminalId=${encodeURIComponent(terminalId)}`,
      { signal: AbortSignal.timeout(5000) }
    );

    const result = await response.json();

    return {
      success: response.ok && result.success === true,
      status: result.status || null,
      message: result.message || `Gateway returned HTTP ${response.status}.`,
    };
  } catch (error) {
    console.warn('[Eithermall POS] Terminal status check failed:', error);

    return {
      success: false,
      status: null,
      message: 'Could not check terminal approval status.',
    };
  }
});

ipcMain.handle('pos:save-products', (_event, products) => {
  return upsertProducts(products);
});

ipcMain.handle('pos:get-local-products', () => {
  return getLocalProducts();
});

ipcMain.handle('pos:cache-customers', (_event, customers) => {
  return cacheCustomers(customers);
});

ipcMain.handle('pos:get-local-customers', (_event, search) => {
  return getLocalCustomers(search);
});

ipcMain.handle('pos:save-offline-cashier', (_event, cashier, posPassword) => {
  return saveOfflineCashier(cashier, posPassword);
});

ipcMain.handle('pos:authenticate-offline-cashier', (_event, posPassword) => {
  return authenticateOfflineCashier(posPassword);
});

ipcMain.handle('pos:save-offline-sync-token', (_event, cashierId, token) => {
  return saveOfflineSyncToken(cashierId, token);
});

ipcMain.handle('pos:get-offline-sync-token', (_event, cashierId) => {
  return getOfflineSyncToken(cashierId);
});

ipcMain.handle('pos:get-pending-sync-items', () => {
  return getPendingSyncItems();
});

ipcMain.handle('pos:get-local-sales-history', (_event, selectedDate) => {
  return getLocalSalesHistory(selectedDate);
});

ipcMain.handle('pos:save-offline-sale', (_event, saleData) => {
  return saveOfflineSale(saleData);
});

ipcMain.handle('pos:update-offline-sale', (_event, saleData) => {
  return updateOfflineSale(saleData);
});

ipcMain.handle('pos:cache-server-sales', (_event, serverSales) => {
  return cacheServerSales(serverSales);
});

// =========================================================
// PAYMENT METHOD CONFIGURATION CACHE
// =========================================================

ipcMain.handle('pos:cache-payment-methods', (_event, methods) => {
  return cachePaymentMethods(methods);
});

ipcMain.handle('pos:get-cached-payment-methods', () => {
  return getCachedPaymentMethods();
});

ipcMain.handle('pos:mark-sync-item-success', (_event, queueId, serverSaleId) => {
  return markSyncItemSuccess(queueId, serverSaleId);
});

ipcMain.handle('pos:mark-sync-item-failed', (_event, queueId, errorMessage) => {
  return markSyncItemFailed(queueId, errorMessage);
});

ipcMain.handle('pos:mark-sync-item-syncing', (_event, queueId) => {
  return markSyncItemSyncing(queueId);
});

/* =========================
   HELD ORDERS
========================= */

ipcMain.handle('pos:save-held-order', async (_event, order) => {
  const savedOrder = saveHeldOrder(order);

  await syncHeldOrders();

  return savedOrder;
});

ipcMain.handle('pos:get-held-orders', async () => {
  await syncHeldOrders();

  return getHeldOrders();
});

ipcMain.handle('pos:delete-held-order', async (_event, orderId) => {
  const result = deleteHeldOrder(orderId);

  await syncHeldOrders();

  return result;
});

/* =========================================================
   WINDOW
   ========================================================= */

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,

    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  window.once('ready-to-show', () => {
    window.show();
  });

  if (isDev) {
    window.loadURL('http://localhost:5173');
  } else {
    window.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}
// =========================================================
// PRINTER DISCOVERY
// =========================================================

ipcMain.handle('pos:get-printers', async () => {
  try {
    const window = BrowserWindow.getAllWindows()[0];

    if (!window) {
      return [];
    }

    const printers = await window.webContents.getPrintersAsync();

    return printers.map(printer => ({
      name: printer.name,
      displayName: printer.displayName,
      isDefault: printer.isDefault,
      status: printer.status,
    }));
  } catch (error) {
    console.error('[Printer Discovery] Failed to detect printers:', error);
    return [];
  }
});
// =========================================================
// PRINTER SETTINGS
// =========================================================
ipcMain.handle('pos:get-printer-settings', async () => {
  try {
    const settingsPath = path.join(app.getPath('userData'), 'printer-settings.json');

    if (!fs.existsSync(settingsPath)) {
      return null;
    }

    const data = fs.readFileSync(settingsPath, 'utf8');

    console.log('[Printer Settings] Loaded:', data);

    return JSON.parse(data);
  } catch (error) {
    console.error('[Printer Settings] Failed to load:', error);
    return null;
  }
});

ipcMain.handle('pos:save-printer-settings', async (event, settings) => {
  try {
    const settingsPath = path.join(app.getPath('userData'), 'printer-settings.json');

    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');

    return { success: true };
  } catch (error) {
    console.error('[Printer Settings] Failed to save:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle(
  'pos:print-receipt',
  async (event, { html, printerName, paperSize = '80mm' }) => {
    let printWindow;

    try {
      if (!html || !printerName) {
        return {
          success: false,
          error: 'Receipt content or printer name is missing.',
        };
      }

      const is58 = paperSize === '58mm';
      const pageWidthMicrons = is58 ? 58000 : 80000;
      const windowWidth = is58 ? 220 : 302;

      printWindow = new BrowserWindow({
        width: windowWidth,
        // CRITICAL FIX: Make the window tall enough initially so it handles long items safely
        height: 1600,
        show: false,
        webPreferences: {
          sandbox: true,
        },
      });

      printWindow.setPosition(-2000, -2000);

      console.log('[Receipt Printing] Printer:', printerName);
      console.log('[Receipt Printing] Paper size:', paperSize);

      await printWindow.loadURL(
        'data:text/html;charset=utf-8,' + encodeURIComponent(html)
      );

      await printWindow.webContents.executeJavaScript(`
        new Promise(resolve => {
          if (document.readyState === 'complete') resolve();
          else window.addEventListener('load', () => resolve(), { once: true });
        })
      `);

      await new Promise(r => setTimeout(r, 400));

      const receiptLayout = await printWindow.webContents.executeJavaScript(`
  (() => {
    document.body.offsetHeight;          
    return {
      bodyText: document.body?.innerText || '',
    };
  })()
`);

      console.log('[Receipt Printing] Content height:', receiptLayout.contentHeightPx);
      console.log('[Receipt Printing] Layout Check');

      if (!receiptLayout.bodyText.trim()) {
        throw new Error('Receipt is blank. No printable content was rendered.');
      }

      // Briefly show the window (still off-screen)
      printWindow.showInactive();

      const printers = await printWindow.webContents.getPrintersAsync();
      const selectedPrinter = printers.find(p => p.name === printerName);

      if (!selectedPrinter) {
        throw new Error(`Printer "${printerName}" was not found.`);
      }

      return await new Promise(resolve => {
        printWindow.webContents.print(
          {
            silent: true,
            printBackground: true,
            deviceName: printerName,
            margins: { marginType: 'none' },
            landscape: false,
            scaleFactor: 100,

            // CRITICAL THERMAL PRINTER ALIGNMENTS:
            preferCSSPageSize: false, // Forces Electron to prioritize your defined width microns below
            pageSize: {
              width: pageWidthMicrons,
              height: 3000000,
            },
          },
          (success, failureReason) => {
            console.log('[Receipt Printing] Result:', success, failureReason);

            if (printWindow && !printWindow.isDestroyed()) {
              printWindow.close();
            }

            resolve({
              success,
              error: success ? null : failureReason,
            });
          }
        );
      });
    } catch (error) {
      if (printWindow && !printWindow.isDestroyed()) {
        printWindow.close();
      }
      console.error('[Receipt Printing] Failed:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  }
);
/* =========================================================
   APP STARTUP
   ========================================================= */

app.whenReady().then(() => {
  const userDataPath = app.getPath('userData');

  initializeDatabase(userDataPath);

  const configDirectory = path.join(app.getPath('appData'), 'EithermallPOS');

  gatewayConfig = loadGatewayConfig(configDirectory);

  if (gatewayConfig.runGateway) {
    startGateway(4875, {
      dataDirectory: path.join(userDataPath, 'gateway'),
    });
  }

  console.log(
    '[Eithermall POS] Gateway role:',
    gatewayConfig.runGateway ? 'HOST' : 'CLIENT'
  );

  console.log(
    '[Eithermall POS] Gateway address:',
    gatewayConfig.gatewayAddress || '(not configured)'
  );

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

/* =========================================================
   APP SHUTDOWN
   ========================================================= */

app.on('window-all-closed', () => {
  stopGateway();
  closeDatabase();

  if (process.platform !== 'darwin') {
    app.quit();
  }
});
