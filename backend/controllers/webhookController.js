const crypto = require('crypto');
const { Product, Customer, Order, Discount, Refund } = require('../models/models');
const { lowStockAlert } = require('../utils/cron/alerts');
const { autoTagCustomer, autoTagProduct } = require('../utils/autoTag');
const { buildOrderItems, incrementSoldCount } = require('../utils/shopifySync');
const logger = require('../utils/logger');

// ─── HMAC verification middleware ─────────────────────────────
const verifyShopifyWebhook = (req, res, next) => {
  const hmacHeader = req.get('X-Shopify-Hmac-Sha256');
  if (!hmacHeader) {
    return res.status(401).json({ message: 'Missing Shopify HMAC header' });
  }
  const body   = req.rawBody;
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET;
  const digest = crypto.createHmac('sha256', secret).update(body).digest('base64');
  if (digest !== hmacHeader) {
    logger.warn('Webhook HMAC verification failed');
    return res.status(401).json({ message: 'Webhook authentication failed' });
  }
  next();
};

// ─── Helper: build variant docs ───────────────────────────────
const buildVariantsFromWebhook = (p) => {
  const optionNames = (p.options || []).map(o => o.name);
  return (p.variants || []).map((v) => {
    const options = {};
    optionNames.forEach((name, idx) => {
      const val = v[`option${idx + 1}`];
      if (val && val !== 'Default Title') options[name] = val;
    });
    return {
      shopifyVariantId: String(v.id),
      title:            v.title === 'Default Title' ? '' : v.title,
      price:            parseFloat(v.price || 0),
      compareAtPrice:   v.compare_at_price ? parseFloat(v.compare_at_price) : null,
      sku:              v.sku || '',
      stock:            v.inventory_quantity || 0,
      weight:           parseFloat(v.weight || 0),
      weightUnit:       v.weight_unit || 'kg',
      options,
      available:        (v.inventory_quantity || 0) > 0,
      position:         v.position || 1,
    };
  });
};

// ─── products/create ──────────────────────────────────────────
const onProductCreate = async (req, res) => {
  try {
    const p         = req.body;
    const shopifyId = String(p.id);

    // Skip if already exists (idempotency)
    const exists = await Product.findOne({ shopifyProductId: shopifyId });
    if (exists) return res.sendStatus(200);

    const variants    = buildVariantsFromWebhook(p);
    const totalStock  = variants.reduce((s, v) => s + v.stock, 0);
    const optionNames = (p.options || []).map(o => o.name).filter(n => n !== 'Title');
    const images      = (p.images || []).map(img => ({
      url: img.src, altText: img.alt || p.title, position: img.position || 1,
    }));

    const product = await Product.create({
      shopifyProductId: shopifyId,
      name:             p.title,
      description:      p.body_html || '',
      price:            variants[0]?.price || 0,
      stock:            totalStock,
      isVisible:        totalStock > 2,
      shopifyUpdatedAt: new Date(p.updated_at),
      variants,
      images,
      optionNames,
    });

    if (totalStock <= product.threshold) await lowStockAlert(product);
    await autoTagProduct(product);

    logger.info(`Webhook: product "${product.name}" created (stock: ${totalStock})`);
    res.sendStatus(200);
  } catch (err) {
    logger.error(`onProductCreate error: ${err.message}`);
    res.sendStatus(500);
  }
};

