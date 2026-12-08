import mongoose from 'mongoose';
import CustomerReceipt from '../models/CustomerReceipt.js';
import CustomerReceiptAllocation from '../models/CustomerReceiptAllocation.js';
import Customer from '../models/Customer.js';
import Sale from '../models/Sale.js';
import PaymentMethod from '../models/PaymentMethod.js';
import User from '../models/User.js';

/* =====================================
   GET NEXT RECEIPT NUMBER
===================================== */

export const getNextReceiptNumber = async (req, res) => {
  try {
    const today = new Date();

    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');

    const prefix = `CR-${y}${m}${d}-`;

    const lastReceipt = await CustomerReceipt.findOne({
      receiptNumber: new RegExp(`^${prefix}`),
    }).sort({ receiptNumber: -1 });

    let nextNumber = 1;

    if (lastReceipt) {
      const parts = lastReceipt.receiptNumber.split('-');
      nextNumber = Number(parts[2]) + 1;
    }

    const receiptNumber = prefix + String(nextNumber).padStart(4, '0');

    res.json({
      receiptNumber,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to generate receipt number.',
    });
  }
};

/* =====================================
   GET OPEN INVOICES FOR CUSTOMER
===================================== */

export const getCustomerOpenInvoices = async (req, res) => {
  try {
    const { customerId } = req.params;

    if (!customerId) {
      return res.status(400).json({
        message: 'Customer ID is required.',
      });
    }

    const customer = await Customer.findById(customerId);

    if (!customer) {
      return res.status(404).json({
        message: 'Customer not found.',
      });
    }

    const sales = await Sale.find({
      customer: customerId,
      status: 'COMPLETED',
      balance: { $gt: 0 },
    })
      .sort({ saleDate: 1, createdAt: 1 })
      .select('invoiceNumber saleDate totalAmount amountPaid balance');

    res.json({
      customer,
      invoices: sales,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch customer open invoices.',
    });
  }
};

/* =====================================
   GET CUSTOMER RECEIPTS
===================================== */

export const getCustomerReceipts = async (req, res) => {
  try {
    const selectedDate = req.query.date ? new Date(req.query.date) : new Date();

    selectedDate.setHours(0, 0, 0, 0);

    const nextDate = new Date(selectedDate);
    nextDate.setDate(nextDate.getDate() + 1);

    const receipts = await CustomerReceipt.find({
      receiptDate: {
        $gte: selectedDate,
        $lt: nextDate,
      },
    })
      .sort({ receiptDate: -1, createdAt: -1 })
      .populate('customer', 'customerCode name phone')
      .populate('paymentMethodId', 'name type')
      .populate('receivedBy', 'username email');

    res.json(receipts);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch customer receipts.',
    });
  }
};

/* =====================================
   GET SINGLE RECEIPT
===================================== */

export const getCustomerReceiptById = async (req, res) => {
  try {
    const receipt = await CustomerReceipt.findById(req.params.id)
      .populate('customer', 'customerCode name phone')
      .populate('paymentMethodId', 'name type')
      .populate('receivedBy', 'username email');

    if (!receipt) {
      return res.status(404).json({
        message: 'Customer receipt not found.',
      });
    }

    const allocations = await CustomerReceiptAllocation.find({
      receipt: receipt._id,
    })
      .populate('sale', 'invoiceNumber saleDate totalAmount amountPaid balance')
      .sort({ createdAt: 1 });

    res.json({
      receipt,
      allocations,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch customer receipt.',
    });
  }
};

/* =====================================
   CREATE CUSTOMER RECEIPT
===================================== */

