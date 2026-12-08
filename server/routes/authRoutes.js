import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import cloudinary from '../config/cloudinary.js';
import User from '../models/User.js';
import { uploadAvatar } from '../middleware/upload.js';
import crypto from 'crypto';
import PosRefreshSession from '../models/PosRefreshSession.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'fallbacksecret';

const POS_JWT_SECRET = process.env.POS_JWT_SECRET || JWT_SECRET;

const POS_REFRESH_DAYS = 30;

function hashRefreshToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createRefreshToken() {
  return crypto.randomBytes(48).toString('hex');
}

function createPosAccessToken(userId) {
  return jwt.sign(
    {
      id: userId,
      type: 'pos',
    },
    POS_JWT_SECRET,
    { expiresIn: '12h' }
  );
}

/* =========================
   REGISTER
========================= */
router.post('/register', async (req, res) => {
  try {
    const { username, email, phone, password } = req.body;

    if (!username || !email || !phone || !password) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    const user = new User({
      username,
      email,
      phone,
      password,
    });

    await user.save();

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Registration Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

/* =========================
   LOGIN
========================= */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email & password are required' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, {
      expiresIn: '30d',
    });

    res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        role: user.role,
        avatarUrl: user.avatar || null,
        permissions: user.permissions || [],
      },
    });
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

/* =========================================================
   POS CASHIER LOGIN
========================================================= */

router.post('/pos-login', async (req, res) => {
  try {
    const { username, posPassword, terminalId } = req.body;

    if (!username || !posPassword) {
      return res.status(400).json({
        message: 'Username and POS Password are required',
      });
    }
    if (!terminalId || typeof terminalId !== 'string' || !terminalId.trim()) {
      return res.status(400).json({
        message: 'Terminal ID is required.',
      });
    }
    // POS uses username only.
    const user = await User.findOne({
      username: username.trim(),
    }).select('+posPassword');

    if (!user) {
      return res.status(401).json({
        message: 'Invalid POS credentials',
      });
    }

    // Only Staff and Admin accounts can use the POS.
    if (user.role !== 'staff' && user.role !== 'admin') {
      return res.status(403).json({
        message: 'This account is not authorized to use the POS',
      });
    }

    // POS PIN must have been configured by an administrator.
    if (!user.posPassword) {
      return res.status(403).json({
        message: 'POS Password has not been configured for this user',
      });
    }

    // Verify the entered PIN against the stored hash.
    const validPosPassword = await user.matchPosPassword(posPassword);

    if (!validPosPassword) {
      return res.status(401).json({
        message: 'Invalid POS credentials',
      });
    }

    // Create the normal POS access token.
    const token = createPosAccessToken(user._id);

    // Generate a separate refresh credential.
    const refreshToken = createRefreshToken();

    // Set refresh credential expiry to 30 days.
    const expiresAt = new Date(Date.now() + POS_REFRESH_DAYS * 24 * 60 * 60 * 1000);

    // Store only the hashed refresh credential in MongoDB.
    await PosRefreshSession.create({
      user: user._id,
      terminalId: terminalId.trim(),
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt,
    });

    return res.json({
      token,
      refreshToken,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        permissions: user.permissions || [],
        avatar: user.avatar || '',
      },
    });
  } catch (error) {
    console.error('POS login error:', error);

    return res.status(500).json({
      message: 'POS login failed',
    });
  }
});

/* =========================================================
   POS SESSION REFRESH
   Exchanges a valid refresh credential for new POS tokens.
========================================================= */

