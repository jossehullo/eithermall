const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DEFAULT_PORT = 4875;
const MAX_REQUEST_BYTES = 10_000;

let server = null;
let storageFile = null;

let registeredTerminals = new Map();

/**
 * Load terminal registrations from persistent storage.
 * A storage error prevents the gateway from starting with
 * an empty or misleading registration list.
 */
function loadRegistrations() {
  if (!storageFile) {
    throw new Error('Gateway storage directory is not configured.');
  }

  fs.mkdirSync(path.dirname(storageFile), { recursive: true });

  if (!fs.existsSync(storageFile)) {
    fs.writeFileSync(storageFile, '[]', 'utf8');
  }

  const raw = fs.readFileSync(storageFile, 'utf8');
  const records = JSON.parse(raw);

  if (!Array.isArray(records)) {
    throw new Error('Gateway terminal storage must contain an array.');
  }

  const restored = new Map();

  for (const record of records) {
    if (
      !record ||
      typeof record.requestId !== 'string' ||
      !record.terminal ||
      typeof record.terminal.terminalId !== 'string' ||
      typeof record.terminal.status !== 'string'
    ) {
      throw new Error('Gateway terminal storage contains an invalid record.');
    }

    restored.set(record.requestId, record.terminal);
  }

  registeredTerminals = restored;
}

/**
 * Save all registrations to disk.
 * Write to a temporary file before replacing the main file.
 */
function saveRegistrations() {
  if (!storageFile) {
    throw new Error('Gateway storage file is not configured.');
  }

  const records = Array.from(registeredTerminals.entries()).map(
    ([requestId, terminal]) => ({
      requestId,
      terminal,
    })
  );

  const directory = path.dirname(storageFile);
  fs.mkdirSync(directory, { recursive: true });

  const temporaryFile = `${storageFile}.${crypto.randomUUID()}.tmp`;

  try {
    fs.writeFileSync(temporaryFile, JSON.stringify(records, null, 2), {
      encoding: 'utf8',
      flag: 'wx',
    });

    fs.renameSync(temporaryFile, storageFile);
  } finally {
    if (fs.existsSync(temporaryFile)) {
      fs.unlinkSync(temporaryFile);
    }
  }
}

/**
 * Send a JSON response.
 */
function sendJson(res, statusCode, data) {
  if (res.headersSent || res.destroyed || res.writableEnded) {
    return;
  }

  res.writeHead(statusCode);
  res.end(JSON.stringify(data));
}

/**
 * Read a bounded JSON request body.
 */
function readJsonBody(req, res, callback) {
  let body = '';
  let tooLarge = false;

  req.on('data', chunk => {
    if (tooLarge) return;

    body += chunk.toString('utf8');

    if (Buffer.byteLength(body, 'utf8') > MAX_REQUEST_BYTES) {
      tooLarge = true;
      sendJson(res, 413, {
        success: false,
        message: 'Registration request is too large.',
      });
    }
  });

  req.on('end', () => {
    if (tooLarge || res.writableEnded || res.destroyed) {
      return;
    }

    try {
      const data = JSON.parse(body || '{}');
      callback(null, data);
    } catch {
      sendJson(res, 400, {
        success: false,
        message: 'Invalid JSON request body.',
      });
    }
  });

  req.on('error', () => {
    sendJson(res, 400, {
      success: false,
      message: 'Could not read the registration request.',
    });
  });
}

/**
 * Start the Eithermall LAN Gateway.
 *
 * Options:
 *   dataDirectory: persistent gateway storage directory
 *
 * Endpoints:
 *   GET  /gateway/health
 *   GET  /gateway/terminals/pending
 *   POST /gateway/terminals/register
 *
 * Registration does not grant authorization to make sales.
 */
