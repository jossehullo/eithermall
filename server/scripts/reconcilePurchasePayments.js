import dotenv from 'dotenv';

dotenv.config({
  path: './server/.env',
});

import mongoose from 'mongoose';

import Purchase from '../models/Purchase.js';
import { recalculatePurchasePayments } from '../utils/purchasePayments.js';

const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
  throw new Error('MONGO_URI is missing from the environment.');
}

async function main() {
  await mongoose.connect(MONGO_URI);

  console.log('Connected to MongoDB.');

  const purchases = await Purchase.find({}).select('_id purchaseNumber').lean();

  console.log(`Found ${purchases.length} purchases.`);

  let updated = 0;

  for (const purchase of purchases) {
    const result = await recalculatePurchasePayments(purchase._id);

    if (!result) {
      continue;
    }

    updated += 1;

    console.log(
      `${purchase.purchaseNumber} -> ` +
        `Paid: ${result.totalPaid.toFixed(2)}, ` +
        `Balance: ${result.balance.toFixed(2)}`
    );
  }

  console.log(`Reconciled ${updated} purchases.`);

  await mongoose.disconnect();

  console.log('MongoDB connection closed.');
}

main().catch(async err => {
  console.error('Reconciliation failed:', err);

  await mongoose.disconnect();

  process.exit(1);
});
