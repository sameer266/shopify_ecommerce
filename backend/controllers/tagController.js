const { Tag, Customer, Product } = require('../models/models');
const { autoTagCustomer, autoTagProduct, runAutoTagAll } = require('../utils/autoTag');

// GET /api/tags  — list all tags
const getAllTags = async (req, res, next) => {
  try {
    const tags = await Tag.find().sort({ name: 1 });
    res.json({ success: true, tags });
  } catch (err) {
    next(err);
  }
};

// POST /api/tags/run  — trigger auto-tag for all (admin)
const runTagging = async (req, res, next) => {
  try {
    await runAutoTagAll();
    res.json({ success: true, message: 'Auto-tagging complete for all customers and products.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/tags/customer/:id  — auto-tag a single customer (admin)
const tagCustomer = async (req, res, next) => {
  try {
    const customer = await autoTagCustomer(req.params.id);
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    res.json({ success: true, customer });
  } catch (err) {
    next(err);
  }
};

// POST /api/tags/product/:id  — auto-tag a single product (admin)
const tagProduct = async (req, res, next) => {
  try {
    const { Product } = require('../models/models');
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    await autoTagProduct(product);
    res.json({ success: true, message: `Product "${product.name}" tagged.` });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAllTags, runTagging, tagCustomer, tagProduct };
