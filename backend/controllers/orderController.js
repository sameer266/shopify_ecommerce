const { Order, Customer } = require('../models/models');

// GET /api/orders  — all orders (admin)
const getOrders = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, paymentStatus, fulfillmentStatus } = req.query;
    const filter = {};
    if (paymentStatus) filter.paymentStatus = paymentStatus;
    if (fulfillmentStatus) filter.fulfillmentStatus = fulfillmentStatus;

    const orders = await Order.find(filter)
      .populate('customer', 'name email customerType')
      .sort({ orderDate: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await Order.countDocuments(filter);

    res.json({ success: true, total, page: Number(page), orders });
  } catch (err) {
    next(err);
  }
};

// GET /api/orders/:id
const getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('customer', 'name email');
    if (!order) return res.status(404).json({ message: 'Order not found' });

    // Non-admins can only see their own orders
    if (req.user.role !== 'admin' && order.customer._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

// GET /api/orders/my  — current user's orders
const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ customer: req.user._id })
      .sort({ orderDate: -1 });
    res.json({ success: true, orders });
  } catch (err) {
    next(err);
  }
};

module.exports = { getOrders, getOrderById, getMyOrders };
