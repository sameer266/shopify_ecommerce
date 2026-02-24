const axios = require('axios');
const { Product, Customer, Order, Discount, Refund } = require('../models/models');
const { lowStockAlert } = require('./cron/alerts');
const logger = require('./logger');
const { default: mongoose } = require('mongoose');

const SHOPIFY_BASE = `https://${process.env.SHOPIFY_STORE_DOMAIN}/admin/api/${process.env.SHOPIFY_API_VERSION || '2025-01'}`;
const HEADERS = {
  'X-Shopify-Access-Token': process.env.SHOPIFY_ACCESS_TOKEN,
  'Content-Type': 'application/json'
};

// ─── Paginated fetch ──────────────────────────────────────────
const shopifyGet = async (url) => {
  const results = [];
  let nextUrl = url;
  while (nextUrl) {
    const { data, headers } = await axios.get(nextUrl, { headers: HEADERS });
    const key = Object.keys(data)[0];
    results.push(...(Array.isArray(data[key]) ? data[key] : []));
    const linkHeader = headers['link'];
    if (linkHeader && linkHeader.includes('rel="next"')) {
      const match = linkHeader.match(/<([^>]+)>;\s*rel="next"/);
      nextUrl = match ? match[1] : null;
    } else {
      nextUrl = null;
    }
  }
  return results;
};