function startGateway(port = DEFAULT_PORT, options = {}) {
  if (server) {
    return server;
  }

  if (!options.dataDirectory || typeof options.dataDirectory !== 'string') {
    throw new Error('Gateway dataDirectory is required for persistent storage.');
  }

  storageFile = path.join(options.dataDirectory, 'terminals.json');

  // Restore saved registrations before accepting requests.
  loadRegistrations();

  const gatewayServer = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    const pathname = requestUrl.pathname;

    // 1. Gateway health check.
    if (req.method === 'GET' && pathname === '/gateway/health') {
      sendJson(res, 200, {
        success: true,
        gateway: 'Eithermall POS Gateway',
        status: 'online',
        port,
        timestamp: new Date().toISOString(),
      });

      return;
    }

    // 2. List registrations awaiting administrator approval.
    if (req.method === 'GET' && pathname === '/gateway/terminals/pending') {
      const pending = Array.from(registeredTerminals.entries())
        .filter(([, terminal]) => terminal.status === 'PENDING_APPROVAL')
        .map(([requestId, terminal]) => ({
          requestId,
          terminalId: terminal.terminalId,
          terminalName: terminal.terminalName,
          status: terminal.status,
          requestedAt: terminal.requestedAt,
        }));

      sendJson(res, 200, {
        success: true,
        count: pending.length,
        terminals: pending,
      });

      return;
    }

    // 3. Receive a terminal registration request.
    // This records a request but does not approve the terminal.
    if (req.method === 'POST' && pathname === '/gateway/terminals/register') {
      readJsonBody(req, res, (error, data) => {
        if (error) {
          sendJson(res, 400, {
            success: false,
            message: 'Invalid registration request.',
          });
          return;
        }

        const terminalId =
          typeof data.terminalId === 'string' ? data.terminalId.trim() : '';

        const terminalName =
          typeof data.terminalName === 'string' ? data.terminalName.trim() : '';

        if (
          !terminalId ||
          terminalId.length > 200 ||
          !terminalName ||
          terminalName.length > 100
        ) {
          sendJson(res, 400, {
            success: false,
            message: 'A valid terminalId and terminalName are required.',
          });
          return;
        }

        // Reuse an existing pending request for this terminal.
        const existingPending = Array.from(registeredTerminals.entries()).find(
          ([, terminal]) =>
            terminal.terminalId === terminalId && terminal.status === 'PENDING_APPROVAL'
        );

        if (existingPending) {
          sendJson(res, 200, {
            success: true,
            requestId: existingPending[0],
            status: 'PENDING_APPROVAL',
            message: 'This terminal already has a pending registration request.',
          });
          return;
        }

        // Do not create another request for an approved terminal.
        const existingApproved = Array.from(registeredTerminals.values()).find(
          terminal => terminal.terminalId === terminalId && terminal.status === 'APPROVED'
        );

        if (existingApproved) {
          sendJson(res, 409, {
            success: false,
            status: 'APPROVED',
            message: 'This terminal is already approved.',
          });
          return;
        }

        // Create and persist a new registration request.
        const requestId = crypto.randomUUID();

        registeredTerminals.set(requestId, {
          terminalId,
          terminalName,
          status: 'PENDING_APPROVAL',
          requestedAt: new Date().toISOString(),
        });

        try {
          saveRegistrations();
        } catch (storageError) {
          // Roll back the in-memory change if persistence fails.
          registeredTerminals.delete(requestId);

          console.error(
            '[Eithermall Gateway] Could not save registration:',
            storageError
          );

          sendJson(res, 500, {
            success: false,
            message: 'The registration could not be saved. Please try again.',
          });
          return;
        }

        sendJson(res, 202, {
          success: true,
          requestId,
          status: 'PENDING_APPROVAL',
          message: 'Registration request received. Administrator approval is required.',
        });
      });

      return;
    }

    // 4. Unknown route.
    sendJson(res, 404, {
      success: false,
      message: 'Gateway endpoint not found.',
    });
  });

  gatewayServer.on('error', error => {
    console.error('[Eithermall Gateway] Server error:', error);
  });

  gatewayServer.listen(port, '0.0.0.0', () => {
    server = gatewayServer;

    console.log(`[Eithermall Gateway] LAN gateway listening on port ${port}`);

    console.log(`[Eithermall Gateway] Persistent storage: ${storageFile}`);
  });

  server = gatewayServer;

  return server;
}

/**
 * Stop the gateway cleanly.
 */
function stopGateway() {
  if (!server) {
    return;
  }

  const currentServer = server;
  server = null;

  currentServer.close(error => {
    if (error) {
      console.error('[Eithermall Gateway] Error while stopping:', error);
      return;
    }

    console.log('[Eithermall Gateway] Gateway stopped.');
  });
}

module.exports = {
  startGateway,
  stopGateway,
};
