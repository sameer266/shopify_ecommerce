const { syncProducts, syncCustomers, syncOrders, syncDiscounts, syncRefunds, runFullSync } = require('../utils/shopifySync');
const logger = require('../utils/logger');

// POST /api/sync/all  (admin)
const syncAll = async (req, res, next) => {
  try {
    await runFullSync();
    res.json({ success: true, message: 'Full Shopify sync complete.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/sync/products  (admin)
const syncProductsCtrl = async (req, res, next) => {
  try {
    await syncProducts();
    res.json({ success: true, message: 'Products synced.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/sync/customers  (admin)
const syncCustomersCtrl = async (req, res, next) => {
  try {
    await syncCustomers();
    res.json({ success: true, message: 'Customers synced.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/sync/orders  (admin)
const syncOrdersCtrl = async (req, res, next) => {
  try {
    await syncOrders();
    res.json({ success: true, message: 'Orders synced.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/sync/discounts  (admin)
const syncDiscountsCtrl = async (req, res, next) => {
  try {
    await syncDiscounts();
    res.json({ success: true, message: 'Discounts synced.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/sync/refunds  (admin)
const syncRefundsCtrl = async (req, res, next) => {
  try {
    await syncRefunds();
    res.json({ success: true, message: 'Refunds synced.' });
  } catch (err) {
    next(err);
  }
};

module.exports = { syncAll, syncProductsCtrl, syncCustomersCtrl, syncOrdersCtrl, syncDiscountsCtrl, syncRefundsCtrl };
