const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DEFAULT_PORT = 4875;
const MAX_REQUEST_BYTES = 10_000;
const SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000;

let server = null;
let storageDirectory = null;
let storageFile = null;
let adminFile = null;
let heldOrdersFile = null;
let approvalHtml = null;

let registeredTerminals = new Map();
let adminConfig = null;
const sessions = new Map();

function loadJsonFile(file, fallback) {
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify(fallback, null, 2), 'utf8');
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function saveJsonFile(file, data) {
  const temp = `${file}.${crypto.randomUUID()}.tmp`;

  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

function loadRegistrations() {
  const records = loadJsonFile(storageFile, []);

  if (!Array.isArray(records)) {
    throw new Error('Terminal storage must contain an array.');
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
      throw new Error('Terminal storage contains an invalid record.');
    }

    restored.set(record.requestId, record.terminal);
  }

  registeredTerminals = restored;
}

function saveRegistrations() {
  saveJsonFile(
    storageFile,
    Array.from(registeredTerminals.entries()).map(([requestId, terminal]) => ({
      requestId,
      terminal,
    }))
  );
}

function sendJson(res, status, data, extraHeaders = {}) {
  if (res.headersSent || res.destroyed || res.writableEnded) return;

  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });

  res.end(JSON.stringify(data));
}

function sendHtml(res, status, html) {
  if (res.headersSent || res.destroyed || res.writableEnded) return;

  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  });

  res.end(html);
}

function readJsonBody(req, res, maxBytes = MAX_REQUEST_BYTES) {
  return new Promise((resolve, reject) => {
    let body = '';
    let finished = false;

    req.on('data', chunk => {
      if (finished) return;

      body += chunk.toString('utf8');

      if (Buffer.byteLength(body, 'utf8') > maxBytes) {
        finished = true;
        sendJson(res, 413, {
          success: false,
          message: 'Request is too large.',
        });
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });

    req.on('end', () => {
      if (finished) return;

      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        sendJson(res, 400, {
          success: false,
          message: 'Invalid JSON request body.',
        });
        reject(new Error('Invalid JSON'));
      }
    });

    req.on('error', error => {
      if (!finished) reject(error);
    });
  });
}

function isLocalRequest(req) {
  const address = (req.socket.remoteAddress || '').toLowerCase();

  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function getCookie(req, name) {
  const cookies = (req.headers.cookie || '').split(';');

  for (const cookie of cookies) {
    const separator = cookie.indexOf('=');
    if (separator < 0) continue;

    if (cookie.slice(0, separator).trim() === name) {
      return cookie.slice(separator + 1).trim();
    }
  }

  return '';
}

function getSession(req) {
  const token = getCookie(req, 'eithermall_admin_session');
  if (!token) return null;

  const session = sessions.get(token);
  if (!session) return null;

  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }

  return session;
}

function isValidPin(pin) {
  return typeof pin === 'string' && /^\d{8,12}$/.test(pin);
}

function hashPin(pin, salt) {
  return crypto.scryptSync(pin, salt, 64).toString('hex');
}

