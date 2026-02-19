const { Customer } = require('../models/models');
const { getRecommendations, getPersonalizedOffer } = require('../utils/personalization');

// GET /api/personalization/recommendations  (auth)
const recommendations = async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.user._id);
    const products = await getRecommendations(customer);
    res.json({ success: true, customerType: customer.customerType, products });
  } catch (err) {
    next(err);
  }
};

// GET /api/personalization/recommendations/guest  (public — new customer)
const guestRecommendations = async (req, res, next) => {
  try {
    const products = await getRecommendations(null);
    res.json({ success: true, customerType: 'new', products });
  } catch (err) {
    next(err);
  }
};

// GET /api/personalization/offer  (auth)
const personalizedOffer = async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.user._id);
    const offer = await getPersonalizedOffer(customer);
    res.json({
      success: true,
      customerType: customer.customerType,
      offer: offer
        ? {
            code: offer.code || offer.name,
            discountType: offer.discountType,
            value: offer.value,
            endDate: offer.endDate
          }
        : null
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { recommendations, guestRecommendations, personalizedOffer };
