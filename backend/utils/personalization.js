const { Product, Discount } = require('../models/models');

/**
 * Get personalized product recommendations based on customer type.
 * new       → best-selling/trending (highest soldCount)
 * returning → products with active discounts
 * loyal     → products flagged as high-sold + eligible for gifts/discounts
 * risky     → limited: visible products only, no discounts
 */
const getRecommendations = async (customer) => {
  const customerType = customer?.customerType || 'new';
  let products = [];
  const now = new Date();

  if (customerType === 'new') {
    // Best-selling / trending
    products = await Product.find({ isVisible: true })
      .sort({ soldCount: -1 })
      .limit(8)
      .lean();

  } else if (customerType === 'returning') {
    // Products with active discounts
    const discounts = await Discount.find({
      active: true,
      startDate: { $lte: now },
      $or: [{ endDate: { $gte: now } }, { endDate: null }]
    }).populate('products');

    const discountedProductIds = new Set();
    for (const d of discounts) {
      for (const p of d.products) discountedProductIds.add(p._id.toString());
    }

    if (discountedProductIds.size > 0) {
      products = await Product.find({
        _id: { $in: [...discountedProductIds] },
        isVisible: true
      }).limit(8).lean();
    } else {
      // Fallback to best-sellers
      products = await Product.find({ isVisible: true }).sort({ soldCount: -1 }).limit(8).lean();
    }

  } else if (customerType === 'loyal') {
    // High-sold products — loyal customers get top picks
    products = await Product.find({ isVisible: true, soldCount: { $gte: 1 } })
      .sort({ soldCount: -1 })
      .limit(8)
      .lean();

  } else if (customerType === 'risky') {
    // Visible products only, no special offers
    products = await Product.find({ isVisible: true })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();
  }

  return products;
};

/**
 * Get applicable discount/offer for a customer by type.
 * loyal   → best active discount
 * returning → general active discounts
 * risky   → no discount
 * new     → no discount (or first-purchase discount if available)
 */
const getPersonalizedOffer = async (customer) => {
  const customerType = customer?.customerType || 'new';
  if (customerType === 'risky') return null;

  const now = new Date();
  const discounts = await Discount.find({
    active: true,
    startDate: { $lte: now },
    $or: [{ endDate: { $gte: now } }, { endDate: null }]
  }).sort({ value: -1 });

  if (discounts.length === 0) return null;

  if (customerType === 'loyal') {
    // Best discount available
    return discounts[0];
  }

  if (customerType === 'returning') {
    return discounts[0];
  }

  // new — no automatic discount unless tagged specifically
  return null;
};

module.exports = { getRecommendations, getPersonalizedOffer };
