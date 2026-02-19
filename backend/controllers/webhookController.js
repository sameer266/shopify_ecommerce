const crypto = require('crypto');
const { Product, Customer, Order, Discount, Refund } = require('../models/models');
const { lowStockAlert } = require('../utils/cron/alerts');
const { autoTagCustomer, autoTagProduct } = require('../utils/autoTag');
const logger = require('../utils/logger');

// ─── HMAC verification middleware ─────────────────────────────
const verifyShopifyWebhook = (req, res, next) => {
  const hmacHeader = req.get('X-Shopify-Hmac-Sha256');
  if (!hmacHeader) {
    return res.status(401).json({ message: 'Missing Shopify HMAC header' });
  }

  const body = req.rawBody; // requires express raw-body capture (see server.js)
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET;
  const digest = crypto.createHmac('sha256', secret).update(body).digest('base64');

  if (digest !== hmacHeader) {
    logger.warn('Webhook HMAC verification failed');
    return res.status(401).json({ message: 'Webhook authentication failed' });
  }

  next();
};

// ─── products/update ──────────────────────────────────────────
const onProductUpdate = async (req, res) => {
  try {
    const p = req.body;
    const stock = (p.variants || []).reduce((s, v) => s + (v.inventory_quantity || 0), 0);

    const product = await Product.findOne({ shopifyProductId: String(p.id) });
    if (!product) {
      logger.warn(`Webhook product/update: product ${p.id} not found in DB`);
      return res.sendStatus(200);
    }

    product.name = p.title;
    product.description = p.body_html || '';
    product.price = parseFloat(p.variants?.[0]?.price || 0);
    product.stock = stock;
    product.isVisible = stock > product.threshold;
    product.shopifyUpdatedAt = new Date(p.updated_at);
    await product.save();

    if (stock <= product.threshold) {
      await lowStockAlert(product);
    }

    await autoTagProduct(product);
    logger.info(`Webhook: product "${product.name}" updated (stock: ${stock})`);
    res.sendStatus(200);
  } catch (err) {
    logger.error(`onProductUpdate error: ${err.message}`);
    res.sendStatus(500);
  }
};

// ─── products/delete ──────────────────────────────────────────
const onProductDelete = async (req, res) => {
  try {
    const { id } = req.body;
    // Don't delete from DB — hide it instead
    await Product.findOneAndUpdate(
      { shopifyProductId: String(id) },
      { isVisible: false }
    );
    logger.info(`Webhook: product ${id} hidden (deleted on Shopify)`);
    res.sendStatus(200);
  } catch (err) {
    logger.error(`onProductDelete error: ${err.message}`);
    res.sendStatus(500);
  }
};

// ─── customers/create or customers/update ─────────────────────
const onCustomerUpdate = async (req, res) => {
  try {
    const c = req.body;
    const update = {
      shopifyCustomerId: String(c.id),
      shopifyCreatedAt: new Date(c.created_at),
      name: `${c.first_name || ''} ${c.last_name || ''}`.trim(),
      email: c.email,
      source: 'shopify',
      signupMethod: 'shopify'
    };

    const existing = await Customer.findOne({ shopifyCustomerId: String(c.id) });
    if (existing) {
      Object.assign(existing, update);
      await existing.save();
      await autoTagCustomer(existing._id);
      logger.info(`Webhook: customer ${c.email} updated`);
    } else {
      const byEmail = await Customer.findOne({ email: c.email });
      if (byEmail) {
        byEmail.shopifyCustomerId = String(c.id);
        await byEmail.save();
        await autoTagCustomer(byEmail._id);
      } else {
        const created = await Customer.create(update);
        await autoTagCustomer(created._id);
      }
      logger.info(`Webhook: customer ${c.email} created/linked`);
    }

    res.sendStatus(200);
  } catch (err) {
    logger.error(`onCustomerUpdate error: ${err.message}`);
    res.sendStatus(500);
  }
};

