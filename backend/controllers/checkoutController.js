const axios = require('axios');
const { Order, Product, Discount, Customer } = require('../models/models');
const { buildOrderItems, incrementSoldCount, SHOPIFY_BASE, HEADERS } = require('../utils/shopifySync');
const { autoTagCustomer } = require('../utils/autoTag');
const logger = require('../utils/logger');

/**
 * POST /api/checkout
 * Body: {
 *   items: [{ shopifyVariantId, quantity, price, title, shopifyProductId }],
 *   shippingAddress: { firstName, lastName, address1, address2, city, province, zip, country, phone },
 *   discountCode?: string,
 *   email: string   // customer email to send confirmation
 * }
 *
 * Flow:
 *  1. Validate items & stock
 *  2. Validate discount code (if provided)
 *  3. Create draft order in Shopify Admin API
 *  4. Complete the draft order (marks it as paid/pending)
 *  5. Save Order document in our DB
 *  6. Return order confirmation
 */
const placeOrder = async (req, res, next) => {
  try {
    const customer = req.user;  // set by protect middleware
    const { items, shippingAddress, discountCode, email } = req.body;

    // ── Validate input ────────────────────────────────────────
    if (!items || items.length === 0) {
      return res.status(400).json({ message: 'Order must have at least one item' });
    }
    if (!shippingAddress?.address1 || !shippingAddress?.city || !shippingAddress?.country) {
      return res.status(400).json({ message: 'Shipping address is required' });
    }

    // ── Validate stock for each item ──────────────────────────
    for (const item of items) {
      const product = await Product.findOne({ shopifyProductId: String(item.shopifyProductId) });
      if (!product) {
        return res.status(400).json({ message: `Product not found: ${item.title}` });
      }
      // Check variant stock if product has variants
      if (product.variants?.length > 0 && item.shopifyVariantId) {
        const variant = product.variants.find(
          v => v.shopifyVariantId === String(item.shopifyVariantId)
        );
        if (!variant || variant.stock < item.quantity) {
          return res.status(400).json({
            message: `Insufficient stock for "${item.title}" (${variant?.title || ''})`.trim()
          });
        }
      } else if (product.stock < item.quantity) {
        return res.status(400).json({ message: `Insufficient stock for "${item.title}"` });
      }
    }

    // ── Validate discount code ────────────────────────────────
    let discountDoc = null;
    if (discountCode?.trim()) {
      const now = new Date();
      discountDoc = await Discount.findOne({
        $or: [{ code: discountCode.trim() }, { name: discountCode.trim() }],
        active: true,
        startDate: { $lte: now },
        $or: [{ endDate: { $gte: now } }, { endDate: null }],
      });
      if (!discountDoc) {
        return res.status(400).json({ message: 'Invalid or expired discount code' });
      }
    }

    // ── Build Shopify draft order payload ─────────────────────
    const lineItems = items.map(item => ({
      variant_id: item.shopifyVariantId
        ? parseInt(item.shopifyVariantId, 10)
        : undefined,
      title:      item.title,
      quantity:   item.quantity,
      price:      String(item.price.toFixed(2)),
    }));

    const draftOrderPayload = {
      draft_order: {
        line_items: lineItems,
        customer: customer.shopifyCustomerId
          ? { id: parseInt(customer.shopifyCustomerId, 10) }
          : { email: email || customer.email },
        shipping_address: {
          first_name: shippingAddress.firstName || '',
          last_name:  shippingAddress.lastName  || '',
          address1:   shippingAddress.address1,
          address2:   shippingAddress.address2  || '',
          city:       shippingAddress.city,
          province:   shippingAddress.province  || '',
          zip:        shippingAddress.zip        || '',
          country:    shippingAddress.country,
          phone:      shippingAddress.phone      || '',
        },
        billing_address: {
          first_name: shippingAddress.firstName || '',
          last_name:  shippingAddress.lastName  || '',
          address1:   shippingAddress.address1,
          city:       shippingAddress.city,
          zip:        shippingAddress.zip        || '',
          country:    shippingAddress.country,
        },
        email:      email || customer.email,
        use_customer_default_address: false,
        // Attach discount code if provided
        ...(discountDoc && {
          applied_discount: {
            value_type:  discountDoc.discountType === 'percentage' ? 'percentage' : 'fixed_amount',
            value:       String(discountDoc.value),
            title:       discountDoc.code || discountDoc.name,
            description: `Discount: ${discountDoc.code || discountDoc.name}`,
          },
        }),
        send_receipt:       true,
        send_fulfillment_receipt: true,
        note: 'Order placed via website checkout',
      },
    };

    // ── Create draft order in Shopify ─────────────────────────
    let draftOrder;
    try {
      const { data } = await axios.post(
        `${SHOPIFY_BASE}/draft_orders.json`,
        draftOrderPayload,
        { headers: HEADERS }
      );
      draftOrder = data.draft_order;
    } catch (shopifyErr) {
      const msg = shopifyErr.response?.data?.errors || shopifyErr.message;
      logger.error(`Shopify draft order creation failed: ${JSON.stringify(msg)}`);
      return res.status(502).json({ message: 'Failed to create order in Shopify', detail: msg });
    }

    // ── Complete (invoice + mark pending) ─────────────────────
    // Completing a draft order creates a real Shopify order
    let completedOrder;
    try {
      const { data } = await axios.put(
        `${SHOPIFY_BASE}/draft_orders/${draftOrder.id}/complete.json?payment_pending=false`,
        {},
        { headers: HEADERS }
      );
      completedOrder = data.draft_order;
    } catch (shopifyErr) {
      const msg = shopifyErr.response?.data?.errors || shopifyErr.message;
      logger.error(`Shopify draft order complete failed: ${JSON.stringify(msg)}`);
      return res.status(502).json({ message: 'Order created but could not be completed', detail: msg });
    }

    const shopifyOrderId = String(completedOrder.order_id || draftOrder.id);
    const totalAmount    = parseFloat(completedOrder.total_price || draftOrder.total_price || 0);
    const discountAmount = parseFloat(completedOrder.total_discounts || draftOrder.applied_discount?.amount || 0);

    // ── Save Order in our DB ───────────────────────────────────
    // DUPLICATE GUARD — only create if not already saved (webhook may race us)
    let dbOrder = await Order.findOne({ shopifyOrderId });
    if (!dbOrder) {
      const orderItems = await buildOrderItems(
        (completedOrder.line_items || draftOrder.line_items || []).map(li => ({
          product_id:    li.product_id,
          variant_id:    li.variant_id,
          variant_title: li.variant_title,
          title:         li.title,
          quantity:      li.quantity,
          price:         li.price,
        }))
      );

      dbOrder = await Order.create({
        shopifyOrderId,
        customer:          customer._id,
        orderItems,
        orderDate:         new Date(),
        totalAmount,
        discountAmount,
        discountCodes:     discountDoc ? [discountDoc.code || discountDoc.name] : [],
        shippingAddress,
        paymentStatus:     'paid',
        fulfillmentStatus: 'unfulfilled',
        processedForSoldCount: false,
      });
    }

    await autoTagCustomer(customer._id);
    logger.info(`Checkout: order ${shopifyOrderId} created for customer ${customer.email}`);

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      order: {
        id:              dbOrder._id,
        shopifyOrderId,
        totalAmount,
        discountAmount,
        discountCodes:   dbOrder.discountCodes,
        paymentStatus:   dbOrder.paymentStatus,
        shippingAddress: dbOrder.shippingAddress,
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { placeOrder };

