const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const cron = require('node-cron');
require('dotenv').config();

const connectDB = require('./config/db');
const logger = require('./utils/logger');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const { dailySalesSummary, detectRefundSpikes, detectSalesDrops } = require('./utils/cron/alerts');
const { runAutoTagAll } = require('./utils/autoTag');

connectDB();

const app = express();

// ─── 1. CORS MUST BE FIRST ────────────────────────────────────────────────────
// Bug fix: cors() was after helmet(). Helmet blocks cross-origin requests before
// CORS can allow them. CORS must run FIRST so the browser gets the right headers.
// app.use(
//   cors({
//     origin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
//     credentials: true,
//     methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
//     allowedHeaders: ['Content-Type', 'Authorization'],
//   })
// );

// ─── 2. Security headers (after CORS) ────────────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// ─── 3. Body parsing ─────────────────────────────────────────────────────────
// Raw body captured for Shopify webhook HMAC verification
app.use(
  express.json({
    verify: (req, _res, buf) => {
      if (req.originalUrl.startsWith('/api/webhooks')) {
        req.rawBody = buf.toString('utf8');
      }
    },
  })
);
app.use(express.urlencoded({ extended: true }));

// ─── 4. Rate limiting ─────────────────────────────────────────────────────────
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: { message: 'Too many requests, please try again later.' },
});
app.use('/api', apiLimiter);

// ─── 5. Logging ───────────────────────────────────────────────────────────────
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth',            require('./routers/authRoutes'));
app.use('/api/products',        require('./routers/productRoutes'));
app.use('/api/orders',          require('./routers/orderRoutes'));
app.use('/api/discounts',       require('./routers/discountRoutes'));
app.use('/api/tags',            require('./routers/tagRoutes'));
app.use('/api/alerts',          require('./routers/alertRoutes'));
app.use('/api/sync',            require('./routers/syncRoutes'));
app.use('/api/personalization', require('./routers/personalizationRoutes'));
app.use('/api/analytics',     require('./routers/analyticsRoutes'));
app.use('/api/webhooks',        require('./routers/webhookRoutes'));

// ─── Error handlers ───────────────────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

// ─── Cron jobs ────────────────────────────────────────────────────────────────
cron.schedule('59 23 * * *', async () => {
  logger.info('Cron: daily sales summary...');
  await dailySalesSummary();
});
cron.schedule('0 */6 * * *', async () => {
  logger.info('Cron: refund spike check...');
  await detectRefundSpikes();
});
cron.schedule('0 0 * * *', async () => {
  logger.info('Cron: sales drop check...');
  await detectSalesDrops();
});
cron.schedule('30 */6 * * *', async () => {
  logger.info('Cron: auto-tagging...');
  await runAutoTagAll();
});

// ─── Start ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  logger.info(`Server running at http://localhost:${PORT} [${process.env.NODE_ENV}]`);
});
