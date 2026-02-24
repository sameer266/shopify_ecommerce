const axios = require('axios');
const { Discount, Customer, Product } = require('../models/models');
const { SHOPIFY_BASE, HEADERS } = require('../utils/shopifySync');
const logger = require('../utils/logger');

// GET /api/discounts/active
const getActiveDiscounts = async (req, res, next) => {
  try {
    const now = new Date();
    const discounts = await Discount.find({
      active: true,
      startDate: { $lte: now },
      $or: [{ endDate: { $gte: now } }, { endDate: null }],
    }).populate('products', 'name price');
    res.json({ success: true, discounts });
  } catch (err) { next(err); }
};

// GET /api/discounts/product/:productId
const getProductDiscounts = async (req, res, next) => {
  try {
    const now = new Date();
    const discounts = await Discount.find({
      active:    true,
      products:  req.params.productId,
      startDate: { $lte: now },
      $or: [{ endDate: { $gte: now } }, { endDate: null }],
    });
    res.json({ success: true, discounts });
  } catch (err) { next(err); }
};

// GET /api/discounts/user
const getUserDiscounts = async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.user._id);
    if (!customer) return res.status(404).json({ message: 'User not found' });
    if (customer.customerType === 'risky') {
      return res.json({ success: true, discounts: [] });
    }
    const now = new Date();
    const discounts = await Discount.find({
      active:    true,
      startDate: { $lte: now },
      $or: [{ endDate: { $gte: now } }, { endDate: null }],
    });

    const allProductIds = [...new Set(discounts.flatMap(d=>d.products))];
    const productsMap ={};
    const products = await Product.find({shopifyProductId: {$in :allProductIds}},'shopifyProductId name price');
    products.forEach(p=>{productsMap[p.shopifyProductId]=p;});
    const discountsWithProducts = discounts.map(d => ({
      ...d.toObject(),
      products: d.products.map(id => productsMap[id]).filter(Boolean)
    }));

    res.json({ success: true, discounts: discountsWithProducts });

   
  } catch (err) { next(err); }
};

// POST /api/discounts/validate  — validate code, return discount details for cart display
const validateDiscount = async (req, res, next) => {
  try {
    const { code, productId } = req.body;
    if (!code) return res.status(400).json({ message: 'Discount code is required' });

    const now = new Date();
    const discount = await Discount.findOne({
      $or: [{ code }, { name: code }],
      active:    true,
      startDate: { $lte: now },
      $or: [{ endDate: { $gte: now } }, { endDate: null }],
    }).populate('products', '_id name');

    if (!discount) {
      return res.status(404).json({ success: false, message: 'Invalid or expired discount code' });
    }

    if (productId && discount.products.length > 0) {
      const applies = discount.products.some(p => p._id.toString() === productId);
      if (!applies) {
        return res.status(400).json({ success: false, message: 'Discount does not apply to this product' });
      }
    }

    res.json({
      success: true,
      discount: {
        id:           discount._id,
        code:         discount.code || discount.name,
        discountType: discount.discountType,
        value:        discount.value,
        endDate:      discount.endDate,
      },
    });
  } catch (err) { next(err); }
};

/**
 * DELETE /api/discounts/remove
 * Body: { code: string }
 *
 * Removes the discount code from Shopify (deactivates it) and marks
 * it inactive in our DB. Used when user removes a discount from the cart.
 */
const removeDiscount = async (req, res, next) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ message: 'Code is required' });

    const discount = await Discount.findOne({ $or: [{ code }, { name: code }] });
    if (!discount) {
      // Nothing to remove on our side — still success for client
      return res.json({ success: true, message: 'Discount not found in our system' });
    }

    // ── Remove from Shopify: delete the discount code via price_rules API ──
    if (discount.shopifyPriceRuleId && discount.shopifyDiscountId &&
        !discount.shopifyDiscountId.startsWith('rule_')) {
      try {
        await axios.delete(
          `${SHOPIFY_BASE}/price_rules/${discount.shopifyPriceRuleId}/discount_codes/${discount.shopifyDiscountId}.json`,
          { headers: HEADERS }
        );
        logger.info(`Discount code "${code}" removed from Shopify`);
      } catch (shopifyErr) {
        // 404 is fine — code may already be gone
        if (shopifyErr.response?.status !== 404) {
          logger.warn(`Could not remove discount from Shopify: ${shopifyErr.message}`);
        }
      }
    }

    // Mark inactive in our DB
    discount.active = false;
    await discount.save();

    res.json({ success: true, message: `Discount "${code}" removed` });
  } catch (err) { next(err); }
};

module.exports = {
  getActiveDiscounts,
  getProductDiscounts,
  getUserDiscounts,
  validateDiscount,
  removeDiscount,
};
