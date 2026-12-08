import PaymentMethod from '../models/PaymentMethod.js';

export const seedPaymentMethods = async () => {
  const count = await PaymentMethod.countDocuments();

  if (count > 0) return;

  await PaymentMethod.insertMany([
    {
      name: 'Cash',
      type: 'Cash',
      displayOrder: 1,
    },
    {
      name: 'MPESA',
      type: 'Mobile Money',
      displayOrder: 2,
    },
    {
      name: 'Equity Bank',
      type: 'Bank',
      displayOrder: 3,
    },
    {
      name: 'KCB Bank',
      type: 'Bank',
      displayOrder: 4,
    },
  ]);

  console.log('✅ Default payment methods seeded');
};