// ─── Helper: build variant docs from Shopify product ─────────
const buildVariants = (shopifyProduct) => {
  const optionNames = shopifyProduct.options?.map(o => o.name) || [];

  return shopifyProduct.variants.map((v) => {
    // Build options map e.g. { Size: 'M', Color: 'Red' }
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

// ─── Helper: build image docs from Shopify product ────────────
const buildImages = (shopifyProduct) =>
  (shopifyProduct.images || []).map((img) => ({
    url:      img.src,
    altText:  img.alt || shopifyProduct.title,
    position: img.position || 1,
  }));

// ─── Sync Products ────────────────────────────────────────────
const syncProducts = async () => {
  try {
    const products = await shopifyGet(`${SHOPIFY_BASE}/products.json?limit=250`);

    for (const p of products) {
      const variants    = buildVariants(p);
      const images      = buildImages(p);
      const totalStock  = variants.reduce((s, v) => s + v.stock, 0);
      const basePrice   = variants[0]?.price || 0;
      const optionNames = (p.options || [])
        .map(o => o.name)
        .filter(n => n !== 'Title');           // Shopify uses "Title" for single-variant products

      const existing = await Product.findOne({ shopifyProductId: String(p.id) });

      if (existing) {
        existing.name             = p.title;
        existing.description      = p.body_html || '';
        existing.price            = basePrice;
        existing.stock            = totalStock;
        existing.shopifyUpdatedAt = new Date(p.updated_at);
        existing.isVisible        = totalStock > existing.threshold;
        existing.variants         = variants;
        existing.images           = images;
        existing.optionNames      = optionNames;
        await existing.save();

        if (totalStock <= existing.threshold) await lowStockAlert(existing);
      } else {
        const created = await Product.create({
          shopifyProductId: String(p.id),
          name:        p.title,
          description: p.body_html || '',
          price:       basePrice,
          stock:       totalStock,
          isVisible:   totalStock > 2,
          shopifyUpdatedAt: new Date(p.updated_at),
          variants,
          images,
          optionNames,
        });
        if (totalStock <= created.threshold) await lowStockAlert(created);
      }
    }

    logger.info(`Products synced — ${products.length} processed`);
  } catch (err) {
    logger.error(`syncProducts error: ${err.message}`);
  }
};

// ─── Sync Customers ───────────────────────────────────────────
const syncCustomers = async () => {
  try {
    const customers = await shopifyGet(`${SHOPIFY_BASE}/customers.json?limit=250`);

    for (const c of customers) {
      const shopifyId = String(c.id);

      // DUPLICATE GUARD 1: find by shopifyCustomerId
      let existing = await Customer.findOne({ shopifyCustomerId: shopifyId });

      if (existing) {
        // Update in-place
        existing.name             = `${c.first_name || ''} ${c.last_name || ''}`.trim();
        existing.email            = c.email || '';
        existing.shopifyCreatedAt = new Date(c.created_at);
        existing.source           = 'shopify';
        await existing.save();
        continue;
      }

      // DUPLICATE GUARD 2: find by email (website signup)
      const byEmail = await Customer.findOne({ email: c.email });
      if (byEmail) {
        byEmail.shopifyCustomerId = shopifyId;
        byEmail.shopifyCreatedAt  = new Date(c.created_at);
        byEmail.source            = 'shopify';
        await byEmail.save();
        continue;
      }

      // New customer
      await Customer.create({
        shopifyCustomerId: shopifyId,
        shopifyCreatedAt:  new Date(c.created_at),
        name:   `${c.first_name || ''} ${c.last_name || ''}`.trim(),
        email:  c.email,
        source: 'shopify',
        signupMethod: 'shopify',
      });
    }

    logger.info(`Customers synced — ${customers.length} processed`);
  } catch (err) {
    logger.error(`syncCustomers error: ${err.message}`);
  }
};

// ─── Helper: build order items with variant info ──────────────
const buildOrderItems = async (lineItems = []) => {
  const items = [];
  for (const item of lineItems) {
    const prod = await Product.findOne({ shopifyProductId: String(item.product_id) });
    if (!prod) continue;
    items.push({
      product:          prod._id,
      shopifyProductId: String(item.product_id),
      shopifyVariantId: String(item.variant_id || ''),
      variantTitle:     item.variant_title || '',
      title:            item.title,
      quantity:         item.quantity,
      price:            parseFloat(item.price || 0),
    });
  }
  return items;
};

// ─── Helper: increment soldCount ──────────────────────────────
const incrementSoldCount = async (lineItems = []) => {
  for (const item of lineItems) {
    await Product.findOneAndUpdate(
      { shopifyProductId: String(item.product_id) },
      { $inc: { soldCount: item.quantity } }
    );
  }
};

// ─── Sync Orders ──────────────────────────────────────────────
const syncOrders = async () => {
  try {
    const orders = await shopifyGet(`${SHOPIFY_BASE}/orders.json?status=any&limit=250`);

    for (const o of orders) {
      const shopifyOrderId = String(o.id);

      // Customer must exist
      const customer = await Customer.findOne({ shopifyCustomerId: String(o.customer?.id) });
      if (!customer) continue;

      const paymentStatus     = o.financial_status    || 'pending';
      const fulfillmentStatus = o.fulfillment_status  || 'unfulfilled';
      const totalAmount       = parseFloat(o.total_price || 0);
      const discountAmount    = parseFloat(o.total_discounts || 0);
      const discountCodes     = (o.discount_codes || []).map(d => d.code);
      const orderItems        = await buildOrderItems(o.line_items || []);

      // DUPLICATE GUARD: findOneAndUpdate with upsert=false, update existing
      const existing = await Order.findOne({ shopifyOrderId });

      if (existing) {
        existing.paymentStatus     = paymentStatus;
        existing.fulfillmentStatus = fulfillmentStatus;
        existing.totalAmount       = totalAmount;
        existing.discountAmount    = discountAmount;
        existing.discountCodes     = discountCodes;
        existing.orderDate         = new Date(o.created_at);
        existing.orderItems        = orderItems;

        if (paymentStatus === 'paid' && !existing.processedForSoldCount) {
          await incrementSoldCount(o.line_items);
          existing.processedForSoldCount = true;
        }
        await existing.save();
      } else {
        const newOrder = await Order.create({
          shopifyOrderId,
          customer:          customer._id,
          orderItems,
          orderDate:         new Date(o.created_at),
          totalAmount,
          discountAmount,
          discountCodes,
          paymentStatus,
          fulfillmentStatus,
          processedForSoldCount: false,
        });

        if (paymentStatus === 'paid') {
          await incrementSoldCount(o.line_items);
          newOrder.processedForSoldCount = true;
          await newOrder.save();
        }
      }
    }

    logger.info(`Orders synced — ${orders.length} processed`);
  } catch (err) {
    logger.error(`syncOrders error: ${err.message}`);
  }
};

// ─── Sync Discounts ───────────────────────────────────────────
const syncDiscounts = async () => {
  try {
    const priceRules = await shopifyGet(`${SHOPIFY_BASE}/price_rules.json?limit=250`);

    for (const rule of priceRules) {
      let codes = [];
      try {
        const { data } = await axios.get(
          `${SHOPIFY_BASE}/price_rules/${rule.id}/discount_codes.json`,
          { headers: HEADERS }
        );
        codes = data.discount_codes || [];
      } catch (_) { /* no codes */ }

      // Determine discount type
      const discountType =
        rule.value_type === 'percentage'    ? 'percentage'    :
        rule.value_type === 'fixed_amount'  ? 'fixed'         : 'free_shipping';

      const identifier       = codes.length > 0 ? codes[0] : null;
      const shopifyDiscountId = identifier ? String(identifier.id) : `rule_${rule.id}`;
      const code             = identifier ? identifier.code : rule.title;

const entitledProductIds = rule.entitled_product_ids || [];

const productIds = entitledProductIds
  .filter(id => id !== null && id !== undefined)
  .map(id => String(id));

console.log(productIds);
      const update = {
        shopifyPriceRuleId: String(rule.id),
        name:     rule.title,
        code,
        discountType,
        value:     Math.abs(parseFloat(rule.value || 0)),
        startDate: rule.starts_at ? new Date(rule.starts_at) : null,
        endDate:   rule.ends_at   ? new Date(rule.ends_at)   : null,
        active:    rule.ends_at   ? new Date(rule.ends_at) > new Date() : true,
        products:  productIds
      };

      // DUPLICATE GUARD
      const existing = await Discount.findOne({ shopifyDiscountId });
      if (existing) {
        Object.assign(existing, update);
        await existing.save();
      } else {
        await Discount.create({ shopifyDiscountId, ...update });
      }
    }

    logger.info(`Discounts synced — ${priceRules.length} price rules processed`);
  } catch (err) {
    logger.error(`syncDiscounts error: ${err.message}`);
  }
};

// ─── Sync Refunds ─────────────────────────────────────────────
const syncRefunds = async () => {
  try {
    const refundedOrders = await shopifyGet(
      `${SHOPIFY_BASE}/orders.json?financial_status=refunded&limit=250&status=any`
    );
    const partialOrders = await shopifyGet(
      `${SHOPIFY_BASE}/orders.json?financial_status=partially_refunded&limit=250&status=any`
    );

    const allOrders = [...refundedOrders, ...partialOrders];
    let saved = 0;

    for (const o of allOrders) {
      if (!o.refunds?.length) continue;

      const orderDoc = await Order.findOne({ shopifyOrderId: String(o.id) });
      if (!orderDoc) continue;

      for (const ref of o.refunds) {
        const shopifyRefundId = String(ref.id);

        // DUPLICATE GUARD
        const exists = await Refund.findOne({ shopifyRefundId });
        if (exists) continue;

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
          order:          orderDoc._id,
          shopifyOrderId: String(o.id),
          customer:       orderDoc.customer,
          reason:         ref.note?.trim() || 'No reason provided',
          refundType,
          totalAmount,
          lineItems,
          refundedAt:     new Date(ref.created_at),
        });
        saved++;
      }
    }

    logger.info(`Refunds synced — ${saved} new refund records saved`);
  } catch (err) {
    logger.error(`syncRefunds error: ${err.message}`);
  }
};

// ─── Run full sync ─────────────────────────────────────────────
const runFullSync = async () => {
  logger.info('Starting full Shopify sync...');
  await syncProducts();
  await syncCustomers();
  await syncOrders();
  await syncDiscounts();
  await syncRefunds();
  logger.info('Full Shopify sync complete.');
};

module.exports = {
  syncProducts,
  syncCustomers,
  syncOrders,
  syncDiscounts,
  syncRefunds,
  runFullSync,
  buildOrderItems,
  incrementSoldCount,
  SHOPIFY_BASE,
  HEADERS,
};
