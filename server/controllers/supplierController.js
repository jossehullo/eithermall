import Supplier from '../models/Supplier.js';
import Purchase from '../models/Purchase.js';
import SupplierPayment from '../models/SupplierPayment.js';
import SupplierPaymentAllocation from '../models/SupplierPaymentAllocation.js';

/* =====================================
   GET ALL SUPPLIERS
===================================== */

export const getSuppliers = async (req, res) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 10);
    const search = req.query.search || '';

    const query = {};

    if (search) {
      query.$or = [
        {
          name: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          supplierCode: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          phone: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          contactPerson: {
            $regex: search,
            $options: 'i',
          },
        },
      ];
    }

    const skip = (page - 1) * limit;

    const suppliers = await Supplier.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const totalSuppliers = await Supplier.countDocuments(query);

    res.json({
      suppliers,
      page,
      totalPages: Math.ceil(totalSuppliers / limit),
      totalSuppliers,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch suppliers.',
    });
  }
};

/* =====================================
   GET SINGLE SUPPLIER
===================================== */

export const getSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findById(req.params.id);

    if (!supplier) {
      return res.status(404).json({
        message: 'Supplier not found.',
      });
    }

    res.json(supplier);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch supplier.',
    });
  }
};

/* =====================================
   GET SUPPLIER ACCOUNT
===================================== */

export const getSupplierAccount = async (req, res) => {
  try {
    const supplierId = req.params.id;

    const supplier = await Supplier.findById(supplierId);

    if (!supplier) {
      return res.status(404).json({
        message: 'Supplier not found.',
      });
    }

    /* =====================================
       PURCHASE HISTORY
    ===================================== */

    const purchases = await Purchase.find({
      supplier: supplierId,
      status: {
        $ne: 'CANCELLED',
      },
    })
      .populate('createdBy', 'name username email')
      .populate('editedBy', 'name username email')
      .populate('items.product', 'name sku barcode baseUnitName')
      .populate('payments.paymentMethodId', 'name type')
      .sort({
        purchaseDate: -1,
        createdAt: -1,
      });

    /* =====================================
       SUPPLIER PAYMENT HISTORY
    ===================================== */

    const supplierPayments = await SupplierPayment.find({
      supplier: supplierId,
    })
      .populate('paymentMethodId', 'name type')
      .populate('receivedBy', 'name username email')
      .sort({
        paymentDate: -1,
        createdAt: -1,
      });

    /* =====================================
       PAYMENT ALLOCATIONS
    ===================================== */

    const paymentIds = supplierPayments.map(payment => payment._id);

    const allocations =
      paymentIds.length > 0
        ? await SupplierPaymentAllocation.find({
            supplierPayment: {
              $in: paymentIds,
            },
          })
            .populate(
              'purchase',
              'purchaseNumber supplierInvoiceNumber purchaseDate totalAmount amountPaid balance status'
            )
            .sort({
              createdAt: -1,
            })
        : [];

    /* =====================================
       INDEX ALLOCATIONS BY PAYMENT
    ===================================== */

    const allocationsByPayment = new Map();

    for (const allocation of allocations) {
      const key = String(allocation.supplierPayment);

      if (!allocationsByPayment.has(key)) {
        allocationsByPayment.set(key, []);
      }

      allocationsByPayment.get(key).push(allocation);
    }

    /* =====================================
       FORMAT PAYMENT HISTORY
    ===================================== */

    const paymentHistory = supplierPayments.map(payment => {
      const paymentAllocations = allocationsByPayment.get(String(payment._id)) || [];

      return {
        _id: payment._id,
        paymentNumber: payment.paymentNumber,
        paymentDate: payment.paymentDate,
        amount: Number(payment.amount || 0),
        paymentMethodId: payment.paymentMethodId?._id || payment.paymentMethodId || null,
        paymentMethodName: payment.paymentMethodName || '',
        paymentMethodType: payment.paymentMethodType || '',
        reference: payment.reference || '',
        notes: payment.notes || '',
        status: payment.status,
        receivedBy: payment.receivedBy || null,

        allocations: paymentAllocations.map(allocation => ({
          _id: allocation._id,
          amount: Number(allocation.amount || 0),
          purchase: allocation.purchase || null,
          createdAt: allocation.createdAt,
        })),
      };
    });

    /* =====================================
       PURCHASE TOTALS
    ===================================== */

    const totalPurchases = purchases.reduce(
      (sum, purchase) => sum + Number(purchase.totalAmount || 0),
      0
    );

    const totalPaid = purchases.reduce(
      (sum, purchase) => sum + Number(purchase.amountPaid || 0),
      0
    );

    const totalOutstanding = purchases.reduce(
      (sum, purchase) => sum + Number(purchase.balance || 0),
      0
    );

    /* =====================================
       RESPONSE
    ===================================== */

    res.json({
      supplier: {
        _id: supplier._id,
        supplierCode: supplier.supplierCode,
        name: supplier.name,
        contactPerson: supplier.contactPerson || '',
        phone: supplier.phone || '',
        email: supplier.email || '',
        address: supplier.address || '',
        notes: supplier.notes || '',
        active: supplier.active,
        currentBalance: Number(supplier.currentBalance || 0),
      },

      summary: {
        totalPurchases,
        totalPaid,
        totalOutstanding,
        purchaseCount: purchases.length,
        paymentCount: supplierPayments.length,
      },

      purchases,

      payments: paymentHistory,
    });
  } catch (err) {
    console.error('Get supplier account error:', err);

    res.status(500).json({
      message: 'Failed to fetch supplier account.',
    });
  }
};

