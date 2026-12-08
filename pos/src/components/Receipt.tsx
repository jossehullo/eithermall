type ReceiptSettings = {
  enabled?: boolean;
  printerName?: string;
  paperSize?: '58mm' | '80mm';
  shopName?: string;
  shopAddress?: string;
  phoneNumber?: string;
  email?: string;
  kraPin?: string;
  receiptFooter?: string;
};

type ReceiptOptions = {
  sale: any;
  payload: any;
  items: any[];
  payments: any[];
  settings: ReceiptSettings;
  isReprint?: boolean;
};

export function buildReceiptHtml({
  sale,
  payload,
  items,
  payments,
  settings,
  isReprint = false,
}: ReceiptOptions): string {
  const escapeHtml = (value: any) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const money = (value: any) =>
    Number(value || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const invoiceNumber = sale.invoiceNumber || sale.invoice_number || '—';

  const saleDate =
    sale.createdAt || sale.created_at
      ? new Date(sale.createdAt || sale.created_at).toLocaleString('en-KE')
      : '—';

  const cashier =
    sale.cashier?.username || sale.cashierName || sale.cashier_username || '—';

  const customerName =
    sale.customerName ||
    sale.customer_name ||
    sale.customer?.name ||
    payload.customerName ||
    payload.customer?.name ||
    '';

  const terminal = sale.terminalId || sale.terminal_id || sale.terminal?.name || '—';

  const shopName = settings.shopName?.trim() || '';
  const shopAddress = settings.shopAddress?.trim() || '';
  const phoneNumber = settings.phoneNumber?.trim() || '';
  const email = settings.email?.trim() || '';
  const kraPin = settings.kraPin?.trim() || '';
  const footer = settings.receiptFooter?.trim() || '';

  const subtotal = Number(sale.subtotal ?? payload.subtotal ?? 0);
  const discount = Number(sale.discount ?? payload.discount ?? 0);
  const total = Number(
    sale.totalAmount ?? sale.total_amount ?? payload.totalAmount ?? sale.total ?? 0
  );

  const totalPaid = payments.reduce(
    (sum: number, payment: any) => sum + (Number(payment.amount) || 0),
    0
  );

  const cashPaid = payments.reduce((sum: number, payment: any) => {
    const method = String(
      payment.methodType ||
        payment.type ||
        payment.method?.type ||
        payment.methodName ||
        payment.name ||
        payment.method?.name ||
        ''
    ).toLowerCase();

    return sum + (method.includes('cash') ? Number(payment.amount) || 0 : 0);
  }, 0);

  const nonCashPaid = Math.max(totalPaid - cashPaid, 0);

  const balanceDue = Math.max(total - totalPaid, 0);

  // Non-cash overpayment is returned from the cashbox as Cash Back.
  const cashBack = Math.max(nonCashPaid - total, 0);

  // Only cash overpayment generates Change.
  const remainingAfterNonCash = Math.max(total - nonCashPaid, 0);
  const change = Math.max(cashPaid - remainingAfterNonCash, 0);

  const itemRows = items
    .map((item: any, index: number) => {
      const name =
        item.product_name ||
        item.productName ||
        item.product?.name ||
        item.name ||
        'Product';

      const quantity = Number(item.quantity ?? item.qty ?? 0);
      const unit = item.unit || 'Pcs';
      const price = Number(item.selling_price ?? item.sellingPrice ?? item.price ?? 0);

      const itemDiscount = Number(item.discount || 0);
      const lineTotal = Number(
        item.line_total ?? item.lineTotal ?? quantity * price - itemDiscount
      );

      return `
        <tr>
          <td class="item-name">
            <span class="item-index">${index + 1}.</span>
            ${escapeHtml(name)}
          </td>
          <td class="number">${quantity}</td>
          <td class="unit">${escapeHtml(unit)}</td>
          <td class="number">${money(price)}</td>
          <td class="number">${money(lineTotal)}</td>
        </tr>
      `;
    })
    .join('');

  const paymentRows = payments
    .map((payment: any) => {
      const method =
        payment.methodName || payment.name || payment.method?.name || 'Payment';

      return `
        <div class="summary-row">
          <span>${escapeHtml(method)}:</span>
          <span>KSh ${money(payment.amount)}</span>
        </div>
      `;
    })
    .join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>Receipt ${escapeHtml(invoiceNumber)}</title>

  <style>
    * {
      box-sizing: border-box;
    }

   @page {
    margin: 0;
    size: auto; /* Overrides automatic Letter page canvas templates */
  }

html {
  width: 100%;
  margin: 0;
  padding: 0;
  overflow-x: hidden;
}

body {
  width: 100%;
  max-width: ${settings.paperSize === '58mm' ? '54mm' : '74mm'};
  margin: 0;
  padding: 1.5mm;
  box-sizing: border-box;
  color: #000;
  background: #fff;
  font-family: Arial, Helvetica, sans-serif;
  font-size: 11px;
  line-height: 1.35;
  overflow-wrap: anywhere;
  overflow-x: hidden;
  height: auto;
  page-break-inside: avoid;
}
    .store-name {
      text-align: center;
      font-size: 17px;
      font-weight: 900;
      line-height: 1.2;
      margin: 0 0 5px;
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }

    .store-details {
      text-align: center;
      font-size: 10px;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }

    .divider {
      border: 0;
      border-top: 1px dashed #000;
      margin: 9px 0;
    }

    .receipt-title {
      text-align: center;
      font-size: 17px;
      font-weight: 900;
      margin: 8px 0 10px;
    }

    .reprint {
  text-align: center;
  font-weight: 600;
  font-size: 8px;
  margin-top: 8px;
  letter-spacing: 1px;
}

    .details {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 4px 6px;
      font-size: 10px;
      line-height: 1.4;
    }

    .details strong {
      white-space: nowrap;
    }

    .details span {
      text-align: right;
      overflow-wrap: anywhere;
    }

 table {
  width: 100%;
  max-width: 100%;
  border-collapse: collapse;
  margin: 8px 0;
  table-layout: fixed;
  font-size: 9px;
}

th,
td {
  box-sizing: border-box;
  padding: 5px 1px;
  overflow-wrap: anywhere;
  vertical-align: top;
}

th {
  font-weight: 800;
  border-top: 1px dashed #000;
  border-bottom: 1px dashed #000;
}

td {
  border-bottom: 1px dotted #aaa;
}

th:first-child,
td:first-child {
  text-align: left;
}

.number {
  text-align: right;
  white-space: nowrap;
}

.unit {
  text-align: center;
}

.item-name {
  min-width: 0;
  overflow-wrap: anywhere;
}
    .summary {
      margin: 8px 0;
      font-size: 11px;
    }

    .summary-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 4px;
  padding: 3px 0;
  width: 100%;
  min-width: 0;
}

.summary-row span,
.summary-row strong {
  min-width: 0;
  overflow-wrap: anywhere;
}

.summary-row span:last-child,
.summary-row strong:last-child {
  text-align: right;
}

    .grand-total {
      font-size: 16px;
      font-weight: 900;
      border-top: 1px dashed #000;
      margin-top: 5px;
      padding-top: 8px;
    }

    .payment-title {
      font-size: 13px;
      font-weight: 900;
      margin: 10px 0 5px;
    }

    .change-row {
      font-weight: 900;
    }

    .footer {
      text-align: center;
      font-weight: 700;
      margin: 14px 0 5px;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }

    @media print {
  * {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
  }
  body {
    background: #fff !important;
    color: #000 !important;
  }
}
  </style>
</head>

<body>
  <header>
    <h1 class="store-name">${escapeHtml(shopName)}</h1>

    <div class="store-details">
  ${shopAddress ? `${escapeHtml(shopAddress)}<br />` : ''}
  ${phoneNumber ? `Tel: ${escapeHtml(phoneNumber)}<br />` : ''}
  ${email ? `${escapeHtml(email)}<br />` : ''}
  ${kraPin ? `KRA PIN: ${escapeHtml(kraPin)}` : ''}
</div>
  </header>

  <hr class="divider" />

  <h2 class="receipt-title">SALES RECEIPT</h2>

  

  <section class="details">
    <strong>Invoice:</strong>
    <span>${escapeHtml(invoiceNumber)}</span>

    <strong>Date:</strong>
    <span>${escapeHtml(saleDate)}</span>

    <strong>Cashier:</strong>
    <span>${escapeHtml(cashier)}</span>

${
  customerName
    ? `
  <strong>Customer:</strong>
  <span>${escapeHtml(customerName)}</span>
`
    : ''
}

    <strong>Terminal:</strong>
    <span>${escapeHtml(terminal)}</span>
  </section>

  <table>
  <colgroup>
  ${
    settings.paperSize === '58mm'
      ? `
        <col style="width:24%">
        <col style="width:10%">
        <col style="width:12%">
        <col style="width:26%">
        <col style="width:28%">
      `
      : `
        <col style="width:32%">
        <col style="width:10%">
        <col style="width:12%">
        <col style="width:23%">
        <col style="width:23%">
      `
  }
</colgroup>
  <thead>
      <tr>
        <th>ITEM</th>
        <th class="number">QTY</th>
        <th class="unit">UNIT</th>
        <th class="number">PRICE</th>
        <th class="number">TOTAL</th>
      </tr>
    </thead>

    <tbody>
      ${itemRows || '<tr><td colspan="5">No item details available</td></tr>'}
    </tbody>
  </table>

  <section class="summary">
    <div class="summary-row">
      <span>Subtotal:</span>
      <span>KSh ${money(subtotal)}</span>
    </div>

    <div class="summary-row">
      <span>Discount:</span>
      <span>KSh ${money(discount)}</span>
    </div>

    <div class="summary-row grand-total">
      <span>TOTAL:</span>
      <span>KSh ${money(total)}</span>
    </div>
  </section>

  <hr class="divider" />

  <h3 class="payment-title">PAYMENT DETAILS</h3>

  ${paymentRows || '<div>No payment details available</div>'}
  ${
    balanceDue > 0
      ? `<div class="summary-row">
         <strong>Balance Due:</strong>
         <strong>KSh ${money(balanceDue)}</strong>
       </div>`
      : ''
  }

  ${
    change > 0
      ? `<div class="summary-row change-row">
           <span>Change:</span>
           <span>KSh ${money(change)}</span>
         </div>`
      : ''
  }

  ${
    cashBack > 0
      ? `<div class="summary-row change-row">
           <span>Cash Back:</span>
           <span>KSh ${money(cashBack)}</span>
         </div>`
      : ''
  }

  <hr class="divider" />

  <footer class="footer">
  ${escapeHtml(footer)}
</footer>

${isReprint ? '<div class="reprint">REPRINT</div>' : ''}
</body>
</html>
`;
}
