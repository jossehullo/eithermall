import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true },

    email: {
      type: String,
      required: true,
      unique: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },

    // Normal account password
    password: {
      type: String,
      required: true,
      minlength: [6, 'Password must be at least 6 characters'],
    },

    // POS cashier password / PIN
    // Optional so existing users are not affected.
    // Stored hashed and excluded from normal queries.
    posPassword: {
      type: String,
      minlength: [4, 'POS Password must be at least 4 characters'],
      select: false,
    },

    phone: {
      type: String,
      required: true,
      match: [/^\+254\d{9}$/, 'Invalid Kenyan phone number'],
    },

    avatar: { type: String, default: '' },

    role: {
      type: String,
      enum: ['user', 'staff', 'admin'],
      default: 'user',
    },

    isAdmin: { type: Boolean, default: false },

    permissions: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

/* ===================== 🔐 Pre-save Hook ===================== */

/**
 * Hash the normal password only when it is modified.
 *
 * Hash the POS password separately when it is modified.
 *
 * Existing password functionality remains unchanged.
 */
userSchema.pre('save', async function (next) {
  try {
    // Hash normal account password when changed
    if (this.isModified('password')) {
      const salt = await bcrypt.genSalt(10);
      this.password = await bcrypt.hash(this.password, salt);
    }

    // Hash POS password when changed
    if (this.isModified('posPassword') && this.posPassword) {
      const salt = await bcrypt.genSalt(10);
      this.posPassword = await bcrypt.hash(this.posPassword, salt);
    }

    next();
  } catch (err) {
    next(err);
  }
});

/* ===================== 🔍 Compare Passwords ===================== */

/**
 * Checks if the provided normal account password
 * matches the stored hash.
 */
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

/* ===================== 🔐 Compare POS Password ===================== */

/**
 * Checks if the provided POS password/PIN
 * matches the stored POS password hash.
 *
 * The user must be loaded with:
 *
 * .select('+posPassword')
 *
 * because posPassword is hidden by default.
 */
userSchema.methods.matchPosPassword = async function (enteredPosPassword) {
  if (!this.posPassword) {
    return false;
  }

  return await bcrypt.compare(enteredPosPassword, this.posPassword);
};

/* ===================== 🔄 Set New Password ===================== */

/**
 * Set a new plaintext normal account password.
 *
 * Do NOT hash here — the pre-save hook will hash it
 * when the user is saved.
 */
userSchema.methods.setPassword = async function (newPassword) {
  this.password = newPassword;
};

/* ===================== 🔐 Set POS Password ===================== */

/**
 * Set a new plaintext POS password/PIN.
 *
 * Do NOT hash here — the pre-save hook will hash it
 * when the user is saved.
 */
userSchema.methods.setPosPassword = async function (newPosPassword) {
  this.posPassword = newPosPassword;
};

const User = mongoose.model('User', userSchema);

export default User;
