import express from 'express';
import BusinessSettings from '../models/BusinessSettings.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

// Get the shop's business settings
router.get('/', async (_req, res) => {
  try {
    let settings = await BusinessSettings.findOne();

    if (!settings) {
      settings = await BusinessSettings.create({});
    }

    res.json({ success: true, settings });
  } catch (error) {
    console.error('Get business settings error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to load business settings.',
    });
  }
});

// Save or update the shop's business settings
router.put('/', protect, adminOnly, async (req, res) => {
  try {
    const { businessName, address, phone, email, kraPin, receiptFooter, paperSize } =
      req.body;

    const settings = await BusinessSettings.findOneAndUpdate(
      {},
      {
        businessName,
        address,
        phone,
        email,
        kraPin,
        receiptFooter,
        paperSize,
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    res.json({ success: true, settings });
  } catch (error) {
    console.error('Save business settings error:', error);

    res.status(500).json({
      success: false,
      message: 'Failed to save business settings.',
    });
  }
});

export default router;