// ─── orders/create ────────────────────────────────────────────
const onOrderCreate = async (req, res) => {
  try {
    const o = req.body;
    const customer = await Customer.findOne({ shopifyCustomerId: String(o.customer?.id) });
    if (!customer) {
      logger.warn(`Webhook order/create: customer ${o.customer?.id} not found`);
      return res.sendStatus(200);
    }

    const existing = await Order.findOne({ shopifyOrderId: String(o.id) });
    if (existing) return res.sendStatus(200); // already exists

    const paymentStatus = o.financial_status || 'pending';

    const orderItemsData = await buildOrderItems(o.line_items || []);

    const order = await Order.create({
      shopifyOrderId: String(o.id),
      customer: customer._id,
      orderItems: orderItemsData,
      orderDate: new Date(o.created_at),
      totalAmount: parseFloat(o.total_price || 0),
      paymentStatus,
      fulfillmentStatus: o.fulfillment_status || 'unfulfilled'
    });

    if (paymentStatus === 'paid') {
      await incrementSoldCount(o.line_items || []);
      order.processedForSoldCount = true;
      await order.save();
    }

    await autoTagCustomer(customer._id);
    logger.info(`Webhook: order ${o.id} created`);
    res.sendStatus(200);
  } catch (err) {
    logger.error(`onOrderCreate error: ${err.message}`);
    res.sendStatus(500);
  }
};

// ─── orders/paid ──────────────────────────────────────────────
const onOrderPaid = async (req, res) => {
  try {
    const o = req.body;
    const order = await Order.findOne({ shopifyOrderId: String(o.id) });
    if (!order) return res.sendStatus(200);

    if (!order.processedForSoldCount) {
      await incrementSoldCount(o.line_items || []);
      order.processedForSoldCount = true;
    }

    order.paymentStatus = 'paid';
    await order.save();
    await autoTagCustomer(order.customer);
    logger.info(`Webhook: order ${o.id} marked paid, sold counts updated`);
    res.sendStatus(200);
  } catch (err) {
    logger.error(`onOrderPaid error: ${err.message}`);
    res.sendStatus(500);
  }
};

// ─── orders/updated  (refunds, fulfillment status) ───────────
const onOrderUpdate = async (req, res) => {
  try {
    const o = req.body;
    const order = await Order.findOne({ shopifyOrderId: String(o.id) });
    if (!order) return res.sendStatus(200);

    order.paymentStatus     = o.financial_status   || order.paymentStatus;
    order.fulfillmentStatus = o.fulfillment_status || order.fulfillmentStatus;
    order.totalAmount       = parseFloat(o.total_price || order.totalAmount);
    await order.save();

    // — Save each new Refund document —
    for (const ref of o.refunds || []) {
      const shopifyRefundId = String(ref.id);

      const exists = await Refund.findOne({ shopifyRefundId });
      if (exists) continue; // already recorded

      const totalAmount = (ref.transactions || []).reduce(
        (sum, t) => sum + parseFloat(t.amount || 0), 0
      );

      const refundType = totalAmount >= parseFloat(o.total_price || 0)
        ? 'full' : 'partial';

      const lineItems = [];
      for (const rli of ref.refund_line_items || []) {
        const li = rli.line_item || {};
        const productDoc = await Product.findOne({
          shopifyProductId: String(li.product_id || '')
        });
        lineItems.push({
          product:          productDoc?._id || null,
          shopifyProductId: String(li.product_id || ''),
          title:            li.title || 'Unknown',
          quantity:         rli.quantity || 1,
          price:            parseFloat(li.price || 0),
        });
      }

      await Refund.create({
        shopifyRefundId,
        order:          order._id,
        shopifyOrderId: String(o.id),
        customer:       order.customer,
        reason:         ref.note?.trim() || 'No reason provided',
        refundType,
        totalAmount,
        lineItems,
        refundedAt:     new Date(ref.created_at),
      });

      logger.info(`Webhook: refund ${shopifyRefundId} saved for order ${o.id}`);
    }

    await autoTagCustomer(order.customer);
    logger.info(`Webhook: order ${o.id} updated (status: ${o.financial_status})`);
    res.sendStatus(200);
  } catch (err) {
    logger.error(`onOrderUpdate error: ${err.message}`);
    res.sendStatus(500);
  }
};

// ─── Helpers ──────────────────────────────────────────────────
const buildOrderItems = async (lineItems) => {
  const items = [];
  for (const item of lineItems) {
    const product = await Product.findOne({ shopifyProductId: String(item.product_id) });
    if (product) {
      items.push({
        product: product._id,
        shopifyProductId: String(item.product_id),
        title: item.title,
        quantity: item.quantity,
        price: parseFloat(item.price || 0)
      });
    }
  }
  return items;
};

const incrementSoldCount = async (lineItems) => {
  for (const item of lineItems) {
    await Product.findOneAndUpdate(
      { shopifyProductId: String(item.product_id) },
      { $inc: { soldCount: item.quantity } }
    );
  }
};

module.exports = {
  verifyShopifyWebhook,
  onProductUpdate,
  onProductDelete,
  onCustomerUpdate,
  onOrderCreate,
  onOrderPaid,
  onOrderUpdate
};
