const axios = require('axios');
const { Product, Customer, Order, OrderItem, Discount, Alert, Refund } = require('../models/models');
const { lowStockAlert } = require('./cron/alerts');
const logger = require('./logger');

const SHOPIFY_BASE = `https://${process.env.SHOPIFY_STORE_DOMAIN}/admin/api/${process.env.SHOPIFY_API_VERSION || '2025-01'}`;
const HEADERS = {
  'X-Shopify-Access-Token': process.env.SHOPIFY_ACCESS_TOKEN,
  'Content-Type': 'application/json'
};

// Helper: paginated fetch from Shopify
const shopifyGet = async (url) => {
  const results = [];
  let nextUrl = url;
  while (nextUrl) {
    const { data, headers } = await axios.get(nextUrl, { headers: HEADERS });
    const key = Object.keys(data)[0];
    results.push(...data[key]);
    // Handle Link pagination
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

// ─── Sync Products ───────────────────────────────────────────
const syncProducts = async () => {
  try {
    const products = await shopifyGet(`${SHOPIFY_BASE}/products.json?limit=250`);

    for (const p of products) {
      const stock = p.variants.reduce((sum, v) => sum + (v.inventory_quantity || 0), 0);
      const price = parseFloat(p.variants[0]?.price || 0);

      // Only update existing — do NOT upsert to prevent duplicates on manual products
      const existing = await Product.findOne({ shopifyProductId: String(p.id) });

      if (existing) {
        existing.name = p.title;
        existing.description = p.body_html || '';
        existing.price = price;
        existing.stock = stock;
        existing.shopifyUpdatedAt = new Date(p.updated_at);

        // Auto-hide/show based on stock vs threshold
        existing.isVisible = stock > existing.threshold;

        await existing.save();

        // Trigger low-stock alert
        if (stock <= existing.threshold) {
          await lowStockAlert(existing);
        }
      } else {
        // First-time sync: create record
        const created = await Product.create({
          shopifyProductId: String(p.id),
          name: p.title,
          description: p.body_html || '',
          price,
          stock,
          isVisible: stock > 2,
          shopifyUpdatedAt: new Date(p.updated_at)
        });
        if (stock <= created.threshold) {
          await lowStockAlert(created);
        }
      }
    }

    logger.info(`Products synced — ${products.length} processed`);
  } catch (err) {
    logger.error(`syncProducts error: ${err.message}`);
  }
};

// ─── Sync Customers ──────────────────────────────────────────
const syncCustomers = async () => {
  try {
    const customers = await shopifyGet(`${SHOPIFY_BASE}/customers.json?limit=250`);

    for (const c of customers) {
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
      } else {
        // Check if customer signed up on website with same email
        const byEmail = await Customer.findOne({ email: c.email });
        if (byEmail) {
          byEmail.shopifyCustomerId = String(c.id);
          byEmail.shopifyCreatedAt = new Date(c.created_at);
          byEmail.source = 'shopify';
          await byEmail.save();
        } else {
          await Customer.create(update);
        }
      }
    }

    logger.info(`Customers synced — ${customers.length} processed`);
  } catch (err) {
    logger.error(`syncCustomers error: ${err.message}`);
  }
};

// ─── Sync Orders & Sold Count ─────────────────────────────────
const syncOrders = async () => {
  try {
    const orders = await shopifyGet(`${SHOPIFY_BASE}/orders.json?status=any&limit=250`);

    for (const o of orders) {
      const customer = await Customer.findOne({ shopifyCustomerId: String(o.customer?.id) });
      if (!customer) continue;

      const paymentStatus = o.financial_status || 'pending';
      const fulfillmentStatus = o.fulfillment_status || 'unfulfilled';

      // Build orderItems inline
      const orderItemsData = (o.line_items || []).map((item) => ({
        shopifyProductId: String(item.product_id),
        title: item.title,
        quantity: item.quantity,
        price: parseFloat(item.price || 0),
        // product ref resolved below
        product: null
      }));

      // Resolve product ObjectIds
      for (const item of orderItemsData) {
        const prod = await Product.findOne({ shopifyProductId: item.shopifyProductId });
        if (prod) item.product = prod._id;
      }

      const validItems = orderItemsData.filter((i) => i.product);

      const existing = await Order.findOne({ shopifyOrderId: String(o.id) });

      if (existing) {
        existing.paymentStatus = paymentStatus;
        existing.fulfillmentStatus = fulfillmentStatus;
        existing.totalAmount = parseFloat(o.total_price || 0);
        existing.orderDate = new Date(o.created_at);
        existing.orderItems = validItems;

        // Update sold count only for newly paid orders
        if (paymentStatus === 'paid' && !existing.processedForSoldCount) {
          await incrementSoldCount(o.line_items);
          existing.processedForSoldCount = true;
        }

        await existing.save();
      } else {
        const newOrder = await Order.create({
          shopifyOrderId: String(o.id),
          customer: customer._id,
          orderItems: validItems,
          orderDate: new Date(o.created_at),
          totalAmount: parseFloat(o.total_price || 0),
          paymentStatus,
          fulfillmentStatus,
          processedForSoldCount: false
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

// Helper: increment soldCount for line items
const incrementSoldCount = async (lineItems = []) => {
  for (const item of lineItems) {
    await Product.findOneAndUpdate(
      { shopifyProductId: String(item.product_id) },
      { $inc: { soldCount: item.quantity } }
    );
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
      } catch (_) {
        // no codes for this rule
      }

      const discountType =
        rule.value_type === 'percentage'
          ? 'percentage'
          : rule.value_type === 'fixed_amount'
          ? 'fixed'
          : 'free_shipping';

      // Use rule itself as the discount record if no codes
      const identifier = codes.length > 0 ? codes[0] : null;
      const shopifyDiscountId = identifier ? String(identifier.id) : `rule_${rule.id}`;
      const code = identifier ? identifier.code : rule.title;

      const update = {
        name: rule.title,
        code,
        discountType,
        value: Math.abs(parseFloat(rule.value || 0)),
        startDate: rule.starts_at ? new Date(rule.starts_at) : null,
        endDate: rule.ends_at ? new Date(rule.ends_at) : null,
        active: rule.ends_at ? new Date(rule.ends_at) > new Date() : true
      };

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
    // Fetch all refunded / partially_refunded orders from Shopify
    const refundedOrders = await shopifyGet(
      `${SHOPIFY_BASE}/orders.json?financial_status=refunded&limit=250&status=any`
    );
    const partialOrders = await shopifyGet(
      `${SHOPIFY_BASE}/orders.json?financial_status=partially_refunded&limit=250&status=any`
    );

    const allOrders = [...refundedOrders, ...partialOrders];
    let saved = 0;

    for (const o of allOrders) {
      if (!o.refunds || o.refunds.length === 0) continue;

      // Find matching Order document in our DB
      const orderDoc = await Order.findOne({ shopifyOrderId: String(o.id) });
      if (!orderDoc) continue;

      const customerDoc = await Customer.findById(orderDoc.customer);

      for (const ref of o.refunds) {
        const shopifyRefundId = String(ref.id);

        // Skip if already saved
        const exists = await Refund.findOne({ shopifyRefundId });
        if (exists) continue;

        // Calculate refund total from transactions
        const totalAmount = (ref.transactions || []).reduce(
          (sum, t) => sum + parseFloat(t.amount || 0), 0
        );

        // Determine full vs partial
        const refundType = totalAmount >= parseFloat(o.total_price || 0)
          ? 'full'
          : 'partial';

        // Build refund line items
        const lineItems = [];
        for (const rli of ref.refund_line_items || []) {
          const li = rli.line_item || {};
          const productDoc = await Product.findOne({
            shopifyProductId: String(li.product_id || '')
          });
          lineItems.push({
            product:          productDoc?._id || null,
            shopifyProductId: String(li.product_id || ''),
            title:            li.title || rli.title || 'Unknown',
            quantity:         rli.quantity || 1,
            price:            parseFloat(li.price || 0),
          });
        }

        await Refund.create({
          shopifyRefundId,
          order:         orderDoc._id,
          shopifyOrderId: String(o.id),
          customer:      customerDoc?._id || null,
          reason:        ref.note?.trim() || 'No reason provided',
          refundType,
          totalAmount,
          lineItems,
          refundedAt:    new Date(ref.created_at),
        });
        saved++;
      }
    }

    logger.info(`Refunds synced — ${saved} new refund records saved`);
  } catch (err) {
    logger.error(`syncRefunds error: ${err.message}`);
  }
};

// ─── Run full sync ────────────────────────────────────────────
const runFullSync = async () => {
  logger.info('Starting full Shopify sync...');
  await syncProducts();
  await syncCustomers();
  await syncOrders();
  await syncDiscounts();
  await syncRefunds();
  logger.info('Full Shopify sync complete.');
};

module.exports = { syncProducts, syncCustomers, syncOrders, syncDiscounts, syncRefunds, runFullSync };
