const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// ===================
// Tag Schema (defined first — referenced by others)
// ===================
const tagSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true }
});
const Tag = mongoose.model('Tag', tagSchema);

// ===================
// Product Schema
// ===================
const productSchema = new mongoose.Schema(
  {
    shopifyProductId: { type: String, required: true, unique: true },
    name: String,
    description: String,
    price: Number,
    stock: { type: Number, default: 0 },
    threshold: { type: Number, default: 2 },
    isVisible: { type: Boolean, default: true }, // auto-hide when low stock
    currency: { type: String, default: 'USD' },
    soldCount: { type: Number, default: 0 },
    tags: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Tag' }],
    shopifyUpdatedAt: { type: Date }
  },
  { timestamps: true }
);
const Product = mongoose.model('Product', productSchema);

// ===================
// Customer Schema
// ===================
const customerSchema = new mongoose.Schema(
  {
    shopifyCustomerId: { type: String, unique: true, sparse: true },
    shopifyCreatedAt: { type: Date },
    name: String,
    email: { type: String, required: true, unique: true },
    password: { type: String, minlength: 6, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    customerType: {
      type: String,
      enum: ['new', 'returning', 'loyal', 'risky'],
      default: 'new'
    },
    tags: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Tag' }],
    source: { type: String, enum: ['shopify', 'website'], default: 'website' },
    signupMethod: {
      type: String,
      enum: ['shopify', 'email', 'google', 'facebook'],
      default: 'email'
    },
    lastLogin: { type: Date }
  },
  { timestamps: true }
);

customerSchema.pre('save', async function ( ) {
  if (!this.isModified('password') || !this.password) return ;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);

});

customerSchema.methods.comparePassword = function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

const Customer = mongoose.model('Customer', customerSchema);

// ================
// OrderItem Schema
// ===============
const orderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  shopifyProductId: { type: String },
  quantity: { type: Number, required: true },
  price: { type: Number, required: true },
  title: { type: String }
});
const OrderItem = mongoose.model('OrderItem', orderItemSchema);

// ====================
// Order Schema
// ====================
const orderSchema = new mongoose.Schema(
  {
    shopifyOrderId: { type: String, required: true, unique: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    orderItems: [orderItemSchema],
    orderDate: { type: Date, default: Date.now },
    totalAmount: { type: Number, default: 0 },
    paymentStatus: {
      type: String,
      enum: ['paid', 'pending', 'refunded', 'partially_refunded', 'voided', 'authorized'],
      default: 'pending'
    },
    fulfillmentStatus: {
      type: String,
      enum: ['fulfilled', 'partial', 'unfulfilled', 'restocked', null],
      default: 'unfulfilled'
    },
    processedForSoldCount: { type: Boolean, default: false },
    refundReason: { type: String }
  },
  { timestamps: true }
);

const Order = mongoose.model('Order', orderSchema);

// ==============
// Alert Schema
// ==============
const alertSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['stock_low', 'refund_spike', 'sales_drop', 'daily_sales', 'general'],
      required: true
    },
    message: { type: String, required: true },
    relatedCustomer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
    relatedProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    read: { type: Boolean, default: false }
  },
  { timestamps: true }
);
const Alert = mongoose.model('Alert', alertSchema);

// ==================
// Discount Schema
// ==================
const discountSchema = new mongoose.Schema(
  {
    shopifyDiscountId: { type: String, required: true, unique: true },
    name: String,
    code: String,
    discountType: {
      type: String,
      enum: ['percentage', 'fixed', 'free_shipping'],
      default: 'percentage'
    },
    value: Number,
    startDate: Date,
    endDate: Date,
    active: { type: Boolean, default: true },
    products: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }]
  },
  { timestamps: true }
);
const Discount = mongoose.model('Discount', discountSchema);

// ====================
// Refund Schema
// ====================
const refundLineItemSchema = new mongoose.Schema({
  product:         { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  shopifyProductId:{ type: String },
  title:           { type: String },
  quantity:        { type: Number, default: 1 },
  price:           { type: Number, default: 0 },
});

const refundSchema = new mongoose.Schema(
  {
    shopifyRefundId: { type: String, required: true, unique: true },
    order:           { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
    shopifyOrderId:  { type: String },
    customer:        { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
    reason:          { type: String, default: 'No reason provided' },  // note from Shopify
    refundType:      {
      type: String,
      enum: ['full', 'partial'],
      default: 'full'
    },
    totalAmount:     { type: Number, default: 0 },
    lineItems:       [refundLineItemSchema],
    refundedAt:      { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const Refund = mongoose.model('Refund', refundSchema);

// Export all models
module.exports = {
  Product,
  Customer,
  OrderItem,
  Order,
  Alert,
  Tag,
  Discount,
  Refund
};
