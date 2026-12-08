const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

let db = null;

function initializeDatabase(userDataPath) {
  if (db) {
    return db;
  }

  const databaseDirectory = path.join(userDataPath, 'database');

  if (!fs.existsSync(databaseDirectory)) {
    fs.mkdirSync(databaseDirectory, { recursive: true });
  }

  const databasePath = path.join(databaseDirectory, 'eithermall-pos.db');

  db = new Database(databasePath);

  // SQLite settings suitable for a desktop POS.
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  createSchema();

  return db;
}

function ensureCashierOfflineAuthColumns() {
  const columns = db.prepare(`PRAGMA table_info(cashiers)`).all();

  const existingColumns = new Set(columns.map(column => column.name));

  if (!existingColumns.has('offline_pin_salt')) {
    db.exec(`
      ALTER TABLE cashiers
      ADD COLUMN offline_pin_salt TEXT
    `);
  }

  if (!existingColumns.has('offline_pin_verifier')) {
    db.exec(`
      ALTER TABLE cashiers
      ADD COLUMN offline_pin_verifier TEXT
    `);
  }

  if (!existingColumns.has('offline_auth_updated_at')) {
    db.exec(`
      ALTER TABLE cashiers
      ADD COLUMN offline_auth_updated_at TEXT
    `);
  }
}

function createSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pos_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      operation TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      synced_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_sync_queue_status
      ON sync_queue(status);

    CREATE INDEX IF NOT EXISTS idx_sync_queue_entity
      ON sync_queue(entity_type, entity_id);

    CREATE TABLE IF NOT EXISTS local_sales (
      id TEXT PRIMARY KEY,
      server_id TEXT UNIQUE,
      invoice_number TEXT,
      terminal_id TEXT NOT NULL,
      cashier_id TEXT,
      cashier_username TEXT,
      customer_id TEXT,
      total_amount REAL NOT NULL DEFAULT 0,
      payment_status TEXT,
      sale_status TEXT NOT NULL DEFAULT 'PENDING_SYNC',
      sync_status TEXT NOT NULL DEFAULT 'PENDING',
      payload TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      synced_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_local_sales_invoice
      ON local_sales(invoice_number);

    CREATE INDEX IF NOT EXISTS idx_local_sales_sync
      ON local_sales(sync_status);

    CREATE INDEX IF NOT EXISTS idx_local_sales_terminal
      ON local_sales(terminal_id);

    CREATE TABLE IF NOT EXISTS local_sale_items (
      id TEXT PRIMARY KEY,
      sale_id TEXT NOT NULL,
      product_id TEXT,
      product_code TEXT,
      product_name TEXT NOT NULL,
      unit TEXT,
      quantity REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (sale_id)
        REFERENCES local_sales(id)
        ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_local_sale_items_sale
      ON local_sale_items(sale_id);

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      server_id TEXT UNIQUE,
      product_code TEXT,
      barcode TEXT,
      name TEXT NOT NULL,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      synced_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_products_code
      ON products(product_code);

    CREATE INDEX IF NOT EXISTS idx_products_barcode
      ON products(barcode);

    CREATE INDEX IF NOT EXISTS idx_products_name
      ON products(name);

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      server_id TEXT UNIQUE,
      name TEXT NOT NULL,
      phone TEXT,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      synced_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_customers_phone
      ON customers(phone);

    CREATE TABLE IF NOT EXISTS cashiers (
  id TEXT PRIMARY KEY,
  server_id TEXT UNIQUE,
  username TEXT NOT NULL,
  display_name TEXT,
  role TEXT,
  permissions TEXT,
  offline_pin_salt TEXT,
  offline_pin_verifier TEXT,
  offline_auth_updated_at TEXT,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_cashiers_username
      ON cashiers(username);
    
    CREATE TABLE IF NOT EXISTS payment_methods (
      id TEXT PRIMARY KEY,
      server_id TEXT UNIQUE,
      name TEXT NOT NULL,
      type TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      synced_at TEXT
    );

    CREATE TABLE IF NOT EXISTS till_sessions (
      id TEXT PRIMARY KEY,
      server_id TEXT UNIQUE,
      terminal_id TEXT NOT NULL,
      opened_by TEXT,
      opening_float REAL NOT NULL DEFAULT 0,
      closing_amount REAL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      data TEXT,
      opened_at TEXT NOT NULL,
      closed_at TEXT,
      synced_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_till_sessions_status
      ON till_sessions(status);

    CREATE TABLE IF NOT EXISTS held_orders (
      id TEXT PRIMARY KEY,
      server_id TEXT UNIQUE,
      terminal_id TEXT NOT NULL,
      cashier_id TEXT,
      customer_id TEXT,
      data TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'HELD',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      synced_at TEXT
    );
  `);
  ensureCashierOfflineAuthColumns();
  ensureTerminalIdentity();
  ensureHeldOrderSyncColumns();
}

function ensureHeldOrderSyncColumns() {
  const columns = db
    .prepare(
      `
    PRAGMA table_info(held_orders)
  `
    )
    .all();

  const existingColumns = new Set(columns.map(column => column.name));

  if (!existingColumns.has('version')) {
    db.exec(`
      ALTER TABLE held_orders
      ADD COLUMN version INTEGER NOT NULL DEFAULT 0
    `);
  }

  if (!existingColumns.has('sync_status')) {
    db.exec(`
      ALTER TABLE held_orders
      ADD COLUMN sync_status TEXT NOT NULL DEFAULT 'PENDING'
    `);
  }

  if (!existingColumns.has('deleted_at')) {
    db.exec(`
      ALTER TABLE held_orders
      ADD COLUMN deleted_at TEXT
    `);
  }
}

function ensureTerminalIdentity() {
  const existing = db
    .prepare(
      `
      SELECT value
      FROM pos_settings
      WHERE key = ?
    `
    )
    .get('terminal_id');

  if (!existing) {
    const terminalId = crypto.randomUUID();

    db.prepare(
      `
      INSERT INTO pos_settings (key, value)
      VALUES (?, ?)
    `
    ).run('terminal_id', terminalId);
  }
}

function getTerminalId() {
  const row = db
    .prepare(
      `
      SELECT value
      FROM pos_settings
      WHERE key = ?
    `
    )
    .get('terminal_id');

  return row?.value || null;
}

/**
 * Save or update a held POS order.
 * Existing order IDs are preserved when an order is re-held.
 */
function saveHeldOrder(order) {
  if (!db) {
    throw new Error('Database is not initialized');
  }

  if (!order || !order.id) {
    throw new Error('Held order must have an ID');
  }

  const terminalId = getTerminalId();
  const now = new Date().toISOString();

  const existing = db
    .prepare(
      `
      SELECT created_at, version, status, deleted_at
FROM held_orders
WHERE id = ?    `
    )
    .get(String(order.id));

  if (existing?.status === 'DELETED' || existing?.deleted_at) {
    throw new Error('This held order has already been deleted and cannot be restored.');
  }

  const createdAt = existing?.created_at || order.createdAt || now;

  // Preserve the last Gateway version when editing an existing order.
  const version = Number.isInteger(existing?.version)
    ? existing.version
    : Number.isInteger(order.version)
      ? order.version
      : 0;

  const data = {
    ...order,
    id: String(order.id),
    version,
    createdAt,
    updatedAt: now,
  };

  db.prepare(
    `
    INSERT INTO held_orders (
      id,
      server_id,
      terminal_id,
      cashier_id,
      customer_id,
      data,
      status,
      created_at,
      updated_at,
      synced_at,
      version,
      sync_status,
      deleted_at
    )
    VALUES (?, ?, ?, ?, ?, ?, 'HELD', ?, ?, NULL, ?, 'PENDING', NULL)

    ON CONFLICT(id) DO UPDATE SET
      cashier_id = excluded.cashier_id,
      customer_id = excluded.customer_id,
      data = excluded.data,
      status = 'HELD',
      updated_at = excluded.updated_at,
      sync_status = 'PENDING',
      deleted_at = NULL
  `
  ).run(
    String(order.id),
    order.serverId || null,
    terminalId,
    order.cashierId || null,
    order.customerId || null,
    JSON.stringify(data),
    createdAt,
    now,
    version
  );

  return data;
}

/**
 * Retrieve held orders from local SQLite.
 */
function getHeldOrders() {
  if (!db) {
    throw new Error('Database is not initialized');
  }

  const rows = db
    .prepare(
      `
      SELECT data
      FROM held_orders
      WHERE status = 'HELD'
        AND deleted_at IS NULL
      ORDER BY updated_at DESC
    `
    )
    .all();

  return rows.map(row => JSON.parse(row.data));
}
/**
 * Delete a held order only when explicitly requested
 * or after a sale has successfully completed.
 */

function deleteHeldOrder(orderId) {
  if (!db) {
    throw new Error('Database is not initialized');
  }

  if (!orderId) {
    throw new Error('Held order ID is required');
  }

  const now = new Date().toISOString();

  const result = db
    .prepare(
      `
      UPDATE held_orders
      SET
        status = 'DELETED',
        deleted_at = ?,
        updated_at = ?,
        sync_status = 'PENDING'
      WHERE id = ?
        AND deleted_at IS NULL
    `
    )
    .run(now, now, String(orderId));

  return {
    success: result.changes > 0,
    deleted: result.changes,
  };
}

/**
 * Retrieve held orders waiting for Gateway synchronization.
 * Includes deleted orders so deletions can also be shared.
 */
function getPendingHeldOrders() {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  const rows = db
    .prepare(
      `
    SELECT id, data, status, version, deleted_at
    FROM held_orders
    WHERE sync_status = 'PENDING'
    ORDER BY updated_at ASC
  `
    )
    .all();

  return rows.map(row => ({
    ...JSON.parse(row.data),
    id: row.id,
    status: row.status,
    version: row.version,
    deletedAt: row.deleted_at,
  }));
}

/**
 * Mark a held order synchronized after Gateway confirmation.
 */
function markHeldOrderSynced(orderId, version) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!orderId || !Number.isInteger(version)) {
    throw new Error('Valid held order ID and version are required.');
  }

  const now = new Date().toISOString();

  const result = db
    .prepare(
      `
    UPDATE held_orders
    SET
      version = ?,
      sync_status = 'SYNCED',
      synced_at = ?,
      updated_at = CASE
        WHEN updated_at > ? THEN updated_at
        ELSE ?
      END
    WHERE id = ?
  `
    )
    .run(version, now, now, now, String(orderId));

  return {
    success: result.changes > 0,
    orderId: String(orderId),
    version,
  };
}

/**
 * Import shared orders from the Gateway.
 * Never overwrite local changes that are still pending.
 */
function mergeGatewayHeldOrders(orders) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!Array.isArray(orders)) {
    throw new Error('Gateway held orders must be an array.');
  }

  const now = new Date().toISOString();

  const merge = db.transaction(items => {
    let imported = 0;
    let updated = 0;
    let skipped = 0;

    for (const order of items) {
      if (!order || !order.id) {
        skipped++;
        continue;
      }

      const existing = db
        .prepare(
          `
        SELECT id, sync_status, version
        FROM held_orders
        WHERE id = ?
      `
        )
        .get(String(order.id));

      if (existing?.sync_status === 'PENDING') {
        skipped++;
        continue;
      }

      if (existing && Number(order.version || 0) < Number(existing.version || 0)) {
        skipped++;
        continue;
      }

      const createdAt = order.createdAt || now;
      const updatedAt = order.updatedAt || now;
      const deletedAt = order.deletedAt || null;
      const status = order.status === 'DELETED' ? 'DELETED' : 'HELD';

      const data = {
        ...order,
        id: String(order.id),
        version: Number(order.version || 0),
      };

      db.prepare(
        `
        INSERT INTO held_orders (
          id,
          server_id,
          terminal_id,
          cashier_id,
          customer_id,
          data,
          status,
          created_at,
          updated_at,
          synced_at,
          version,
          sync_status,
          deleted_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SYNCED', ?)

        ON CONFLICT(id) DO UPDATE SET
          server_id = excluded.server_id,
          terminal_id = excluded.terminal_id,
          cashier_id = excluded.cashier_id,
          customer_id = excluded.customer_id,
          data = excluded.data,
          status = excluded.status,
          updated_at = excluded.updated_at,
          synced_at = excluded.synced_at,
          version = excluded.version,
          sync_status = 'SYNCED',
          deleted_at = excluded.deleted_at
      `
      ).run(
        String(order.id),
        order.serverId || null,
        order.originTerminalId || order.terminalId || '',
        order.cashierId || null,
        order.customerId || null,
        JSON.stringify(data),
        status,
        createdAt,
        updatedAt,
        now,
        Number(order.version || 0),
        deletedAt
      );

      if (existing) {
        updated++;
      } else {
        imported++;
      }
    }

    return { imported, updated, skipped };
  });

  return merge(orders);
}

function saveOfflineSyncToken(cashierId, token) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!cashierId || !token) {
    throw new Error('Cashier ID and offline sync token are required.');
  }

  const key = `offline_sync_token:${String(cashierId)}`;

  db.prepare(
    `
    INSERT INTO pos_settings (key, value)
    VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value
  `
  ).run(key, String(token));

  return { success: true };
}

function getOfflineSyncToken(cashierId) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!cashierId) {
    return null;
  }

  const key = `offline_sync_token:${String(cashierId)}`;

  const row = db
    .prepare(
      `
    SELECT value
    FROM pos_settings
    WHERE key = ?
  `
    )
    .get(key);

  return row?.value || null;
}

function createOfflinePinVerifier(posPassword) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!posPassword) {
    throw new Error('POS PIN is required.');
  }

  const salt = crypto.randomBytes(16).toString('hex');

  const verifier = crypto.scryptSync(posPassword, salt, 64).toString('hex');

  return {
    salt,
    verifier,
  };
}

function verifyOfflinePin(posPassword, salt, expectedVerifier) {
  if (!posPassword || !salt || !expectedVerifier) {
    return false;
  }

  try {
    const actualVerifier = crypto.scryptSync(posPassword, salt, 64).toString('hex');

    const actualBuffer = Buffer.from(actualVerifier, 'hex');
    const expectedBuffer = Buffer.from(expectedVerifier, 'hex');

    if (actualBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(actualBuffer, expectedBuffer);
  } catch {
    return false;
  }
}

function saveOfflineCashier(cashier, posPassword) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!cashier || !cashier.id || !cashier.username) {
    throw new Error('Cashier information is required.');
  }

  if (!posPassword) {
    throw new Error('POS PIN is required.');
  }

  const { salt, verifier } = createOfflinePinVerifier(posPassword);

  const now = new Date().toISOString();

  const permissions = Array.isArray(cashier.permissions) ? cashier.permissions : [];

  const data = {
    id: cashier.id,
    username: cashier.username,
    email: cashier.email || '',
    displayName: cashier.displayName || cashier.name || '',
    role: cashier.role || '',
    permissions,
    avatar: cashier.avatar || '',
  };

  const existing = db
    .prepare(
      `
      SELECT id
      FROM cashiers
      WHERE server_id = ?
    `
    )
    .get(String(cashier.id));

  const localId = existing?.id || crypto.randomUUID();

  db.prepare(
    `
    INSERT INTO cashiers (
      id,
      server_id,
      username,
      display_name,
      role,
      permissions,
      offline_pin_salt,
      offline_pin_verifier,
      offline_auth_updated_at,
      data,
      updated_at,
      synced_at
    )
    VALUES (
      @id,
      @serverId,
      @username,
      @displayName,
      @role,
      @permissions,
      @salt,
      @verifier,
      @offlineAuthUpdatedAt,
      @data,
      @updatedAt,
      @syncedAt
    )
    ON CONFLICT(server_id) DO UPDATE SET
      username = excluded.username,
      display_name = excluded.display_name,
      role = excluded.role,
      permissions = excluded.permissions,
      offline_pin_salt = excluded.offline_pin_salt,
      offline_pin_verifier = excluded.offline_pin_verifier,
      offline_auth_updated_at = excluded.offline_auth_updated_at,
      data = excluded.data,
      updated_at = excluded.updated_at,
      synced_at = excluded.synced_at
    `
  ).run({
    id: localId,
    serverId: String(cashier.id),
    username: cashier.username,
    displayName: data.displayName,
    role: data.role,
    permissions: JSON.stringify(permissions),
    salt,
    verifier,
    offlineAuthUpdatedAt: now,
    data: JSON.stringify(data),
    updatedAt: now,
    syncedAt: now,
  });

  return {
    id: String(cashier.id),
    username: cashier.username,
    displayName: data.displayName,
    role: data.role,
    permissions,
  };
}

function getOfflineCashiers() {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  return db
    .prepare(
      `
      SELECT
        id,
        server_id,
        username,
        display_name,
        role,
        permissions,
        offline_pin_salt,
        offline_pin_verifier,
        offline_auth_updated_at
      FROM cashiers
      ORDER BY username COLLATE NOCASE ASC
    `
    )
    .all();
}

function getOfflineCashierStatus() {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  return db
    .prepare(
      `
      SELECT
        username,
        display_name,
        role,
        offline_auth_updated_at,
        CASE
          WHEN offline_pin_salt IS NOT NULL
           AND offline_pin_verifier IS NOT NULL
          THEN 1
          ELSE 0
        END AS offline_auth_configured
      FROM cashiers
      ORDER BY username COLLATE NOCASE ASC
    `
    )
    .all();
}

function authenticateOfflineCashier(posPassword) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!posPassword) {
    return null;
  }

  const cashiers = db
    .prepare(
      `
      SELECT
        server_id,
        username,
        display_name,
        role,
        permissions,
        offline_pin_salt,
        offline_pin_verifier,
        data
      FROM cashiers
      WHERE offline_pin_salt IS NOT NULL
        AND offline_pin_verifier IS NOT NULL
    `
    )
    .all();

  let matchedCashier = null;

  for (const cashier of cashiers) {
    const valid = verifyOfflinePin(
      posPassword,
      cashier.offline_pin_salt,
      cashier.offline_pin_verifier
    );

    if (!valid) {
      continue;
    }

    if (matchedCashier) {
      throw new Error('This POS PIN is assigned to more than one cashier.');
    }

    let data = {};

    try {
      data = JSON.parse(cashier.data || '{}');
    } catch {
      data = {};
    }

    let permissions = [];

    try {
      permissions = JSON.parse(cashier.permissions || '[]');
    } catch {
      permissions = [];
    }

    matchedCashier = {
      id: cashier.server_id,
      username: cashier.username,
      displayName:
        cashier.display_name || data.displayName || data.name || cashier.username,
      role: cashier.role || data.role || '',
      permissions,
      avatar: data.avatar || '',
    };
  }

  return matchedCashier;
}

function getDatabasePath(userDataPath) {
  return path.join(userDataPath, 'database', 'eithermall-pos.db');
}

function closeDatabase() {
  if (db) {
    db.close();
    db = null;
  }
}

function upsertProducts(products) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!Array.isArray(products) || products.length === 0) {
    return {
      inserted: 0,
      updated: 0,
      total: 0,
    };
  }

  const now = new Date().toISOString();

  const upsert = db.prepare(`
    INSERT INTO products (
      id,
      server_id,
      product_code,
      barcode,
      name,
      data,
      updated_at,
      synced_at
    )
    VALUES (
      @id,
      @serverId,
      @productCode,
      @barcode,
      @name,
      @data,
      @updatedAt,
      @syncedAt
    )
    ON CONFLICT(server_id) DO UPDATE SET
      product_code = excluded.product_code,
      barcode = excluded.barcode,
      name = excluded.name,
      data = excluded.data,
      updated_at = excluded.updated_at,
      synced_at = excluded.synced_at
  `);

  const saveProducts = db.transaction(items => {
    let inserted = 0;
    let updated = 0;

    for (const product of items) {
      if (!product || !product._id) {
        continue;
      }

      const serverId = String(product._id);

      const existing = db
        .prepare(
          `
          SELECT id
          FROM products
          WHERE server_id = ?
        `
        )
        .get(serverId);

      const localId = existing?.id || crypto.randomUUID();

      upsert.run({
        id: localId,
        serverId,
        productCode: product.sku || product.productCode || '',
        barcode: product.barcode || '',
        name: product.name || '',
        data: JSON.stringify(product),
        updatedAt: now,
        syncedAt: now,
      });

      if (existing) {
        updated += 1;
      } else {
        inserted += 1;
      }
    }

    return {
      inserted,
      updated,
      total: inserted + updated,
    };
  });

  return saveProducts(products);
}

function cacheCustomers(customers) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!Array.isArray(customers)) {
    throw new Error('Customers must be an array.');
  }

  const now = new Date().toISOString();

  const upsert = db.prepare(`
    INSERT INTO customers (
      id,
      server_id,
      name,
      phone,
      data,
      updated_at,
      synced_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(server_id) DO UPDATE SET
      name = excluded.name,
      phone = excluded.phone,
      data = excluded.data,
      updated_at = excluded.updated_at,
      synced_at = excluded.synced_at
  `);

  const save = db.transaction(items => {
    let cached = 0;

    for (const customer of items) {
      const serverId = String(customer?._id || '');

      if (!serverId) {
        continue;
      }

      upsert.run(
        serverId,
        serverId,
        String(customer.name || ''),
        String(customer.phone || ''),
        JSON.stringify(customer),
        now,
        now
      );

      cached += 1;
    }

    return { cached };
  });

  return save(customers);
}

function getLocalCustomers(search = '') {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  const rows = db
    .prepare(
      `
    SELECT data
    FROM customers
    ORDER BY name COLLATE NOCASE ASC
  `
    )
    .all();

  const customers = rows.map(row => JSON.parse(row.data));

  const term = String(search || '')
    .trim()
    .toLowerCase();

  const activeCustomers = customers.filter(customer => customer.active !== false);

  if (!term) {
    return activeCustomers;
  }

  return activeCustomers.filter(customer =>
    [customer.name, customer.customerCode, customer.phone, customer.email].some(value =>
      String(value || '')
        .toLowerCase()
        .includes(term)
    )
  );
}

function saveOfflineSale({ payload, cashier, terminalId, offlineSyncToken }) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!payload || !cashier || !cashier.id || !cashier.username) {
    throw new Error('Offline sale data is incomplete.');
  }

  if (!terminalId) {
    throw new Error('POS terminal identity is required.');
  }
  if (!offlineSyncToken) {
    throw new Error('Offline synchronization authorization is required.');
  }
  const now = new Date().toISOString();
  const localSaleId = crypto.randomUUID();

  const transaction = db.transaction(() => {
    // Validate credit sales using the locally cached customer record.
    const creditBalance = Number(payload.balance || 0);

    if (creditBalance > 0) {
      if (!payload.customer) {
        throw new Error('A registered customer is required for a credit sale.');
      }

      const customerRow = db
        .prepare(
          `
          SELECT data
          FROM customers
          WHERE server_id = ? OR id = ?
          LIMIT 1
        `
        )
        .get(String(payload.customer), String(payload.customer));

      if (!customerRow) {
        throw new Error(
          'Customer information is not available offline. Connect to the internet and refresh customers.'
        );
      }

      let customer;

      try {
        customer = JSON.parse(customerRow.data || '{}');
      } catch {
        throw new Error('The cached customer information is invalid.');
      }

      if (customer.active === false) {
        throw new Error('This customer account is inactive.');
      }

      if (customer.creditAllowed !== true) {
        throw new Error('This customer is not authorised to purchase on credit.');
      }

      // Include outstanding credit from other pending offline sales
      // already recorded on this terminal.
      const pendingSales = db
        .prepare(
          `
          SELECT payload
          FROM local_sales
          WHERE customer_id = ?
            AND sync_status != 'SYNCED'
            AND sale_status = 'PENDING_SYNC'
        `
        )
        .all(String(payload.customer));

      const pendingCredit = pendingSales.reduce((sum, sale) => {
        let salePayload;

        try {
          salePayload = JSON.parse(sale.payload || '{}');
        } catch {
          throw new Error(
            'An existing offline sale has invalid data. Credit validation cannot continue.'
          );
        }

        return sum + Math.max(0, Number(salePayload.balance || 0));
      }, 0);

      const availableBalance = Number(customer.currentBalance || 0) + pendingCredit;

      const creditLimit = Number(customer.creditLimit || 0);

      if (creditLimit > 0 && availableBalance + creditBalance > creditLimit) {
        throw new Error(
          `Credit limit exceeded. Available credit: KSh ${Math.max(
            0,
            creditLimit - availableBalance
          ).toFixed(2)}`
        );
      }
    }
    const invoiceNumber = `OFFLINE-${now
      .replace(/[-:TZ.]/g, '')
      .slice(0, 14)}-${localSaleId.slice(0, 6).toUpperCase()}`;

    db.prepare(
      `
      INSERT INTO local_sales (
        id,
        server_id,
        invoice_number,
        terminal_id,
        cashier_id,
        cashier_username,
        customer_id,
        total_amount,
        payment_status,
        sale_status,
        sync_status,
        payload,
        created_at,
        updated_at
      )
      VALUES (
        @id,
        NULL,
        @invoiceNumber,
        @terminalId,
        @cashierId,
        @cashierUsername,
        @customerId,
        @totalAmount,
        @paymentStatus,
        'PENDING_SYNC',
        'PENDING',
        @payload,
        @createdAt,
        @updatedAt
      )
    `
    ).run({
      id: localSaleId,
      invoiceNumber,
      terminalId: String(terminalId),
      cashierId: String(cashier.id),
      cashierUsername: cashier.username,
      customerId: payload.customer ? String(payload.customer) : null,
      totalAmount: Number(payload.totalAmount || 0),
      paymentStatus:
        Number(payload.balance || 0) <= 0
          ? 'PAID'
          : Number(payload.amountPaid || 0) > 0
            ? 'PARTIAL'
            : 'UNPAID',
      payload: JSON.stringify(payload),
      createdAt: now,
      updatedAt: now,
    });

    const insertItem = db.prepare(`
      INSERT INTO local_sale_items (
        id,
        sale_id,
        product_id,
        product_code,
        product_name,
        unit,
        quantity,
        selling_price,
        discount,
        line_total
      )
      VALUES (
        @id,
        @saleId,
        @productId,
        @productCode,
        @productName,
        @unit,
        @quantity,
        @sellingPrice,
        @discount,
        @lineTotal
      )
    `);

    for (const item of payload.items || []) {
      insertItem.run({
        id: crypto.randomUUID(),
        saleId: localSaleId,
        productId: item.product ? String(item.product) : null,
        productCode: item.productCode || '',
        productName: item.productName || 'Product',
        unit: item.unit || '',
        quantity: Number(item.quantity || 0),
        sellingPrice: Number(item.sellingPrice || 0),
        discount: Number(item.discount || 0),
        lineTotal: Number(item.lineTotal || 0),
      });
    }

    const queueId = crypto.randomUUID();

    db.prepare(
      `
      INSERT INTO sync_queue (
        id,
        entity_type,
        entity_id,
        operation,
        payload,
        status,
        attempts,
        created_at,
        updated_at
      )
      VALUES (
        @id,
        'SALE',
        @entityId,
        'CREATE',
        @payload,
        'PENDING',
        0,
        @createdAt,
        @updatedAt
      )
    `
    ).run({
      id: queueId,
      entityId: localSaleId,
      payload: JSON.stringify({
        localSaleId,
        invoiceNumber,
        terminalId,
        cashier: {
          id: cashier.id,
          username: cashier.username,
        },
        offlineSyncToken,
        payload,
      }),
      createdAt: now,
      updatedAt: now,
    });

    return {
      localSaleId,
      invoiceNumber,
    };
  });

  return transaction();
}

function updateOfflineSale({ localSaleId, payload, cashier, offlineSyncToken }) {
  if (!localSaleId || !payload || typeof payload !== 'object') {
    throw new Error('Sale ID and updated sale payload are required.');
  }

  if (!cashier?.id || !cashier?.username) {
    throw new Error('The authenticated cashier is required to update an offline sale.');
  }

  if (!offlineSyncToken) {
    throw new Error('The authenticated cashier sync token is required.');
  }

  if (!localSaleId || !payload || typeof payload !== 'object') {
    throw new Error('Sale ID and updated sale payload are required.');
  }

  const now = new Date().toISOString();

  const transaction = db.transaction(() => {
    // Only allow editing a sale created today on this computer's local date.
    const sale = db
      .prepare(
        `
      SELECT id, sync_status, server_id, created_at
      FROM local_sales
      WHERE id = ?
        AND date(created_at, 'localtime') = date('now', 'localtime')
    `
      )
      .get(String(localSaleId));

    if (!sale) {
      throw new Error('Only sales created today can be edited.');
    }

    if (sale.sync_status === 'SYNCED' || sale.server_id) {
      throw new Error('This sale is synchronized. Use the server-side sale editor.');
    }
    // Validate revised credit using the locally cached customer record.
    const creditBalance = Number(payload.balance || 0);

    if (creditBalance > 0) {
      if (!payload.customer) {
        throw new Error('A registered customer is required for a credit sale.');
      }

      const customerRow = db
        .prepare(
          `
          SELECT data
          FROM customers
          WHERE server_id = ? OR id = ?
          LIMIT 1
        `
        )
        .get(String(payload.customer), String(payload.customer));

      if (!customerRow) {
        throw new Error(
          'Customer information is not available offline. Connect to the internet and refresh customers.'
        );
      }

      let customer;

      try {
        customer = JSON.parse(customerRow.data || '{}');
      } catch {
        throw new Error('The cached customer information is invalid.');
      }

      if (customer.active === false) {
        throw new Error('This customer account is inactive.');
      }

      if (customer.creditAllowed !== true) {
        throw new Error('This customer is not authorised to purchase on credit.');
      }

      // Exclude the sale being edited to avoid counting its old debt twice.
      const pendingSales = db
        .prepare(
          `
          SELECT payload
          FROM local_sales
          WHERE customer_id = ?
            AND id != ?
            AND sync_status != 'SYNCED'
            AND sale_status = 'PENDING_SYNC'
        `
        )
        .all(String(payload.customer), String(localSaleId));

      const pendingCredit = pendingSales.reduce((sum, item) => {
        let salePayload;

        try {
          salePayload = JSON.parse(item.payload || '{}');
        } catch {
          throw new Error(
            'An existing offline sale has invalid data. Credit validation cannot continue.'
          );
        }

        return sum + Math.max(0, Number(salePayload.balance || 0));
      }, 0);

      const availableBalance = Number(customer.currentBalance || 0) + pendingCredit;

      const creditLimit = Number(customer.creditLimit || 0);

      if (creditLimit > 0 && availableBalance + creditBalance > creditLimit) {
        throw new Error(
          `Credit limit exceeded. Available credit: KSh ${Math.max(
            0,
            creditLimit - availableBalance
          ).toFixed(2)}`
        );
      }
    }
    // Refuse edits if the sync process has already claimed this sale.
    const queueItem = db
      .prepare(
        `
      SELECT id, payload, status
      FROM sync_queue
      WHERE entity_type = 'SALE'
        AND entity_id = ?
        AND operation = 'CREATE'
      ORDER BY created_at DESC
      LIMIT 1
    `
      )
      .get(String(localSaleId));

    if (!queueItem) {
      throw new Error('The original sale sync entry could not be found.');
    }

    if (queueItem.status !== 'PENDING') {
      throw new Error(
        'This sale cannot be edited while synchronization is in progress. Refresh and try again.'
      );
    }

    let queuedPayload;

    try {
      queuedPayload = JSON.parse(queueItem.payload || '{}');
    } catch {
      throw new Error('The queued sale data is invalid.');
    }

    // Preserve the original queue and terminal identity,
    // but assign responsibility to the cashier who edited the sale.
    const previousCashier = queuedPayload.cashier || null;

    if (previousCashier?.id && String(previousCashier.id) !== String(cashier.id)) {
      if (!Array.isArray(queuedPayload.cashierHistory)) {
        queuedPayload.cashierHistory = [];
      }

      queuedPayload.cashierHistory.push({
        id: previousCashier.id,
        username: previousCashier.username || '',
        changedAt: now,
        reason: 'SALE_EDIT',
      });
    }

    queuedPayload.cashier = {
      id: String(cashier.id),
      username: cashier.username,
    };

    queuedPayload.offlineSyncToken = offlineSyncToken;
    queuedPayload.payload = payload;

    db.prepare(
      `
      UPDATE local_sales
SET
  cashier_id = ?,
  cashier_username = ?,
  customer_id = ?,
  total_amount = ?,
  payment_status = ?,
  payload = ?,
  updated_at = ?      WHERE id = ?
        AND sync_status != 'SYNCED'
        AND server_id IS NULL
    `
    ).run(
      String(cashier.id),
      cashier.username,
      payload.customer ? String(payload.customer) : null,
      Number(payload.totalAmount || 0),
      Number(payload.balance || 0) <= 0
        ? 'PAID'
        : Number(payload.amountPaid || 0) > 0
          ? 'PARTIAL'
          : 'UNPAID',
      JSON.stringify(payload),
      now,
      String(localSaleId)
    );

    db.prepare(
      `
      DELETE FROM local_sale_items
      WHERE sale_id = ?
    `
    ).run(String(localSaleId));

    const insertItem = db.prepare(`
      INSERT INTO local_sale_items (
        id,
        sale_id,
        product_id,
        product_code,
        product_name,
        unit,
        quantity,
        selling_price,
        discount,
        line_total
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const item of payload.items || []) {
      insertItem.run(
        crypto.randomUUID(),
        String(localSaleId),
        item.product ? String(item.product) : null,
        item.productCode || '',
        item.productName || 'Product',
        item.unit || '',
        Number(item.quantity || 0),
        Number(item.sellingPrice || 0),
        Number(item.discount || 0),
        Number(item.lineTotal || 0)
      );
    }

    const updateQueue = db
      .prepare(
        `
      UPDATE sync_queue
      SET payload = ?, updated_at = ?
      WHERE id = ?
        AND status = 'PENDING'
    `
      )
      .run(JSON.stringify(queuedPayload), now, queueItem.id);

    if (updateQueue.changes !== 1) {
      throw new Error(
        'The sync queue changed during editing. No sale changes were saved.'
      );
    }

    return {
      success: true,
      localSaleId: String(localSaleId),
      totalAmount: Number(payload.totalAmount || 0),
    };
  });

  return transaction();
}

function getLocalProducts() {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  const rows = db
    .prepare(
      `
      SELECT
        id,
        server_id,
        product_code,
        barcode,
        name,
        data,
        updated_at,
        synced_at
      FROM products
      ORDER BY name COLLATE NOCASE ASC
    `
    )
    .all();

  return rows.map(row => {
    let product = {};

    try {
      product = JSON.parse(row.data);
    } catch {
      product = {};
    }

    return {
      ...product,
      _id: row.server_id,
      id: row.server_id,
      sku: row.product_code || product.sku || '',
      barcode: row.barcode || product.barcode || '',
      name: row.name || product.name || '',
      localId: row.id,
      syncedAt: row.synced_at,
      localUpdatedAt: row.updated_at,
    };
  });
}

function markSyncSuccess(queueId, result = {}) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!queueId) {
    throw new Error('Sync queue ID is required.');
  }

  const now = new Date().toISOString();

  const serverSale = result?.data || result?.sale || result || {};

  const serverId = serverSale?._id || serverSale?.id || null;

  const serverInvoiceNumber = serverSale?.invoiceNumber || null;

  const queueItem = db
    .prepare(
      `
      SELECT entity_id
      FROM sync_queue
      WHERE id = ?
      `
    )
    .get(queueId);

  if (!queueItem) {
    throw new Error('Sync queue item not found.');
  }

  const localSaleId = queueItem.entity_id;

  const transaction = db.transaction(() => {
    db.prepare(
      `
      UPDATE sync_queue
      SET
        status = 'SYNCED',
        last_error = NULL,
        updated_at = ?,
        synced_at = ?
      WHERE id = ?
      `
    ).run(now, now, queueId);

    db.prepare(
      `
      UPDATE local_sales
      SET
        server_id = ?,
        sync_status = 'SYNCED',
        sale_status = 'COMPLETED',
        updated_at = ?,
        synced_at = ?
      WHERE id = ?
      `
    ).run(serverId ? String(serverId) : null, now, now, localSaleId);

    return {
      localSaleId,
      serverId: serverId ? String(serverId) : null,
      invoiceNumber: serverInvoiceNumber,
      status: 'SYNCED',
    };
  });

  return transaction();
}

function markSyncFailed(queueId, errorMessage) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!queueId) {
    throw new Error('Sync queue ID is required.');
  }

  const now = new Date().toISOString();

  const queueItem = db
    .prepare(
      `
      SELECT entity_id, attempts
      FROM sync_queue
      WHERE id = ?
      `
    )
    .get(queueId);

  if (!queueItem) {
    throw new Error('Sync queue item not found.');
  }

  const attempts = Number(queueItem.attempts || 0) + 1;

  const message =
    errorMessage instanceof Error
      ? errorMessage.message
      : String(errorMessage || 'Unknown synchronization error');

  db.prepare(
    `
    UPDATE sync_queue
    SET
      status = 'PENDING',
      attempts = ?,
      last_error = ?,
      updated_at = ?
    WHERE id = ?
    `
  ).run(attempts, message.slice(0, 2000), now, queueId);

  return {
    queueId,
    localSaleId: queueItem.entity_id,
    status: 'PENDING',
    attempts,
    lastError: message,
  };
}

