const { Customer, Order, Tag } = require('../models/models');
const logger = require('./logger');

/**
 * Auto-tag a single customer based on orders in the last 3 months.
 * Tags: new | returning | loyal | risky
 * Also tags products as high-sold or high-refund (called separately).
 */
const autoTagCustomer = async (customerId) => {
  try {
    const customer = await Customer.findById(customerId);
    if (!customer) return;

    const threeMonthsAgo = new Date();
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

    const recentOrders = await Order.find({
      customer: customer._id,
      orderDate: { $gte: threeMonthsAgo }
    });

    const paidOrders = recentOrders.filter((o) => o.paymentStatus === 'paid');
    const refundedOrders = recentOrders.filter((o) =>
      ['refunded', 'partially_refunded'].includes(o.paymentStatus)
    );

    let newType = 'new';
    if (paidOrders.length === 0) newType = 'new';
    else if (paidOrders.length <= 2) newType = 'returning';
    else if (paidOrders.length >= 3) newType = 'loyal';

    // Override to risky if 2+ refunds
    if (refundedOrders.length >= 2) newType = 'risky';

    customer.customerType = newType;

    // Update tag reference
    let tag = await Tag.findOne({ name: newType });
    if (!tag) tag = await Tag.create({ name: newType });

    // Replace old customer-type tags, keep others
    const typeNames = ['new', 'returning', 'loyal', 'risky'];
    const typeTags = await Tag.find({ name: { $in: typeNames } });
    const typeTagIds = typeTags.map((t) => t._id.toString());

    // Remove old type tags, add new one
    customer.tags = customer.tags.filter((t) => !typeTagIds.includes(t.toString()));
    if (!customer.tags.some((t) => t.toString() === tag._id.toString())) {
      customer.tags.push(tag._id);
    }

    await customer.save();
    logger.info(`Customer ${customer.email} tagged as "${newType}"`);
    return customer;
  } catch (err) {
    logger.error(`autoTagCustomer error: ${err.message}`);
  }
};

/**
 * Tag a product as high-sold or high-refund.
 * Thresholds: soldCount >= 50 → high-sold; refund ratio >= 30% → high-refund
 */
const autoTagProduct = async (product) => {
  try {
    const { Product } = require('../models/models');
    const p = await Product.findById(product._id || product);
    if (!p) return;

    const totalOrders = await Order.countDocuments({
      'orderItems.product': p._id
    });
    const refundedOrders = await Order.countDocuments({
      'orderItems.product': p._id,
      paymentStatus: { $in: ['refunded', 'partially_refunded'] }
    });

    const tagNames = [];
    if (p.soldCount >= 50) tagNames.push('high-sold');
    if (totalOrders > 0 && refundedOrders / totalOrders >= 0.3) tagNames.push('high-refund');

    for (const name of tagNames) {
      let tag = await Tag.findOne({ name });
      if (!tag) tag = await Tag.create({ name });
      if (!p.tags.some((t) => t.toString() === tag._id.toString())) {
        p.tags.push(tag._id);
      }
    }

    await p.save();
    logger.info(`Product "${p.name}" tagged: [${tagNames.join(', ')}]`);
  } catch (err) {
    logger.error(`autoTagProduct error: ${err.message}`);
  }
};

/**
 * Run auto-tagging for all customers and products.
 */
const runAutoTagAll = async () => {
  try {
    const { Product, Customer } = require('../models/models');
    const customers = await Customer.find();
    for (const c of customers) await autoTagCustomer(c._id);

    const products = await Product.find();
    for (const p of products) await autoTagProduct(p._id);

    logger.info('Auto-tagging complete for all customers and products.');
  } catch (err) {
    logger.error(`runAutoTagAll error: ${err.message}`);
  }
};

module.exports = { autoTagCustomer, autoTagProduct, runAutoTagAll };