/* =====================================
   CREATE SUPPLIER
===================================== */

export const createSupplier = async (req, res) => {
  try {
    const { name, contactPerson, phone, email, address, notes, active } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        message: 'Supplier name is required.',
      });
    }

    const existingSupplier = await Supplier.findOne({
      name: {
        $regex: `^${name.trim()}$`,
        $options: 'i',
      },
    });

    if (existingSupplier) {
      return res.status(400).json({
        message: 'Supplier already exists.',
      });
    }

    const lastSupplier = await Supplier.findOne().sort({
      supplierCode: -1,
    });

    let supplierCode = 'SUP000001';

    if (lastSupplier?.supplierCode) {
      const number = Number(lastSupplier.supplierCode.replace('SUP', ''));

      supplierCode = `SUP${String(number + 1).padStart(6, '0')}`;
    }

    const supplier = await Supplier.create({
      supplierCode,
      name: name.trim(),
      contactPerson,
      phone,
      email,
      address,
      notes,
      active,
    });

    res.status(201).json(supplier);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to create supplier.',
    });
  }
};

/* =====================================
   UPDATE SUPPLIER
===================================== */

export const updateSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findById(req.params.id);

    if (!supplier) {
      return res.status(404).json({
        message: 'Supplier not found.',
      });
    }

    const { supplierCode, name, contactPerson, phone, email, address, notes, active } =
      req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        message: 'Supplier name is required.',
      });
    }

    const existingSupplier = await Supplier.findOne({
      _id: {
        $ne: supplier._id,
      },
      name: {
        $regex: `^${name.trim()}$`,
        $options: 'i',
      },
    });

    if (existingSupplier) {
      return res.status(400).json({
        message: 'Another supplier with that name already exists.',
      });
    }

    supplier.name = name.trim();
    supplier.contactPerson = contactPerson;
    supplier.phone = phone;
    supplier.email = email;
    supplier.address = address;
    supplier.notes = notes;
    supplier.active = active;

    /*
     * supplierCode is generated by Eithermall.
     * Do not overwrite it from the edit form.
     */
    void supplierCode;

    await supplier.save();

    res.json(supplier);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to update supplier.',
    });
  }
};

/* =====================================
   DELETE SUPPLIER
===================================== */

export const deleteSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findById(req.params.id);

    if (!supplier) {
      return res.status(404).json({
        message: 'Supplier not found.',
      });
    }

    await supplier.deleteOne();

    res.json({
      message: 'Supplier deleted successfully.',
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to delete supplier.',
    });
  }
};
