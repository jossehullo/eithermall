import React, { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import Settings from './Settings';
import { syncPendingSales } from './services/syncService';
import { buildReceiptHtml } from './components/Receipt';

type PackagingOption = {
  name: string;
  piecesPerUnit: number;
  buyingPrice?: number;
  sellingPrice?: number;
  price?: number;
  defaultForSale?: boolean;
  sellable?: boolean;
};

type Product = {
  _id?: string;
  id?: number | string;
  name: string;
  createdAt?: string;
  sku: string;
  barcode?: string;
  qty: number;
  unit: string;
  price: number;
  discount: number;
  packagingOptions?: PackagingOption[];
};

type CashSession = {
  _id: string;
  businessDate: string;
  openingFloat: number;
  status: 'OPEN' | 'CLOSED';
  openedBy?: {
    username?: string;
    email?: string;
  };
  openedAt?: string;
  closedAt?: string | null;
};

type PaymentMethod = {
  id: string;
  name: string;
  type: string;
  enabled: boolean;
  amount: string;
  displayOrder?: number;
};

type POSCustomer = {
  _id: string;
  customerCode: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  creditAllowed?: boolean;
  creditLimit?: number;
  currentBalance?: number;
  active?: boolean;
};

type HeldOrder = {
  id: string;
  items: Product[];
  total: number;
  createdAt: string;

  // Preserve payment information when resuming.
  payments?: PaymentMethod[];

  // Preserve the customer search text.
  customerSearch?: string;

  // Customer record association.
  customerId?: string;
  customer?: POSCustomer | null;
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://192.168.100.7:5000/api';

async function getCashSessionFromServer(
  token: string,
  date?: string
): Promise<CashSession | null> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';

  const response = await fetch(`${API_BASE_URL}/cash-sessions${query}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || 'Failed to load cash session.');
  }

  return data.session || null;
}

const productsFallback: Product[] = [
  {
    id: 1,
    name: 'Coca Cola 500ml',
    sku: 'CC500',
    qty: 1,
    unit: 'Pcs',
    price: 100,
    discount: 0,
  },
  {
    id: 2,
    name: 'Bread 400g',
    sku: 'BR400',
    qty: 1,
    unit: 'Pcs',
    price: 120,
    discount: 0,
  },
];

const initialPayments: PaymentMethod[] = [
  {
    id: 'cash',
    name: 'CASH',
    type: 'cash',
    enabled: true,
    amount: '',
  },
  {
    id: 'equity',
    name: 'EQUITY',
    type: 'bank',
    enabled: true,
    amount: '',
  },
  {
    id: 'kcb',
    name: 'KCB',
    type: 'bank',
    enabled: true,
    amount: '',
  },
];
const Icon = ({
  children,
  size = 22,
  stroke = 2,
}: {
  children: React.ReactNode;
  size?: number;
  stroke?: number;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

function SearchIcon() {
  return (
    <Icon>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Icon>
  );
}

function CloseIcon() {
  return (
    <Icon size={19}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}

function EyeIcon() {
  return (
    <Icon size={20} stroke={2}>
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </Icon>
  );
}

function EyeOffIcon() {
  return (
    <Icon size={20} stroke={2}>
      <path d="m3 3 18 18" />
      <path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6 0 9.5 6 9.5 6a16.7 16.7 0 0 1-3.1 3.9" />
      <path d="M6.2 6.2C3.8 7.8 2.5 12 2.5 12s3.5 6 9.5 6c1.2 0 2.3-.2 3.3-.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </Icon>
  );
}

function MenuIcon() {
  return (
    <Icon size={28} stroke={2.2}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </Icon>
  );
}

function SyncIcon() {
  return (
    <Icon size={21} stroke={2.1}>
      <path d="M20 11a8 8 0 0 0-14.8-4L4 9" />
      <path d="M4 5v4h4" />
      <path d="M4 13a8 8 0 0 0 14.8 4L20 15" />
      <path d="M20 19v-4h-4" />
    </Icon>
  );
}

function BookmarkIcon() {
  return (
    <Icon size={22}>
      <path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-3.7L6 21V4.5Z" />
    </Icon>
  );
}

function ListIcon() {
  return (
    <Icon size={23}>
      <path d="M8 6h12M8 12h12M8 18h12" />
      <path d="M4 6h.01M4 12h.01M4 18h.01" strokeWidth={4} />
    </Icon>
  );
}

function CheckIcon() {
  return (
    <Icon size={24} stroke={2.7}>
      <path d="m5 12 4 4L19 6" />
    </Icon>
  );
}

function App() {
  /* =========================================================
     UI STATE
     ========================================================= */

  const [salesSelectedDate, setSalesSelectedDate] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  });

  const [menuOpen, setMenuOpen] = useState(false);

  const [terminalId, setTerminalId] = useState('Loading...');
  const [registrationLoading, setRegistrationLoading] = useState(false);
  const [registrationStatus, setRegistrationStatus] = useState('');

  async function handleReregisterTerminal(): Promise<{
    success: boolean;
    status?: string | null;
    message: string;
  }> {
    const api = (window as any).electronAPI;

    try {
      setRegistrationLoading(true);
      setRegistrationStatus('Checking Gateway registration...');

      const config = await api.getGatewayConfig();

      if (!config || config.runGateway) {
        const message =
          'This workstation is the Gateway host or its Gateway configuration is unavailable.';
        setRegistrationStatus(message);
        return { success: false, status: null, message };
      }

      if (!config.gatewayAddress?.trim()) {
        const message = 'Gateway address is not configured.';
        setRegistrationStatus(message);
        return { success: false, status: null, message };
      }

      const result = await api.registerTerminal(
        `POS ${String(terminalId).slice(0, 8)}`,
        true
      );

      if (result?.success) {
        const message =
          result.message || `Registration status: ${result.status || 'Submitted'}`;

        setRegistrationStatus(message);

        return {
          success: true,
          status: result.status || null,
          message,
        };
      }

      const message =
        result?.message || 'Registration request failed. Check the Gateway connection.';

      setRegistrationStatus(message);

      return {
        success: false,
        status: result?.status || null,
        message,
      };
    } catch (error) {
      console.error('[POS Registration] Manual registration failed:', error);

      const message = 'Could not contact the Gateway. Check the network connection.';

      setRegistrationStatus(message);

      return { success: false, status: null, message };
    } finally {
      setRegistrationLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadTerminalId() {
      try {
        const id = await (window as any).electronAPI.getTerminalId();

        if (!cancelled) {
          setTerminalId(id || 'Unavailable');
        }
      } catch (error) {
        console.error('Could not load terminal ID:', error);

        if (!cancelled) {
          setTerminalId('Unavailable');
        }
      }
    }

    loadTerminalId();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let registrationTimer: number | undefined;
    let statusTimer: number | undefined;

    let registrationInFlight = false;
    let statusInFlight = false;
    let registrationAccepted = false;
    let terminalDecisionReached = false;
    let retryDelay = 5000;

    const api = (window as any).electronAPI;

    function scheduleRegistrationRetry() {
      if (
        cancelled ||
        terminalDecisionReached ||
        registrationAccepted ||
        registrationTimer !== undefined
      ) {
        return;
      }

      registrationTimer = window.setTimeout(() => {
        registrationTimer = undefined;
        retryDelay = Math.min(retryDelay * 2, 60000);
        runRegistrationCycle();
      }, retryDelay);
    }

    function scheduleStatusCheck() {
      if (cancelled || terminalDecisionReached || statusTimer !== undefined) {
        return;
      }

      statusTimer = window.setTimeout(() => {
        statusTimer = undefined;
        checkTerminalStatus();
      }, 10000);
    }

    async function checkTerminalStatus() {
      if (cancelled || statusInFlight || terminalDecisionReached) {
        return;
      }

      statusInFlight = true;

      try {
        const result = await api.checkTerminalStatus();

        if (cancelled) return;

        if (result?.success) {
          console.log(
            '[POS Registration] Terminal status:',
            result.status,
            result.message || ''
          );

          if (result.status === 'APPROVED') {
            terminalDecisionReached = true;
            console.log('[POS Registration] Terminal approved.');
            return;
          }

          if (result.status === 'REJECTED') {
            terminalDecisionReached = true;
            console.warn('[POS Registration] Terminal rejected.');
            return;
          }
        } else {
          console.warn(
            '[POS Registration] Status check failed:',
            result?.message || 'Unknown gateway response'
          );
        }
      } catch (error) {
        if (!cancelled) {
          console.warn('[POS Registration] Could not check approval status.', error);
        }
      } finally {
        statusInFlight = false;
      }

      scheduleStatusCheck();
    }

    async function runRegistrationCycle() {
      if (cancelled || registrationInFlight || registrationAccepted) {
        return;
      }

      registrationInFlight = true;

      try {
        const config = await api.getGatewayConfig();

        if (cancelled || !config || config.runGateway) {
          return;
        }

        if (!config.gatewayAddress?.trim()) {
          console.warn('[POS Registration] Gateway address is not configured.');
          return;
        }

        const terminalId = await api.getTerminalId();

        if (cancelled) return;

        const result = await api.registerTerminal(
          `POS ${String(terminalId).slice(0, 8)}`
        );
        if (cancelled) return;

        if (result?.success) {
          registrationAccepted = true;
          retryDelay = 5000;

          console.log(
            '[POS Registration] Registration response:',
            result.status || 'Submitted',
            result.message || ''
          );

          await checkTerminalStatus();
          return;
        }

        console.warn(
          '[POS Registration] Registration failed:',
          result?.message || 'Unknown gateway response'
        );
      } catch (error) {
        if (!cancelled) {
          console.warn('[POS Registration] Gateway unavailable; will retry.', error);
        }
      } finally {
        registrationInFlight = false;
      }

      scheduleRegistrationRetry();
    }

    runRegistrationCycle();

    return () => {
      cancelled = true;

      if (registrationTimer !== undefined) {
        window.clearTimeout(registrationTimer);
      }

      if (statusTimer !== undefined) {
        window.clearTimeout(statusTimer);
      }
    };
  }, []);

  const [invoiceItems, setInvoiceItems] = useState<Product[]>([]);

  const [allProducts, setAllProducts] = useState<Product[]>(productsFallback);

  const [productSearch, setProductSearch] = useState('');
  const [selectedProductIndex, setSelectedProductIndex] = useState(0);
  const productSearchRef = useRef<HTMLInputElement>(null);
  const searchResultsRef = useRef<HTMLDivElement>(null);
  const cashierPinRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handlePOSKeyboardShortcuts(event: KeyboardEvent) {
      // F1: Focus the first enabled payment amount field
      if (event.key === 'F1') {
        event.preventDefault();

        const paymentInput =
          document.querySelector<HTMLInputElement>('.payment-row input');

        paymentInput?.focus();
        paymentInput?.select();
        return;
      }

      // Ctrl + S: Focus product search
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();

        productSearchRef.current?.focus();
        productSearchRef.current?.select();
      }
    }

    window.addEventListener('keydown', handlePOSKeyboardShortcuts);

    return () => {
      window.removeEventListener('keydown', handlePOSKeyboardShortcuts);
    };
  }, []);

  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedPOSCustomer, setSelectedPOSCustomer] = useState<POSCustomer | null>(
    null
  );

  const [showPOSCustomerResults, setShowPOSCustomerResults] = useState(false);
  const [cashierPin, setCashierPin] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);
  const [showCashierPin, setShowCashierPin] = useState(false);

  /*
   * POS SESSION
   *
   * This is the person who opened the workstation/session.
   * It is NOT necessarily the cashier completing every sale.
   */
  const [sessionPin, setSessionPin] = useState('');

  const [posToken, setPosToken] = useState(
    () => sessionStorage.getItem('eithermall_pos_token') || ''
  );

  const [isOfflinePosSession, setIsOfflinePosSession] = useState(
    () => sessionStorage.getItem('eithermall_pos_offline_session') === 'true'
  );

  // Prevent multiple simultaneous refresh requests.
  const refreshInFlightRef = useRef(false);

  // Remembers the previous server connection state.
  const previousServerOnlineRef = useRef<boolean | null>(null);

  // Exchange the securely stored refresh credential for new POS tokens.
  async function refreshPosSession(): Promise<boolean> {
    if (refreshInFlightRef.current) {
      return false;
    }

    refreshInFlightRef.current = true;

    try {
      const api = (window as any).electronAPI;

      // Retrieve the encrypted credential through Electron.
      const refreshToken = await api.getRefreshToken();

      if (!refreshToken) {
        console.warn('[POS Auth] No stored refresh credential available.');
        return false;
      }

      if (!terminalId || terminalId === 'Loading...' || terminalId === 'Unavailable') {
        console.warn('[POS Auth] Terminal ID is not ready.');
        return false;
      }

      const response = await fetch(`${API_BASE_URL}/auth/pos-refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          refreshToken,
          terminalId,
        }),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          await api.clearRefreshToken();
          console.warn(
            '[POS Auth] Refresh session is invalid. Online login is required.'
          );
        } else {
          console.warn('[POS Auth] Refresh request failed:', data.message);
        }

        return false;
      }

      if (!data.token || !data.refreshToken) {
        console.warn('[POS Auth] Server returned incomplete refresh credentials.');
        return false;
      }

      // Save the rotated refresh credential securely.
      const saveResult = await api.saveRefreshToken(data.refreshToken);

      if (!saveResult?.success) {
        console.error(
          '[POS Auth] New refresh credential could not be saved securely:',
          saveResult?.message
        );
      }

      // Restore the normal POS access token.
      setPosToken(data.token);
      setIsOfflinePosSession(false);

      sessionStorage.setItem('eithermall_pos_token', data.token);
      sessionStorage.removeItem('eithermall_pos_offline_session');

      console.log('[POS Auth] POS session successfully refreshed.');

      return true;
    } catch (error) {
      console.warn('[POS Auth] Automatic session refresh failed:', error);
      return false;
    } finally {
      refreshInFlightRef.current = false;
    }
  }

  useEffect(() => {
    if (!posToken) {
      setCashSession(null);
      return;
    }

    let cancelled = false;

    async function loadCashSession() {
      setCashSessionLoading(true);

      try {
        const session = await getCashSessionFromServer(posToken);

        if (!cancelled) {
          setCashSession(session);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to load shared cash session:', error);
          setMessage('Unable to load shared till status.');
        }
      } finally {
        if (!cancelled) {
          setCashSessionLoading(false);
        }
      }
    }

    loadCashSession();

    return () => {
      cancelled = true;
    };
  }, [posToken]);
  /*
   * CURRENT CASHIER
   *
   * This is deliberately separate from the session owner.
   * A different staff member can enter their PIN for each sale.
   */
  const [, setCashierName] = useState('');

  const [cashierUsername, setCashierUsername] = useState('');
  const [, setAuthenticatedCashier] = useState<{
    id: string;
    username: string;
    displayName?: string;
    role?: string;
    isAdmin?: boolean;
    permissions?: string[];
  } | null>(null);

  const [authenticating, setAuthenticating] = useState(false);

  const [payments, setPayments] = useState<PaymentMethod[]>(initialPayments);

  const [showOutsourced, setShowOutsourced] = useState(false);

  const [outsourcedName, setOutsourcedName] = useState('');
  const [outsourcedBuyingPrice, setOutsourcedBuyingPrice] = useState('');
  const [outsourcedSellingPrice, setOutsourcedSellingPrice] = useState('');
  const [outsourcedQuantity, setOutsourcedQuantity] = useState('1');
  const [outsourcedUnit, setOutsourcedUnit] = useState('Pcs');

  const [showHeldOrders, setShowHeldOrders] = useState(false);

  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);

  // Hold Orders window
  const [heldOrdersView, setHeldOrdersView] = useState<'list' | 'tiles'>('list');

  const [heldOrderSearch, setHeldOrderSearch] = useState('');
  const [heldOrderSort, setHeldOrderSort] = useState<
    'newest' | 'oldest' | 'highest' | 'lowest'
  >('newest');
  const [heldOrderCustomerFilter, setHeldOrderCustomerFilter] = useState('all');

  const [selectedHeldOrder, setSelectedHeldOrder] = useState<HeldOrder | null>(null);

  const [customerResults, setCustomerResults] = useState<POSCustomer[]>([]);

  const [, setCustomerSearchText] = useState('');

  const [selectedHoldCustomer] = useState<POSCustomer | null>(null);

  const [, setCustomerLoading] = useState(false);

  // Identifies the held order currently being resumed.
  const [activeHeldOrderId, setActiveHeldOrderId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadHeldOrders() {
      try {
        const savedOrders = await (window as any).electronAPI.getHeldOrders();

        if (!cancelled) {
          setHeldOrders(Array.isArray(savedOrders) ? savedOrders : []);
        }
      } catch (error) {
        console.error('Failed to load held orders:', error);
      }
    }

    loadHeldOrders();

    return () => {
      cancelled = true;
    };
  }, []);

  // Automatically refresh shared held orders every 2 seconds
  // while the Orders on Hold window is open.
  useEffect(() => {
    if (!showHeldOrders) return;

    let cancelled = false;
    let refreshInProgress = false;

    async function refreshHeldOrders() {
      if (cancelled || refreshInProgress) return;

      refreshInProgress = true;

      try {
        const savedOrders = await (window as any).electronAPI.getHeldOrders();

        if (!cancelled) {
          setHeldOrders(Array.isArray(savedOrders) ? savedOrders : []);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Automatic held-orders refresh failed:', error);
        }
      } finally {
        refreshInProgress = false;
      }
    }

    const refreshTimer = window.setInterval(() => {
      void refreshHeldOrders();
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(refreshTimer);
    };
  }, [showHeldOrders]);

  type CashSession = {
    _id: string;
    businessDate: string;
    openingFloat: number;
    status: 'OPEN' | 'CLOSED';
    openedBy?: {
      username?: string;
      email?: string;
    };
    openedAt?: string;
    closedAt?: string | null;
  };

  const [cashSession, setCashSession] = useState<CashSession | null>(null);
  const [cashSessionLoading, setCashSessionLoading] = useState(false);
  const [showStartFloat, setShowStartFloat] = useState(false);
  const [openingFloat, setOpeningFloat] = useState('');

  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'info' | 'success' | 'error'>('info');

  // Automatically dismiss POS notifications after four seconds.
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 4000);
    return () => window.clearTimeout(timer);
  }, [message, messageType]);

  const [syncing, setSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [autoPrintEnabled, setAutoPrintEnabled] = useState(
    () => localStorage.getItem('eithermall_auto_print') !== 'false'
  );

  useEffect(() => {
    localStorage.setItem('eithermall_auto_print', String(autoPrintEnabled));
  }, [autoPrintEnabled]);

  const [productSyncStatus, setProductSyncStatus] = useState('Ready');
  const [offlineSalesSyncStatus, setOfflineSalesSyncStatus] = useState('Ready');
  const [offlineSalesSyncResult, setOfflineSalesSyncResult] = useState({
    synced: 0,
    failed: 0,
  });

  const [activeView, setActiveView] = useState<
    'sale' | 'sales' | 'customers' | 'receipts' | 'settings'
  >('sale');

  const [salesHistory, setSalesHistory] = useState<any[]>([]);
  const [salesLoading, setSalesLoading] = useState(false);
  const [salesError, setSalesError] = useState('');
  const [salesLastUpdated, setSalesLastUpdated] = useState<Date | null>(null);
  const [editingSale, setEditingSale] = useState<any | null>(null);
  const [saleBeingEdited, setSaleBeingEdited] = useState<any | null>(null);
  const [savingSale, setSavingSale] = useState(false);

  function getSaleDetails(sale: any) {
    let payload = sale?.payload;

    if (typeof payload === 'string') {
      try {
        payload = JSON.parse(payload);
      } catch {
        payload = {};
      }
    }

    payload = payload || {};

    const items = Array.isArray(sale?.items)
      ? sale.items
      : Array.isArray(payload.items)
        ? payload.items
        : [];

    const payments = Array.isArray(sale?.payments)
      ? sale.payments
      : Array.isArray(payload.payments)
        ? payload.payments
        : [];

    return { payload, items, payments };
  }

  function startEditingSale(sale: any) {
    const { payload, items } = getSaleDetails(sale);
    const savedPayments = getSaleDetails(sale).payments;

    const isSynced =
      sale.syncStatus === 'SYNCED' ||
      sale.sync_status === 'SYNCED' ||
      Boolean(sale.server_id) ||
      (Boolean(sale._id) &&
        !String(sale._id).startsWith('OFFLINE-') &&
        sale.status !== 'WAITING TO SYNC');

    if (!isOnline && isSynced) {
      setMessage('This sale is synchronized. Reconnect to the server to edit it.');
      setMessageType('error');
      return;
    }

    if (
      isOnline &&
      !isSynced &&
      (sale.sync_status === 'PENDING' || sale.status === 'WAITING TO SYNC')
    ) {
      // Pending offline invoices must be edited through the local queue, not the server API.
    }

    const mappedItems: Product[] = items.map((item: any, index: number) => {
      const productId =
        item.product?._id ||
        item.product?.id ||
        item.product ||
        item.product_id ||
        item.productId ||
        item.id ||
        `sale-item-${index}`;
      const matchedProduct = allProducts.find(
        product => String(product.id ?? product._id) === String(productId)
      );
      const quantity = Number(item.quantity ?? item.qty ?? 1);
      const unit = String(item.unit || matchedProduct?.unit || 'Pcs');
      const price = Number(item.sellingPrice ?? item.selling_price ?? item.price ?? 0);

      return {
        ...(matchedProduct || {}),
        _id: String(productId),
        id: productId,
        name:
          item.product_name ||
          item.productName ||
          item.product?.name ||
          item.name ||
          matchedProduct?.name ||
          'Product',
        sku: item.product?.sku || item.sku || matchedProduct?.sku || '',
        barcode: item.product?.barcode || matchedProduct?.barcode || '',
        qty: quantity,
        unit,
        price,
        discount: Number(item.discount || 0),
        packagingOptions: matchedProduct?.packagingOptions || [],
      };
    });

    const paymentRows: PaymentMethod[] = payments.map(configured => {
      const saved = savedPayments.find((payment: any) => {
        const savedId = String(
          payment.methodId || payment.method?._id || payment.id || ''
        );
        const savedName = String(
          payment.methodName || payment.name || payment.method?.name || ''
        ).toLowerCase();
        return savedId === configured.id || savedName === configured.name.toLowerCase();
      });
      return {
        ...configured,
        enabled: true,
        amount: saved ? String(Number(saved.amount || 0)) : '',
      };
    });

    // Keep saved payment methods not present in the currently configured list.
    savedPayments.forEach((saved: any, index: number) => {
      const savedName = String(
        saved.methodName || saved.name || saved.method?.name || 'PAYMENT'
      );
      const savedId = String(
        saved.methodId || saved.method?._id || saved.id || `saved-${index}`
      );
      const alreadyIncluded = paymentRows.some(
        method =>
          method.id === savedId || method.name.toLowerCase() === savedName.toLowerCase()
      );
      if (!alreadyIncluded) {
        paymentRows.push({
          id: savedId,
          name: savedName.toUpperCase(),
          type: String(
            saved.methodType || saved.type || saved.method?.type || savedName
          ).toLowerCase(),
          enabled: true,
          amount: String(Number(saved.amount || 0)),
        });
      }
    });

    setSaleBeingEdited({
      ...sale,
      localSaleId: sale.localSaleId || sale.id || (sale.server_id ? null : undefined),
      isSynced,
      originalPayload: payload,
    });
    const savedOutsourcedItems = Array.isArray(sale.outsourcedItems)
      ? sale.outsourcedItems
      : Array.isArray(payload.outsourcedItems)
        ? payload.outsourcedItems
        : [];

    const mappedOutsourcedItems: Product[] = savedOutsourcedItems.map(
      (item: any, index: number) =>
        ({
          id: String(item._id || `OUTSOURCED-EDIT-${index}-${Date.now()}`),
          name: String(item.name || 'Outsourced Item'),
          sku: '',
          qty: Number(item.quantity || 1),
          unit: String(item.unit || 'Pcs'),
          price: Number(item.sellingPrice || 0),
          discount: Number(item.discount || 0),
          packagingOptions: [],
          outsourced: true,
          buyingPrice: Number(item.buyingPrice || 0),
        }) as Product
    );

    setInvoiceItems([...mappedItems, ...mappedOutsourcedItems]);

    setPayments(paymentRows);
    setCustomerSearch(
      sale.customer?.name ||
        sale.customerName ||
        sale.customer_name ||
        payload.customer?.name ||
        ''
    );
    setCashierPin('');
    setProductSearch('');
    setEditingSale(null);
    setActiveView('sale');
    setMessage(`Editing sale ${sale.invoiceNumber || sale.invoice_number || ''}`.trim());
    setMessageType('info');
  }

  function cancelSaleEdit() {
    setSaleBeingEdited(null);
    setInvoiceItems([]);
    setPayments(current => current.map(payment => ({ ...payment, amount: '' })));
    setCustomerSearch('');
    setCashierPin('');
    setProductSearch('');
    setMessage('Sale edit cancelled. No changes were saved.');
    setMessageType('info');
    setActiveView('sales');
  }

  async function printSaleReceipt(
    sale: any,
    payload: any,
    items: any[],
    payments: any[],
    isReprint = false
  ): Promise<boolean> {
    try {
      const printerSettings = await (window as any).electronAPI.getPrinterSettings();

      if (!printerSettings?.enabled) {
        if (isReprint) {
          window.alert('Receipt printing is disabled in Printer Setup.');
        } else {
          setMessage('Sale saved, but receipt printing is disabled in Printer Setup.');
          setMessageType('info');
        }
        return false;
      }

      if (!printerSettings.printerName) {
        if (isReprint) {
          window.alert('Please select and save a default receipt printer in Settings.');
        } else {
          setMessage('Sale saved, but no receipt printer is selected in Printer Setup.');
          setMessageType('info');
        }
        return false;
      }

      // Load the latest Business Settings, or use the saved local copy when offline.
      let businessSettings: any = null;

      try {
        const response = await fetch(`${API_BASE_URL}/business-settings`, {
          signal: AbortSignal.timeout(5000),
        });

        const result = await response.json();

        if (!response.ok || !result.success || !result.settings) {
          throw new Error(result.message || 'Could not load Business Settings.');
        }

        businessSettings = result.settings;

        localStorage.setItem(
          'eithermall_business_settings_cache',
          JSON.stringify(businessSettings)
        );
      } catch (error) {
        console.warn('[Receipt] Using cached Business Settings:', error);

        try {
          const cachedSettings = localStorage.getItem(
            'eithermall_business_settings_cache'
          );

          businessSettings = cachedSettings ? JSON.parse(cachedSettings) : {};
        } catch {
          businessSettings = {};
        }
      }

      // Combine business information with the local printer configuration.
      const settings = {
        ...printerSettings,
        shopName: businessSettings.businessName || '',
        shopAddress: businessSettings.address || '',
        phoneNumber: businessSettings.phone || '',
        email: businessSettings.email || '',
        kraPin: businessSettings.kraPin || '',
        receiptFooter: businessSettings.receiptFooter || '',
        paperSize: businessSettings.paperSize || printerSettings.paperSize || '80mm',
      };

      const outsourcedItems = Array.isArray(sale?.outsourcedItems)
        ? sale.outsourcedItems
        : Array.isArray(payload?.outsourcedItems)
          ? payload.outsourcedItems
          : [];

      const receiptItems = [
        ...items,
        ...outsourcedItems.map((item: any) => ({
          ...item,
          name: item.name || 'Outsourced Item',
          quantity: Number(item.quantity ?? item.qty ?? 0),
          unit: item.unit || 'Pcs',
          sellingPrice: Number(
            item.sellingPrice ?? item.selling_price ?? item.price ?? 0
          ),
          discount: Number(item.discount || 0),
        })),
      ];

      const receiptHtml = buildReceiptHtml({
        sale,
        payload,
        items: receiptItems,
        payments,
        settings,
        isReprint,
      });

      const result = await (window as any).electronAPI.printReceipt(
        receiptHtml,
        settings.printerName,
        settings.paperSize || '80mm'
      );

      if (!result?.success) {
        const errorMessage =
          result?.error || 'Receipt printing failed. Check the selected printer.';

        if (isReprint) {
          window.alert(errorMessage);
        } else {
          setMessage(`Sale saved, but ${errorMessage}`);
          setMessageType('info');
        }

        return false;
      }

      return true;
    } catch (error) {
      console.error('Receipt printing failed:', error);

      if (isReprint) {
        window.alert('Unable to print receipt. Please check Printer Setup.');
      } else {
        setMessage('Sale saved, but receipt printing could not be completed.');
        setMessageType('info');
      }

      return false;
    }
  }

  async function reprintSaleReceipt(sale: any) {
    const { payload, items, payments } = getSaleDetails(sale);

    await printSaleReceipt(sale, payload, items, payments, true);
  }

  const filteredSalesHistory = salesHistory.filter((sale: any) => {
    if (!sale.createdAt) return false;

    const saleDate = new Date(sale.createdAt);

    if (Number.isNaN(saleDate.getTime())) return false;

    const year = saleDate.getFullYear();
    const month = String(saleDate.getMonth() + 1).padStart(2, '0');
    const day = String(saleDate.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}` === salesSelectedDate;
  });

  async function loadSalesHistory() {
    try {
      setSalesLoading(true);
      setSalesError('');

      const selectedDate = salesSelectedDate;

      // 1. Always load locally cached sales first.
      // This works whether the POS is online or offline.
      const localSales = await (window as any).electronAPI.getLocalSalesHistory(
        selectedDate
      );

      const mappedLocalSales = (Array.isArray(localSales) ? localSales : []).map(
        (sale: any) => ({
          ...sale,
          _id: sale.server_id || sale.id,
          invoiceNumber: sale.invoice_number,
          createdAt: sale.created_at,
          cashierName: sale.cashier_username,
          totalAmount: sale.total_amount,
          status: sale.sync_status === 'SYNCED' ? 'SYNCED' : 'WAITING TO SYNC',
          syncStatus: sale.sync_status,
        })
      );

      // Display the local history immediately.
      setSalesHistory(mappedLocalSales);
      setSalesLastUpdated(new Date());

      // 2. Do not request server history without an authenticated
      // server POS token or when there is no internet connection.
      if (!navigator.onLine || !posToken) {
        return;
      }

      // 3. Fetch the latest sales from the server.
      const response = await fetch(
        `${API_BASE_URL}/sales/pos-history?date=${encodeURIComponent(selectedDate)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${posToken}`,
          },
          cache: 'no-store',
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message || `Unable to load sales (HTTP ${response.status}).`
        );
      }

      if (!Array.isArray(data)) {
        throw new Error('The server returned an unexpected sales response.');
      }

      const serverSales = data.map((sale: any) => ({
        ...sale,
        syncStatus: 'SYNCED',
      }));

      // 4. Cache the server sales locally for future offline access.
      try {
        await (window as any).electronAPI.cacheServerSales(serverSales);
      } catch (cacheError) {
        console.error('Failed to cache server sales locally:', cacheError);
      }

      // 5. Keep locally queued sales that have not reached the server.
      const serverSaleIds = new Set(
        serverSales.map((sale: any) => String(sale._id || sale.id || ''))
      );

      const pendingLocalSales = mappedLocalSales.filter((sale: any) => {
        if (sale.sync_status === 'SYNCED' || sale.server_id) {
          return false;
        }

        const localId = String(sale._id || sale.id || '');

        return !serverSaleIds.has(localId);
      });

      setSalesHistory([...pendingLocalSales, ...serverSales]);
      setSalesLastUpdated(new Date());
    } catch (error) {
      console.error('POS sales history loading error:', error);

      setSalesError(
        error instanceof Error ? error.message : 'Unable to load sales history.'
      );
    } finally {
      setSalesLoading(false);
    }
  }

  useEffect(() => {
    if (activeView !== 'sales' || (!posToken && !isOfflinePosSession)) {
      return;
    }

    void loadSalesHistory();

    const interval = window.setInterval(() => {
      void loadSalesHistory();
    }, 30000);

    return () => {
      window.clearInterval(interval);
    };
  }, [activeView, posToken, isOfflinePosSession, salesSelectedDate]);

  /* =========================================================
     LOAD PRODUCTS FROM EITHERMALL BACKEND
     ========================================================= */

  async function loadProducts() {
    try {
      setSyncing(true);
      setProductSyncStatus('Syncing...');

      // Load the last synchronized catalog immediately.
      // This allows the POS to work without waiting for the server.
      try {
        const localProducts = await (window as any).electronAPI.getLocalProducts();

        if (Array.isArray(localProducts) && localProducts.length > 0) {
          setAllProducts(localProducts);
        }
      } catch (localError) {
        console.warn('Could not load the local product catalog.', localError);
      }

      // Now try to get the latest catalog from the server.
      const response = await fetch(`${API_BASE_URL}/products?limit=all`);

      if (!response.ok) {
        throw new Error('Failed to load products');
      }

      const data = await response.json();

      const serverProducts = Array.isArray(data) ? data : data.products || [];

      const normalizedProducts: Product[] = serverProducts.map((product: any) => {
        const packagingOptions = Array.isArray(product.packagingOptions)
          ? product.packagingOptions
          : [];

        const defaultPackaging =
          packagingOptions.find((pkg: PackagingOption) => pkg.defaultForSale === true) ||
          packagingOptions.find(
            (pkg: PackagingOption) => pkg.name === product.defaultSaleUnit
          ) ||
          packagingOptions.find(
            (pkg: PackagingOption) => Number(pkg.piecesPerUnit) === 1
          );

        const price = Number(
          defaultPackaging?.sellingPrice ??
            defaultPackaging?.price ??
            product.retailPrice ??
            product.price ??
            0
        );

        return {
          _id: product._id,
          id: product._id,
          name: product.name,
          createdAt: product.createdAt,
          sku: product.sku || '',
          barcode: product.barcode || '',
          qty: 1,
          unit:
            defaultPackaging?.name ||
            product.defaultSaleUnit ||
            product.baseUnitName ||
            'Pcs',
          price,
          discount: 0,
          packagingOptions,
        };
      });

      // Display the latest server catalog.
      setAllProducts(normalizedProducts);

      // Save the latest catalog locally for the next startup/offline use.
      try {
        await (window as any).electronAPI.saveProducts(normalizedProducts);
      } catch (databaseError) {
        console.warn(
          'POS local product database could not be updated. Continuing with server catalog.',
          databaseError
        );
      }

      setProductSyncStatus('Completed');
      setMessage('');
    } catch (error) {
      console.warn(
        'POS server unavailable. Continuing with the local product catalog.',
        error
      );

      // The local catalog was already loaded at the beginning.
      // Do not erase it just because the server is unavailable.
      if (!isOnline) {
        setMessage('');
      }
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function checkServerConnection() {
      const controller = new AbortController();

      const timeout = window.setTimeout(() => {
        controller.abort();
      }, 3000);

      try {
        const response = await fetch(`${API_BASE_URL}/products?limit=1`, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });

        if (!cancelled) {
          const serverIsOnline = response.ok;
          const wasOnline = previousServerOnlineRef.current;

          setIsOnline(serverIsOnline);

          if (serverIsOnline) {
            // Refresh only on initial connection or reconnection,
            // and only for an existing online POS session.
            if (wasOnline !== true && posToken && !isOfflinePosSession) {
              console.log('[POS Auth] Server connection restored. Refreshing session...');

              void refreshPosSession();
            }

            previousServerOnlineRef.current = true;
          } else {
            previousServerOnlineRef.current = false;
          }
        }
      } catch {
        if (!cancelled) {
          setIsOnline(false);
          previousServerOnlineRef.current = false;
        }
      } finally {
        window.clearTimeout(timeout);
      }
    }

    checkServerConnection();

    const interval = window.setInterval(checkServerConnection, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [posToken, isOfflinePosSession]);

  useEffect(() => {
    let syncingNow = false;

    let lastDisplayedSyncError = '';

    async function runOfflineSaleSync() {
      if (syncingNow) return;

      syncingNow = true;

      try {
        setOfflineSalesSyncStatus('Syncing...');

        const result = await syncPendingSales();

        setOfflineSalesSyncResult({
          synced: result.synced,
          failed: result.failed,
        });

        const syncError = result.errors?.[0] || '';

        if (syncError && syncError !== lastDisplayedSyncError) {
          setMessage(syncError);
          setMessageType('error');
          lastDisplayedSyncError = syncError;
        } else if (!syncError) {
          lastDisplayedSyncError = '';
        }

        setOfflineSalesSyncStatus(result.failed > 0 ? 'Pending Sales' : 'Completed');
        if (result.synced > 0) {
          console.log(`POS sync completed: ${result.synced} sale(s) synchronized.`);
        }

        if (result.failed > 0) {
          console.warn(`POS sync: ${result.failed} sale(s) still pending.`);
        }
      } catch (error) {
        console.warn('POS synchronization failed:', error);
      } finally {
        syncingNow = false;
      }
    }

    // Try once when the POS starts.
    runOfflineSaleSync();

    // Try when the computer reconnects to the network.
    window.addEventListener('online', runOfflineSaleSync);

    // Also retry every 30 seconds.
    const interval = window.setInterval(runOfflineSaleSync, 30000);

    return () => {
      window.removeEventListener('online', runOfflineSaleSync);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    loadProducts();
  }, []);

  async function loadPaymentMethods() {
    try {
      // Restore cached configuration first.
      const cachedMethods = await window.electronAPI.getCachedPaymentMethods();

      const cachedActiveMethods: PaymentMethod[] = (
        Array.isArray(cachedMethods) ? cachedMethods : []
      )
        .filter((method: any) => method.active !== false)
        .sort(
          (a: any, b: any) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0)
        )
        .map((method: any) => ({
          id: String(method._id || method.id),
          name: String(method.name || '').toUpperCase(),
          type: String(method.type || '').toLowerCase(),
          enabled: true,
          amount: '',
          displayOrder: Number(method.displayOrder || 0),
        }));

      setPayments(cachedActiveMethods);

      // Offline sessions use the last downloaded configuration.
      if (!navigator.onLine || !posToken) {
        return;
      }

      // Download the latest configuration from the server.
      const response = await fetch(`${API_BASE_URL}/payment-methods`, {
        headers: {
          Authorization: `Bearer ${posToken}`,
        },
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error('Failed to load payment methods');
      }

      const data = await response.json();
      const methods = Array.isArray(data) ? data : data.paymentMethods || [];

      // Cache the complete configuration, including inactive methods.
      await window.electronAPI.cachePaymentMethods(methods);

      const activeMethods: PaymentMethod[] = methods
        .filter((method: any) => method.active === true)
        .sort(
          (a: any, b: any) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0)
        )
        .map((method: any) => ({
          id: String(method._id),
          name: String(method.name || '').toUpperCase(),
          type: String(method.type || '').toLowerCase(),
          enabled: true,
          amount: '',
          displayOrder: Number(method.displayOrder || 0),
        }));

      // Always replace state, even when the server returns zero active methods.
      setPayments(activeMethods);
    } catch (error) {
      console.error('POS payment method loading error:', error);
    }
  }

  useEffect(() => {
    if (!posToken && !isOfflinePosSession) return;

    loadPaymentMethods();
  }, [posToken, isOfflinePosSession]);
  /* =========================================================
     PRODUCT SEARCH
     ========================================================= */

  const filteredProducts = useMemo(() => {
    const query = productSearch.trim().toLowerCase();

    if (!query) {
      return [];
    }

    return allProducts
      .filter(product => {
        return (
          product.name.toLowerCase().includes(query) ||
          product.sku.toLowerCase().includes(query) ||
          (product.barcode || '').toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;

        return dateB - dateA;
      });
  }, [productSearch, allProducts]);

  useEffect(() => {
    setSelectedProductIndex(0);
  }, [productSearch]);

  useEffect(() => {
    searchResultsRef.current
      ?.querySelector('.selected')
      ?.scrollIntoView({ block: 'nearest' });
  }, [selectedProductIndex, filteredProducts]);

  /* =========================================================
     TOTALS
     ========================================================= */

  const subtotal = useMemo(
    () => invoiceItems.reduce((sum, item) => sum + item.qty * item.price, 0),
    [invoiceItems]
  );

  const discount = useMemo(
    () => invoiceItems.reduce((sum, item) => sum + item.discount, 0),
    [invoiceItems]
  );

  const formatMoney = (value: number) =>
    value.toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const total = Math.max(subtotal - discount, 0);

  const amountPaid = useMemo(
    () =>
      payments
        .filter(payment => payment.enabled)
        .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0),
    [payments]
  );

  const balance = Math.max(total - amountPaid, 0);

  const cashPaid = payments
    .filter(
      payment =>
        payment.enabled &&
        (payment.type?.toLowerCase() === 'cash' ||
          payment.name?.trim().toLowerCase() === 'cash')
    )
    .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);

  const nonCashPaid = Math.max(amountPaid - cashPaid, 0);

  // Non-cash overpayment is returned as Cash Back.
  const cashBack = Math.max(nonCashPaid - total, 0);

  // Only the cash portion can generate Change.
  const remainingAfterNonCash = Math.max(total - nonCashPaid, 0);
  const change = Math.max(cashPaid - remainingAfterNonCash, 0);

  /* =========================================================
     PRODUCT ACTIONS
     ========================================================= */

  function updateItem(
    id: number | string,
    field: 'qty' | 'discount' | 'price',
    value: string
  ) {
    const numberValue = Math.max(0, Number(value) || 0);

    setInvoiceItems(items =>
      items.map(item =>
        item.id === id
          ? {
              ...item,
              [field]: numberValue,
            }
          : item
      )
    );
  }
  function updateItemUOM(id: number | string, unitName: string) {
    setInvoiceItems(items =>
      items.map(item => {
        if (item.id !== id) {
          return item;
        }

        const selectedUOM = item.packagingOptions?.find(
          option => option.name === unitName
        );

        if (!selectedUOM) {
          return item;
        }

        const selectedPrice = Number(
          selectedUOM.sellingPrice ?? selectedUOM.price ?? item.price
        );

        return {
          ...item,
          unit: selectedUOM.name,
          price: selectedPrice,
        };
      })
    );
  }
  function removeItem(id: number | string) {
    setInvoiceItems(items => items.filter(item => item.id !== id));
  }

  function addProduct(product: Product) {
    setInvoiceItems(items => {
      const existing = items.find(item => item.id === product.id);

      if (existing) {
        return items.map(item =>
          item.id === product.id
            ? {
                ...item,
                qty: item.qty + 1,
              }
            : item
        );
      }

      return [
        ...items,
        {
          ...product,
          qty: 1,
          discount: 0,
        },
      ];
    });

    setProductSearch('');
  }

  function addOutsourcedItem() {
    const name = outsourcedName.trim();
    const buyingPrice = Number(outsourcedBuyingPrice);
    const sellingPrice = Number(outsourcedSellingPrice);
    const quantity = Number(outsourcedQuantity);

    if (!name) {
      setMessage('Enter the outsourced item name.');
      setMessageType('error');
      return;
    }

    if (
      outsourcedBuyingPrice.trim() === '' ||
      outsourcedSellingPrice.trim() === '' ||
      !Number.isFinite(buyingPrice) ||
      !Number.isFinite(sellingPrice) ||
      buyingPrice < 0 ||
      sellingPrice < 0
    ) {
      setMessage('Enter valid buying and selling prices.');
      setMessageType('error');
      return;
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      setMessage('Quantity must be greater than zero.');
      setMessageType('error');
      return;
    }

    const id = `OUTSOURCED-${Date.now()}`;

    const item: Product & {
      outsourced: boolean;
      buyingPrice: number;
    } = {
      id,
      name,
      sku: '',
      qty: quantity,
      unit: outsourcedUnit.trim(),
      price: sellingPrice,
      discount: 0,
      outsourced: true,
      buyingPrice,
      packagingOptions: [],
    };

    setInvoiceItems(items => [...items, item]);

    setOutsourcedName('');
    setOutsourcedBuyingPrice('');
    setOutsourcedSellingPrice('');
    setOutsourcedQuantity('1');
    setOutsourcedUnit('Pcs');
    setShowOutsourced(false);

    setMessage(`${name} added to the invoice.`);
    setMessageType('success');
  }

  /* =========================================================
     PAYMENT ACTIONS
     ========================================================= */

  function updatePayment(id: string, amount: string) {
    setPayments(items =>
      items.map(payment =>
        payment.id === id
          ? {
              ...payment,
              amount: amount.replace(/[^\d.]/g, ''),
            }
          : payment
      )
    );
  }

  function togglePayment(id: string) {
    setPayments(items =>
      items.map(payment =>
        payment.id === id
          ? {
              ...payment,
              enabled: !payment.enabled,
              amount: payment.enabled ? '' : payment.amount,
            }
          : payment
      )
    );
  }

  /* =========================================================
     SALE ACTIONS
     ========================================================= */

  function clearInvoice() {
    setInvoiceItems([]);
    setCustomerSearch('');
    setSelectedPOSCustomer(null);
    setShowPOSCustomerResults(false);
    setPayments(items =>
      items.map(payment => ({
        ...payment,
        amount: '',
      }))
    );

    setCashierPin('');

    setMessage('Invoice cleared');
  }

  async function searchHoldCustomers(search: string) {
    setCustomerSearchText(search);

    if (!search.trim()) {
      setCustomerResults([]);
      return;
    }

    const electronAPI = (window as any).electronAPI;

    // If offline, search SQLite immediately without waiting for the server.
    if (!navigator.onLine) {
      try {
        setCustomerLoading(true);

        const localCustomers: POSCustomer[] = await electronAPI.getLocalCustomers(search);

        setCustomerResults(localCustomers.filter(customer => customer.active !== false));

        return;
      } catch (error) {
        console.error('Local customer search failed:', error);
        setCustomerResults([]);
        setMessage('Could not retrieve locally cached customers.');
        setMessageType('error');
        return;
      } finally {
        setCustomerLoading(false);
      }
    }

    try {
      setCustomerLoading(true);

      const response = await fetch(
        `${API_BASE_URL}/customers?search=${encodeURIComponent(search)}&limit=20`
      );

      if (!response.ok) {
        throw new Error('Failed to search customers');
      }

      const data = await response.json();

      const customers: POSCustomer[] = Array.isArray(data.customers)
        ? data.customers
        : [];

      // Refresh the local customer cache using the server records.
      if (customers.length > 0 && electronAPI?.cacheCustomers) {
        await electronAPI.cacheCustomers(customers);
      }

      setCustomerResults(customers.filter(customer => customer.active !== false));
    } catch (error) {
      console.error('Online customer search failed. Trying local cache:', error);

      try {
        if (!electronAPI?.getLocalCustomers) {
          throw new Error('Local customer cache is unavailable.');
        }

        const localCustomers: POSCustomer[] = await electronAPI.getLocalCustomers(search);

        setCustomerResults(localCustomers.filter(customer => customer.active !== false));

        setMessage('Showing locally cached customers (offline).');
        setMessageType('success');
      } catch (localError) {
        console.error('Local customer search failed:', localError);

        setCustomerResults([]);
        setMessage('Could not search online or locally cached customers.');
        setMessageType('error');
      }
    } finally {
      setCustomerLoading(false);
    }
  }

  function selectPOSCustomer(customer: POSCustomer) {
    setSelectedPOSCustomer(customer);
    setCustomerSearch(customer.name);
    setShowPOSCustomerResults(false);
    setCustomerResults([]);
  }

  async function holdOrder() {
    if (!invoiceItems.length) {
      setMessage('There is no sale to hold.');
      setMessageType('error');
      return;
    }

    try {
      const customerForHold = selectedHoldCustomer || selectedPOSCustomer;

      const order: HeldOrder = {
        id: activeHeldOrderId || `HOLD-${Date.now()}`,
        items: invoiceItems.map(item => ({ ...item })),
        total,
        createdAt: new Date().toLocaleString(),
        payments: payments.map(payment => ({ ...payment })),

        customerSearch: customerForHold?.name || customerSearch,
        customerId: customerForHold?._id,
        customer: customerForHold ? { ...customerForHold } : null,
      };

      // Save to SQLite before clearing the invoice.
      await (window as any).electronAPI.saveHeldOrder(order);

      setHeldOrders(orders => {
        const existingIndex = orders.findIndex(item => item.id === order.id);

        if (existingIndex === -1) {
          return [...orders, order];
        }

        return orders.map(item => (item.id === order.id ? order : item));
      });

      setActiveHeldOrderId(null);

      clearInvoice();
      setCustomerSearch('');

      setMessage('Order placed on hold');
      setMessageType('success');
    } catch (error) {
      console.error('Failed to save held order:', error);

      setMessage('Could not save held order. Invoice has been retained.');
      setMessageType('error');
    }
  }

  function resumeOrder(order: HeldOrder) {
    setInvoiceItems(order.items.map(item => ({ ...item })));

    if (order.payments) {
      setPayments(order.payments.map(payment => ({ ...payment })));
    }

    setCustomerSearch(order.customer?.name || order.customerSearch || '');

    setSelectedPOSCustomer(order.customer || null);

    // Keep the original held order ID for future updates.
    setActiveHeldOrderId(order.id);

    // Do not delete the held order when resuming.
    setShowHeldOrders(false);
    setActiveView('sale');

    setMessage('Held order resumed');
    setMessageType('success');
  }

  async function deleteHeldOrder(id: string) {
    try {
      await (window as any).electronAPI.deleteHeldOrder(id);

      setHeldOrders(orders => orders.filter(order => order.id !== id));

      // If the currently resumed order is deleted, stop tracking its ID.
      if (activeHeldOrderId === id) {
        setActiveHeldOrderId(null);
      }

      setMessage('Held order deleted');
      setMessageType('success');
    } catch (error) {
      console.error('Failed to delete held order:', error);

      setMessage('Could not delete held order');
      setMessageType('error');
    }
  }

  async function loginPosSession() {
    const username = cashierUsername.trim();
    const posPassword = sessionPin.trim();

    if (!username) {
      setMessage('Enter your username.');
      return;
    }

    if (!posPassword) {
      setMessage('Enter your POS PIN.');
      return;
    }

    try {
      setAuthenticating(true);
      setMessage('');

      // =====================================
      // ONLINE POS LOGIN
      // =====================================

      if (navigator.onLine) {
        try {
          const response = await fetch(`${API_BASE_URL}/auth/pos-login`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              username,
              posPassword,
              terminalId,
            }),
          });

          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.message || 'Unable to log in to the POS.');
          }
          // Securely save the refresh credential returned by the server.
          if (data.refreshToken) {
            try {
              const saveResult = await (window as any).electronAPI.saveRefreshToken(
                data.refreshToken
              );

              if (!saveResult?.success) {
                console.warn(
                  'POS login succeeded, but the refresh credential could not be saved securely:',
                  saveResult?.message
                );
              }
            } catch (storageError) {
              console.warn(
                'POS login succeeded, but secure refresh-token storage failed:',
                storageError
              );
            }
          } else {
            console.warn('The server did not return a POS refresh credential.');
          }
          setPosToken(data.token);
          setIsOfflinePosSession(false);

          sessionStorage.setItem('eithermall_pos_token', data.token);
          sessionStorage.removeItem('eithermall_pos_offline_session');

          setCashierUsername(data.user.username);
          setCashierName(data.user.username);
          setSessionPin('');

          try {
            await (window as any).electronAPI.saveOfflineCashier(data.user, posPassword);
          } catch (offlineAuthError) {
            console.warn(
              'Could not cache POS session user for offline authentication.',
              offlineAuthError
            );
          }

          setMessage(`POS session started for ${data.user.username}.`);
          return;
        } catch (onlineError) {
          // If the server cannot be reached, try cached offline authentication.
          console.warn(
            'Online POS login unavailable. Trying offline authentication.',
            onlineError
          );
        }
      }

      // =====================================
      // OFFLINE POS LOGIN
      // =====================================

      const offlineCashier = await (window as any).electronAPI.authenticateOfflineCashier(
        posPassword
      );

      if (!offlineCashier) {
        throw new Error('Invalid offline cashier PIN.');
      }
      if (
        String(offlineCashier.username || '')
          .trim()
          .toLowerCase() !== username.toLowerCase()
      ) {
        throw new Error('The username and PIN do not match.');
      }

      setPosToken('');
      sessionStorage.removeItem('eithermall_pos_token');

      setIsOfflinePosSession(true);
      sessionStorage.setItem('eithermall_pos_offline_session', 'true');

      setCashierUsername(offlineCashier.username);
      setCashierName(offlineCashier.displayName || offlineCashier.username);
      setSessionPin('');

      setMessage(`Offline POS session started for ${offlineCashier.username}.`);
    } catch (error) {
      console.error('POS session login error:', error);

      setMessage(error instanceof Error ? error.message : 'Unable to log in to the POS.');
    } finally {
      setAuthenticating(false);
    }
  }

  async function authenticateCashier(): Promise<any | null> {
    const password = cashierPin.trim();

    if (!password) {
      setMessage('Enter the cashier PIN.');
      return false;
    }

    try {
      setAuthenticating(true);
      setMessage(
        isOnline ? 'Authenticating cashier...' : 'Authenticating cashier offline...'
      );

      if (!isOnline) {
        console.log('OFFLINE CASHIER AUTH BRANCH');

        const offlineCashier = await (
          window as any
        ).electronAPI.authenticateOfflineCashier(password);
        console.log('OFFLINE CASHIER RESULT:', offlineCashier);

        if (!offlineCashier) {
          setMessage('Invalid cashier PIN.');
          setMessageType('error');
          return false;
        }

        const offlineSyncToken = await (window as any).electronAPI.getOfflineSyncToken(
          offlineCashier.id
        );

        if (!offlineSyncToken) {
          setMessage(
            'Offline synchronization authorization is unavailable. Reconnect and authenticate this cashier online before selling offline.'
          );
          setMessageType('error');
          return false;
        }

        sessionStorage.setItem('eithermall_pos_offline_sync_token', offlineSyncToken);

        setAuthenticatedCashier(offlineCashier);

        setMessage(
          `Cashier authenticated offline: ${offlineCashier.username || 'Unknown'}`
        );
        setMessageType('success');

        return offlineCashier;
      }

      const response = await fetch(`${API_BASE_URL}/auth/pos-cashier-auth`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          posPassword: password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data?.message || 'Invalid cashier PIN.');
        setMessageType('error');
        return false;
      }

      // Save this cashier's authorization locally so the POS
      // can authenticate this cashier when the server is unavailable.
      try {
        await (window as any).electronAPI.saveOfflineCashier(data.user, password);
      } catch (offlineAuthError) {
        console.warn(
          'Could not update the local offline cashier authorization.',
          offlineAuthError
        );
      }

      setAuthenticatedCashier(data.user);
      sessionStorage.setItem('eithermall_pos_cashier_token', data.token);

      if (data.offlineSyncToken && data.user?.id) {
        try {
          await (window as any).electronAPI.saveOfflineSyncToken(
            data.user.id,
            data.offlineSyncToken
          );

          sessionStorage.setItem(
            'eithermall_pos_offline_sync_token',
            data.offlineSyncToken
          );
        } catch (tokenError) {
          console.error('Could not save offline sync authorization:', tokenError);
          sessionStorage.removeItem('eithermall_pos_offline_sync_token');
        }
      } else {
        sessionStorage.removeItem('eithermall_pos_offline_sync_token');
      }

      setMessage(`Cashier authenticated: ${data.user?.username || 'Unknown'}`);

      return data.user;
    } catch (error) {
      console.error('POS cashier authentication error:', error);

      const errorMessage = error instanceof Error ? error.message : String(error);

      setMessage(`Offline authentication error: ${errorMessage}`);
      setMessageType('error');

      return false;
    } finally {
      setAuthenticating(false);
    }
  }

  async function removeCompletedHeldOrder() {
    if (!activeHeldOrderId) return;

    const completedOrderId = activeHeldOrderId;

    try {
      await (window as any).electronAPI.deleteHeldOrder(completedOrderId);

      setHeldOrders(orders => orders.filter(order => order.id !== completedOrderId));

      setActiveHeldOrderId(null);
    } catch (error) {
      // Sale was successful; retain the held order if cleanup fails.
      console.error('Sale completed, but held order cleanup failed:', error);
    }
  }

  async function completeSale() {
    if (!invoiceItems.length) {
      setMessage('Add at least one product.');
      return;
    }

    if (amountPaid <= 0 && selectedPOSCustomer?.creditAllowed !== true) {
      setMessage('Enter payment amount or select a credit-authorised customer.');

      requestAnimationFrame(() => {
        const firstPaymentInput =
          document.querySelector<HTMLInputElement>('.payment-row input');

        firstPaymentInput?.focus();
      });

      return;
    }

    if (!cashierPin.trim()) {
      setMessage('Enter the cashier PIN.');

      requestAnimationFrame(() => {
        cashierPinRef.current?.focus();
      });

      return;
    }

    /*
     * Authenticate the cashier before allowing the sale
     * to proceed.
     */
    const authenticatedCashierForSale = await authenticateCashier();

    if (!authenticatedCashierForSale) {
      requestAnimationFrame(() => {
        cashierPinRef.current?.focus();
      });

      return;
    }
    const requiredPermission = saleBeingEdited ? 'sales.edit' : 'sales.create';

    const cashierPermissions = Array.isArray(authenticatedCashierForSale.permissions)
      ? authenticatedCashierForSale.permissions
      : [];

    const isAdmin =
      authenticatedCashierForSale.role === 'admin' ||
      authenticatedCashierForSale.isAdmin === true;

    if (!isAdmin && !cashierPermissions.includes(requiredPermission)) {
      setMessage(
        `You do not have permission to ${saleBeingEdited ? 'edit' : 'create'} sales.`
      );
      setMessageType('error');
      return;
    }

    // =====================================
    // PRICE OVERRIDE PERMISSION CHECK
    // =====================================

    const canOverridePrice =
      authenticatedCashierForSale.role === 'admin' ||
      authenticatedCashierForSale.isAdmin === true ||
      cashierPermissions.includes('pos.priceOverride');

    if (!canOverridePrice) {
      const hasChangedProductPrice = invoiceItems.some(item => {
        // Outsourced items do not use the product catalogue price.
        if ((item as any).outsourced) return false;

        const selectedPackaging = item.packagingOptions?.find(
          option =>
            String(option.name).trim().toLowerCase() ===
            String(item.unit).trim().toLowerCase()
        );

        // The backend will validate missing UOM configuration.
        if (!selectedPackaging) return false;

        const configuredPrice = Number(
          selectedPackaging.sellingPrice ?? selectedPackaging.price ?? 0
        );

        return Math.abs(Number(item.price) - configuredPrice) > 0.000001;
      });

      if (hasChangedProductPrice) {
        const message = 'You cannot change product prices. Authorization Required';

        // Show the existing POS error toast instead of a blocking dialog.
        setMessage(message);
        setMessageType('error');

        // Preserve the invoice, products, quantities and payments.
        // Clear only the denied cashier authorization.
        setCashierPin('');
        setAuthenticatedCashier(null);

        // Remove the online cashier authorization token.
        // Do not remove the offline synchronization token.
        sessionStorage.removeItem('eithermall_pos_cashier_token');

        // Return focus to the cashier PIN input.
        requestAnimationFrame(() => {
          cashierPinRef.current?.focus();
        });

        return;
      }
    }

    try {
      setMessage('Saving sale...');

      const cashierToken = sessionStorage.getItem('eithermall_pos_cashier_token');

      if (isOnline && !cashierToken) {
        setMessage('Cashier authentication expired. Enter the cashier PIN again.');
        setMessageType('error');
        return;
      }

      if (!isOnline && !authenticatedCashierForSale) {
        setMessage('Cashier authentication is required.');
        setMessageType('error');
        return;
      }

      const saleItems = invoiceItems
        .filter(item => !(item as any).outsourced)
        .map(item => {
          const selectedPackaging =
            item.packagingOptions?.find(option => option.name === item.unit) ||
            item.packagingOptions?.[0];

          const piecesPerUnit = Number(selectedPackaging?.piecesPerUnit || 1);

          return {
            product: item.id,
            productName: item.name,
            unit: item.unit,
            piecesPerUnit,
            quantity: item.qty,
            quantityInBaseUnits: item.qty * piecesPerUnit,
            sellingPrice: item.price,
            costPerBaseUnit: 0,
            lineCost: 0,
            lineTotal: Math.max(item.qty * item.price - item.discount, 0),
            discount: item.discount,
          };
        });

      const saleOutsourcedItems = invoiceItems
        .filter(item => (item as any).outsourced)
        .map(item => ({
          name: item.name,
          unit: item.unit,
          quantity: item.qty,
          buyingPrice: Number((item as any).buyingPrice || 0),
          sellingPrice: item.price,
          lineTotal: Math.max(item.qty * item.price - item.discount, 0),
          discount: item.discount,
        }));

      const salePayments = payments
        .filter(payment => Number(payment.amount) > 0)
        .map(payment => ({
          methodId: payment.id,
          methodName: payment.name,
          methodType: payment.type,
          amount: Number(payment.amount),
          reference: '',
        }));

      const payload = {
        customer: selectedPOSCustomer?._id || null,
        customerName: selectedPOSCustomer?.name || '',
        items: saleItems,
        outsourcedItems: saleOutsourcedItems,
        subtotal,
        discount,
        totalAmount: total,
        amountPaid,
        balance,
        payments: salePayments,
      };

      // Editing updates the original invoice; it never creates a second sale.
      if (saleBeingEdited) {
        setSavingSale(true);
        try {
          const saleId = String(
            saleBeingEdited.server_id || saleBeingEdited._id || saleBeingEdited.id || ''
          );
          const localSaleId = String(
            saleBeingEdited.localSaleId || saleBeingEdited.id || saleBeingEdited._id || ''
          );
          const isPendingLocalSale =
            !saleBeingEdited.isSynced &&
            !saleBeingEdited.server_id &&
            saleBeingEdited.syncStatus !== 'SYNCED' &&
            saleBeingEdited.sync_status !== 'SYNCED';

          if (isPendingLocalSale) {
            const offlineSyncToken = await (
              window as any
            ).electronAPI.getOfflineSyncToken(authenticatedCashierForSale.id);

            if (!offlineSyncToken) {
              throw new Error(
                'The authenticated cashier sync authorization is unavailable. Reconnect and authenticate this cashier before updating the offline sale.'
              );
            }

            const result = await (window as any).electronAPI.updateOfflineSale({
              localSaleId,
              payload,
              cashier: authenticatedCashierForSale,
              offlineSyncToken,
            });

            if (!result?.success) {
              throw new Error(
                result?.message || 'Unable to update the pending offline sale.'
              );
            }
          } else {
            if (!isOnline) {
              throw new Error('Reconnect to the server before updating this sale.');
            }
            const response = await fetch(
              `${API_BASE_URL}/sales/${encodeURIComponent(saleId)}`,
              {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${cashierToken}`,
                },
                body: JSON.stringify(payload),
              }
            );
            const result = await response.json();
            if (!response.ok) {
              throw new Error(result?.message || 'Failed to update sale.');
            }
          }

          const invoice =
            saleBeingEdited.invoiceNumber || saleBeingEdited.invoice_number || '';
          if (autoPrintEnabled) {
            const updatedSaleForReceipt = {
              ...saleBeingEdited,
              ...payload,
              invoiceNumber: invoice,
              createdAt: saleBeingEdited.createdAt || new Date().toISOString(),
              cashierName:
                authenticatedCashierForSale.displayName ||
                authenticatedCashierForSale.username,
            };

            await printSaleReceipt(
              updatedSaleForReceipt,
              payload,
              saleItems,
              salePayments,
              false
            );
          }
          setSaleBeingEdited(null);
          setInvoiceItems([]);
          setPayments(current => current.map(payment => ({ ...payment, amount: '' })));
          setCustomerSearch('');
          setSelectedPOSCustomer(null);
          setShowPOSCustomerResults(false);
          setCashierPin('');
          setAuthenticatedCashier(null);
          sessionStorage.removeItem('eithermall_pos_cashier_token');
          setMessage(`Sale ${invoice} updated successfully.`.trim());
          setMessageType('success');
          setActiveView('sales');
          await loadSalesHistory();
        } catch (editError) {
          console.error('POS sale update error:', editError);
          setMessage(
            editError instanceof Error ? editError.message : 'Unable to update sale.'
          );
          setMessageType('error');
        } finally {
          setSavingSale(false);
        }
        return;
      }

      if (!isOnline) {
        try {
          const terminalId = await (window as any).electronAPI.getTerminalId();

          if (!terminalId) {
            setMessage('POS terminal identity is unavailable.');
            setMessageType('error');
            return;
          }

          let offlineSyncToken =
            sessionStorage.getItem('eithermall_pos_offline_sync_token') || '';

          if (!offlineSyncToken && authenticatedCashierForSale?.id) {
            offlineSyncToken = await (window as any).electronAPI.getOfflineSyncToken(
              authenticatedCashierForSale.id
            );

            if (offlineSyncToken) {
              sessionStorage.setItem(
                'eithermall_pos_offline_sync_token',
                offlineSyncToken
              );
            }
          }

          if (!offlineSyncToken) {
            setMessage(
              'Offline synchronization authorization is unavailable. Reconnect and authenticate this cashier online before selling offline.'
            );
            setMessageType('error');
            return;
          }

          const offlineResult = await (window as any).electronAPI.saveOfflineSale({
            payload,
            cashier: authenticatedCashierForSale,
            terminalId,
            offlineSyncToken,
          });
          console.log('OFFLINE POS SALE SAVED:', offlineResult);
          if (autoPrintEnabled && offlineResult?.success !== false) {
            const offlineSaleForReceipt = {
              ...payload,
              ...offlineResult,
              invoiceNumber: offlineResult?.invoiceNumber || '',
              createdAt: new Date().toISOString(),
              cashierName:
                authenticatedCashierForSale.displayName ||
                authenticatedCashierForSale.username,
              terminalId,
              totalAmount: total,
              subtotal,
              discount,
              amountPaid,
              balance,
            };

            await printSaleReceipt(
              offlineSaleForReceipt,
              payload,
              saleItems,
              salePayments,
              false
            );
          }

          setMessage(
            `Sale saved offline. Invoice ${offlineResult?.invoiceNumber || ''}`.trim()
          );
          setMessageType('success');

          await removeCompletedHeldOrder();

          setInvoiceItems([]);

          setCustomerSearch('');
          setSelectedPOSCustomer(null);
          setShowPOSCustomerResults(false);
          setCustomerResults([]);

          setPayments(items =>
            items.map(payment => ({
              ...payment,
              amount: '',
            }))
          );

          setCashierPin('');
          setAuthenticatedCashier(null);
          sessionStorage.removeItem('eithermall_pos_cashier_token');

          return;
        } catch (offlineSaleError) {
          console.error('POS offline sale save error:', offlineSaleError);

          setMessage(
            offlineSaleError instanceof Error && offlineSaleError.message
              ? offlineSaleError.message
              : 'Unable to save the offline sale. The sale was not completed.'
          );
          setMessageType('error');

          return;
        }
      }

      const response = await fetch(`${API_BASE_URL}/sales`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cashierToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data?.message || 'Failed to save sale.');
        setMessageType('error');
        return;
      }

      console.log('POS SALE SAVED:', data);
      if (autoPrintEnabled) {
        const savedSale = data.data || data;
        const currentTerminalId = await (window as any).electronAPI.getTerminalId();

        const onlineSaleForReceipt = {
          ...payload,
          ...savedSale,
          invoiceNumber: savedSale?.invoiceNumber || savedSale?.invoice_number || '',
          createdAt:
            savedSale?.createdAt || savedSale?.created_at || new Date().toISOString(),
          cashierName:
            authenticatedCashierForSale.displayName ||
            authenticatedCashierForSale.username,
          terminalId: currentTerminalId,
          totalAmount: total,
          subtotal,
          discount,
          amountPaid,
          balance,
        };

        await printSaleReceipt(
          onlineSaleForReceipt,
          payload,
          saleItems,
          salePayments,
          false
        );
      }

      setMessage(
        `Sale completed successfully. Invoice ${data.data?.invoiceNumber || ''}`.trim()
      );
      setMessageType('success');
      await removeCompletedHeldOrder();

      setInvoiceItems([]);

      setCustomerSearch('');
      setSelectedPOSCustomer(null);
      setShowPOSCustomerResults(false);
      setCustomerResults([]);

      setPayments(items =>
        items.map(payment => ({
          ...payment,
          amount: '',
        }))
      );

      sessionStorage.removeItem('eithermall_pos_cashier_token');

      setCashierPin('');
      setAuthenticatedCashier(null);
    } catch (error) {
      console.error('POS sale submission error:', error);

      setMessage('Unable to save the sale. Please try again.');
    }
  }

  /* =========================================================
     MENU
     ========================================================= */

  function closeMenu() {
    setMenuOpen(false);
  }

  function openHeldOrders() {
    closeMenu();
    setShowHeldOrders(true);
  }

  /* =========================================================
     PLACEHOLDER VIEW
     ========================================================= */

  function renderPlaceholder(title: string, description: string) {
    return (
      <div className="placeholder-page card">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    );
  }

  /* =========================================================
     RENDER
     ========================================================= */

  if (!posToken && !isOfflinePosSession) {
    return (
      <main className="pos-login-app">
        <section className="pos-login-card">
          <div className="pos-login-brand">
            <div className="pos-login-brand-mark">E</div>

            <div>
              <strong>EITHERMALL SOLUTIONS</strong>
              <span>Point of Sale</span>
            </div>
          </div>

          <div className="pos-login-heading">
            <h1>POS Login</h1>
            <p>Enter your staff username and POS PIN to continue.</p>
          </div>

          <form
            className="pos-login-form"
            onSubmit={event => {
              event.preventDefault();
              loginPosSession();
            }}
          >
            <label htmlFor="pos-username">Username</label>

            <input
              id="pos-username"
              type="text"
              value={cashierUsername}
              onChange={event => setCashierUsername(event.target.value)}
              placeholder="Enter username"
              autoComplete="username"
              autoFocus
            />

            <label htmlFor="pos-pin">POS Password / PIN</label>

            <div className="pos-pin-input-wrap">
              <input
                id="pos-pin"
                type={showLoginPin ? 'text' : 'password'}
                value={sessionPin}
                onChange={event => setSessionPin(event.target.value)}
                placeholder="Enter POS PIN"
                inputMode="numeric"
                maxLength={20}
                autoComplete="current-password"
              />

              <button
                type="button"
                className="pin-visibility-button"
                onClick={() => setShowLoginPin(value => !value)}
                aria-label={showLoginPin ? 'Hide POS PIN' : 'Show POS PIN'}
                title={showLoginPin ? 'Hide PIN' : 'Show PIN'}
              >
                {showLoginPin ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>

            <button
              type="submit"
              className="pos-login-button"
              disabled={authenticating || !cashierUsername.trim() || !sessionPin.trim()}
            >
              {authenticating ? 'Signing In...' : 'LOGIN'}
            </button>
          </form>

          {message && <div className="pos-login-message">{message}</div>}

          <div className="pos-login-terminal">
            <span>Terminal</span>
            <strong>{terminalId}</strong>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="pos-app">
      {message && (
        <div
          role={messageType === 'error' ? 'alert' : 'status'}
          aria-live={messageType === 'error' ? 'assertive' : 'polite'}
          style={{
            position: 'fixed',
            top: '88px',
            right: '24px',
            zIndex: 10000,
            maxWidth: 'min(420px, calc(100vw - 32px))',
            padding: '13px 18px',
            borderRadius: '8px',
            background:
              messageType === 'success'
                ? '#ecfdf3'
                : messageType === 'error'
                  ? '#fef2f2'
                  : '#eff6ff',
            color:
              messageType === 'success'
                ? '#166534'
                : messageType === 'error'
                  ? '#b91c1c'
                  : '#1d4ed8',
            border: `1px solid ${messageType === 'success' ? '#86efac' : messageType === 'error' ? '#fecaca' : '#bfdbfe'}`,
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
            fontSize: '14px',
            fontWeight: 600,
          }}
        >
          {message}
        </div>
      )}

      {/* START FLOAT MODAL */}
      {showStartFloat && (
        <div className="modal-backdrop" onClick={() => setShowStartFloat(false)}>
          <div className="start-float-modal" onClick={event => event.stopPropagation()}>
            <div className="start-float-header">
              <h3>Start Float</h3>
              <p>Set the opening cash amount for the till.</p>
            </div>

            <div className="start-float-body">
              <label htmlFor="opening-float" className="start-float-label">
                Opening Float
              </label>

              <div className="start-float-input-wrap">
                <span className="start-float-currency">KSh</span>

                <input
                  id="opening-float"
                  className="start-float-input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingFloat}
                  onChange={event => setOpeningFloat(event.target.value)}
                  placeholder="Enter opening float"
                  autoFocus
                />
              </div>

              <div className="start-float-actions">
                <button
                  type="button"
                  className="start-float-cancel"
                  onClick={() => {
                    setShowStartFloat(false);
                    setOpeningFloat('');
                  }}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="start-float-submit"
                  onClick={async () => {
                    const amount = Number(openingFloat);

                    if (
                      openingFloat.trim() === '' ||
                      !Number.isFinite(amount) ||
                      amount < 0
                    ) {
                      setMessage('Please enter a valid opening float.');
                      setMessageType('error');
                      return;
                    }

                    if (!isOnline) {
                      setMessage('You must be online to open the shared till.');
                      setMessageType('error');
                      return;
                    }

                    if (!posToken) {
                      setMessage('Please log in again before opening the till.');
                      setMessageType('error');
                      return;
                    }

                    setCashSessionLoading(true);

                    try {
                      const response = await fetch(`${API_BASE_URL}/cash-sessions/open`, {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${posToken}`,
                        },
                        body: JSON.stringify({
                          openingFloat: amount,
                        }),
                      });

                      const data = await response.json();

                      if (!response.ok) {
                        throw new Error(
                          data.message || 'Failed to open the shared till.'
                        );
                      }

                      setCashSession(data.session);
                      setShowStartFloat(false);
                      setOpeningFloat('');

                      setMessage('Shared till opened successfully.');
                      setMessageType('success');
                    } catch (error) {
                      setMessage(
                        error instanceof Error
                          ? error.message
                          : 'Failed to open the shared till.'
                      );
                      setMessageType('error');
                    } finally {
                      setCashSessionLoading(false);
                    }
                  }}
                  disabled={cashSessionLoading || !isOnline}
                >
                  {cashSessionLoading ? 'Opening Till...' : 'Open Till'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* =====================================================
          SIDE DRAWER
          ===================================================== */}

      {menuOpen && (
        <button className="drawer-backdrop" aria-label="Close menu" onClick={closeMenu} />
      )}

      <aside className={`side-drawer ${menuOpen ? 'open' : ''}`}>
        <div className="drawer-header">
          <div className="drawer-brand-mark">E</div>

          <div className="drawer-brand">
            <strong>Eithermall Solutions</strong>

            <span>Retail POS</span>
          </div>

          <button className="drawer-close" onClick={closeMenu} aria-label="Close menu">
            <CloseIcon />
          </button>
        </div>

        <nav className="side-navigation">
          <button
            className={activeView === 'sale' ? 'nav-item active' : 'nav-item'}
            onClick={() => {
              setActiveView('sale');
              closeMenu();
            }}
          >
            <span>New Sale</span>
          </button>

          <button
            className={activeView === 'sales' ? 'nav-item active' : 'nav-item'}
            onClick={() => {
              setActiveView('sales');
              closeMenu();
            }}
          >
            <span>Sales</span>
          </button>

          <button className="nav-item" onClick={openHeldOrders}>
            <span>Orders on Hold</span>

            {heldOrders.length > 0 && (
              <strong className="nav-count">{heldOrders.length}</strong>
            )}
          </button>

          <div className="nav-divider" />

          <button
            className="nav-item"
            onClick={() => {
              closeMenu();
              setOpeningFloat('');
              setShowStartFloat(true);
            }}
          >
            <span>Start Float</span>
          </button>

          <button
            className="nav-item"
            onClick={() => {
              closeMenu();
              setOpeningFloat('');
              setShowStartFloat(true);
            }}
          >
            <span>{syncing ? 'Syncing...' : 'Sync'}</span>
          </button>

          <button
            className={activeView === 'settings' ? 'nav-item active' : 'nav-item'}
            onClick={() => {
              setActiveView('settings');
              closeMenu();
            }}
          >
            <span>Settings</span>
          </button>
        </nav>

        <div className="drawer-footer">
          <div className="drawer-cashier">
            <div className="drawer-avatar">
              {(cashierUsername || 'U').charAt(0).toUpperCase()}
            </div>

            <div>
              <strong>{cashierUsername || 'User'}</strong>
            </div>
          </div>

          <button
            className="drawer-logout"
            onClick={async () => {
              closeMenu();

              if (invoiceItems.length > 0) {
                const confirmed = window.confirm(
                  'You have an unfinished sale. Are you sure you want to log out?'
                );

                if (!confirmed) return;
              }

              sessionStorage.removeItem('eithermall_pos_token');
              sessionStorage.removeItem('eithermall_pos_cashier_token');
              sessionStorage.removeItem('eithermall_pos_offline_sync_token');
              sessionStorage.removeItem('eithermall_pos_offline_session');

              // Clear the locally stored refresh credential on logout.
              try {
                await (window as any).electronAPI.clearRefreshToken();
              } catch (error) {
                console.warn('[POS Logout] Could not clear refresh credential:', error);
              }

              setPosToken('');
              setIsOfflinePosSession(false);
              setCashSession(null);
              setAuthenticatedCashier(null);
              setCashierPin('');
              setSessionPin('');
              setCashierUsername('');
              setCashierName('');
              setInvoiceItems([]);
              setCustomerSearch('');
              setSelectedPOSCustomer(null);
              setActiveView('sale');
              setMessage('');
            }}
          >
            Logout
          </button>
        </div>
      </aside>

      {/* =====================================================
          TOP BAR
          ===================================================== */}

      <header className="topbar">
        <div className="brand-area">
          <button
            className="icon-button menu-button"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
          >
            <MenuIcon />
          </button>

          <div className="brand-copy">
            <div className="brand-name">EITHERMALL SOLUTIONS</div>

            <div className="brand-subtitle">Point of Sale</div>
          </div>
        </div>

        <div className="topbar-right">
          <div className="connection">
            <span
              className="green-dot"
              style={{
                backgroundColor: isOnline ? '#009b4d' : '#d93025',
              }}
            />
            <span>{isOnline ? 'Internet Connected' : 'Offline Mode'}</span>
          </div>
          <button className="sync-button" onClick={loadProducts} disabled={syncing}>
            <SyncIcon />

            <strong>{syncing ? 'Syncing' : 'Sync'}</strong>
          </button>

          <div className="terminal">
            <span>{cashierUsername || 'Not logged in'} (Cashier)</span>
          </div>
        </div>
      </header>

      {/* =====================================================
          PAGE
          ===================================================== */}

      <section className="page">
        <div className="page-heading-row">
          <h1>
            {activeView === 'sale' && 'Sales Invoice'}

            {activeView === 'sales' && 'Sales'}

            {activeView === 'customers' && 'Customers'}

            {activeView === 'receipts' && 'Reprint Receipt'}

            {activeView === 'settings' && 'Settings'}
          </h1>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '7px 12px',
              border: '1px solid #d5deeb',
              borderRadius: '20px',
              background: '#fff',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 600,
              whiteSpace: 'nowrap',
            }}
          >
            <span
              style={{
                color: autoPrintEnabled ? '#15803d' : '#64748b',
              }}
            >
              Auto Print {autoPrintEnabled ? 'ON' : 'OFF'}
            </span>

            <input
              type="checkbox"
              checked={autoPrintEnabled}
              onChange={event => setAutoPrintEnabled(event.target.checked)}
              style={{
                width: '16px',
                height: '16px',
                accentColor: '#16a34a',
                cursor: 'pointer',
              }}
            />
          </label>
          <button
            className={`till-status ${
              cashSession?.status === 'OPEN' ? 'open' : 'closed'
            }`}
            onClick={() => {
              if (cashSessionLoading) {
                setMessage('Checking till status...');
                return;
              }

              if (!cashSession) {
                setMessage('No shared till session has been opened today.');
                return;
              }

              setMessage(
                cashSession.status === 'OPEN'
                  ? `Till Open — Float: ${cashSession.openingFloat.toLocaleString()}`
                  : 'Till Closed'
              );
            }}
          >
            <span
              className="green-dot"
              style={{
                backgroundColor: cashSession?.status === 'OPEN' ? '#009b4d' : '#d93025',
              }}
            />

            {cashSessionLoading
              ? 'Checking Till...'
              : cashSession?.status === 'OPEN'
                ? 'Till Open'
                : 'Till Closed'}
          </button>
        </div>

        {/* ===================================================
            SALES VIEW
            =================================================== */}

        {activeView === 'sale' ? (
          <>
            {saleBeingEdited && (
              <div
                role="status"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '8px 12px',
                  marginBottom: '10px',
                  border: '1px solid #f59e0b',
                  borderLeft: '4px solid #f59e0b',
                  borderRadius: '6px',
                  background: '#fff7ed',
                  color: '#9a3412',
                  fontSize: '13px',
                  fontWeight: 600,
                }}
              >
                <span>
                  SALE EDIT —{' '}
                  {saleBeingEdited.invoiceNumber ||
                    saleBeingEdited.invoice_number ||
                    'Existing invoice'}
                </span>
                <span style={{ fontWeight: 400 }}>
                  Changes apply to this invoice only.
                </span>
              </div>
            )}
            <div className="summary-grid">
              <section className="card customer-card">
                <label>CUSTOMER</label>

                <div className="search-field">
                  <SearchIcon />

                  <input
                    value={customerSearch}
                    onChange={e => {
                      const value = e.target.value;

                      setCustomerSearch(value);
                      setSelectedPOSCustomer(null);
                      setShowPOSCustomerResults(true);

                      searchHoldCustomers(value);
                    }}
                    onFocus={() => {
                      if (selectedPOSCustomer) {
                        // Clicking the selected customer's name
                        // starts a fresh customer search.
                        setCustomerSearch('');
                        setSelectedPOSCustomer(null);
                        setCustomerResults([]);
                        setShowPOSCustomerResults(true);
                      } else if (customerSearch.trim()) {
                        setShowPOSCustomerResults(true);
                      }
                    }}
                    placeholder="Search customer name / phone / code"
                  />

                  {customerSearch && (
                    <button
                      type="button"
                      className="field-clear"
                      onClick={() => {
                        setCustomerSearch('');
                        setSelectedPOSCustomer(null);
                        setShowPOSCustomerResults(false);
                        setCustomerResults([]);
                      }}
                      title="Clear customer"
                    >
                      <CloseIcon />
                    </button>
                  )}
                </div>

                {selectedPOSCustomer && (
                  <div className="pos-customer-info">
                    <span>
                      {selectedPOSCustomer.customerCode}
                      {selectedPOSCustomer.phone ? ` · ${selectedPOSCustomer.phone}` : ''}
                    </span>

                    {selectedPOSCustomer.creditAllowed && (
                      <span>
                        Credit limit: KSh{' '}
                        {Number(selectedPOSCustomer.creditLimit || 0).toLocaleString(
                          'en-KE'
                        )}
                        {' · '}
                        Balance: KSh{' '}
                        {Number(selectedPOSCustomer.currentBalance || 0).toLocaleString(
                          'en-KE'
                        )}
                      </span>
                    )}
                  </div>
                )}

                {showPOSCustomerResults && customerResults.length > 0 && (
                  <div className="pos-customer-results">
                    {customerResults.map(customer => (
                      <button
                        type="button"
                        key={customer._id}
                        onClick={() => selectPOSCustomer(customer)}
                      >
                        <strong>{customer.name}</strong>

                        <small>
                          {customer.customerCode}
                          {customer.phone ? ` · ${customer.phone}` : ''}
                        </small>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="total-card">
                <span className="total-label">TOTAL</span>

                <strong>KSh {formatMoney(total)}</strong>
              </section>

              <section className="card pin-card">
                <label>CASHIER PIN</label>

                <div className="search-field pin-field">
                  <div className="pos-pin-input-wrap">
                    <input
                      ref={cashierPinRef}
                      value={cashierPin}
                      onChange={e => setCashierPin(e.target.value)}
                      onKeyDown={e => {
                        if (e.key !== 'Enter') return;

                        e.preventDefault();
                        completeSale();
                      }}
                      type={showCashierPin ? 'text' : 'password'}
                      placeholder="Enter PIN"
                      maxLength={8}
                    />

                    <button
                      type="button"
                      className="pin-visibility-button"
                      onClick={() => setShowCashierPin(value => !value)}
                      aria-label={
                        showCashierPin ? 'Hide cashier PIN' : 'Show cashier PIN'
                      }
                      title={showCashierPin ? 'Hide PIN' : 'Show PIN'}
                    >
                      {showCashierPin ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                  </div>
                </div>
              </section>
            </div>

            <div className="main-grid">
              <div className="left-column">
                {/* PRODUCT SEARCH */}

                <section className="card product-search-card">
                  <div className="section-heading product-heading">
                    <div>
                      <label>PRODUCT SEARCH</label>

                      <span>Ctrl + S / Barcode</span>
                    </div>

                    <button
                      className="outsourced-button"
                      onClick={() => setShowOutsourced(value => !value)}
                    >
                      <span>+</span>
                      Outsourced
                    </button>
                  </div>

                  <div className="search-field product-field">
                    <SearchIcon />

                    <input
                      ref={productSearchRef}
                      autoFocus
                      value={productSearch}
                      onChange={e => setProductSearch(e.target.value)}
                      onKeyDown={e => {
                        if (!filteredProducts.length) return;

                        if (e.key === 'ArrowDown') {
                          e.preventDefault();

                          setSelectedProductIndex(current =>
                            current < filteredProducts.length - 1 ? current + 1 : 0
                          );
                        }

                        if (e.key === 'ArrowUp') {
                          e.preventDefault();

                          setSelectedProductIndex(current =>
                            current > 0 ? current - 1 : filteredProducts.length - 1
                          );
                        }

                        if (e.key === 'Enter') {
                          e.preventDefault();

                          const product = filteredProducts[selectedProductIndex];

                          if (product) {
                            addProduct(product);
                            setSelectedProductIndex(0);

                            requestAnimationFrame(() => {
                              productSearchRef.current?.focus();
                            });
                          }
                        }
                      }}
                      placeholder="Search product, SKU or scan barcode..."
                    />

                    {productSearch && (
                      <button
                        className="field-clear"
                        onClick={() => setProductSearch('')}
                      >
                        <CloseIcon />
                      </button>
                    )}
                  </div>

                  {filteredProducts.length > 0 && (
                    <div className="search-results" ref={searchResultsRef}>
                      {filteredProducts.map((product, index) => (
                        <button
                          key={String(product.id)}
                          className={index === selectedProductIndex ? 'selected' : ''}
                          onClick={() => {
                            addProduct(product);
                            setSelectedProductIndex(0);

                            requestAnimationFrame(() => {
                              productSearchRef.current?.focus();
                            });
                          }}
                        >
                          <span>
                            <strong>{product.name}</strong>

                            <small>
                              {product.sku}

                              {product.barcode ? ` · ${product.barcode}` : ''}
                            </small>
                          </span>

                          <b>KSh {formatMoney(product.price)}</b>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* INVOICE */}

                <section className="card invoice-card">
                  <div className="invoice-header">
                    <div>
                      <h2>INVOICE</h2>

                      <span>Current Sale</span>
                    </div>

                    <button className="clear-button" onClick={clearInvoice}>
                      Clear
                    </button>
                  </div>

                  <div className="invoice-table-wrap">
                    <table className="invoice-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>PRODUCT</th>
                          <th>QTY</th>
                          <th>UNIT</th>
                          <th>PRICE</th>
                          <th>DISCOUNT</th>
                          <th>TOTAL</th>
                          <th>ACTION</th>
                        </tr>
                      </thead>

                      <tbody>
                        {[...invoiceItems].reverse().map((item, index) => (
                          <tr key={String(item.id)}>
                            <td className="row-number">{index + 1}</td>

                            <td className="product-cell">
                              <strong>{item.name}</strong>

                              <span>{item.sku}</span>
                            </td>

                            <td>
                              <input
                                className="table-input qty-input"
                                value={item.qty}
                                onChange={e =>
                                  updateItem(item.id!, 'qty', e.target.value)
                                }
                                type="number"
                                min="0"
                              />
                            </td>

                            <td className="unit-cell">
                              {item.packagingOptions &&
                              item.packagingOptions.length > 0 ? (
                                <select
                                  className="unit-select"
                                  value={item.unit}
                                  onChange={e => updateItemUOM(item.id!, e.target.value)}
                                >
                                  {item.packagingOptions
                                    .filter(option => option.sellable !== false)
                                    .map(option => (
                                      <option key={option.name} value={option.name}>
                                        {option.name}
                                      </option>
                                    ))}
                                </select>
                              ) : (
                                item.unit
                              )}
                            </td>

                            <td className="price-cell">
                              <input
                                className="table-input price-input"
                                value={item.price}
                                onChange={e =>
                                  updateItem(item.id!, 'price', e.target.value)
                                }
                                type="number"
                                min="0"
                                step="0.01"
                              />
                            </td>

                            <td>
                              <input
                                className="table-input discount-input"
                                value={item.discount.toFixed(2)}
                                onChange={e =>
                                  updateItem(item.id!, 'discount', e.target.value)
                                }
                                type="number"
                                min="0"
                                step="0.01"
                              />
                            </td>

                            <td className="line-total">
                              {formatMoney(item.qty * item.price - item.discount)}
                            </td>

                            <td>
                              <button
                                className="remove-button"
                                onClick={() => removeItem(item.id!)}
                                aria-label={`Remove ${item.name}`}
                              >
                                <CloseIcon />
                              </button>
                            </td>
                          </tr>
                        ))}

                        {!invoiceItems.length && (
                          <tr>
                            <td colSpan={8} className="empty-invoice">
                              No items in the current sale
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* BOTTOM ACTIONS */}

                <div className="bottom-actions">
                  <button className="bottom-action hold" onClick={holdOrder}>
                    <BookmarkIcon />

                    <strong>HOLD ORDER</strong>
                  </button>

                  <button
                    className="bottom-action orders"
                    onClick={() => setShowHeldOrders(true)}
                  >
                    <ListIcon />

                    <strong>VIEW ORDERS ON HOLD</strong>

                    {heldOrders.length > 0 && (
                      <span className="hold-badge">{heldOrders.length}</span>
                    )}
                  </button>
                </div>
              </div>

              {/* =================================================
                  PAYMENT PANEL
                  ================================================= */}

              <aside className="payment-card">
                <div
                  className="payment-heading"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '10px',
                  }}
                >
                  <h2>PAYMENT DETAILS</h2>

                  <span
                    style={{
                      fontSize: '12px',
                      color: '#64748b',
                      fontWeight: 500,
                    }}
                  >
                    F1
                  </span>
                </div>

                <div className="payment-list">
                  {payments
                    .filter(payment => payment.enabled)
                    .map(payment => (
                      <div
                        key={payment.id}
                        className={`payment-row ${payment.id} enabled`}
                      >
                        <strong className="payment-name">{payment.name}</strong>

                        <div className="amount-control">
                          <span>KSh</span>

                          <input
                            value={payment.amount}
                            onChange={e => updatePayment(payment.id, e.target.value)}
                            onKeyDown={e => {
                              if (e.key !== 'Enter') return;

                              e.preventDefault();

                              if (
                                amountPaid <= 0 &&
                                selectedPOSCustomer?.creditAllowed !== true
                              ) {
                                setMessage(
                                  'Enter payment amount or select a credit-authorised customer.'
                                );
                                e.currentTarget.focus();
                                return;
                              }

                              if (
                                balance > 0 &&
                                selectedPOSCustomer?.creditAllowed !== true
                              ) {
                                setMessage(
                                  `Payment is short by KSh ${balance.toFixed(2)}`
                                );
                                e.currentTarget.focus();
                                return;
                              }

                              setMessage('');

                              requestAnimationFrame(() => {
                                cashierPinRef.current?.focus();
                              });
                            }}
                            placeholder="0"
                            inputMode="numeric"
                          />
                        </div>

                        <button
                          className="payment-remove"
                          onClick={() => togglePayment(payment.id)}
                          aria-label={`Disable ${payment.name}`}
                        >
                          <CloseIcon />
                        </button>
                      </div>
                    ))}
                </div>

                <div className="totals">
                  <div>
                    <span>Subtotal</span>

                    <strong>KSh {formatMoney(subtotal)}</strong>
                  </div>

                  <div>
                    <span>Discount</span>

                    <strong>KSh {formatMoney(discount)}</strong>
                  </div>

                  <div>
                    <span>Amount Paid</span>

                    <strong>KSh {formatMoney(amountPaid)}</strong>
                  </div>

                  <div>
                    <span>Balance</span>

                    <strong>KSh {formatMoney(balance)}</strong>
                  </div>

                  {change > 0 ? (
                    <div className="change-row cash-change-row">
                      <span>Change (Cash)</span>
                      <strong>KSh {formatMoney(change)}</strong>
                    </div>
                  ) : null}

                  {cashBack > 0 ? (
                    <div className="change-row cash-back-row">
                      <span>Cash Back</span>
                      <strong>KSh {formatMoney(cashBack)}</strong>
                    </div>
                  ) : null}
                </div>

                {saleBeingEdited ? (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
                      gap: '8px',
                      marginTop: '10px',
                    }}
                  >
                    <button
                      type="button"
                      className="complete-button"
                      style={{
                        margin: 0,
                        background: '#64748b',
                        minWidth: 0,
                        padding: '0 8px',
                      }}
                      onClick={cancelSaleEdit}
                      disabled={savingSale}
                    >
                      CANCEL EDIT
                    </button>

                    <button
                      type="button"
                      className="complete-button"
                      style={{ margin: 0, minWidth: 0, padding: '0 8px' }}
                      onClick={() => void completeSale()}
                      disabled={!invoiceItems.length || savingSale}
                    >
                      <CheckIcon />
                      {savingSale ? 'SAVING...' : 'UPDATE SALE'}
                    </button>
                  </div>
                ) : (
                  <button
                    className="complete-button"
                    onClick={() => void completeSale()}
                    disabled={!invoiceItems.length || savingSale}
                  >
                    <CheckIcon />
                    {savingSale ? 'SAVING...' : 'COMPLETE SALE'}
                  </button>
                )}
              </aside>
            </div>
          </>
        ) : activeView === 'sales' ? (
          <div className="card" style={{ padding: '20px', overflowX: 'auto' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
                marginBottom: '18px',
              }}
            >
              <div>
                <h2 style={{ margin: 0 }}>Sales History</h2>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    marginTop: '12px',
                    flexWrap: 'wrap',
                  }}
                >
                  <label htmlFor="sales-selected-date">Sales date:</label>

                  <input
                    id="sales-selected-date"
                    type="date"
                    value={salesSelectedDate}
                    onChange={e => setSalesSelectedDate(e.target.value)}
                    style={{
                      padding: '7px 10px',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      fontSize: '13px',
                    }}
                  />

                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    {filteredSalesHistory.length} sale(s)
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="sync-button"
                onClick={() => void loadSalesHistory()}
                disabled={salesLoading}
              >
                {salesLoading ? 'Loading...' : 'Refresh Sales'}
              </button>
            </div>

            {salesLastUpdated && (
              <p style={{ fontSize: '12px', color: '#666' }}>
                Last updated: {salesLastUpdated.toLocaleTimeString()}
              </p>
            )}

            {salesError && (
              <p role="alert" style={{ color: '#c62828', padding: '10px 0' }}>
                {salesError}
              </p>
            )}

            {salesLoading && salesHistory.length === 0 && !salesError && (
              <p>Loading sales history...</p>
            )}

            {!salesLoading && !salesError && salesHistory.length === 0 && (
              <p>No sales have been returned by the server yet.</p>
            )}

            {salesHistory.length > 0 && (
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  minWidth: '650px',
                  fontSize: '13px',
                }}
              >
                <thead>
                  <tr style={{ textAlign: 'left', background: '#f5f6f8' }}>
                    <th style={{ padding: '12px 10px' }}>Invoice</th>
                    <th style={{ padding: '12px 10px' }}>Date</th>
                    <th style={{ padding: '12px 10px' }}>Cashier</th>
                    <th style={{ padding: '12px 10px' }}>Customer</th>
                    <th style={{ padding: '12px 10px', textAlign: 'right' }}>
                      Total (KSh)
                    </th>
                    <th style={{ padding: '12px 10px' }}>Status</th>
                    <th style={{ padding: '12px 10px' }}>Sync</th>
                    <th style={{ padding: '12px 10px' }}>Actions</th>{' '}
                  </tr>
                </thead>

                <tbody>
                  {filteredSalesHistory.map((sale: any, index: number) => {
                    const saleDate = new Date(sale.createdAt || sale.created_at);
                    const today = new Date();

                    const isToday =
                      !Number.isNaN(saleDate.getTime()) &&
                      saleDate.getFullYear() === today.getFullYear() &&
                      saleDate.getMonth() === today.getMonth() &&
                      saleDate.getDate() === today.getDate();

                    return (
                      <tr
                        key={sale._id || sale.id || index}
                        style={{ borderBottom: '1px solid #e5e7eb' }}
                      >
                        <td style={{ padding: '12px 10px' }}>
                          {sale.invoiceNumber || '—'}
                        </td>

                        <td style={{ padding: '12px 10px' }}>
                          {sale.createdAt
                            ? new Date(sale.createdAt).toLocaleString()
                            : '—'}
                        </td>

                        <td style={{ padding: '12px 10px' }}>
                          {sale.cashier?.username ||
                            sale.cashier?.email ||
                            sale.cashierName ||
                            '—'}
                        </td>

                        <td style={{ padding: '12px 10px' }}>
                          {sale.customer?.name || sale.customerName || 'Walk-in'}
                        </td>

                        <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                          {Number(sale.totalAmount ?? sale.total ?? 0).toLocaleString(
                            'en-KE',
                            { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                          )}
                        </td>

                        <td style={{ padding: '12px 10px' }}>
                          {sale.status || sale.paymentStatus || sale.saleStatus || '—'}
                        </td>

                        <td style={{ padding: '12px 10px' }}>
                          {sale.syncStatus === 'SYNCED' ||
                          sale.sync_status === 'SYNCED' ||
                          sale.server_id ? (
                            <span
                              title="Sale synchronized with the server"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                color: '#15803d',
                                fontWeight: 600,
                              }}
                            >
                              <span aria-hidden="true">✓</span>
                              Synced
                            </span>
                          ) : (
                            <span
                              title="Sale is waiting to synchronize"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                color: '#dc2626',
                                fontWeight: 600,
                              }}
                            >
                              <span
                                aria-hidden="true"
                                style={{
                                  width: '9px',
                                  height: '9px',
                                  borderRadius: '50%',
                                  background: '#dc2626',
                                  display: 'inline-block',
                                }}
                              />
                              Pending
                            </span>
                          )}
                        </td>

                        <td style={{ padding: '12px 10px', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            onClick={() => setEditingSale({ ...sale, mode: 'view' })}
                            style={{ padding: '6px 10px', cursor: 'pointer' }}
                          >
                            View
                          </button>

                          {isToday && (
                            <button
                              type="button"
                              onClick={() => startEditingSale(sale)}
                              style={{
                                padding: '6px 10px',
                                marginLeft: '6px',
                                cursor: 'pointer',
                              }}
                            >
                              Edit
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ) : activeView === 'customers' ? (
          renderPlaceholder(
            'Customers',
            'Customer search and customer information will be connected to the Eithermall customer system.'
          )
        ) : activeView === 'receipts' ? (
          renderPlaceholder(
            'Reprint Receipt',
            'Completed invoices and receipt printing will be connected to the sales system.'
          )
        ) : (
          <Settings
            terminalId={terminalId}
            onReregisterTerminal={handleReregisterTerminal}
            registrationLoading={registrationLoading}
            registrationStatus={registrationStatus}
            isOnline={isOnline}
            productSyncStatus={productSyncStatus}
            offlineSalesSyncStatus={offlineSalesSyncStatus}
            offlineSalesSyncResult={offlineSalesSyncResult}
          />
        )}
      </section>
      {/* =====================================================
    SALE DETAILS DIALOG
    ===================================================== */}

      {editingSale && (
        <div className="modal-backdrop" onClick={() => setEditingSale(null)}>
          <div
            className="outsourced-modal sale-details-modal"
            onClick={event => event.stopPropagation()}
            style={{
              width: 'min(900px, 95vw)',
              maxWidth: '900px',
              maxHeight: '85vh',
              overflowY: 'auto',
            }}
          >
            {(() => {
              const { payload, items, payments } = getSaleDetails(editingSale);
              const isView = editingSale.mode === 'view';

              const outsourcedItems = Array.isArray(editingSale.outsourcedItems)
                ? editingSale.outsourcedItems
                : Array.isArray(payload.outsourcedItems)
                  ? payload.outsourcedItems
                  : [];

              const displayItems = [
                ...items,
                ...outsourcedItems.map((item: any, index: number) => ({
                  ...item,
                  _id: item._id || `outsourced-view-${index}`,
                  _isOutsourced: true,
                  name: item.name || 'Outsourced Item',
                  quantity: Number(item.quantity ?? item.qty ?? 1),
                  unit: item.unit || 'Pcs',
                  sellingPrice: Number(
                    item.sellingPrice ?? item.selling_price ?? item.price ?? 0
                  ),
                  discount: Number(item.discount || 0),
                })),
              ];

              const money = (value: any) =>
                Number(value || 0).toLocaleString('en-KE', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                });

              return (
                <>
                  <div
                    className="sale-details-header"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      marginBottom: '16px',
                    }}
                  >
                    <div>
                      <h3 style={{ margin: 0 }}>{isView ? 'View Sale' : 'Edit Sale'}</h3>
                      <p style={{ margin: '6px 0 0', color: '#64748b' }}>
                        {editingSale.invoiceNumber ||
                          editingSale.invoice_number ||
                          'Invoice'}
                      </p>
                    </div>

                    <button type="button" onClick={() => setEditingSale(null)}>
                      Close
                    </button>
                  </div>

                  {!isView && (
                    <p style={{ color: '#b45309' }}>
                      Choose Edit to load this invoice into the POS sale screen.
                    </p>
                  )}

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                      gap: '12px',
                      marginBottom: '20px',
                    }}
                  >
                    <div>
                      <strong>Invoice</strong>
                      <div>
                        {editingSale.invoiceNumber || editingSale.invoice_number || '—'}
                      </div>
                    </div>

                    <div>
                      <strong>Date</strong>
                      <div>
                        {editingSale.createdAt || editingSale.created_at
                          ? new Date(
                              editingSale.createdAt || editingSale.created_at
                            ).toLocaleString()
                          : '—'}
                      </div>
                    </div>

                    <div>
                      <strong>Cashier</strong>
                      <div>
                        {editingSale.cashier?.username ||
                          editingSale.cashierName ||
                          editingSale.cashier_username ||
                          '—'}
                      </div>
                    </div>

                    <div>
                      <strong>Sync status</strong>
                      <div>
                        {editingSale.syncStatus === 'SYNCED' ||
                        editingSale.sync_status === 'SYNCED' ||
                        editingSale.server_id
                          ? '✓ Synced'
                          : '● Pending'}
                      </div>
                    </div>
                  </div>

                  <h4>Products</h4>

                  {displayItems.length === 0 ? (
                    <p>No item details are available for this sale.</p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table
                        style={{
                          width: '100%',
                          borderCollapse: 'collapse',
                          minWidth: '600px',
                          fontSize: '13px',
                        }}
                      >
                        <thead>
                          <tr style={{ background: '#f5f6f8', textAlign: 'left' }}>
                            <th style={{ padding: '10px' }}>Product</th>
                            <th style={{ padding: '10px' }}>Unit</th>
                            <th style={{ padding: '10px', textAlign: 'right' }}>Qty</th>
                            <th style={{ padding: '10px', textAlign: 'right' }}>Price</th>
                            <th style={{ padding: '10px', textAlign: 'right' }}>
                              Discount
                            </th>
                            <th style={{ padding: '10px', textAlign: 'right' }}>Total</th>
                          </tr>
                        </thead>

                        <tbody>
                          {displayItems.map((item: any, index: number) => (
                            <tr
                              key={item._id || item.id || index}
                              style={{ borderBottom: '1px solid #e5e7eb' }}
                            >
                              <td style={{ padding: '10px' }}>
                                {item.product_name ||
                                  item.productName ||
                                  item.product?.name ||
                                  item.name ||
                                  'Product'}

                                {item._isOutsourced && (
                                  <span className="outsourced-item-tag">OUTSOURCED</span>
                                )}
                              </td>

                              <td style={{ padding: '10px' }}>{item.unit || '—'}</td>

                              <td style={{ padding: '10px', textAlign: 'right' }}>
                                {Number(item.quantity || 0)}
                              </td>

                              <td style={{ padding: '10px', textAlign: 'right' }}>
                                {money(
                                  item.selling_price ?? item.sellingPrice ?? item.price
                                )}
                              </td>

                              <td style={{ padding: '10px', textAlign: 'right' }}>
                                {money(item.discount)}
                              </td>

                              <td style={{ padding: '10px', textAlign: 'right' }}>
                                {money(
                                  item.line_total ??
                                    item.lineTotal ??
                                    Number(item.quantity || 0) *
                                      Number(
                                        item.sellingPrice ??
                                          item.selling_price ??
                                          item.price ??
                                          0
                                      ) -
                                      Number(item.discount || 0)
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: '18px',
                      marginLeft: 'auto',
                      maxWidth: '320px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '5px 0',
                      }}
                    >
                      <span>Subtotal</span>
                      <strong>
                        KSh {money(editingSale.subtotal ?? payload.subtotal)}
                      </strong>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '5px 0',
                      }}
                    >
                      <span>Discount</span>
                      <strong>
                        KSh {money(editingSale.discount ?? payload.discount)}
                      </strong>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '8px 0',
                        borderTop: '1px solid #dbe2ea',
                      }}
                    >
                      <strong>Total</strong>
                      <strong>
                        KSh{' '}
                        {money(
                          editingSale.totalAmount ??
                            editingSale.total_amount ??
                            payload.totalAmount ??
                            editingSale.total
                        )}
                      </strong>
                    </div>
                  </div>

                  <h4 style={{ marginTop: '22px' }}>Payments</h4>

                  {payments.length === 0 ? (
                    <p>No payment details are available.</p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table
                        style={{
                          width: '100%',
                          borderCollapse: 'collapse',
                          fontSize: '13px',
                        }}
                      >
                        <thead>
                          <tr style={{ background: '#f5f6f8', textAlign: 'left' }}>
                            <th style={{ padding: '10px' }}>Method</th>
                            <th style={{ padding: '10px' }}>Reference</th>
                            <th style={{ padding: '10px', textAlign: 'right' }}>
                              Amount
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {payments.map((payment: any, index: number) => (
                            <tr key={payment._id || payment.id || index}>
                              <td style={{ padding: '10px' }}>
                                {payment.methodName ||
                                  payment.name ||
                                  payment.method?.name ||
                                  'Payment'}
                              </td>

                              <td style={{ padding: '10px' }}>
                                {payment.reference || '—'}
                              </td>

                              <td style={{ padding: '10px', textAlign: 'right' }}>
                                KSh {money(payment.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'flex-end',
                      gap: '10px',
                      marginTop: '20px',
                    }}
                  >
                    {isView && (
                      <button
                        type="button"
                        onClick={() => reprintSaleReceipt(editingSale)}
                      >
                        Reprint Receipt
                      </button>
                    )}

                    <button type="button" onClick={() => setEditingSale(null)}>
                      Close Invoice
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* =====================================================
    HELD ORDERS - MODERN WINDOW
    ===================================================== */}

      {showHeldOrders && (
        <div
          className="modal-backdrop held-orders-backdrop"
          onClick={() => {
            setShowHeldOrders(false);
            setSelectedHeldOrder(null);
          }}
        >
          <section
            className="held-orders-window"
            onClick={event => event.stopPropagation()}
          >
            {/* HEADER */}
            <header className="held-orders-header">
              <div className="held-orders-heading">
                <div className="held-orders-bookmark">▮</div>

                <div>
                  <h2>Orders on Hold</h2>
                  <p>Saved sales you can resume later</p>
                </div>
              </div>

              <div className="held-orders-header-actions">
                <div className="held-orders-view-toggle">
                  <button
                    className={heldOrdersView === 'list' ? 'active' : ''}
                    onClick={() => setHeldOrdersView('list')}
                  >
                    ☷ List
                  </button>

                  <button
                    className={heldOrdersView === 'tiles' ? 'active' : ''}
                    onClick={() => setHeldOrdersView('tiles')}
                  >
                    ▦ Tiles
                  </button>
                </div>

                <button
                  className="held-orders-close"
                  onClick={() => {
                    setShowHeldOrders(false);
                    setSelectedHeldOrder(null);
                  }}
                  title="Close"
                >
                  ×
                </button>
              </div>
            </header>

            {/* SEARCH AND FILTERS */}
            <div className="held-orders-toolbar">
              <input
                type="text"
                placeholder="Search held orders, customer, or items..."
                value={heldOrderSearch}
                onChange={event => setHeldOrderSearch(event.target.value)}
              />

              <select
                value={heldOrderCustomerFilter}
                onChange={event => setHeldOrderCustomerFilter(event.target.value)}
              >
                <option value="all">All Customers</option>
                <option value="walk-in">Walk-in Customers</option>

                {Array.from(
                  new Set(
                    heldOrders
                      .map(order => order.customer?.name)
                      .filter((name): name is string => Boolean(name))
                  )
                ).map(name => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={heldOrderSort}
                onChange={event =>
                  setHeldOrderSort(
                    event.target.value as 'newest' | 'oldest' | 'highest' | 'lowest'
                  )
                }
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="highest">Highest Amount</option>
                <option value="lowest">Lowest Amount</option>
              </select>

              <button
                className="held-orders-refresh"
                onClick={async () => {
                  try {
                    const savedOrders = await (window as any).electronAPI.getHeldOrders();

                    setHeldOrders(Array.isArray(savedOrders) ? savedOrders : []);
                  } catch (error) {
                    console.error('Failed to refresh held orders:', error);
                  }
                }}
                title="Refresh"
              >
                ↻
              </button>
            </div>

            {/* FILTERED ORDERS */}
            {(() => {
              const filteredOrders = heldOrders
                .filter(order => {
                  const customerName =
                    order.customer?.name || order.customerSearch || 'Walk-in Customer';

                  const search = heldOrderSearch.trim().toLowerCase();

                  const matchesSearch =
                    !search ||
                    order.id.toLowerCase().includes(search) ||
                    customerName.toLowerCase().includes(search) ||
                    order.items.some(item => item.name.toLowerCase().includes(search));

                  const matchesCustomer =
                    heldOrderCustomerFilter === 'all' ||
                    (heldOrderCustomerFilter === 'walk-in'
                      ? !order.customer?.name
                      : customerName === heldOrderCustomerFilter);

                  return matchesSearch && matchesCustomer;
                })
                .sort((a, b) => {
                  switch (heldOrderSort) {
                    case 'oldest':
                      return (
                        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
                      );

                    case 'highest':
                      return b.total - a.total;

                    case 'lowest':
                      return a.total - b.total;

                    default:
                      return (
                        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
                      );
                  }
                });

              return (
                <>
                  {/* LIST VIEW */}
                  {heldOrdersView === 'list' && (
                    <div className="held-orders-list-container">
                      {filteredOrders.length > 0 ? (
                        <table className="held-orders-table">
                          <thead>
                            <tr>
                              <th>Hold ID</th>
                              <th>Customer</th>
                              <th>Items</th>
                              <th>Total</th>
                              <th>Created</th>
                              <th>Actions</th>
                            </tr>
                          </thead>

                          <tbody>
                            {filteredOrders.map(order => (
                              <tr key={order.id}>
                                <td>
                                  <strong>{order.id}</strong>
                                </td>

                                <td>
                                  <div className="held-customer-cell">
                                    <span className="held-customer-avatar">♙</span>

                                    <div>
                                      <strong>
                                        {order.customer?.name ||
                                          order.customerSearch ||
                                          'Walk-in Customer'}
                                      </strong>

                                      {order.customer?.customerCode && (
                                        <small>Code: {order.customer.customerCode}</small>
                                      )}

                                      {order.customer?.phone && (
                                        <small>Phone: {order.customer.phone}</small>
                                      )}

                                      {order.customer && (
                                        <small>
                                          Credit:{' '}
                                          {order.customer.creditAllowed
                                            ? `Allowed (Limit: KSh ${Number(
                                                order.customer.creditLimit || 0
                                              ).toLocaleString('en-KE')})`
                                            : 'Not Allowed'}
                                        </small>
                                      )}

                                      {order.customer?.creditAllowed && (
                                        <small>
                                          Balance: KSh{' '}
                                          {Number(
                                            order.customer.currentBalance || 0
                                          ).toLocaleString('en-KE')}
                                        </small>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                <td>
                                  <strong>{order.items.length} items</strong>

                                  <small className="held-item-preview">
                                    {order.items
                                      .slice(0, 3)
                                      .map(item => item.name)
                                      .join(', ')}
                                  </small>
                                </td>

                                <td>
                                  <strong>
                                    KSh{' '}
                                    {Number(order.total).toLocaleString('en-KE', {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })}
                                  </strong>
                                </td>

                                <td>{order.createdAt}</td>

                                <td>
                                  <div className="held-order-actions">
                                    <button
                                      className="held-resume-button"
                                      onClick={() => resumeOrder(order)}
                                    >
                                      Resume
                                    </button>

                                    <button
                                      className="held-delete-button"
                                      onClick={() => deleteHeldOrder(order.id)}
                                      title="Delete held order"
                                    >
                                      🗑
                                    </button>

                                    <button
                                      className="held-more-button"
                                      onClick={() => setSelectedHeldOrder(order)}
                                      title="View details"
                                    >
                                      ⋯
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="held-orders-empty">
                          <div>▣</div>
                          <h3>No held orders found</h3>
                          <p>Try another search or create a held order.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TILE VIEW */}
                  {heldOrdersView === 'tiles' && (
                    <div className="held-orders-tile-container">
                      {filteredOrders.length > 0 ? (
                        filteredOrders.map((order, index) => (
                          <article
                            key={order.id}
                            className={`held-order-card held-order-card-${index % 3}`}
                          >
                            <div className="held-order-card-top">
                              <div>
                                <span className="held-order-card-bookmark">▮</span>

                                <strong>{order.id}</strong>
                              </div>

                              <span className="held-order-item-count">
                                {order.items.length} items
                              </span>
                            </div>

                            <div className="held-order-card-customer">
                              <div className="held-order-card-customer-name">
                                ♙{' '}
                                {order.customer?.name ||
                                  order.customerSearch ||
                                  'Walk-in Customer'}
                              </div>

                              {order.customer?.customerCode && (
                                <div className="held-order-card-customer-info">
                                  Code: {order.customer.customerCode}
                                </div>
                              )}

                              {order.customer?.phone && (
                                <div className="held-order-card-customer-info">
                                  Phone: {order.customer.phone}
                                </div>
                              )}

                              {order.customer && (
                                <div className="held-order-card-customer-info">
                                  Credit:{' '}
                                  {order.customer.creditAllowed
                                    ? 'Allowed'
                                    : 'Not Allowed'}
                                </div>
                              )}

                              {order.customer?.creditAllowed && (
                                <div className="held-order-card-customer-info">
                                  Limit: KSh{' '}
                                  {Number(order.customer.creditLimit || 0).toLocaleString(
                                    'en-KE'
                                  )}
                                  {' · '}
                                  Balance: KSh{' '}
                                  {Number(
                                    order.customer.currentBalance || 0
                                  ).toLocaleString('en-KE')}
                                </div>
                              )}
                            </div>

                            <div className="held-order-card-total">
                              KSh{' '}
                              {Number(order.total).toLocaleString('en-KE', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </div>

                            <div className="held-order-card-date">
                              ◷ {order.createdAt}
                            </div>

                            <div className="held-order-card-actions">
                              <button
                                className="held-resume-button"
                                onClick={() => resumeOrder(order)}
                              >
                                ▶ Resume
                              </button>

                              <button
                                className="held-delete-button"
                                onClick={() => deleteHeldOrder(order.id)}
                              >
                                🗑
                              </button>
                            </div>
                          </article>
                        ))
                      ) : (
                        <div className="held-orders-empty">
                          <div>▣</div>
                          <h3>No held orders found</h3>
                          <p>Try another search or create a held order.</p>
                        </div>
                      )}
                    </div>
                  )}

                  <footer className="held-orders-footer">
                    <span>
                      Showing {filteredOrders.length} of {heldOrders.length} held orders
                    </span>

                    <button
                      onClick={() => {
                        setShowHeldOrders(false);
                        setSelectedHeldOrder(null);
                      }}
                    >
                      Close
                    </button>
                  </footer>
                </>
              );
            })()}

            {/* DETAILS SIDE PANEL */}
            {selectedHeldOrder && (
              <div
                className="held-details-overlay"
                onClick={() => setSelectedHeldOrder(null)}
              >
                <aside
                  className="held-details-panel"
                  onClick={event => event.stopPropagation()}
                >
                  <header>
                    <div>
                      <h3>Held Order Details</h3>
                      <p>{selectedHeldOrder.id}</p>
                    </div>

                    <button onClick={() => setSelectedHeldOrder(null)}>×</button>
                  </header>

                  <div className="held-details-summary">
                    <p>
                      <strong>Customer:</strong>{' '}
                      {selectedHeldOrder.customer?.name ||
                        selectedHeldOrder.customerSearch ||
                        'Walk-in Customer'}
                    </p>

                    {selectedHeldOrder.customer?.customerCode && (
                      <p>
                        <strong>Customer Code:</strong>{' '}
                        {selectedHeldOrder.customer.customerCode}
                      </p>
                    )}

                    {selectedHeldOrder.customer?.phone && (
                      <p>
                        <strong>Phone:</strong> {selectedHeldOrder.customer.phone}
                      </p>
                    )}

                    {selectedHeldOrder.customer && (
                      <>
                        <p>
                          <strong>Credit Allowed:</strong>{' '}
                          {selectedHeldOrder.customer.creditAllowed ? 'Yes' : 'No'}
                        </p>

                        <p>
                          <strong>Credit Limit:</strong> KSh{' '}
                          {Number(
                            selectedHeldOrder.customer.creditLimit || 0
                          ).toLocaleString('en-KE', {
                            minimumFractionDigits: 2,
                          })}
                        </p>

                        <p>
                          <strong>Current Balance:</strong> KSh{' '}
                          {Number(
                            selectedHeldOrder.customer.currentBalance || 0
                          ).toLocaleString('en-KE', {
                            minimumFractionDigits: 2,
                          })}
                        </p>
                      </>
                    )}

                    <p>
                      <strong>Created:</strong> {selectedHeldOrder.createdAt}
                    </p>

                    <p>
                      <strong>Items:</strong> {selectedHeldOrder.items.length}
                    </p>

                    <p className="held-details-total">
                      <strong>Total:</strong> KSh{' '}
                      {Number(selectedHeldOrder.total).toLocaleString('en-KE', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  </div>

                  <h4>Items</h4>

                  <div className="held-details-items">
                    <table>
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th>Qty</th>
                          <th>Price</th>
                          <th>Total</th>
                        </tr>
                      </thead>

                      <tbody>
                        {selectedHeldOrder.items.map((item, index) => (
                          <tr key={`${item.sku}-${index}`}>
                            <td>{item.name}</td>
                            <td>
                              {item.qty} {item.unit}
                            </td>
                            <td>
                              {Number(item.price).toLocaleString('en-KE', {
                                minimumFractionDigits: 2,
                              })}
                            </td>
                            <td>
                              {Number(
                                item.qty * item.price - item.discount
                              ).toLocaleString('en-KE', {
                                minimumFractionDigits: 2,
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="held-details-actions">
                    <button
                      className="held-resume-button"
                      onClick={() => resumeOrder(selectedHeldOrder)}
                    >
                      ▶ Resume Order
                    </button>

                    <button
                      className="held-delete-button"
                      onClick={() => {
                        deleteHeldOrder(selectedHeldOrder.id);
                        setSelectedHeldOrder(null);
                      }}
                    >
                      Delete Order
                    </button>
                  </div>
                </aside>
              </div>
            )}
          </section>
        </div>
      )}

      {/* =====================================================
          OUTSOURCED ITEM
          ===================================================== */}

      {showOutsourced && (
        <div className="modal-backdrop" onClick={() => setShowOutsourced(false)}>
          <div
            className="outsourced-modal outsourced-modal-modern"
            onClick={event => event.stopPropagation()}
          >
            <div className="outsourced-header">
              <div>
                <h3>Add Outsourced Item</h3>
                <p>Item not available in the product catalogue</p>
              </div>

              <button
                type="button"
                className="outsourced-close"
                onClick={() => setShowOutsourced(false)}
              >
                ×
              </button>
            </div>

            <form
              onSubmit={event => {
                event.preventDefault();
                addOutsourcedItem();
              }}
              className="outsourced-form"
            >
              <label className="outsourced-field outsourced-full">
                <span>Item Name</span>
                <input
                  autoFocus
                  required
                  value={outsourcedName}
                  onChange={event => setOutsourcedName(event.target.value)}
                  placeholder="Enter item name"
                />
              </label>

              <label className="outsourced-field outsourced-full">
                <span>Unit of Measure</span>
                <input
                  required
                  value={outsourcedUnit}
                  onChange={event => setOutsourcedUnit(event.target.value)}
                  placeholder="e.g. Pcs, Dozen, Carton, Bale"
                />
              </label>

              <div className="outsourced-price-grid">
                <label className="outsourced-field">
                  <span>Buying Price</span>
                  <div className="outsourced-money-input">
                    <span>KSh</span>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={outsourcedBuyingPrice}
                      onChange={event => setOutsourcedBuyingPrice(event.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                </label>

                <label className="outsourced-field">
                  <span>Selling Price</span>
                  <div className="outsourced-money-input selling-price">
                    <span>KSh</span>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={outsourcedSellingPrice}
                      onChange={event => setOutsourcedSellingPrice(event.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                </label>
              </div>

              <label className="outsourced-field outsourced-quantity">
                <span>Quantity</span>
                <input
                  required
                  type="number"
                  min="0.01"
                  step="any"
                  value={outsourcedQuantity}
                  onChange={event => setOutsourcedQuantity(event.target.value)}
                />
              </label>

              <div className="outsourced-actions">
                <button
                  type="button"
                  className="outsourced-cancel"
                  onClick={() => setShowOutsourced(false)}
                >
                  Cancel
                </button>

                <button type="submit" className="outsourced-submit">
                  Add to Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
export default App;
