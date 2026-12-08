export {};

declare global {
  interface Window {
    electronAPI: {
      platform: string;

      getTerminalId: () => Promise<string | null>;

      getDatabaseStatus: () => Promise<{
        ready: boolean;
        terminalId: string | null;
      }>;

      saveProducts: (products: any[]) => Promise<any>;

      getLocalProducts: () => Promise<any[]>;

      cachePaymentMethods: (methods: any[]) => Promise<any>;
      getCachedPaymentMethods: () => Promise<any[]>;

      saveOfflineCashier: (cashier: any, posPassword: string) => Promise<any>;

      authenticateOfflineCashier: (posPassword: string) => Promise<any>;
      saveOfflineSyncToken: (cashierId: string, token: string) => Promise<any>;

      getOfflineSyncToken: (cashierId: string) => Promise<string | null>;

      saveOfflineSale: (saleData: any) => Promise<any>;

      getPendingSyncItems: () => Promise<any[]>;

      markSyncItemSyncing: (queueId: string) => Promise<{
        success: boolean;
        queueId: string;
        status: 'SYNCING' | 'PENDING';
      }>;

      markSyncItemSuccess: (queueId: string, serverSaleId: string) => Promise<any>;

      markSyncItemFailed: (queueId: string, errorMessage: string) => Promise<any>;
      // PRINTER SETTINGS
      getPrinterSettings: () => Promise<any>;

      getPrinters: () => Promise<
        {
          name: string;
          displayName: string;
          isDefault: boolean;
          status: number;
        }[]
      >;

      savePrinterSettings: (settings: any) => Promise<{
        success: boolean;
        error?: string;
      }>;
      printReceipt: (
        html: string,
        printerName: string
      ) => Promise<{
        success: boolean;
        error: string | null;
      }>;
    };
  }
}
