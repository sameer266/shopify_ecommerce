const { getProductDiscounts } = require('../controllers/discountController');
const { Product, Discount } = require('../models/models');

/**
 * Get product recommendations based on customer type.
 * loyal & returning → show popular/most sold products
 */
const getRecommendations = async (customer) => {
  const customerType = customer?.customerType || 'new';
  let products = [];

  if (customerType === 'new') {
    // Best-selling / trending products
    products = await Product.find({ isVisible: true })
      .sort({ soldCount: -1 })
      .limit(8)
      .lean();

  } else if (customerType === 'returning' || customerType === 'loyal') {
    // Popular / most sold products
    products = await Product.find({ isVisible: true })
      .sort({ soldCount: -1 })
      .limit(8)
      .lean();

  } else if (customerType === 'risky') {
    // Limited visible products only
    products = await Product.find({ isVisible: true })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();
  }

  return products;
};

/**
 * Get personalized discount/offer for a customer.
 * risky → no discount
 * new → no discount
 * loyal → all active discounts
 * returning → discounted products only
 */
const getPersonalizedOffer = async (customer) => {
  const customerType = customer?.customerType || 'new';
  const now = new Date();

  if (customerType === 'risky' || customerType === 'new') return null;

  // Fetch all active discounts
  const discounts = await Discount.find({
    active: true,
    startDate: { $lte: now },
    $or: [{ endDate: { $gte: now } }, { endDate: null }]
  }).lean();

  if (!discounts.length) return null;

  if (customerType === 'loyal') {
    return discounts; // all discounts for loyal customers
  }

  if (customerType === 'returning') {
    const discountedShopifyIds = new Set();
    const productDiscountMap = {}; 

    for (const discount of discounts) {
      for (const productId of discount.products) {
        discountedShopifyIds.add(productId);
        productDiscountMap[productId] = {
          code: discount.code || discount.name,
          discountType: discount.discountType,
          value: discount.value,
          endDate: discount.endDate
        };
      }
    }

    if (discountedShopifyIds.size === 0) return null;

    const discountedProducts = await Product.find({
      shopifyProductId: { $in: [...discountedShopifyIds] },
      isVisible: true
    })
      .limit(8)
      .lean();

    // Attach discount info to each product
    const productsWithDiscounts = discountedProducts.map(product => ({
      ...product,
      discount: productDiscountMap[product.shopifyProductId] || null
    }));

   
    return productsWithDiscounts;
  }

  return null;
};
module.exports = { getRecommendations, getPersonalizedOffer };