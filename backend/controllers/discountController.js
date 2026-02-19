const { Discount, Customer } = require('../models/models');

// GET /api/discounts/active  — all active discounts (public)
const getActiveDiscounts = async (req, res, next) => {
  try {
    const now = new Date();
    const discounts = await Discount.find({
      active: true,
      startDate: { $lte: now },
      $or: [{ endDate: { $gte: now } }, { endDate: null }]
    }).populate('products', 'name price');

    res.json({ success: true, discounts });
  } catch (err) {
    next(err);
  }
};

// GET /api/discounts/product/:productId  — discounts for a product (public)
const getProductDiscounts = async (req, res, next) => {
  try {
    const now = new Date();
    const discounts = await Discount.find({
      active: true,
      products: req.params.productId,
      startDate: { $lte: now },
      $or: [{ endDate: { $gte: now } }, { endDate: null }]
    });

    res.json({ success: true, discounts });
  } catch (err) {
    next(err);
  }
};

// GET /api/discounts/user  — personalized discounts (auth required)
const getUserDiscounts = async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.user._id);
    if (!customer) return res.status(404).json({ message: 'User not found' });

    // Risky customers get no discounts
    if (customer.customerType === 'risky') {
      return res.json({ success: true, discounts: [] });
    }

    const now = new Date();
    const discounts = await Discount.find({
      active: true,
      startDate: { $lte: now },
      $or: [{ endDate: { $gte: now } }, { endDate: null }]
    }).populate('products', 'name price');

    res.json({ success: true, discounts });
  } catch (err) {
    next(err);
  }
};

// POST /api/discounts/validate  — validate discount code for cart
const validateDiscount = async (req, res, next) => {
  try {
    const { code, productId } = req.body;
    if (!code) return res.status(400).json({ message: 'Discount code is required' });

    const now = new Date();
    const discount = await Discount.findOne({
      $or: [{ code }, { name: code }],
      active: true,
      startDate: { $lte: now },
      $or: [{ endDate: { $gte: now } }, { endDate: null }]
    }).populate('products', '_id name');

    if (!discount) {
      return res.status(404).json({ success: false, message: 'Invalid or expired discount code' });
    }

    // Check product applicability
    if (productId && discount.products.length > 0) {
      const applies = discount.products.some((p) => p._id.toString() === productId);
      if (!applies) {
        return res.status(400).json({ success: false, message: 'Discount does not apply to this product' });
      }
    }

    res.json({
      success: true,
      discount: {
        id: discount._id,
        code: discount.code || discount.name,
        discountType: discount.discountType,
        value: discount.value,
        endDate: discount.endDate
      }
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { getActiveDiscounts, getProductDiscounts, getUserDiscounts, validateDiscount };
