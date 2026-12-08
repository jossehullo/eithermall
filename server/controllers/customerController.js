import Customer from '../models/Customer.js';

/* =====================================
   GET ALL CUSTOMERS
===================================== */

export const getCustomers = async (req, res) => {
  try {
    const search = req.query.search || '';
    const query = {};

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { customerCode: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { contactPerson: { $regex: search, $options: 'i' } },
      ];
    }

    // Electron POS can request all customers for offline caching.
    if (req.query.all === 'true') {
      const customers = await Customer.find(query).sort({
        createdAt: -1,
      });

      return res.json({
        customers,
        totalCustomers: customers.length,
      });
    }

    // Preserve existing Backoffice pagination.
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.max(1, Number(req.query.limit || 10));
    const skip = (page - 1) * limit;

    const customers = await Customer.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const totalCustomers = await Customer.countDocuments(query);

    res.json({
      customers,
      page,
      totalPages: Math.ceil(totalCustomers / limit),
      totalCustomers,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch customers.',
    });
  }
};

/* =====================================
   GET SINGLE CUSTOMER
===================================== */

export const getCustomer = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      return res.status(404).json({
        message: 'Customer not found.',
      });
    }

    res.json(customer);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch customer.',
    });
  }
};
/* =====================================
   CREATE CUSTOMER
===================================== */

export const createCustomer = async (req, res) => {
  try {
    const {
      name,
      contactPerson,
      phone,
      email,
      address,
      notes,
      creditAllowed,
      creditLimit,
      openingBalance,
      active,
    } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        message: 'Customer name is required.',
      });
    }

    const existingCustomer = await Customer.findOne({
      name: {
        $regex: `^${name.trim()}$`,
        $options: 'i',
      },
    });

    if (existingCustomer) {
      return res.status(400).json({
        message: 'Customer already exists.',
      });
    }

    // Generate next customer code
    const lastCustomer = await Customer.findOne().sort({
      customerCode: -1,
    });

    let customerCode = 'CUS000001';

    if (lastCustomer?.customerCode) {
      const number = Number(lastCustomer.customerCode.replace('CUS', ''));

      customerCode = `CUS${String(number + 1).padStart(6, '0')}`;
    }

    const customer = await Customer.create({
      customerCode,
      name: name.trim(),
      contactPerson,
      phone,
      email,
      address,
      notes,
      creditAllowed,
      creditLimit,
      openingBalance,
      currentBalance: openingBalance || 0,
      active,
    });

    res.status(201).json(customer);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to create customer.',
    });
  }
};
/* =====================================
   UPDATE CUSTOMER
===================================== */

export const updateCustomer = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      return res.status(404).json({
        message: 'Customer not found.',
      });
    }

    const {
      name,
      contactPerson,
      phone,
      email,
      address,
      notes,
      creditAllowed,
      creditLimit,
      openingBalance,
      active,
    } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        message: 'Customer name is required.',
      });
    }

    const existingCustomer = await Customer.findOne({
      _id: { $ne: customer._id },
      name: {
        $regex: `^${name.trim()}$`,
        $options: 'i',
      },
    });

    if (existingCustomer) {
      return res.status(400).json({
        message: 'Another customer with that name already exists.',
      });
    }

    customer.name = name.trim();
    customer.contactPerson = contactPerson;
    customer.phone = phone;
    customer.email = email;
    customer.address = address;
    customer.notes = notes;
    customer.creditAllowed = creditAllowed;
    customer.creditLimit = creditLimit;
    customer.openingBalance = openingBalance;
    customer.active = active;

    await customer.save();

    res.json(customer);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to update customer.',
    });
  }
};
/* =====================================
   DELETE CUSTOMER
===================================== */

export const deleteCustomer = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      return res.status(404).json({
        message: 'Customer not found.',
      });
    }

    await customer.deleteOne();

    res.json({
      message: 'Customer deleted successfully.',
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to delete customer.',
    });
  }
};
