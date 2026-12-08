type SyncQueueItem = {
  id: string;
  entity_type: string;
  entity_id: string;
  operation: string;
  status: string;
  attempts: number;
  last_error?: string | null;
  created_at: string;
  updated_at: string;
  payload: {
    localSaleId?: string;
    invoiceNumber?: string;
    localInvoiceNumber?: string;
    terminalId?: string;
    cashier?: {
      id?: string;
      username?: string;
      displayName?: string;
    };

    cashierHistory?: Array<{
      id: string;
      username?: string;
      changedAt?: string;
      reason?: string;
    }>;

    sale?: Record<string, unknown>;

    payload?: Record<string, unknown>;
    offlineSyncToken?: string;
    createdAt?: string;
  };
};

type SyncResult = {
  success: boolean;
  synced: number;
  failed: number;
  skipped: number;
  errors: string[];
};

type SyncResponse = {
  success?: boolean;
  message?: string;
  error?: string;
  alreadySynced?: boolean;
  data?: {
    _id?: string;
    id?: string;
    sale?: {
      _id?: string;
      id?: string;
    };
  };
};

const REQUEST_TIMEOUT_MS = 15000;

function getApiBaseUrl(): string {
  const env = import.meta.env as Record<string, string | undefined>;

  const baseUrl =
    env.VITE_API_BASE_URL || env.VITE_API_URL || 'http://192.168.100.7:5000/api';

  return baseUrl.replace(/\/+$/, '');
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  return 'An unknown synchronization error occurred.';
}

function parseResponseBody(text: string): SyncResponse {
  if (!text.trim()) {
    return {};
  }

  try {
    return JSON.parse(text) as SyncResponse;
  } catch {
    return {
      message: text.slice(0, 1000),
    };
  }
}

function getServerSaleId(response: SyncResponse): string {
  return (
    response.data?.sale?._id ||
    response.data?.sale?.id ||
    response.data?._id ||
    response.data?.id ||
    ''
  );
}

function getSalePayload(queuePayload: SyncQueueItem['payload']): Record<string, unknown> {
  // The Electron queue stores the original sale inside "payload".
  // Support "sale" as well for compatibility with older queue records.
  const salePayload = queuePayload.sale ?? queuePayload.payload;

  if (!salePayload || typeof salePayload !== 'object' || Array.isArray(salePayload)) {
    throw new Error(
      'The queued sale has no valid sale payload. The local sale was not deleted.'
    );
  }

  return salePayload;
}

let syncInProgress = false;

/**
 * Checks whether the API is reachable before attempting synchronization.
 */
export async function isSyncServerOnline(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }

  try {
    const response = await fetch(`${getApiBaseUrl()}/products?limit=1`, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    return response.ok;
  } catch (error) {
    console.warn('[POS Sync] API is not reachable:', getErrorMessage(error));

    return false;
  }
}

/**
 * Sends one locally saved sale to the backend.
 *
 * A failed request does not delete the local sale or its queue record.
 * The caller records the failure so it can be investigated and retried.
 */