router.post('/pos-refresh', async (req, res) => {
  try {
    const { refreshToken, terminalId } = req.body;

    if (
      !refreshToken ||
      typeof refreshToken !== 'string' ||
      !terminalId ||
      typeof terminalId !== 'string' ||
      !terminalId.trim()
    ) {
      return res.status(400).json({
        message: 'Refresh credential and terminal ID are required.',
      });
    }

    // Hash the supplied refresh credential before searching MongoDB.
    const oldTokenHash = hashRefreshToken(refreshToken);

    // Generate the replacement refresh credential.
    const newRefreshToken = createRefreshToken();
    const newExpiresAt = new Date(Date.now() + POS_REFRESH_DAYS * 24 * 60 * 60 * 1000);

    // Atomically replace the old credential.
    // Only one request can successfully use a given refresh credential.
    const session = await PosRefreshSession.findOneAndUpdate(
      {
        tokenHash: oldTokenHash,
        terminalId: terminalId.trim(),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          tokenHash: hashRefreshToken(newRefreshToken),
          expiresAt: newExpiresAt,
        },
      },
      {
        new: true,
      }
    ).populate('user');

    if (!session || !session.user) {
      return res.status(401).json({
        message: 'POS refresh session is invalid or expired. Please log in again.',
      });
    }

    const user = session.user;

    // Confirm that the account is still authorized to use the POS.
    if (!['staff', 'admin'].includes(user.role)) {
      session.revokedAt = new Date();
      await session.save();

      return res.status(403).json({
        message: 'This account is no longer authorized to use the POS.',
      });
    }

    // Issue a fresh 12-hour POS access token.
    const token = createPosAccessToken(user._id);

    return res.json({
      token,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    console.error('POS refresh error:', error);

    return res.status(500).json({
      message: 'Unable to refresh POS session.',
    });
  }
});

/* =========================================================
   POS CASHIER AUTHENTICATION
   Authenticates a cashier using POS PIN only.
   Used when a different cashier takes over a sale
   on an already-open POS workstation.
========================================================= */

router.post('/pos-cashier-auth', async (req, res) => {
  try {
    const { posPassword } = req.body;

    if (!posPassword) {
      return res.status(400).json({
        message: 'POS PIN is required.',
      });
    }

    const users = await User.find({
      role: { $in: ['staff', 'admin'] },
      posPassword: { $exists: true, $ne: null },
    }).select('+posPassword');

    let matchedUser = null;

    for (const user of users) {
      if (!user.posPassword) continue;

      const valid = await user.matchPosPassword(posPassword);

      if (valid) {
        if (matchedUser) {
          return res.status(409).json({
            message:
              'This POS PIN is assigned to more than one user. Contact an administrator.',
          });
        }

        matchedUser = user;
      }
    }

    if (!matchedUser) {
      return res.status(401).json({
        message: 'Invalid cashier PIN.',
      });
    }

    const POS_JWT_SECRET = process.env.POS_JWT_SECRET || JWT_SECRET;

    const token = jwt.sign(
      {
        id: matchedUser._id,
        type: 'pos-cashier',
      },
      POS_JWT_SECRET,
      {
        expiresIn: '15m',
      }
    );
    const offlineSyncToken = jwt.sign(
      {
        id: matchedUser._id,
        type: 'pos-sync',
      },
      POS_JWT_SECRET,
      {
        expiresIn: '30d',
      }
    );

    return res.json({
      token,
      offlineSyncToken,
      user: {
        id: matchedUser._id,
        username: matchedUser.username,
        email: matchedUser.email,
        isAdmin: matchedUser.isAdmin === true,
        role: matchedUser.role,
        permissions: matchedUser.permissions,
        avatar: matchedUser.avatar,
      },
    });
  } catch (error) {
    console.error('POS cashier authentication error:', error);

    return res.status(500).json({
      message: 'Unable to authenticate cashier.',
    });
  }
});
/* =========================
   PROFILE (GET)
========================= */
router.get('/profile', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.status(200).json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        avatarUrl: user.avatar || null,
        role: user.role,
        permissions: user.permissions || [],
      },
    });
  } catch (error) {
    console.error('Profile Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

/* =========================
   PROFILE (UPDATE)
========================= */
router.put('/profile', uploadAvatar.single('avatar'), async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { username, phone } = req.body;

    /* ===== HANDLE NEW AVATAR ===== */
    if (req.file) {
      console.log('New avatar uploaded:', req.file.path);

      // Delete old avatar from Cloudinary
      if (user.avatar) {
        try {
          const publicId = user.avatar.split('/').slice(-2).join('/').split('.')[0];

          await cloudinary.uploader.destroy(publicId);
          console.log('Old avatar deleted:', publicId);
        } catch (err) {
          console.warn('Failed to delete old avatar:', err.message);
        }
      }

      user.avatar = req.file.path;
    }

    if (username) user.username = username;
    if (phone) user.phone = phone;

    await user.save();

    res.status(200).json({
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        avatarUrl: user.avatar || null,
        role: user.role,
        permissions: user.permissions || [],
      },
    });
  } catch (error) {
    console.error('Update Profile Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});
/* =========================
   CHANGE PASSWORD
========================= */
/* =========================
   CHANGE PASSWORD
========================= */
router.put('/change-password', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    // ✅ DO NOT HASH HERE
    user.password = newPassword;

    await user.save(); // pre-save hook hashes it once

    res.status(200).json({ message: 'Password updated successfully' });
  } catch (error) {
    console.error('Change Password Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
