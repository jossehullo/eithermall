import PaymentMethod from '../models/PaymentMethod.js';

/*
=====================================
GET PAYMENT METHODS
=====================================
*/
export const getPaymentMethods = async (req, res) => {
  try {
    const methods = await PaymentMethod.find().sort({
      displayOrder: 1,
      name: 1,
    });

    res.json(methods);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Failed to fetch payment methods',
    });
  }
};

/*
=====================================
CREATE PAYMENT METHOD
=====================================
*/
export const createPaymentMethod = async (req, res) => {
  try {
    const method = await PaymentMethod.create(req.body);

    res.status(201).json(method);
  } catch (error) {
    console.error(error);
    res.status(400).json({
      message: error.message,
    });
  }
};

/*
=====================================
UPDATE PAYMENT METHOD
=====================================
*/
export const updatePaymentMethod = async (req, res) => {
  try {
    const method = await PaymentMethod.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
    });

    res.json(method);
  } catch (error) {
    console.error(error);
    res.status(400).json({
      message: error.message,
    });
  }
};

/*
=====================================
ACTIVATE / DEACTIVATE
=====================================
*/
export const togglePaymentMethod = async (req, res) => {
  try {
    const method = await PaymentMethod.findById(req.params.id);

    if (!method) {
      return res.status(404).json({
        message: 'Payment method not found',
      });
    }

    method.active = !method.active;

    await method.save();

    res.json(method);
  } catch (error) {
    console.error(error);
    res.status(400).json({
      message: error.message,
    });
  }
};
