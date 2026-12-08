// server/middleware/authMiddleware.js
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const JWT_SECRET = process.env.JWT_SECRET || 'fallbacksecret';
const POS_JWT_SECRET = process.env.POS_JWT_SECRET || JWT_SECRET;
/**
 * ✅ verifyToken — (legacy alias for backward compatibility)
 * Used in userRoutes.js
 */
export const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Not authorized, no token' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({ message: 'Not authorized, user not found' });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('verifyToken error:', error);
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

/**
 * ✅ protect — identical to verifyToken for use in productRoutes.js
 */
export const protect = verifyToken;

/**
 * Authenticates sales actions from either:
 * 1. Normal backoffice JWT
 * 2. Short-lived POS cashier PIN token
 *
 * POS session tokens are deliberately not accepted here.
 */
export const protectSalesAction = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({
        message: 'Not authorized, no token',
      });
    }

    const token = authHeader.split(' ')[1];
    let decoded;

    // Try the POS signing secret first.
    try {
      decoded = jwt.verify(token, POS_JWT_SECRET);
    } catch {
      // Fall back to the normal backoffice JWT secret.
      decoded = jwt.verify(token, JWT_SECRET);
    }

    const isPosToken = decoded.type !== undefined;

    if (isPosToken && decoded.type !== 'pos-cashier') {
      return res.status(401).json({
        message: 'Invalid POS cashier token',
      });
    }

    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({
        message: 'Not authorized, user not found',
      });
    }

    // POS cashier tokens must belong to staff or admin accounts.
    if (isPosToken && user.role !== 'staff' && user.role !== 'admin') {
      return res.status(403).json({
        message: 'POS access denied',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('protectSalesAction error:', error);

    return res.status(401).json({
      message: 'Not authorized, token failed',
    });
  }
};

/**
 * POS authentication middleware.
 *
 * Only accepts tokens issued by the POS login endpoint.
 * The user is loaded from the database so the normal
 * permission system can still be used.
 */
export const protectPOS = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({
        message: 'Not authorized, no POS token',
      });
    }

    const token = authHeader.split(' ')[1];

    const decoded = jwt.verify(token, POS_JWT_SECRET);

    if (decoded.type !== 'pos' && decoded.type !== 'pos-cashier') {
      return res.status(401).json({
        message: 'Invalid POS token',
      });
    }

    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({
        message: 'Not authorized, user not found',
      });
    }

    if (user.role !== 'staff' && user.role !== 'admin') {
      return res.status(403).json({
        message: 'POS access denied',
      });
    }

    req.user = user;

    next();
  } catch (error) {
    console.error('protectPOS error:', error);

    return res.status(401).json({
      message: 'POS token failed',
    });
  }
};
/**
 * POS offline synchronization authentication.
 *
 * Only accepts tokens specifically issued for offline
 * synchronization. This keeps the long-lived sync token
 * separate from normal POS session/cashier tokens.
 */
export const protectPOSSync = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({
        message: 'Not authorized, no POS sync token',
      });
    }

    const token = authHeader.split(' ')[1];

    const decoded = jwt.verify(token, POS_JWT_SECRET);

    if (decoded.type !== 'pos-sync') {
      return res.status(401).json({
        message: 'Invalid POS sync token',
      });
    }

    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({
        message: 'Not authorized, user not found',
      });
    }

    if (user.role !== 'staff' && user.role !== 'admin') {
      return res.status(403).json({
        message: 'POS synchronization access denied',
      });
    }

    req.user = user;
    req.posSync = true;

    next();
  } catch (error) {
    console.error('protectPOSSync error:', error);

    return res.status(401).json({
      message: 'POS sync token failed',
    });
  }
};
/**
 * ✅ adminOnly — restricts access to admins only
 */
export const adminOnly = (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Not authorized' });
    }

    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied: Admins only' });
    }

    next();
  } catch (error) {
    console.error('Admin check error:', error);
    return res.status(500).json({ message: 'Server error validating admin access' });
  }
};

/**
 * ✅ requirePermission — restricts access to users with a specific permission
 *
 * Admins automatically have access.
 *
 * Example:
 * router.post('/', protect, requirePermission('customerPayments.create'), createCustomerReceipt);
 */
export const requirePermission = permission => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          message: 'Not authorized',
        });
      }

      // Admins automatically have all permissions
      if (req.user.role === 'admin' || req.user.isAdmin === true) {
        return next();
      }

      // Check individual user permissions
      if (req.user.permissions?.includes(permission)) {
        return next();
      }

      return res.status(403).json({
        message: `Access denied: Missing permission "${permission}"`,
      });
    } catch (error) {
      console.error('Permission check error:', error);

      return res.status(500).json({
        message: 'Server error validating permissions',
      });
    }
  };
};

/**
 * ✅ validateUserAccess — ensures users can only modify their own data unless admin
 */
export const validateUserAccess = (req, res, next) => {
  try {
    if (req.user.role === 'admin' || req.user._id.toString() === req.params.id) {
      return next();
    }
    return res
      .status(403)
      .json({ message: 'Access denied: Not authorized for this action' });
  } catch (error) {
    console.error('User access validation error:', error);
    return res.status(500).json({ message: 'Server error validating user access' });
  }
};
