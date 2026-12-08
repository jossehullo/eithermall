import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'fallbacksecret';

const isPosPasswordInUse = async (posPassword, excludeUserId = null) => {
  const query = {
    role: { $in: ['staff', 'admin'] },
    posPassword: { $exists: true, $ne: null },
  };

  if (excludeUserId) {
    query._id = { $ne: excludeUserId };
  }

  const users = await User.find(query).select('+posPassword');

  for (const user of users) {
    if (!user.posPassword) continue;

    const matches = await user.matchPosPassword(posPassword);

    if (matches) {
      return true;
    }
  }

  return false;
};

/* =========================
   ADMIN AUTH MIDDLEWARE
========================= */
const requireAdmin = async (req, res, next) => {
  try {
    const auth = req.headers.authorization;

    if (!auth?.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const token = auth.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const admin = await User.findById(decoded.id);

    if (!admin || admin.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }

    req.admin = admin;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

/* =========================
   GET PERMISSION CATALOG
========================= */

router.get('/permissions/catalog', requireAdmin, async (_req, res) => {
  try {
    res.json(PERMISSIONS);
  } catch (error) {
    console.error('Get permission catalog error:', error);

    res.status(500).json({
      message: 'Failed to fetch permission catalog',
    });
  }
});
/* =========================================================
   SET / CHANGE POS PASSWORD
   ========================================================= */

router.patch('/:id/pos-password', requireAdmin, async (req, res) => {
  try {
    const { posPassword } = req.body;

    if (typeof posPassword !== 'string' || posPassword.length < 4) {
      return res.status(400).json({
        message: 'POS Password must be at least 4 characters.',
      });
    }

    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        message: 'User not found.',
      });
    }

    const pinAlreadyUsed = await isPosPasswordInUse(posPassword, req.params.id);

    if (pinAlreadyUsed) {
      return res.status(409).json({
        message: 'This POS PIN is already assigned to another user.',
      });
    }

    await user.setPosPassword(posPassword);
    await user.save();

    return res.json({
      message: 'POS Password updated successfully.',
    });
  } catch (error) {
    console.error('Set POS Password error:', error);

    return res.status(500).json({
      message: 'Failed to update POS Password.',
    });
  }
});

/* =========================================================
   CREATE STAFF USER
   ========================================================= */

router.post('/staff', requireAdmin, async (req, res) => {
  try {
    const { username, email, phone, password, posPassword, permissions = [] } = req.body;

    // -----------------------------
    // Required fields
    // -----------------------------

    if (!username?.trim()) {
      return res.status(400).json({
        message: 'Username is required.',
      });
    }

    if (!email?.trim()) {
      return res.status(400).json({
        message: 'Email is required.',
      });
    }

    if (!phone?.trim()) {
      return res.status(400).json({
        message: 'Phone number is required.',
      });
    }

    if (!password) {
      return res.status(400).json({
        message: 'Backoffice password is required.',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: 'Backoffice password must be at least 6 characters.',
      });
    }

    if (!posPassword) {
      return res.status(400).json({
        message: 'POS Password/PIN is required.',
      });
    }

    if (posPassword.length < 4) {
      return res.status(400).json({
        message: 'POS Password/PIN must be at least 4 characters.',
      });
    }

    // -----------------------------
    // Validate permissions
    // -----------------------------

    if (!Array.isArray(permissions)) {
      return res.status(400).json({
        message: 'Permissions must be an array.',
      });
    }

    const allowedPermissions = Object.values(PERMISSIONS).flatMap(group =>
      Object.values(group)
    );

    const uniquePermissions = [...new Set(permissions)];

    const invalidPermissions = uniquePermissions.filter(
      permission => !allowedPermissions.includes(permission)
    );

    if (invalidPermissions.length > 0) {
      return res.status(400).json({
        message: 'Invalid permission(s) provided.',
        invalidPermissions,
      });
    }

    // -----------------------------
    // Check duplicate email
    // -----------------------------

    const existingUser = await User.findOne({
      email: email.trim().toLowerCase(),
    });

    if (existingUser) {
      return res.status(409).json({
        message: 'A user with this email already exists.',
      });
    }

    const pinAlreadyUsed = await isPosPasswordInUse(posPassword);

    if (pinAlreadyUsed) {
      return res.status(409).json({
        message: 'This POS PIN is already assigned to another user.',
      });
    }

    // -----------------------------
    // Create staff
    // -----------------------------

    const staff = await User.create({
      username: username.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      password,
      posPassword,
      role: 'staff',
      isAdmin: false,
      permissions: uniquePermissions,
    });

    // -----------------------------
    // Return safe user data
    // -----------------------------

    const safeUser = {
      _id: staff._id,
      username: staff.username,
      email: staff.email,
      phone: staff.phone,
      role: staff.role,
      isAdmin: staff.isAdmin,
      permissions: staff.permissions,
      avatar: staff.avatar,
      createdAt: staff.createdAt,
      updatedAt: staff.updatedAt,
    };

    return res.status(201).json({
      message: 'Staff account created successfully.',
      user: safeUser,
    });
  } catch (error) {
    console.error('Create staff error:', error);

    // Handle MongoDB duplicate-key errors as well
    if (error.code === 11000) {
      return res.status(409).json({
        message: 'A user with this email already exists.',
      });
    }

    return res.status(500).json({
      message: 'Failed to create staff account.',
    });
  }
});
/* =========================
   GET USERS
========================= */

