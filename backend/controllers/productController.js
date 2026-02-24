const { Product } = require('../models/models');

// GET /api/products  — public product listing
const getProducts = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, sort = 'createdAt', order = 'desc', search } = req.query;
    const filter = { isVisible: true };

    if (search) {
      filter.name = { $regex: search, $options: 'i' };
    }

    const sortObj = { [sort]: order === 'asc' ? 1 : -1 };

    const products = await Product.find(filter)
      .populate('tags', 'name')
      .sort(sortObj)
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await Product.countDocuments(filter);

    res.json({ success: true, total, page: Number(page), products });
  } catch (err) {
    next(err);
  }
};

// GET /api/products/all  — admin: all products (including hidden)
const getAllProducts = async (req, res, next) => {
  try {
    const products = await Product.find().populate('tags', 'name').sort({ createdAt: -1 });
    res.json({ success: true, products });
  } catch (err) {
    next(err);
  }
};

// GET /api/products/:id
const getProductById = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id).populate('tags', 'name');
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json({ success: true, product });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/products/:id/threshold  — admin: set low-stock threshold
const setThreshold = async (req, res, next) => {
  try {
    const { threshold } = req.body;
    if (threshold == null || threshold < 0) {
      return res.status(400).json({ message: 'Invalid threshold value' });
    }

    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });

    product.threshold = Number(threshold);
    product.isVisible = product.stock > product.threshold;
    await product.save();

    res.json({ success: true, message: 'Threshold updated.', product });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/products/:id/visibility  — admin: manually toggle visibility
const setVisibility = async (req, res, next) => {
  try {
    const { isVisible } = req.body;
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { isVisible },
      { new: true }
    );
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json({ success: true, product });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/products/global-threshold  — admin: set threshold for ALL products at once
const setGlobalThreshold = async (req, res, next) => {
  try {
    const { threshold } = req.body;
    if (threshold == null || threshold < 0) {
      return res.status(400).json({ message: 'Invalid threshold value' });
    }
    const thresh = Number(threshold);
    // Update every product's threshold and recalculate visibility
    const products = await Product.find();
    const bulkOps = products.map(p => ({
      updateOne: {
        filter: { _id: p._id },
        update: { threshold: thresh, isVisible: p.stock > thresh },
      },
    }));
    if (bulkOps.length) await Product.bulkWrite(bulkOps);
    res.json({ success: true, message: `Global threshold set to ${thresh} for ${bulkOps.length} products.` });
  } catch (err) {
    next(err);
  }
};

module.exports = { getProducts, getAllProducts, getProductById, setThreshold, setGlobalThreshold, setVisibility };
