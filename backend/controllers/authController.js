const jwt = require('jsonwebtoken');
const { Customer } = require('../models/models');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

// POST /api/auth/register
const registerUser = async (req, res, next) => {
  try {
    const { email, name, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const exists = await Customer.findOne({ email });
    if (exists) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    const customer = await Customer.create({
      name,
      email,
      password,
      source: 'website',
      signupMethod: 'email',
    });

    const token = generateToken(customer._id);

    res.status(201).json({
      message: 'Registration successful',
      token,
      user: {
        id: customer._id,
        name: customer.name,
        email: customer.email,
        role: customer.role,
        customerType: customer.customerType,
      },
    });
  } catch (error) {
  
    next(error);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const customer = await Customer.findOne({ email }).select('+password');
    if (!customer || !customer.password) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await customer.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    customer.lastLogin = new Date();
    await customer.save({ validateBeforeSave: false });

    const token = generateToken(customer._id);

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: customer._id,
        name: customer.name,
        email: customer.email,
        role: customer.role,
        customerType: customer.customerType,
        lastLogin: customer.lastLogin,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/auth/profile (protected)
const getAuthUser = async (req, res) => {
  const c = req.user;
  res.json({
    user: {
      id: c._id,
      name: c.name,
      email: c.email,
      role: c.role,
      customerType: c.customerType,
      source: c.source,
      createdAt: c.createdAt,
    },
  });
};

module.exports = { registerUser, login, getAuthUser };