router.get('/', requireAdmin, async (_, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch {
    res.status(500).json({ message: 'Failed to fetch users' });
  }
});
/* =========================
   UPDATE USER PERMISSIONS
========================= */

router.patch('/:id/permissions', requireAdmin, async (req, res) => {
  try {
    const { permissions } = req.body;

    if (!Array.isArray(permissions)) {
      return res.status(400).json({
        message: 'Permissions must be an array',
      });
    }

    // Build the official list of allowed permission strings
    const allowedPermissions = Object.values(PERMISSIONS).flatMap(group =>
      Object.values(group)
    );

    // Remove duplicates
    const uniquePermissions = [...new Set(permissions)];

    // Make sure every submitted permission is valid
    const invalidPermissions = uniquePermissions.filter(
      permission => !allowedPermissions.includes(permission)
    );

    if (invalidPermissions.length > 0) {
      return res.status(400).json({
        message: 'Invalid permission(s) provided',
        invalidPermissions,
      });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        permissions: uniquePermissions,
      },
      {
        new: true,
        runValidators: true,
      }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        message: 'User not found',
      });
    }

    res.json({
      message: 'User permissions updated successfully',
      user,
    });
  } catch (error) {
    console.error('Update permissions error:', error);

    res.status(500).json({
      message: 'Failed to update user permissions',
    });
  }
});

/* =========================
   PROMOTE TO STAFF
========================= */

router.patch('/:id/make-staff', requireAdmin, async (req, res) => {
  try {
    if (String(req.admin._id) === req.params.id) {
      return res.status(400).json({
        message: 'You cannot change your own account to staff',
      });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role: 'staff' },
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        message: 'User not found',
      });
    }

    res.json({
      message: 'User promoted to staff successfully',
      user,
    });
  } catch (error) {
    console.error('Make staff error:', error);

    res.status(500).json({
      message: 'Failed to promote user to staff',
    });
  }
});

/* =========================
   DEMOTE STAFF TO USER
========================= */

router.patch('/:id/remove-staff', requireAdmin, async (req, res) => {
  try {
    if (String(req.admin._id) === req.params.id) {
      return res.status(400).json({
        message: 'You cannot change your own account to user',
      });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        role: 'user',
        permissions: [],
      },
      {
        new: true,
        runValidators: true,
      }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        message: 'User not found',
      });
    }

    res.json({
      message: 'Staff account changed to user successfully',
      user,
    });
  } catch (error) {
    console.error('Remove staff error:', error);

    res.status(500).json({
      message: 'Failed to remove staff role',
    });
  }
});

/* =========================
   DELETE USER
========================= */
router.delete('/:id', requireAdmin, async (req, res) => {
  if (String(req.admin._id) === req.params.id) {
    return res.status(400).json({ message: 'You cannot delete yourself' });
  }

  const user = await User.findByIdAndDelete(req.params.id);

  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  res.json({ message: 'User deleted' });
});

/* =========================
   PROMOTE TO ADMIN
========================= */
router.patch('/:id/make-admin', requireAdmin, async (req, res) => {
  if (String(req.admin._id) === req.params.id) {
    return res.status(400).json({ message: 'You are already admin' });
  }

  const user = await User.findByIdAndUpdate(
    req.params.id,
    { role: 'admin' },
    { new: true }
  ).select('-password');

  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  res.json({ user });
});

/* =========================
   DEMOTE TO USER
========================= */
router.patch('/:id/remove-admin', requireAdmin, async (req, res) => {
  if (String(req.admin._id) === req.params.id) {
    return res.status(400).json({ message: 'You cannot demote yourself' });
  }

  const user = await User.findByIdAndUpdate(
    req.params.id,
    { role: 'user' },
    { new: true }
  ).select('-password');

  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  res.json({ user });
});

export default router;
