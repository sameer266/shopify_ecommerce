const { Alert } = require('../models/models');

// GET /api/alerts  (admin)
const getAlerts = async (req, res, next) => {
  try {
    const { type, unread, page = 1, limit = 30 } = req.query;
    const filter = {};
    if (type) filter.type = type;
    if (unread === 'true') filter.read = false;

    const alerts = await Alert.find(filter)
      .populate('relatedProduct', 'name stock')
      .populate('relatedCustomer', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await Alert.countDocuments(filter);

    res.json({ success: true, total, alerts });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/alerts/:id/read  (admin)
const markRead = async (req, res, next) => {
  try {
    const alert = await Alert.findByIdAndUpdate(req.params.id, { read: true }, { new: true });
    if (!alert) return res.status(404).json({ message: 'Alert not found' });
    res.json({ success: true, alert });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/alerts/read-all  (admin)
const markAllRead = async (req, res, next) => {
  try {
    await Alert.updateMany({ read: false }, { read: true });
    res.json({ success: true, message: 'All alerts marked as read.' });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/alerts/:id  (admin)
const deleteAlert = async (req, res, next) => {
  try {
    await Alert.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Alert deleted.' });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAlerts, markRead, markAllRead, deleteAlert };