function cacheServerSales(serverSales) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!Array.isArray(serverSales)) {
    throw new Error('Server sales must be an array.');
  }

  const terminalId = getTerminalId();

  if (!terminalId) {
    throw new Error('POS terminal identity is not initialized.');
  }

  const now = new Date().toISOString();

  const transaction = db.transaction(sales => {
    let cached = 0;

    const findSale = db.prepare(`
      SELECT id
      FROM local_sales
      WHERE server_id = ?
    `);

    const insertSale = db.prepare(`
      INSERT INTO local_sales (
        id,
        server_id,
        invoice_number,
        terminal_id,
        cashier_id,
        cashier_username,
        customer_id,
        total_amount,
        payment_status,
        sale_status,
        sync_status,
        payload,
        created_at,
        updated_at,
        synced_at
      )
      VALUES (
        @id,
        @serverId,
        @invoiceNumber,
        @terminalId,
        @cashierId,
        @cashierUsername,
        @customerId,
        @totalAmount,
        @paymentStatus,
        @saleStatus,
        'SYNCED',
        @payload,
        @createdAt,
        @updatedAt,
        @syncedAt
      )
    `);

    const updateSale = db.prepare(`
      UPDATE local_sales
      SET
        invoice_number = @invoiceNumber,
        cashier_id = @cashierId,
        cashier_username = @cashierUsername,
        customer_id = @customerId,
        total_amount = @totalAmount,
        payment_status = @paymentStatus,
        sale_status = @saleStatus,
        payload = @payload,
        updated_at = @updatedAt,
        synced_at = @syncedAt
      WHERE id = @id
        AND server_id = @serverId
        AND sync_status = 'SYNCED'
    `);

    const deleteItems = db.prepare(`
      DELETE FROM local_sale_items
      WHERE sale_id = ?
    `);

    const insertItem = db.prepare(`
      INSERT INTO local_sale_items (
        id,
        sale_id,
        product_id,
        product_code,
        product_name,
        unit,
        quantity,
        selling_price,
        discount,
        line_total
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const sale of sales) {
      const serverId = String(sale?._id || sale?.id || '');

      if (!serverId) {
        continue;
      }

      const existing = findSale.get(serverId);
      const localId = existing?.id || crypto.randomUUID();

      const createdAt = sale.createdAt || sale.created_at || now;

      const invoiceNumber = sale.invoiceNumber || sale.invoice_number || '';

      const cashierId =
        sale.cashier?._id ||
        sale.cashier?.id ||
        sale.cashierId ||
        sale.cashier_id ||
        null;

      const cashierUsername =
        sale.cashierName ||
        sale.cashier?.username ||
        sale.cashier?.name ||
        sale.cashier_username ||
        '';

      const customerId =
        sale.customer?._id ||
        sale.customer?.id ||
        (typeof sale.customer === 'string' ? sale.customer : null) ||
        sale.customerId ||
        sale.customer_id ||
        null;

      const totalAmount = Number(sale.totalAmount ?? sale.total_amount ?? 0);

      const paymentStatus = sale.paymentStatus || sale.payment_status || 'PAID';

      const saleStatus =
        sale.status || sale.saleStatus || sale.sale_status || 'COMPLETED';

      const params = {
        id: localId,
        serverId,
        invoiceNumber,
        terminalId,
        cashierId: cashierId ? String(cashierId) : null,
        cashierUsername,
        customerId: customerId ? String(customerId) : null,
        totalAmount,
        paymentStatus,
        saleStatus,
        payload: JSON.stringify(sale),
        createdAt,
        updatedAt: now,
        syncedAt: now,
      };

      if (existing) {
        updateSale.run(params);
      } else {
        insertSale.run(params);
      }

      const storedSale = findSale.get(serverId);

      if (!storedSale) {
        continue;
      }

      // Only replace items for a new cache entry or an existing
      // synchronized sale. Never touch pending offline sales.
      const localSale = db
        .prepare(
          `
        SELECT sync_status
        FROM local_sales
        WHERE id = ?
      `
        )
        .get(localId);

      if (!localSale || localSale.sync_status !== 'SYNCED') {
        continue;
      }

      deleteItems.run(localId);

      for (const item of sale.items || []) {
        const product =
          item.product && typeof item.product === 'object' ? item.product : {};

        const quantity = Number(item.quantity || 0);
        const sellingPrice = Number(
          item.sellingPrice ?? item.selling_price ?? item.price ?? 0
        );
        const discount = Number(item.discount || 0);

        insertItem.run(
          crypto.randomUUID(),
          localId,
          String(
            product._id ||
              product.id ||
              item.productId ||
              item.product_id ||
              (typeof item.product === 'string' ? item.product : '')
          ) || null,
          item.productCode || item.product_code || product.sku || '',
          item.productName || item.product_name || product.name || 'Product',
          item.unit || '',
          quantity,
          sellingPrice,
          discount,
          Number(item.lineTotal ?? item.line_total ?? quantity * sellingPrice - discount)
        );
      }

      cached += 1;
    }

    return { cached };
  });

  return transaction(serverSales);
}

function getLocalSalesHistory(selectedDate) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!selectedDate) {
    throw new Error('A sales date is required.');
  }

  const rows = db
    .prepare(
      `
      SELECT
        id,
        server_id,
        invoice_number,
        terminal_id,
        cashier_id,
        cashier_username,
        customer_id,
        total_amount,
        payment_status,
        sale_status,
        sync_status,
        payload,
        created_at,
        updated_at,
        synced_at
      FROM local_sales
      WHERE date(created_at, 'localtime') = date(?)
      ORDER BY created_at DESC
    `
    )
    .all(selectedDate);

  return rows.map(sale => ({
    ...sale,
    items: db
      .prepare(
        `
        SELECT
          product_id,
          product_code,
          product_name,
          unit,
          quantity,
          selling_price,
          discount,
          line_total
        FROM local_sale_items
        WHERE sale_id = ?
      `
      )
      .all(sale.id),
  }));
}

function getPendingSyncItems() {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  const rows = db
    .prepare(
      `
      SELECT
        id,
        entity_type,
        entity_id,
        operation,
        payload,
        status,
        attempts,
        last_error,
        created_at,
        updated_at
      FROM sync_queue
      WHERE status IN ('PENDING', 'SYNCING')
      ORDER BY created_at ASC
    `
    )
    .all();

  return rows.map(row => {
    let payload = {};

    try {
      payload = JSON.parse(row.payload || '{}');
    } catch {
      payload = {};
    }

    return {
      ...row,
      payload,
    };
  });
}

function markSyncItemSuccess(queueId, serverSaleId) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  const now = new Date().toISOString();

  const transaction = db.transaction(() => {
    const queueItem = db
      .prepare(
        `
        SELECT entity_id
        FROM sync_queue
        WHERE id = ?
      `
      )
      .get(String(queueId));

    if (!queueItem) {
      throw new Error('Sync queue item not found.');
    }

    db.prepare(
      `
      UPDATE sync_queue
      SET
        status = 'SYNCED',
        last_error = NULL,
        synced_at = ?,
        updated_at = ?
      WHERE id = ?
    `
    ).run(now, now, String(queueId));

    db.prepare(
      `
      UPDATE local_sales
      SET
        server_id = ?,
        sale_status = 'SYNCED',
        sync_status = 'SYNCED',
        synced_at = ?,
        updated_at = ?
      WHERE id = ?
    `
    ).run(String(serverSaleId), now, now, String(queueItem.entity_id));
  });

  transaction();

  return {
    success: true,
    queueId: String(queueId),
    serverSaleId: String(serverSaleId),
  };
}

function markSyncItemFailed(queueId, errorMessage) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  const now = new Date().toISOString();

  const result = db
    .prepare(
      `
    UPDATE sync_queue
    SET
      status = 'PENDING',
      attempts = attempts + 1,
      last_error = ?,
      updated_at = ?
    WHERE id = ?
  `
    )
    .run(String(errorMessage || 'Synchronization failed.'), now, String(queueId));

  if (result.changes === 0) {
    throw new Error('Sync queue item not found.');
  }

  return {
    success: true,
    queueId: String(queueId),
    status: 'PENDING',
  };
}

function markSyncItemSyncing(queueId) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  const now = new Date().toISOString();

  const result = db
    .prepare(
      `
      UPDATE sync_queue
      SET
        status = 'SYNCING',
        updated_at = ?
      WHERE id = ?
        AND status IN ('PENDING', 'SYNCING')
    `
    )
    .run(now, String(queueId));

  return {
    success: result.changes > 0,
    queueId: String(queueId),
    status: result.changes > 0 ? 'SYNCING' : 'PENDING',
  };
}

function cachePaymentMethods(methods) {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  if (!Array.isArray(methods)) {
    throw new Error('Payment methods must be an array.');
  }

  const now = new Date().toISOString();

  const transaction = db.transaction(items => {
    // Replace the previous configuration with the latest
    // complete server configuration.
    db.prepare('DELETE FROM payment_methods').run();

    const insert = db.prepare(`
      INSERT INTO payment_methods (
        id,
        server_id,
        name,
        type,
        active,
        data,
        updated_at,
        synced_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const method of items) {
      const serverId = String(method?._id || method?.id || '');

      if (!serverId) {
        continue;
      }

      insert.run(
        serverId,
        serverId,
        String(method.name || ''),
        String(method.type || ''),
        method.active === false ? 0 : 1,
        JSON.stringify(method),
        now,
        now
      );
    }

    return { cached: items.length };
  });

  return transaction(methods);
}

function getCachedPaymentMethods() {
  if (!db) {
    throw new Error('POS database is not initialized.');
  }

  const rows = db
    .prepare(
      `
    SELECT data
    FROM payment_methods
    WHERE active = 1
    ORDER BY name ASC
  `
    )
    .all();

  return rows.map(row => JSON.parse(row.data));
}

module.exports = {
  initializeDatabase,
  getPendingSyncItems,
  getTerminalId,
  getDatabasePath,
  upsertProducts,
  getLocalProducts,
  cacheCustomers,
  getLocalCustomers,
  getLocalSalesHistory,
  cacheServerSales,
  cachePaymentMethods,
  getCachedPaymentMethods,
  saveOfflineCashier,
  getOfflineCashiers,
  getOfflineCashierStatus,
  authenticateOfflineCashier,
  saveOfflineSyncToken,
  getOfflineSyncToken,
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
  closeDatabase,
};
