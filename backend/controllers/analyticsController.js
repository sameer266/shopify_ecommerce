const { Order, Customer, Product, Refund, Tag } = require('../models/models');

// GET /api/analytics/dashboard
const getDashboardAnalytics = async (req, res, next) => {
  try {

    // ─────────────────────────────────────────────────────────────
    // 1. REFUND ANALYSIS  — sourced from the Refund collection
    // ─────────────────────────────────────────────────────────────
    const allRefunds = await Refund.find()
      .populate('customer', 'name email customerType tags')
      .populate('lineItems.product', 'name')
      .lean();

    const totalRefunds      = allRefunds.length;
    const totalRefundAmount = allRefunds.reduce((s, r) => s + (r.totalAmount || 0), 0);
    const totalOrders       = await Order.countDocuments();
    const refundRate        = totalOrders > 0
      ? ((totalRefunds / totalOrders) * 100).toFixed(1)
      : '0.0';

    // — Refund Reasons (group by reason text) —
    const reasonMap = {};
    for (const r of allRefunds) {
      const key = r.reason?.trim() || 'No reason provided';
      if (!reasonMap[key]) reasonMap[key] = { reason: key, count: 0, totalAmount: 0 };
      reasonMap[key].count++;
      reasonMap[key].totalAmount += r.totalAmount || 0;
    }
    const refundReasons = Object.values(reasonMap)
      .sort((a, b) => b.count - a.count);

    // — Most Refunded Products (from lineItems) —
    const productRefundMap = {};
    for (const r of allRefunds) {
      for (const li of r.lineItems || []) {
        const pid   = li.shopifyProductId || String(li.product?._id || 'unknown');
        const title = li.product?.name || li.title || 'Unknown Product';
        if (!productRefundMap[pid]) {
          productRefundMap[pid] = { productId: pid, name: title, refundCount: 0, refundAmount: 0 };
        }
        productRefundMap[pid].refundCount  += li.quantity || 1;
        productRefundMap[pid].refundAmount += (li.price || 0) * (li.quantity || 1);
      }
    }
    const mostRefundedProducts = Object.values(productRefundMap)
      .sort((a, b) => b.refundCount - a.refundCount)
      .slice(0, 10);

    // — Most Refunded Customers —
    const customerRefundMap = {};
    for (const r of allRefunds) {
      const cid = String(r.customer?._id || 'unknown');
      if (!customerRefundMap[cid]) {
        customerRefundMap[cid] = {
          customerId:   cid,
          name:         r.customer?.name  || 'Unknown',
          email:        r.customer?.email || '',
          customerType: r.customer?.customerType || '',
          tagIds:       (r.customer?.tags || []).map(String),
          refundCount:  0,
          refundAmount: 0,
        };
      }
      customerRefundMap[cid].refundCount++;
      customerRefundMap[cid].refundAmount += r.totalAmount || 0;
    }
    const mostRefundedCustomers = Object.values(customerRefundMap)
      .sort((a, b) => b.refundCount - a.refundCount)
      .slice(0, 10);

    // ─────────────────────────────────────────────────────────────
    // 2. CUSTOMER PERFORMANCE
    // ─────────────────────────────────────────────────────────────
    const paidOrders = await Order.find({ paymentStatus: 'paid' })
      .populate('customer', 'name email customerType tags')
      .lean();

    const custPerfMap = {};
    for (const o of paidOrders) {
      const cid = String(o.customer?._id || 'unknown');
      if (!custPerfMap[cid]) {
        custPerfMap[cid] = {
          customerId:    cid,
          name:          o.customer?.name  || 'Unknown',
          email:         o.customer?.email || '',
          customerType:  o.customer?.customerType || 'new',
          tagIds:        (o.customer?.tags || []).map(String),
          orderCount:    0,
          totalSpent:    0,
          lastOrderDate: null,
        };
      }
      custPerfMap[cid].orderCount++;
      custPerfMap[cid].totalSpent += o.totalAmount || 0;
      const d = new Date(o.orderDate || o.createdAt);
      if (!custPerfMap[cid].lastOrderDate || d > custPerfMap[cid].lastOrderDate) {
        custPerfMap[cid].lastOrderDate = d;
      }
    }

    // Resolve tag ObjectIds → names
    const allTagIds = [...new Set(
      Object.values(custPerfMap).flatMap(c => c.tagIds)
    )];
    const tags    = allTagIds.length > 0 ? await Tag.find({ _id: { $in: allTagIds } }).lean() : [];
    const tagMap  = Object.fromEntries(tags.map(t => [String(t._id), t.name]));

    const customerPerformance = Object.values(custPerfMap)
      .map(c => ({
        ...c,
        tags:          c.tagIds.map(id => tagMap[id]).filter(Boolean),
        avgOrderValue: c.orderCount > 0 ? (c.totalSpent / c.orderCount) : 0,
      }))
      .sort((a, b) => b.totalSpent - a.totalSpent)
      .slice(0, 20);

    // ─────────────────────────────────────────────────────────────
    // 3. PRODUCT PERFORMANCE
    // ─────────────────────────────────────────────────────────────
    const allProducts = await Product.find().populate('tags', 'name').lean();

    const prodRevenueMap = {};
    for (const o of paidOrders) {
      for (const item of o.orderItems || []) {
        const pid = item.shopifyProductId || String(item.product);
        if (!prodRevenueMap[pid]) prodRevenueMap[pid] = { revenue: 0, unitsSold: 0 };
        prodRevenueMap[pid].revenue   += (item.price || 0) * (item.quantity || 1);
        prodRevenueMap[pid].unitsSold += item.quantity || 1;
      }
    }

    const productPerformance = allProducts
      .map(p => {
        const pid  = p.shopifyProductId || String(p._id);
        const perf = prodRevenueMap[pid] || { revenue: 0, unitsSold: 0 };
        return {
          _id:       String(p._id),
          name:      p.name,
          price:     p.price,
          stock:     p.stock,
          soldCount: p.soldCount || perf.unitsSold,
          revenue:   perf.revenue,
          tags:      (p.tags || []).map(t => t.name),
          isVisible: p.isVisible,
        };
      })
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 20);

    // ─────────────────────────────────────────────────────────────
    // Response
    // ─────────────────────────────────────────────────────────────
    res.json({
      success: true,
      refundAnalysis: {
        totalRefunds,
        totalRefundAmount,
        refundRate,
        topReason:             refundReasons[0]  || null,
        reasons:               refundReasons,
        mostRefundedProducts,
        mostRefundedCustomers,
      },
      customerPerformance,
      productPerformance,
    });

  } catch (err) {
    next(err);
  }
};

module.exports = { getDashboardAnalytics };