export const createCustomerReceipt = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const {
      receiptNumber,
      customer,
      receiptDate,
      amount,
      paymentMethodId,
      paymentMethodName,
      paymentMethodType,
      reference,
      notes,
      receivedBy,
      allocations,
    } = req.body;

    const receiptAmount = Number(amount || 0);

    // -------------------------------------
    // Basic validation
    // -------------------------------------

    if (!customer) {
      throw new Error('Customer is required.');
    }

    if (receiptAmount <= 0) {
      throw new Error('Receipt amount must be greater than zero.');
    }

    if (!receiptNumber) {
      throw new Error('Receipt number is required.');
    }

    if (!paymentMethodId) {
      throw new Error('Payment method is required.');
    }

    if (!receivedBy) {
      throw new Error('Received by user is required.');
    }

    // -------------------------------------
    // Validate customer
    // -------------------------------------

    const customerRecord = await Customer.findById(customer).session(session);

    if (!customerRecord) {
      throw new Error('Customer not found.');
    }

    // -------------------------------------
    // Validate payment method
    // -------------------------------------

    const paymentMethod = await PaymentMethod.findById(paymentMethodId).session(session);

    if (!paymentMethod) {
      throw new Error('Payment method not found.');
    }

    if (!paymentMethod.active) {
      throw new Error('This payment method is inactive.');
    }

    // -------------------------------------
    // Validate receiving user
    // -------------------------------------

    const receivedByUser = await User.findById(receivedBy).session(session);

    if (!receivedByUser) {
      throw new Error('Receiving user not found.');
    }

    // -------------------------------------
    // Load currently open invoices
    // -------------------------------------

    const openSales = await Sale.find({
      customer,
      status: 'COMPLETED',
      balance: { $gt: 0 },
    })
      .sort({
        saleDate: 1,
        createdAt: 1,
      })
      .session(session);

    if (openSales.length === 0) {
      throw new Error('This customer has no outstanding invoices.');
    }

    // -------------------------------------
    // Build allocation plan
    // -------------------------------------

    let allocationPlan = [];

    // Manual allocation supplied
    if (Array.isArray(allocations) && allocations.length > 0) {
      allocationPlan = allocations.map(allocation => ({
        sale: allocation.sale,
        amount: Number(allocation.amount || 0),
      }));
    } else {
      // Default FIFO allocation
      let remainingReceipt = receiptAmount;

      for (const sale of openSales) {
        if (remainingReceipt <= 0) break;

        const allocationAmount = Math.min(remainingReceipt, Number(sale.balance || 0));

        if (allocationAmount > 0) {
          allocationPlan.push({
            sale: sale._id,
            amount: allocationAmount,
          });

          remainingReceipt -= allocationAmount;
        }
      }
    }

    // -------------------------------------
    // Validate allocation amount
    // -------------------------------------

    const totalAllocated = allocationPlan.reduce(
      (sum, allocation) => sum + Number(allocation.amount || 0),
      0
    );

    if (Math.abs(totalAllocated - receiptAmount) > 0.01) {
      throw new Error(
        `Receipt amount KSh ${receiptAmount.toLocaleString()} must equal allocated amount KSh ${totalAllocated.toLocaleString()}.`
      );
    }

    // -------------------------------------
    // Validate each allocation
    // -------------------------------------

    const allocationSaleIds = new Set();

    for (const allocation of allocationPlan) {
      if (!allocation.sale) {
        throw new Error('Every allocation must specify an invoice.');
      }

      const saleId = String(allocation.sale);

      if (allocationSaleIds.has(saleId)) {
        throw new Error(
          'An invoice cannot be allocated more than once on the same receipt.'
        );
      }

      allocationSaleIds.add(saleId);

      const sale = openSales.find(openSale => String(openSale._id) === saleId);

      if (!sale) {
        throw new Error('One or more selected invoices are invalid or already cleared.');
      }

      const allocatedAmount = Number(allocation.amount || 0);

      if (allocatedAmount <= 0) {
        throw new Error('Allocation amounts must be greater than zero.');
      }

      if (allocatedAmount > Number(sale.balance || 0)) {
        throw new Error(
          `Invoice ${sale.invoiceNumber} has only KSh ${Number(
            sale.balance
          ).toLocaleString()} outstanding.`
        );
      }
    }

    // -------------------------------------
    // Create receipt
    // -------------------------------------

    const createdReceipt = await CustomerReceipt.create(
      [
        {
          receiptNumber,
          customer,
          receiptDate: receiptDate || new Date(),
          amount: receiptAmount,

          paymentMethodId: paymentMethod._id,
          paymentMethodName: paymentMethodName || paymentMethod.name,
          paymentMethodType: paymentMethodType || paymentMethod.type,

          reference: reference || '',
          notes: notes || '',

          receivedBy,
          status: 'POSTED',
        },
      ],
      { session }
    );

    const receipt = createdReceipt[0];

    // -------------------------------------
    // Apply allocations
    // -------------------------------------

    for (const allocation of allocationPlan) {
      const sale = await Sale.findById(allocation.sale).session(session);

      if (!sale) {
        throw new Error('An allocated invoice could not be found.');
      }

      const allocatedAmount = Number(allocation.amount);

      sale.amountPaid = Number(sale.amountPaid || 0) + allocatedAmount;

      sale.balance = Math.max(Number(sale.totalAmount || 0) - sale.amountPaid, 0);

      await sale.save({ session });

      await CustomerReceiptAllocation.create(
        [
          {
            receipt: receipt._id,
            sale: sale._id,
            amount: allocatedAmount,
          },
        ],
        { session }
      );
    }

    // -------------------------------------
    // Recalculate customer balance
    // -------------------------------------

    const completedSales = await Sale.find({
      customer,
      status: 'COMPLETED',
    }).session(session);

    const outstandingBalance = completedSales.reduce(
      (sum, sale) => sum + Number(sale.balance || 0),
      0
    );

    customerRecord.currentBalance =
      Number(customerRecord.openingBalance || 0) + outstandingBalance;

    await customerRecord.save({ session });

    // -------------------------------------
    // Commit everything together
    // -------------------------------------

    await session.commitTransaction();

    // -------------------------------------
    // Load final result
    // -------------------------------------

    const populatedReceipt = await CustomerReceipt.findById(receipt._id)
      .populate('customer', 'customerCode name phone')
      .populate('paymentMethodId', 'name type')
      .populate('receivedBy', 'username email');

    const savedAllocations = await CustomerReceiptAllocation.find({
      receipt: receipt._id,
    }).populate('sale', 'invoiceNumber saleDate totalAmount amountPaid balance');

    res.status(201).json({
      success: true,
      message: 'Customer receipt posted successfully.',
      receipt: populatedReceipt,
      allocations: savedAllocations,
      customerBalance: customerRecord.currentBalance,
    });
  } catch (err) {
    await session.abortTransaction();

    console.error(err);

    res.status(500).json({
      message: err.message || 'Failed to create customer receipt.',
    });
  } finally {
    await session.endSession();
  }
};

