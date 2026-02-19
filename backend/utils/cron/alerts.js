const { Alert, Order, Product, Customer } = require('../../models/models');
const logger = require('../logger');

// ─── Low Stock Alert ──────────────────────────────────────────
const lowStockAlert = async (product) => {
  try {
    // Avoid duplicate alerts: check if one was created in last 24h
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existing = await Alert.findOne({
      type: 'stock_low',
      relatedProduct: product._id,
      createdAt: { $gte: oneDayAgo }
    });
    if (existing) return;

    const message = `Low stock: "${product.name}" has ${product.stock} unit(s) left (threshold: ${product.threshold}).`;
    await Alert.create({ type: 'stock_low', message, relatedProduct: product._id });
    logger.warn(`Low stock alert: ${product.name} (${product.stock} left)`);
  } catch (err) {
    logger.error(`lowStockAlert error: ${err.message}`);
  }
};

// ─── Refund Spike Alert ───────────────────────────────────────
const refundSpikeAlert = async (customer, refundCount) => {
  try {
    const message = `Refund spike: Customer "${customer.name}" has ${refundCount} refunds in the last 30 days. Possible abuse.`;
    await Alert.create({ type: 'refund_spike', message, relatedCustomer: customer._id });
    logger.warn(`Refund spike alert: ${customer.name} (${refundCount} refunds)`);
  } catch (err) {
    logger.error(`refundSpikeAlert error: ${err.message}`);
  }
};

// ─── Sales Drop Alert ─────────────────────────────────────────
const salesDropAlert = async (product, dropPercentage) => {
  try {
    const message = `Sales drop: "${product.name}" dropped by ${dropPercentage.toFixed(1)}% compared to last period.`;
    await Alert.create({ type: 'sales_drop', message, relatedProduct: product._id });
    logger.warn(`Sales drop alert: ${product.name} (-${dropPercentage.toFixed(1)}%)`);
  } catch (err) {
    logger.error(`salesDropAlert error: ${err.message}`);
  }
};

// ─── Daily Net Sales Summary ──────────────────────────────────
const dailySalesSummary = async () => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const orders = await Order.find({
      orderDate: { $gte: startOfDay, $lte: endOfDay },
      paymentStatus: 'paid'
    });

    const refundedOrders = await Order.find({
      orderDate: { $gte: startOfDay, $lte: endOfDay },
      paymentStatus: { $in: ['refunded', 'partially_refunded'] }
    });

    const grossSales = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const refunds = refundedOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const netSales = grossSales - refunds;

    const message =
      `Daily Summary (${startOfDay.toDateString()}): ` +
      `${orders.length} paid orders | Gross: $${grossSales.toFixed(2)} | ` +
      `Refunds: $${refunds.toFixed(2)} | Net: $${netSales.toFixed(2)}`;

    await Alert.create({ type: 'daily_sales', message });
    logger.info(message);
  } catch (err) {
    logger.error(`dailySalesSummary error: ${err.message}`);
  }
};

// ─── Detect Refund Spikes (all customers) ────────────────────
const detectRefundSpikes = async () => {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const refundedOrders = await Order.find({
      orderDate: { $gte: thirtyDaysAgo },
      paymentStatus: { $in: ['refunded', 'partially_refunded'] }
    }).populate('customer');

    // Group by customer
    const refundMap = {};
    for (const order of refundedOrders) {
      if (!order.customer) continue;
      const id = order.customer._id.toString();
      refundMap[id] = refundMap[id] || { customer: order.customer, count: 0 };
      refundMap[id].count++;
    }

    for (const { customer, count } of Object.values(refundMap)) {
      if (count >= 2) {
        await refundSpikeAlert(customer, count);
      }
    }
  } catch (err) {
    logger.error(`detectRefundSpikes error: ${err.message}`);
  }
};

// ─── Detect Sales Drops ───────────────────────────────────────
const detectSalesDrops = async () => {
  try {
    const now = new Date();
    const startCurrent = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const startPrevious = new Date(now - 14 * 24 * 60 * 60 * 1000);

    const currentOrders = await Order.find({
      orderDate: { $gte: startCurrent, $lte: now },
      paymentStatus: 'paid'
    });
    const prevOrders = await Order.find({
      orderDate: { $gte: startPrevious, $lt: startCurrent },
      paymentStatus: 'paid'
    });

    const currentTotal = currentOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
    const prevTotal = prevOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);

    if (prevTotal > 0 && currentTotal < prevTotal) {
      const drop = ((prevTotal - currentTotal) / prevTotal) * 100;
      if (drop >= 20) {
        const message = `Sales drop alert: Revenue fell by ${drop.toFixed(1)}% this week ($${currentTotal.toFixed(2)}) vs last week ($${prevTotal.toFixed(2)}).`;
        await Alert.create({ type: 'sales_drop', message });
        logger.warn(message);
      }
    }
  } catch (err) {
    logger.error(`detectSalesDrops error: ${err.message}`);
  }
};

module.exports = {
  lowStockAlert,
  refundSpikeAlert,
  salesDropAlert,
  dailySalesSummary,
  detectRefundSpikes,
  detectSalesDrops
};