// ─── products/update ──────────────────────────────────────────
const onProductUpdate = async (req, res) => {
  try {
    const p         = req.body;
    const variants  = buildVariantsFromWebhook(p);
    const totalStock = variants.reduce((s, v) => s + v.stock, 0);
    const images     = (p.images || []).map(img => ({
      url: img.src, altText: img.alt || p.title, position: img.position || 1,
    }));
    const optionNames = (p.options || []).map(o => o.name).filter(n => n !== 'Title');

    const product = await Product.findOne({ shopifyProductId: String(p.id) });
    if (!product) {
      logger.warn(`Webhook product/update: product ${p.id} not found in DB`);
      return res.sendStatus(200);
    }

    product.name             = p.title;
    product.description      = p.body_html || '';
    product.price            = variants[0]?.price || 0;
    product.stock            = totalStock;
    product.isVisible        = totalStock > product.threshold;
    product.shopifyUpdatedAt = new Date(p.updated_at);
    product.variants         = variants;
    product.images           = images;
    product.optionNames      = optionNames;
    await product.save();

    if (totalStock <= product.threshold) await lowStockAlert(product);
    await autoTagProduct(product);

    logger.info(`Webhook: product "${product.name}" updated (stock: ${totalStock})`);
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
    const c       = req.body;
    const shopId  = String(c.id);

    // DUPLICATE GUARD: always check shopifyCustomerId first, then email
    let customer = await Customer.findOne({ shopifyCustomerId: shopId });
    if (!customer) customer = await Customer.findOne({ email: c.email });

    if (customer) {
      customer.shopifyCustomerId = shopId;
      customer.shopifyCreatedAt  = new Date(c.created_at);
      customer.name              = `${c.first_name || ''} ${c.last_name || ''}`.trim();
      customer.email             = c.email;
      customer.source            = 'shopify';
      await customer.save();
      await autoTagCustomer(customer._id);
      logger.info(`Webhook: customer ${c.email} updated`);
    } else {
      const created = await Customer.create({
        shopifyCustomerId: shopId,
        shopifyCreatedAt:  new Date(c.created_at),
        name:   `${c.first_name || ''} ${c.last_name || ''}`.trim(),
        email:  c.email,
        source: 'shopify',
        signupMethod: 'shopify',
      });
      await autoTagCustomer(created._id);
      logger.info(`Webhook: customer ${c.email} created`);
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
    const o          = req.body;
    const shopifyOid = String(o.id);

    // DUPLICATE GUARD
    const exists = await Order.findOne({ shopifyOrderId: shopifyOid });
    if (exists) return res.sendStatus(200);

    const customer = await Customer.findOne({ shopifyCustomerId: String(o.customer?.id) });
    if (!customer) {
      logger.warn(`Webhook order/create: customer ${o.customer?.id} not found`);
      return res.sendStatus(200);
    }

    const paymentStatus = o.financial_status || 'pending';
    const orderItems    = await buildOrderItems(o.line_items || []);

    const order = await Order.create({
      shopifyOrderId: shopifyOid,
      customer:       customer._id,
      orderItems,
      orderDate:         new Date(o.created_at),
      totalAmount:       parseFloat(o.total_price || 0),
      discountAmount:    parseFloat(o.total_discounts || 0),
      discountCodes:     (o.discount_codes || []).map(d => d.code),
      paymentStatus,
      fulfillmentStatus: o.fulfillment_status || 'unfulfilled',
    });

    if (paymentStatus === 'paid') {
      await incrementSoldCount(o.line_items || []);
      order.processedForSoldCount = true;
      await order.save();
    }

    await autoTagCustomer(customer._id);
    logger.info(`Webhook: order ${shopifyOid} created`);
    res.sendStatus(200);
  } catch (err) {
    logger.error(`onOrderCreate error: ${err.message}`);
    res.sendStatus(500);
  }
};

// ─── orders/paid ──────────────────────────────────────────────
const onOrderPaid = async (req, res) => {
  try {
    const o     = req.body;
    const order = await Order.findOne({ shopifyOrderId: String(o.id) });
    if (!order) return res.sendStatus(200);

    if (!order.processedForSoldCount) {
      await incrementSoldCount(o.line_items || []);
      order.processedForSoldCount = true;
    }
    order.paymentStatus = 'paid';
    await order.save();
    await autoTagCustomer(order.customer);
    logger.info(`Webhook: order ${o.id} marked paid`);
    res.sendStatus(200);
  } catch (err) {
    logger.error(`onOrderPaid error: ${err.message}`);
    res.sendStatus(500);
  }
};

// ─── orders/updated ───────────────────────────────────────────
const onOrderUpdate = async (req, res) => {
  try {
    const o     = req.body;
    const order = await Order.findOne({ shopifyOrderId: String(o.id) });
    if (!order) return res.sendStatus(200);

    order.paymentStatus     = o.financial_status   || order.paymentStatus;
    order.fulfillmentStatus = o.fulfillment_status || order.fulfillmentStatus;
    order.totalAmount       = parseFloat(o.total_price || order.totalAmount);
    await order.save();

    // Save new Refund documents (DUPLICATE GUARD inside)
    for (const ref of o.refunds || []) {
      const shopifyRefundId = String(ref.id);
      const alreadyExists   = await Refund.findOne({ shopifyRefundId });
      if (alreadyExists) continue;

      const totalAmount = (ref.transactions || []).reduce(
        (s, t) => s + parseFloat(t.amount || 0), 0
      );
      const refundType = totalAmount >= parseFloat(o.total_price || 0) ? 'full' : 'partial';

      const lineItems = [];
      for (const rli of ref.refund_line_items || []) {
        const li         = rli.line_item || {};
        const productDoc = await Product.findOne({ shopifyProductId: String(li.product_id || '') });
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
      logger.info(`Webhook: refund ${shopifyRefundId} saved`);
    }

    await autoTagCustomer(order.customer);
    logger.info(`Webhook: order ${o.id} updated (${o.financial_status})`);
    res.sendStatus(200);
  } catch (err) {
    logger.error(`onOrderUpdate error: ${err.message}`);
    res.sendStatus(500);
  }
};

module.exports = {
  verifyShopifyWebhook,
  onProductCreate,
  onProductUpdate,
  onProductDelete,
  onCustomerUpdate,
  onOrderCreate,
  onOrderPaid,
  onOrderUpdate,
};
