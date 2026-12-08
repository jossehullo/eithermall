import mongoose from 'mongoose';

import CashSession from '../models/CashSession.js';

import {
  getKenyaBusinessDateString,
  getKenyaBusinessDate,
} from '../utils/businessDate.js';

/* =====================================
   GET TODAY'S CASH SESSION
===================================== */

export const getCashSession = async (req, res) => {
  try {
    const dateParam = req.query.date;

    const businessDateString = dateParam || getKenyaBusinessDateString();

    const businessDate = getKenyaBusinessDate(businessDateString);

    const session = await CashSession.findOne({
      businessDate,
    })
      .populate('openedBy', 'username email')
      .populate('closedBy', 'username email');

    res.json({
      session,
    });
  } catch (error) {
    console.error('Get cash session error:', error);

    res.status(500).json({
      message: 'Failed to load cash session.',
    });
  }
};

/* =====================================
   GET CASH/TILL HISTORY REPORT
===================================== */

export const getCashSessionHistory = async (req, res) => {
  try {
    const { from, to } = req.query;

    const query = {};

    if (from || to) {
      query.businessDate = {};

      if (from) {
        const [year, month, day] = String(from).split('-').map(Number);

        const fromDate = new Date(year, month - 1, day);
        fromDate.setHours(0, 0, 0, 0);

        query.businessDate.$gte = fromDate;
      }

      if (to) {
        const [year, month, day] = String(to).split('-').map(Number);

        const toDate = new Date(year, month - 1, day);
        toDate.setHours(23, 59, 59, 999);

        query.businessDate.$lte = toDate;
      }
    }

    const sessions = await CashSession.find(query)
      .populate('openedBy', 'username email')
      .populate('closedBy', 'username email')
      .sort({ businessDate: -1 });

    res.json({
      success: true,
      sessions,
    });
  } catch (error) {
    console.error('Get cash/till history error:', error);

    res.status(500).json({
      message: 'Failed to load cash/till history.',
    });
  }
};

/* =====================================
   OPEN CASH SESSION
===================================== */

export const openCashSession = async (req, res) => {
  try {
    const { openingFloat, date } = req.body;

    const amount = Number(openingFloat);

    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({
        message: 'Opening float must be zero or greater.',
      });
    }

    const businessDateString = date || getKenyaBusinessDateString();

    const businessDate = getKenyaBusinessDate(businessDateString);

    const existingSession = await CashSession.findOne({
      businessDate,
    });

    if (existingSession) {
      return res.status(400).json({
        message:
          existingSession.status === 'OPEN'
            ? 'The cash session for this date is already open.'
            : 'The cash session for this date has already been closed.',
      });
    }

    if (!req.user?._id) {
      return res.status(401).json({
        message: 'Authenticated user required.',
      });
    }

    const [session] = await CashSession.create([
      {
        businessDate,
        openingFloat: amount,
        openedBy: req.user._id,
        status: 'OPEN',
      },
    ]);

    const populatedSession = await CashSession.findById(session._id)
      .populate('openedBy', 'username email')
      .populate('closedBy', 'username email');

    res.status(201).json({
      success: true,
      message: 'Cash session opened successfully.',
      session: populatedSession,
    });
  } catch (error) {
    console.error('Open cash session error:', error);

    if (error.code === 11000) {
      return res.status(400).json({
        message: 'A cash session already exists for this date.',
      });
    }

    res.status(500).json({
      message: error.message || 'Failed to open cash session.',
    });
  }
};
/* =====================================
   CLOSE CASH SESSION
===================================== */

export const closeCashSession = async (req, res) => {
  try {
    const {
      actualClosingCash,
      expectedClosingCash,
      closingDenominations,
      closingNotes,
      date,
    } = req.body;

    const actualCash = Number(actualClosingCash);
    const expectedCash = Number(expectedClosingCash);

    if (!Number.isFinite(actualCash) || actualCash < 0) {
      return res.status(400).json({
        message: 'Actual closing cash must be zero or greater.',
      });
    }

    if (!Number.isFinite(expectedCash) || expectedCash < 0) {
      return res.status(400).json({
        message: 'Expected closing cash must be zero or greater.',
      });
    }

    if (!req.user?._id) {
      return res.status(401).json({
        message: 'Authenticated user required.',
      });
    }

    const businessDateString = date || getKenyaBusinessDateString();

    const businessDate = getKenyaBusinessDate(businessDateString);
    const session = await CashSession.findOne({
      businessDate,
    });

    if (!session) {
      return res.status(404).json({
        message: 'No cash session exists for this date.',
      });
    }

    if (session.status === 'CLOSED') {
      return res.status(400).json({
        message: 'The cash session for this date is already closed.',
      });
    }

    const variance = actualCash - expectedCash;

    /*
      Store the exact physical denomination count.

      Example:
      {
        "1000": "1",
        "500": "1",
        "200": "1",
        "100": "1"
      }

      Convert the quantities to numbers before saving.
    */

    const denominationMap = {};

    if (
      closingDenominations &&
      typeof closingDenominations === 'object' &&
      !Array.isArray(closingDenominations)
    ) {
      Object.entries(closingDenominations).forEach(([denomination, quantity]) => {
        const qty = Number(quantity);

        if (Number.isFinite(qty) && qty >= 0) {
          denominationMap[denomination] = qty;
        }
      });
    }

    session.expectedClosingCash = expectedCash;

    session.actualClosingCash = actualCash;

    session.closingDenominations = denominationMap;

    session.variance = variance;

    session.closedBy = req.user._id;

    session.closedAt = new Date();

    session.closingNotes = closingNotes || '';

    session.status = 'CLOSED';

    await session.save();

    const populatedSession = await CashSession.findById(session._id)
      .populate('openedBy', 'username email')
      .populate('closedBy', 'username email');

    res.json({
      success: true,
      message: 'Cash session closed successfully.',
      session: populatedSession,
    });
  } catch (error) {
    console.error('Close cash session error:', error);

    res.status(500).json({
      message: error.message || 'Failed to close cash session.',
    });
  }
};
