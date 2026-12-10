const express = require('express');
const Admin = require('../models/Admin');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const admin = await Admin.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
    if (!admin || !admin.isActive) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await admin.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    admin.lastLoginAt = new Date();
    await admin.save();

    const token = signToken(admin);
    return res.json({
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        phone: admin.phone,
        lastLoginAt: admin.lastLoginAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const admin = req.admin;
  res.json({
    admin: {
      id: admin._id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      phone: admin.phone,
      lastLoginAt: admin.lastLoginAt,
    },
  });
});

// PUT /api/auth/profile
router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const { name, phone, currentPassword, newPassword } = req.body || {};
    const admin = await Admin.findById(req.admin._id).select('+password');

    if (name) admin.name = String(name).trim();
    if (phone !== undefined) admin.phone = String(phone).trim();

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ message: 'Current password is required to set a new password.' });
      }
      const valid = await admin.comparePassword(currentPassword);
      if (!valid) {
        return res.status(400).json({ message: 'Current password is incorrect.' });
      }
      if (String(newPassword).length < 6) {
        return res.status(400).json({ message: 'New password must be at least 6 characters.' });
      }
      admin.password = newPassword;
    }

    await admin.save();
    return res.json({
      message: 'Profile updated successfully.',
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        phone: admin.phone,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/staff (owner/manager)
router.get('/staff', requireAuth, async (req, res, next) => {
  try {
    const staff = await Admin.find().sort({ createdAt: -1 }).select('-password');
    res.json({ staff });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/staff (owner only)
router.post('/staff', requireAuth, async (req, res, next) => {
  try {
    if (req.admin.role !== 'owner') {
      return res.status(403).json({ message: 'Only shop owners can add staff accounts.' });
    }
    const { name, email, password, role, phone } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }
    const exists = await Admin.findOne({ email: String(email).toLowerCase().trim() });
    if (exists) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const staffMember = await Admin.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      password,
      role: ['owner', 'manager', 'staff'].includes(role) ? role : 'staff',
      phone: phone ? String(phone).trim() : '',
    });

    res.status(201).json({
      staff: {
        id: staffMember._id,
        name: staffMember.name,
        email: staffMember.email,
        role: staffMember.role,
        phone: staffMember.phone,
        isActive: staffMember.isActive,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
