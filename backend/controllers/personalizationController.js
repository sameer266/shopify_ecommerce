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
    const offers = await getPersonalizedOffer(customer); // returns array

    if (!offers || offers.length === 0) {
      return res.json({
        success: true,
        customerType: customer.customerType,
        offer: null
      });
    };

 
    // Map offers to a standard format
    const formattedOffers = offers.map((item) => {
     
      if (item.shopifyProductId) {
        return {
          shopifyProductId: item.shopifyProductId,
          name: item.name,
          price: item.price,
          discount: item.discount
        };
      }

     
      return {
        code: item.code || item.name,
        discountType: item.discountType,
        value: item.value,
        endDate: item.endDate
      };
    });

    res.json({
      success: true,
      customerType: customer.customerType,
      offer: formattedOffers
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { recommendations, guestRecommendations, personalizedOffer };
