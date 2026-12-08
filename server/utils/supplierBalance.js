import Supplier from '../models/Supplier.js';
import Purchase from '../models/Purchase.js';

export const recalculateSupplierBalance = async (supplierId, session = null) => {
  if (!supplierId) return;

  const supplierQuery = Supplier.findById(supplierId);

  if (session) {
    supplierQuery.session(session);
  }

  const supplier = await supplierQuery;

  if (!supplier) return;

  const purchaseQuery = Purchase.find({
    supplier: supplierId,
    status: { $ne: 'CANCELLED' },
  });

  if (session) {
    purchaseQuery.session(session);
  }

  const purchases = await purchaseQuery;

  const outstandingBalance = purchases.reduce(
    (sum, purchase) => sum + Number(purchase.balance || 0),
    0
  );

  supplier.currentBalance = Math.max(outstandingBalance, 0);

  if (session) {
    await supplier.save({ session });
  } else {
    await supplier.save();
  }

  return supplier.currentBalance;
};
