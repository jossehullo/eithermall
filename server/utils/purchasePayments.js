import Purchase from '../models/Purchase.js';
import SupplierPayment from '../models/SupplierPayment.js';
import SupplierPaymentAllocation from '../models/SupplierPaymentAllocation.js';

/* =====================================
   GET RECEIVING PAYMENT TOTAL
===================================== */

export function getReceivingPaymentTotal(purchase) {
  /*
   * New purchases use payments[].
   *
   * Older purchases may not have payments[],
   * so their existing amountPaid is treated
   * as the historical receiving payment.
   */

  if (Array.isArray(purchase.payments) && purchase.payments.length > 0) {
    return purchase.payments.reduce(
      (sum, payment) => sum + Number(payment.amount || 0),
      0
    );
  }

  return Number(purchase.amountPaid || 0);
}

/* =====================================
   RESET LATER SUPPLIER PAYMENTS
   FOR PURCHASE EDIT
===================================== */

export async function resetLaterSupplierPaymentsForPurchase(purchaseId, session = null) {
  if (!purchaseId) {
    return;
  }

  const allocationQuery = SupplierPaymentAllocation.find({
    purchase: purchaseId,
  });

  if (session) {
    allocationQuery.session(session);
  }

  const allocations = await allocationQuery;

  if (allocations.length === 0) {
    return;
  }

  /*
   * Group allocations by SupplierPayment.
   */

  const paymentIds = [
    ...new Set(allocations.map(allocation => String(allocation.supplierPayment))),
  ];

  for (const paymentId of paymentIds) {
    const paymentAllocationsQuery = SupplierPaymentAllocation.find({
      supplierPayment: paymentId,
    });

    if (session) {
      paymentAllocationsQuery.session(session);
    }

    const paymentAllocations = await paymentAllocationsQuery;

    /*
     * We only automatically void a supplier payment
     * when it belongs entirely to this purchase.
     *
     * A split supplier payment across multiple
     * purchases must not be silently destroyed.
     */

    const belongsOnlyToThisPurchase = paymentAllocations.every(
      allocation => String(allocation.purchase) === String(purchaseId)
    );

    if (!belongsOnlyToThisPurchase) {
      throw new Error(
        'This purchase has a supplier payment that is allocated to multiple purchase invoices. Remove or reallocate that supplier payment before editing this purchase.'
      );
    }

    const paymentQuery = SupplierPayment.findById(paymentId);

    if (session) {
      paymentQuery.session(session);
    }

    const supplierPayment = await paymentQuery;

    if (supplierPayment) {
      supplierPayment.status = 'VOIDED';

      if (session) {
        await supplierPayment.save({
          session,
        });
      } else {
        await supplierPayment.save();
      }
    }

    if (session) {
      await SupplierPaymentAllocation.deleteMany(
        {
          supplierPayment: paymentId,
        },
        { session }
      );
    } else {
      await SupplierPaymentAllocation.deleteMany({
        supplierPayment: paymentId,
      });
    }
  }
}

/* =====================================
   RECALCULATE PURCHASE PAYMENTS
===================================== */

export async function recalculatePurchasePayments(purchaseId, session = null) {
  if (!purchaseId) {
    return null;
  }

  const purchaseQuery = Purchase.findById(purchaseId);

  if (session) {
    purchaseQuery.session(session);
  }

  const purchase = await purchaseQuery;

  if (!purchase) {
    return null;
  }

  /* ===============================
     RECEIVING PAYMENTS
  =============================== */

  const receivingPaymentTotal = getReceivingPaymentTotal(purchase);

  /* ===============================
     LATER SUPPLIER PAYMENTS
  =============================== */

  const allocationQuery = SupplierPaymentAllocation.find({
    purchase: purchase._id,
  });

  if (session) {
    allocationQuery.session(session);
  }

  const allocations = await allocationQuery;

  const laterSupplierPaymentTotal = allocations.reduce(
    (sum, allocation) => sum + Number(allocation.amount || 0),
    0
  );

  /* ===============================
     FINAL TOTALS
  =============================== */

  const totalPaid = receivingPaymentTotal + laterSupplierPaymentTotal;

  const balance = Math.max(Number(purchase.totalAmount || 0) - totalPaid, 0);

  purchase.amountPaid = totalPaid;
  purchase.balance = balance;

  if (session) {
    await purchase.save({ session });
  } else {
    await purchase.save();
  }

  return {
    purchase,
    receivingPaymentTotal,
    laterSupplierPaymentTotal,
    totalPaid,
    balance,
  };
}