async function syncSale(item: SyncQueueItem): Promise<void> {
  const queuePayload = item.payload;

  const localSaleId = String(queuePayload.localSaleId ?? '').trim();
  const terminalId = String(queuePayload.terminalId ?? '').trim();
  const offlineSyncToken = String(queuePayload.offlineSyncToken ?? '').trim();

  if (!localSaleId) {
    throw new Error('The queued sale is missing localSaleId.');
  }

  if (!terminalId) {
    throw new Error(`Offline sale ${localSaleId} is missing terminalId.`);
  }

  if (!offlineSyncToken) {
    throw new Error(
      `Offline sale ${localSaleId} has no offline sync token. Reconnect and authenticate the cashier before retrying.`
    );
  }

  const salePayload = getSalePayload(queuePayload);

  console.info('[POS Sync] Sending offline sale:', {
    queueId: item.id,
    localSaleId,
    invoiceNumber:
      queuePayload.invoiceNumber ?? queuePayload.localInvoiceNumber ?? 'Not available',
    terminalId,
    attempt: (item.attempts ?? 0) + 1,
  });

  const claim = await window.electronAPI.markSyncItemSyncing(item.id);

  if (!claim?.success) {
    throw new Error(
      `Could not claim sync queue item ${item.id}. It may already be syncing.`
    );
  }

  let response: Response;

  try {
    response = await fetch(`${getApiBaseUrl()}/sales/sync-offline`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${offlineSyncToken}`,
      },
      body: JSON.stringify({
        ...salePayload,
        localSaleId,
        terminalId,
        cashierHistory: Array.isArray(queuePayload.cashierHistory)
          ? queuePayload.cashierHistory
          : [],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error(
      `Network request failed for offline sale ${localSaleId}: ${getErrorMessage(error)}`
    );
  }

  const responseText = await response.text();
  const responseData = parseResponseBody(responseText);

  console.info('[POS Sync] Server response:', {
    queueId: item.id,
    localSaleId,
    httpStatus: response.status,
    success: response.ok,
    message: responseData.message ?? responseData.error ?? '',
  });

  if (!response.ok) {
    const serverMessage =
      responseData.message ||
      responseData.error ||
      `Server returned HTTP ${response.status}`;

    throw new Error(`Offline sale ${localSaleId} was rejected: ${serverMessage}`);
  }

  const serverSaleId = getServerSaleId(responseData);

  if (!serverSaleId) {
    // Do not mark the local sale as synced without a server ID.
    // A retry is safe only because the backend must enforce localSaleId
    // as a unique idempotency key.
    throw new Error(
      `The server accepted offline sale ${localSaleId} but returned no sale ID. Check the server response before retrying.`
    );
  }

  const saved = await window.electronAPI.markSyncItemSuccess(item.id, serverSaleId);

  if (!saved?.success) {
    throw new Error(
      `The server saved sale ${localSaleId}, but the local queue could not be marked as synced. The next retry must be handled idempotently by the server.`
    );
  }

  console.info('[POS Sync] Sale synchronized successfully:', {
    localSaleId,
    serverSaleId,
    alreadySynced: responseData.alreadySynced === true,
  });
}

/**
 * Synchronizes pending offline sales.
 *
 * Important:
 * - Keeps the original queue records and local sales.
 * - Continues after a failed invoice so other invoices can sync.
 * - Stops after an authentication failure because the same token
 *   would likely fail for every remaining invoice.
 * - Prevents overlapping synchronization runs.
 */
export async function syncPendingSales(): Promise<SyncResult> {
  const result: SyncResult = {
    success: true,
    synced: 0,
    failed: 0,
    skipped: 0,
    errors: [],
  };

  if (syncInProgress) {
    console.info('[POS Sync] A synchronization run is already active.');
    result.skipped += 1;
    return result;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    console.info('[POS Sync] Device is offline; queued sales remain local.');
    result.skipped += 1;
    return result;
  }

  syncInProgress = true;

  try {
    const serverOnline = await isSyncServerOnline();

    if (!serverOnline) {
      console.warn('[POS Sync] Server is unreachable. Pending sales have been retained.');
      result.skipped += 1;
      return result;
    }

    const queueItems = (await window.electronAPI.getPendingSyncItems()) as
      | SyncQueueItem[]
      | undefined;

    if (!Array.isArray(queueItems) || queueItems.length === 0) {
      console.info('[POS Sync] No pending items to synchronize.');
      return result;
    }

    const pendingSales = queueItems
      .filter(item => item.entity_type === 'SALE' && item.operation === 'CREATE')
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

    const unsupportedItems = queueItems.filter(
      item => item.entity_type !== 'SALE' || item.operation !== 'CREATE'
    );

    result.skipped += unsupportedItems.length;

    console.info('[POS Sync] Queue summary:', {
      totalQueueItems: queueItems.length,
      pendingSales: pendingSales.length,
      skippedUnsupportedItems: unsupportedItems.length,
    });

    for (const item of pendingSales) {
      try {
        await syncSale(item);
        result.synced += 1;
      } catch (error) {
        result.failed += 1;

        const message = getErrorMessage(error);
        result.errors.push(message);

        console.error('[POS Sync] Sale failed:', {
          queueId: item.id,
          localSaleId: item.payload?.localSaleId ?? 'Unknown',
          error: message,
        });

        try {
          await window.electronAPI.markSyncItemFailed(item.id, message);
        } catch (queueError) {
          console.error('[POS Sync] Could not record the failure in the local queue:', {
            queueId: item.id,
            error: getErrorMessage(queueError),
          });
        }

        // A 401/403 usually means the saved token is no longer valid.
        // Retrying every remaining sale with that token is unlikely to help.
        if (
          /\bHTTP (401|403)\b/i.test(message) ||
          /unauthorized|token expired|invalid token/i.test(message)
        ) {
          result.skipped += Math.max(
            0,
            pendingSales.length - pendingSales.indexOf(item) - 1
          );

          console.error(
            '[POS Sync] Stopping this run because authentication failed. Remaining sales are still queued.'
          );

          break;
        }

        // For product, payment, or validation errors, continue to the
        // next invoice rather than blocking the entire queue.
      }
    }

    result.success = result.failed === 0;

    console.info('[POS Sync] Synchronization finished:', result);

    return result;
  } catch (error) {
    result.success = false;

    console.error(
      '[POS Sync] Could not process the synchronization queue:',
      getErrorMessage(error)
    );

    return result;
  } finally {
    syncInProgress = false;
  }
}
