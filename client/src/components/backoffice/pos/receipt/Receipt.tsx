'use client';

import styles from './Receipt.module.css';

interface ReceiptProps {
  sale: any;
}

export default function Receipt({ sale }: ReceiptProps) {
  if (!sale) return null;

  const itemCount = sale.items.length + (sale.outsourcedItems?.length || 0);

  const compact = itemCount > 20 ? '10px' : itemCount > 10 ? '11px' : '12px';

  const cashPayment =
    sale.payments?.find((p: any) => p.methodName.toLowerCase() === 'cash')?.amount || 0;

  const change = Math.max(cashPayment - sale.totalAmount, 0);

  return (
    <div className={styles.receipt} style={{ fontSize: compact }}>
      {/* Header */}

      <div className={styles.header}>
        <h2>Eithermall</h2>

        <p>Sales Receipt</p>

        <p>{new Date(sale.saleDate).toLocaleString()}</p>

        <p>Receipt #: {sale.invoiceNumber}</p>

        <p>Customer: {sale.customer?.name || 'Walk-in Customer'}</p>
      </div>

      <hr />

      {/* Products */}

      {sale.items.map((item: any) => (
        <div key={item._id} className={styles.item}>
          <div className={styles.itemRow}>
            <div className={styles.itemLeft}>
              <div className={styles.itemName}>
                {item.product?.name || 'Unknown Product'}
              </div>

              <div className={styles.itemDetails}>
                {item.quantity} {item.unit} × KSh {item.sellingPrice.toFixed(2)}
              </div>
            </div>

            <div className={styles.itemRight}>{item.lineTotal.toFixed(2)}</div>
          </div>
        </div>
      ))}

      {/* Outsourced */}

      {sale.outsourcedItems?.map((item: any) => (
        <div key={item._id} className={styles.item}>
          <div className={styles.itemRow}>
            <div className={styles.itemLeft}>
              <div className={styles.itemName}>{item.name}</div>

              <div className={styles.itemDetails}>
                {item.quantity} × KSh {item.sellingPrice.toFixed(2)}
              </div>
            </div>

            <div className={styles.itemRight}>{item.lineTotal.toFixed(2)}</div>
          </div>
        </div>
      ))}

      <hr />

      {/* Totals */}

      <div className={styles.summary}>
        <div className={styles.summaryRow}>
          <span>TOTAL</span>
          <strong>KSh {sale.totalAmount.toFixed(2)}</strong>
        </div>

        {sale.payments?.map((payment: any) => (
          <div key={payment.method + payment.methodName} className={styles.summaryRow}>
            <span>{payment.methodName}</span>

            <span>KSh {payment.amount.toFixed(2)}</span>
          </div>
        ))}

        {change > 0 && (
          <div className={styles.summaryRow}>
            <span>CHANGE</span>

            <strong>KSh {change.toFixed(2)}</strong>
          </div>
        )}
      </div>

      <hr />

      {/* Footer */}

      <div className={styles.footer}>
        <p>Served by {sale.cashier?.username || 'Cashier'}</p>

        <p>Thank you and welcome again.</p>

        <p>Shop online at www.eithermall.com</p>
      </div>
    </div>
  );
}