/* =====================================
   VOID CUSTOMER RECEIPT
===================================== */

export const voidCustomerReceipt = async (req, res) => {
  try {
    const receipt = await CustomerReceipt.findById(req.params.id);

    if (!receipt) {
      return res.status(404).json({
        message: 'Customer receipt not found.',
      });
    }

    if (receipt.status === 'VOIDED') {
      return res.status(400).json({
        message: 'This receipt is already voided.',
      });
    }

    const allocations = await CustomerReceiptAllocation.find({
      receipt: receipt._id,
    });

    for (const allocation of allocations) {
      const sale = await Sale.findById(allocation.sale);

      if (!sale) continue;

      sale.amountPaid = Math.max(
        Number(sale.amountPaid || 0) - Number(allocation.amount || 0),
        0
      );

      sale.balance = Math.max(Number(sale.totalAmount || 0) - sale.amountPaid, 0);

      await sale.save();
    }

    receipt.status = 'VOIDED';
    await receipt.save();

    const customer = await Customer.findById(receipt.customer);

    if (customer) {
      const sales = await Sale.find({
        customer: customer._id,
        status: 'COMPLETED',
      });

      const outstandingBalance = sales.reduce(
        (sum, sale) => sum + Number(sale.balance || 0),
        0
      );

      customer.currentBalance = Number(customer.openingBalance || 0) + outstandingBalance;

      await customer.save();
    }

    res.json({
      success: true,
      message: 'Customer receipt voided successfully.',
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to void customer receipt.',
    });
  }
};
