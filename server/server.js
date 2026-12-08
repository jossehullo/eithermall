// server/server.js

import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';

import { seedCategories } from './config/seedCategories.js';
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import userRoutes from './routes/userRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import supplierRoutes from './routes/supplierRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import stockAdjustmentRoutes from './routes/stockAdjustmentRoutes.js';
import purchaseRoutes from './routes/purchaseRoutes.js';
import purchaseAdjustmentRoutes from './routes/purchaseAdjustmentRoutes.js';
import saleRoutes from './routes/saleRoutes.js';
import cashSessionRoutes from './routes/cashSessionRoutes.js';
import paymentMethodRoutes from './routes/paymentMethodRoutes.js';
import customerReceiptRoutes from './routes/customerReceiptRoutes.js';
import { seedPaymentMethods } from './config/seedPaymentMethods.js';
import supplierPaymentRoutes from './routes/supplierPaymentRoutes.js';
import expenseRoutes from './routes/expenseRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import productPriceHistoryRoutes from './routes/productPriceHistoryRoutes.js';
import businessSettingsRoutes from './routes/businessSettingsRoutes.js';

const app = express();

/* =========================
   DEBUG ENV CHECK (LOCAL ONLY)
========================= */
if (process.env.NODE_ENV !== 'production') {
  console.log('Cloud Name:', process.env.CLOUDINARY_CLOUD_NAME);
  console.log('API Key:', process.env.CLOUDINARY_API_KEY);
  console.log('API Secret exists:', !!process.env.CLOUDINARY_API_SECRET);
}

/* =========================
   MIDDLEWARE
========================= */

app.use(
  cors({
    origin: [
      'http://localhost:3000',
      'http://localhost:5173',
      'https://eithermall.vercel.app',
      'https://www.eithermall.com',
      'https://eithermall.com',
    ],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

/* =========================
   API ROUTES
========================= */

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/supplier-payments', supplierPaymentRoutes);
app.use('/api/stock-adjustments', stockAdjustmentRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/payment-methods', paymentMethodRoutes);
app.use('/api/cash-sessions', cashSessionRoutes);
app.use('/api/customer-receipts', customerReceiptRoutes);
app.use('/api/purchase-adjustments', purchaseAdjustmentRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/product-price-history', productPriceHistoryRoutes);
app.use('/api/business-settings', businessSettingsRoutes);
/* =========================
   HEALTH CHECK
========================= */

app.get('/', (_, res) => {
  res.send('Eithermall API is running...');
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    uptime: process.uptime(),
    timestamp: Date.now(),
  });
});

/* =========================
   404 HANDLER
========================= */

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

/* =========================
   DATABASE CONNECTION + SOCKET SETUP
========================= */

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
  console.error('❌ MONGO_URI missing');
  process.exit(1);
}

mongoose
  .connect(MONGO_URI)
  .then(async () => {
    console.log('✅ MongoDB Connected');

    await seedCategories();
    await seedPaymentMethods();
    const server = http.createServer(app);

    const io = new Server(server, {
      cors: {
        origin: [
          'http://localhost:3000',
          'http://localhost:5173',
          'https://eithermall.vercel.app',
          'https://eithermall.com',
          'https://www.eithermall.com',
        ],
      },
    });

    app.set('io', io);

    io.on('connection', socket => {
      console.log('🔌 Admin connected:', socket.id);
    });

    server.listen(PORT, () =>
      console.log(`🚀 Server running on http://localhost:${PORT}`)
    );
  })
  .catch(err => {
    console.error('❌ MongoDB error:', err.message);
    process.exit(1);
  });