function verifyPin(pin) {
  if (!adminConfig || !isValidPin(pin)) return false;

  const actual = Buffer.from(hashPin(pin, adminConfig.salt), 'hex');
  const expected = Buffer.from(adminConfig.hash, 'hex');

  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function setSessionCookie(res, token) {
  res.setHeader(
    'Set-Cookie',
    `eithermall_admin_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_LIFETIME_MS / 1000}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    'eithermall_admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'
  );
}

function originIsAllowed(req) {
  const origin = req.headers.origin;

  // Non-browser clients may not send Origin. They still need a valid session.
  if (!origin) return true;

  return origin === `http://${req.headers.host}`;
}

function listPending() {
  return Array.from(registeredTerminals.entries())
    .filter(([, terminal]) => terminal.status === 'PENDING_APPROVAL')
    .map(([requestId, terminal]) => ({
      requestId,
      terminalId: terminal.terminalId,
      terminalName: terminal.terminalName,
      status: terminal.status,
      requestedAt: terminal.requestedAt,
    }));
}

function listAllTerminals() {
  return Array.from(registeredTerminals.entries()).map(([requestId, terminal]) => ({
    requestId,
    terminalId: terminal.terminalId,
    terminalName: terminal.terminalName,
    status: terminal.status,
    requestedAt: terminal.requestedAt,
    decidedAt: terminal.decidedAt || null,
  }));
}

function isApprovedTerminal(terminalId) {
  if (typeof terminalId !== 'string' || !terminalId.trim()) {
    return false;
  }

  return Array.from(registeredTerminals.values()).some(
    terminal => terminal.terminalId === terminalId && terminal.status === 'APPROVED'
  );
}

function startGateway(port = DEFAULT_PORT, options = {}) {
  if (server) return server;

  if (!options.dataDirectory || typeof options.dataDirectory !== 'string') {
    throw new Error('Gateway dataDirectory is required.');
  }

  storageDirectory = options.dataDirectory;
  fs.mkdirSync(storageDirectory, { recursive: true });

  storageFile = path.join(storageDirectory, 'terminals.json');
  adminFile = path.join(storageDirectory, 'gateway-admin.json');
  heldOrdersFile = path.join(storageDirectory, 'held-orders.json');
  approvalHtml = path.join(__dirname, 'approval.html');

  // Load shared held orders without modifying terminal registrations.
  const heldOrders = loadJsonFile(heldOrdersFile, []);

  if (!Array.isArray(heldOrders)) {
    throw new Error('Held orders storage must contain an array.');
  }

  if (!fs.existsSync(approvalHtml)) {
    throw new Error(`Approval page not found: ${approvalHtml}`);
  }

  // Do not silently reset saved terminal registrations.
  loadRegistrations();

  adminConfig = loadJsonFile(adminFile, null);

  const gatewayServer = http.createServer(async (req, res) => {
    const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    const pathname = requestUrl.pathname;

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    // Local approval page.
    if (req.method === 'GET' && pathname === '/approval') {
      sendHtml(res, 200, fs.readFileSync(approvalHtml, 'utf8'));
      return;
    }

    // Health check.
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

    // First administrator setup: only from the gateway computer itself.
    if (req.method === 'POST' && pathname === '/gateway/admin/setup') {
      if (adminConfig) {
        sendJson(res, 409, {
          success: false,
          message: 'Administrator setup has already been completed.',
        });
        return;
      }

      if (!isLocalRequest(req)) {
        sendJson(res, 403, {
          success: false,
          message: 'Initial setup must be performed on the gateway computer.',
        });
        return;
      }

      try {
        const data = await readJsonBody(req, res);
        if (res.writableEnded) return;

        if (!isValidPin(data.pin)) {
          sendJson(res, 400, {
            success: false,
            message: 'Choose a PIN containing 8 to 12 digits.',
          });
          return;
        }

        const salt = crypto.randomBytes(32).toString('hex');

        adminConfig = {
          salt,
          hash: hashPin(data.pin, salt),
          createdAt: new Date().toISOString(),
        };

        try {
          saveJsonFile(adminFile, adminConfig);
        } catch (error) {
          adminConfig = null;
          throw error;
        }

        sendJson(res, 201, {
          success: true,
          message: 'Gateway administrator PIN configured.',
        });
      } catch (error) {
        if (!res.writableEnded) {
          sendJson(res, 500, {
            success: false,
            message: 'Could not complete administrator setup.',
          });
        }
      }
      return;
    }

    // Administrator login.
    if (req.method === 'POST' && pathname === '/gateway/admin/login') {
      if (!originIsAllowed(req)) {
        sendJson(res, 403, {
          success: false,
          message: 'Request origin not allowed.',
        });
        return;
      }

      try {
        const data = await readJsonBody(req, res);
        if (res.writableEnded) return;

        if (!adminConfig) {
          sendJson(res, 409, {
            success: false,
            setupRequired: true,
            message: 'Set up the administrator PIN on the gateway computer first.',
          });
          return;
        }

        if (!verifyPin(data.pin)) {
          sendJson(res, 401, {
            success: false,
            message: 'Incorrect administrator PIN.',
          });
          return;
        }

        const token = crypto.randomBytes(32).toString('hex');

        sessions.set(token, {
          createdAt: Date.now(),
          expiresAt: Date.now() + SESSION_LIFETIME_MS,
        });

        setSessionCookie(res, token);

        sendJson(res, 200, {
          success: true,
          message: 'Administrator signed in.',
        });
      } catch (error) {
        if (!res.writableEnded) {
          sendJson(res, 500, {
            success: false,
            message: 'Could not sign in.',
          });
        }
      }
      return;
    }

    // Sign out.
    if (req.method === 'POST' && pathname === '/gateway/admin/logout') {
      if (!originIsAllowed(req)) {
        sendJson(res, 403, {
          success: false,
          message: 'Request origin not allowed.',
        });
        return;
      }

      const token = getCookie(req, 'eithermall_admin_session');
      if (token) sessions.delete(token);

      clearSessionCookie(res);
      sendJson(res, 200, { success: true });
      return;
    }

    // Report whether setup and login are needed.
    if (req.method === 'GET' && pathname === '/gateway/admin/status') {
      sendJson(res, 200, {
        success: true,
        setupRequired: !adminConfig,
        authenticated: Boolean(getSession(req)),
      });
      return;
    }

    // Every remaining terminal-list or decision endpoint requires login.
    const protectedRoute =
      pathname === '/gateway/terminals/pending' ||
      pathname === '/gateway/terminals/all' ||
      /^\/gateway\/terminals\/[^/]+\/(approve|reject)$/.test(pathname);

    if (protectedRoute) {
      if (!getSession(req)) {
        sendJson(res, 401, {
          success: false,
          message: 'Administrator login is required.',
        });
        return;
      }

      if (req.method !== 'GET' && !originIsAllowed(req)) {
        sendJson(res, 403, {
          success: false,
          message: 'Request origin not allowed.',
        });
        return;
      }
    }

    // List pending terminals; no longer public.
    if (req.method === 'GET' && pathname === '/gateway/terminals/pending') {
      sendJson(res, 200, {
        success: true,
        count: listPending().length,
        terminals: listPending(),
      });
      return;
    }

    // List all registered terminals; administrator login required.
    if (req.method === 'GET' && pathname === '/gateway/terminals/all') {
      sendJson(res, 200, {
        success: true,
        count: listAllTerminals().length,
        terminals: listAllTerminals(),
      });
      return;
    }

    // Approve or reject a pending registration.
    const decisionMatch = pathname.match(
      /^\/gateway\/terminals\/([^/]+)\/(approve|reject)$/
    );

    if (req.method === 'POST' && decisionMatch) {
      const requestId = decodeURIComponent(decisionMatch[1]);
      const decision = decisionMatch[2];
      const terminal = registeredTerminals.get(requestId);

      if (!terminal) {
        sendJson(res, 404, {
          success: false,
          message: 'Registration request not found.',
        });
        return;
      }

      if (terminal.status !== 'PENDING_APPROVAL') {
        sendJson(res, 409, {
          success: false,
          status: terminal.status,
          message: 'This request has already been decided.',
        });
        return;
      }

      const previous = { ...terminal };

      terminal.status = decision === 'approve' ? 'APPROVED' : 'REJECTED';
      terminal.decidedAt = new Date().toISOString();

      try {
        saveRegistrations();
      } catch (error) {
        registeredTerminals.set(requestId, previous);
        console.error('[Eithermall Gateway] Could not save decision:', error);

        sendJson(res, 500, {
          success: false,
          message: 'Could not save the decision. Please try again.',
        });
        return;
      }

      sendJson(res, 200, {
        success: true,
        requestId,
        terminalId: terminal.terminalId,
        status: terminal.status,
        message:
          decision === 'approve'
            ? 'Terminal registration approved.'
            : 'Terminal registration rejected.',
      });
      return;
    }

    // Let a client check its own registration status.
    if (req.method === 'GET' && pathname === '/gateway/terminals/status') {
      const terminalId = (requestUrl.searchParams.get('terminalId') || '').trim();

      if (!terminalId || terminalId.length > 200) {
        sendJson(res, 400, {
          success: false,
          message: 'A valid terminalId is required.',
        });
        return;
      }

      const terminal = Array.from(registeredTerminals.values()).find(
        item => item.terminalId === terminalId
      );

      if (!terminal) {
        sendJson(res, 404, {
          success: false,
          status: 'NOT_REGISTERED',
          message: 'This terminal has not registered with the gateway.',
        });
        return;
      }

      sendJson(res, 200, {
        success: true,
        terminalId: terminal.terminalId,
        status: terminal.status,
        message:
          terminal.status === 'APPROVED'
            ? 'Terminal is approved.'
            : terminal.status === 'PENDING_APPROVAL'
              ? 'Waiting for administrator approval.'
              : 'Terminal registration was rejected.',
      });
      return;
    }

    // Receive a terminal registration request.
    if (req.method === 'POST' && pathname === '/gateway/terminals/register') {
      try {
        const data = await readJsonBody(req, res);
        if (res.writableEnded) return;

        const terminalId =
          typeof data.terminalId === 'string' ? data.terminalId.trim() : '';
        const terminalName =
          typeof data.terminalName === 'string' ? data.terminalName.trim() : '';
        const forceRegistration = data.force === true;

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

        const existingPending = Array.from(registeredTerminals.entries()).find(
          ([, terminal]) =>
            terminal.terminalId === terminalId && terminal.status === 'PENDING_APPROVAL'
        );

        if (existingPending) {
          sendJson(res, 200, {
            success: true,
            requestId: existingPending[0],
            status: 'PENDING_APPROVAL',
            message: 'This terminal already has a pending request.',
          });
          return;
        }

        const existingApprovedEntry = Array.from(registeredTerminals.entries()).find(
          ([, terminal]) =>
            terminal.terminalId === terminalId && terminal.status === 'APPROVED'
        );

        if (existingApprovedEntry) {
          if (!forceRegistration) {
            sendJson(res, 409, {
              success: false,
              status: 'APPROVED',
              message: 'This terminal is already approved.',
            });
            return;
          }

          const [requestId, previousTerminal] = existingApprovedEntry;

          registeredTerminals.set(requestId, {
            ...previousTerminal,
            terminalId,
            terminalName,
            status: 'PENDING_APPROVAL',
            requestedAt: new Date().toISOString(),
          });

          try {
            saveRegistrations();
          } catch (error) {
            registeredTerminals.set(requestId, previousTerminal);

            console.error(
              '[Eithermall Gateway] Could not save forced registration request:',
              error
            );

            sendJson(res, 500, {
              success: false,
              message: 'Could not save the registration request.',
            });
            return;
          }

          sendJson(res, 202, {
            success: true,
            requestId,
            status: 'PENDING_APPROVAL',
            message: 'Re-registration received; administrator approval is required.',
          });

          return;
        }

        const requestId = crypto.randomUUID();

        registeredTerminals.set(requestId, {
          terminalId,
          terminalName,
          status: 'PENDING_APPROVAL',
          requestedAt: new Date().toISOString(),
        });

        try {
          saveRegistrations();
        } catch (error) {
          registeredTerminals.delete(requestId);
          console.error('[Eithermall Gateway] Could not save request:', error);

          sendJson(res, 500, {
            success: false,
            message: 'Could not save the registration request.',
          });
          return;
        }

        sendJson(res, 202, {
          success: true,
          requestId,
          status: 'PENDING_APPROVAL',
          message: 'Registration received; administrator approval is required.',
        });
      } catch (error) {
        if (!res.writableEnded) {
          sendJson(res, 500, {
            success: false,
            message: 'Could not process the registration request.',
          });
        }
      }
      return;
    }

    // =========================================================
    // SHARED HELD ORDERS — APPROVED LAN TERMINALS
    // =========================================================

    // Retrieve all active shared held orders.
    if (req.method === 'GET' && pathname === '/gateway/held-orders') {
      const terminalId = (requestUrl.searchParams.get('terminalId') || '').trim();

      if (!isApprovedTerminal(terminalId)) {
        sendJson(res, 403, {
          success: false,
          message: 'Only approved terminals can access shared held orders.',
        });
        return;
      }

      sendJson(res, 200, {
        success: true,
        orders: heldOrders,
      });
      return;
    }

    // Publish or update a shared held order.
    if (req.method === 'POST' && pathname === '/gateway/held-orders') {
      try {
        const data = await readJsonBody(req, res, 1024 * 1024);

        if (res.writableEnded) return;

        const terminalId =
          typeof data.terminalId === 'string' ? data.terminalId.trim() : '';

        const order = data.order;

        if (!isApprovedTerminal(terminalId)) {
          sendJson(res, 403, {
            success: false,
            message: 'Only approved terminals can publish held orders.',
          });
          return;
        }

        if (!order || typeof order !== 'object' || Array.isArray(order)) {
          sendJson(res, 400, {
            success: false,
            message: 'A valid held order is required.',
          });
          return;
        }

        const orderId = typeof order.id === 'string' ? order.id.trim() : '';

        if (!orderId || orderId.length > 200) {
          sendJson(res, 400, {
            success: false,
            message: 'A valid held order ID is required.',
          });
          return;
        }

        const existingIndex = heldOrders.findIndex(item => item.id === orderId);

        // Never allow an offline copy to restore a deleted order.
        if (existingIndex >= 0 && heldOrders[existingIndex].status === 'DELETED') {
          sendJson(res, 409, {
            success: false,
            message: 'This held order has already been deleted and cannot be restored.',
            orderId,
          });
          return;
        }

        // Check the version currently stored by the Gateway.
        const currentVersion =
          existingIndex >= 0
            ? Number.isInteger(heldOrders[existingIndex].version)
              ? heldOrders[existingIndex].version
              : 1
            : 0;

        const expectedVersion = data.expectedVersion;

        // Reject outdated updates.
        if (existingIndex >= 0 && expectedVersion !== currentVersion) {
          sendJson(res, 409, {
            success: false,
            conflict: true,
            message:
              'This order has been updated by another terminal. Please refresh it before editing.',
            orderId,
            currentVersion,
            currentOrder: heldOrders[existingIndex],
          });
          return;
        }

        const now = new Date().toISOString();

        const sharedOrder = {
          ...order,
          id: orderId,
          version: currentVersion + 1,
          originTerminalId: order.originTerminalId || terminalId,
          updatedByTerminalId: terminalId,
          updatedAt: now,
        };

        if (existingIndex >= 0) {
          heldOrders[existingIndex] = sharedOrder;
        } else {
          heldOrders.push(sharedOrder);
        }

        try {
          saveJsonFile(heldOrdersFile, heldOrders);
        } catch (error) {
          console.error('[Eithermall Gateway] Could not save held order:', error);

          sendJson(res, 500, {
            success: false,
            message: 'Could not save the shared held order.',
          });
          return;
        }

        sendJson(res, 200, {
          success: true,
          order: sharedOrder,
        });
      } catch (error) {
        if (!res.writableEnded) {
          sendJson(res, 500, {
            success: false,
            message: 'Could not publish the held order.',
          });
        }
      }

      return;
    }

    // Remove a shared held order.
    if (req.method === 'DELETE' && pathname === '/gateway/held-orders') {
      const terminalId = (requestUrl.searchParams.get('terminalId') || '').trim();
      const orderId = (requestUrl.searchParams.get('orderId') || '').trim();

      if (!isApprovedTerminal(terminalId)) {
        sendJson(res, 403, {
          success: false,
          message: 'Only approved terminals can remove shared held orders.',
        });
        return;
      }

      if (!orderId || orderId.length > 200) {
        sendJson(res, 400, {
          success: false,
          message: 'A valid held order ID is required.',
        });
        return;
      }

      const existingIndex = heldOrders.findIndex(item => item.id === orderId);

      const previousOrder = existingIndex >= 0 ? { ...heldOrders[existingIndex] } : null;

      // Make repeated deletion requests safe and idempotent.
      if (previousOrder?.status === 'DELETED') {
        sendJson(res, 200, {
          success: true,
          message: 'Shared held order was already removed.',
          orderId,
          version: previousOrder.version,
        });
        return;
      }

      const deletedAt = new Date().toISOString();

      const deletedOrder = {
        ...(previousOrder || {}),
        id: orderId,
        status: 'DELETED',
        deletedAt,
        deletedByTerminalId: terminalId,
        originTerminalId: previousOrder?.originTerminalId || terminalId,
        updatedAt: deletedAt,
        version: (Number(previousOrder?.version) || 0) + 1,
      };

      if (existingIndex >= 0) {
        heldOrders[existingIndex] = deletedOrder;
      } else {
        heldOrders.push(deletedOrder);
      }

      try {
        saveJsonFile(heldOrdersFile, heldOrders);
      } catch (error) {
        if (existingIndex >= 0) {
          heldOrders[existingIndex] = previousOrder;
        } else {
          heldOrders.pop();
        }

        console.error('[Eithermall Gateway] Could not remove held order:', error);

        sendJson(res, 500, {
          success: false,
          message: 'Could not remove the shared held order.',
        });
        return;
      }

      sendJson(res, 200, {
        success: true,
        message: 'Shared held order removed.',
        orderId,
      });
      return;
    }

    sendJson(res, 404, {
      success: false,
      message: 'Gateway endpoint not found.',
    });
  });

  gatewayServer.on('error', error => {
    console.error('[Eithermall Gateway] Server error:', error);
  });

  gatewayServer.listen(port, '0.0.0.0', () => {
    console.log(`[Eithermall Gateway] Listening on port ${port}`);
    console.log(`[Eithermall Gateway] Storage: ${storageDirectory}`);
    console.log(`[Eithermall Gateway] Approval page: http://localhost:${port}/approval`);
  });

  server = gatewayServer;
  return server;
}

function stopGateway() {
  if (!server) return;

  const currentServer = server;
  server = null;
  sessions.clear();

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
