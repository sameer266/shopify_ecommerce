# Gyrovi — Backend

A Node.js/Express REST API that serves as the backend for the Gyrovi e-commerce platform. It integrates with Shopify's Admin API for product/order synchronization, handles user authentication, discount management, customer personalization, analytics, and automated alerts.

---

## Tech Stack

| Technology       | Purpose                              |
|------------------|--------------------------------------|
| Node.js          | Runtime                              |
| Express 5        | HTTP framework                       |
| MongoDB          | Database                             |
| Mongoose 9       | ODM for MongoDB                      |
| JWT              | Authentication tokens                |
| bcryptjs         | Password hashing                     |
| Axios            | Shopify Admin API calls              |
| node-cron        | Scheduled tasks                      |
| Helmet           | Security headers                     |
| express-rate-limit | API rate limiting                  |
| Nodemailer       | Email notifications                  |

---

## Project Structure

```
backend/
├── config/
│   └── db.js                # MongoDB connection
│
├── controllers/
│   ├── authController.js          # Login / register
│   ├── productController.js       # Product listing + threshold management
│   ├── orderController.js         # User order history
│   ├── checkoutController.js      # Order placement via Shopify Admin API
│   ├── discountController.js      # Discount CRUD + validation
│   ├── analyticsController.js     # Dashboard analytics + reports
│   ├── personalizationController.js # Recommendations + personalized offers
│   ├── syncController.js          # Full Shopify data sync
│   ├── tagController.js           # Customer/product tagging
│   ├── alertController.js         # System alert management
│   └── webhookController.js       # Shopify webhook handlers
│
├── middleware/
│   ├── auth.js              # JWT verification middleware
│   └── errorHandler.js      # Global error handler + 404
│
├── models/
│   └── models.js            # All Mongoose schemas (8 models)
│
├── routers/
│   ├── authRoutes.js
│   ├── productRoutes.js
│   ├── orderRoutes.js
│   ├── checkoutRoutes.js
│   ├── discountRoutes.js
│   ├── analyticsRoutes.js
│   ├── personalizationRoutes.js
│   ├── syncRoutes.js
│   ├── tagRoutes.js
│   ├── alertRoutes.js
│   └── webhookRoutes.js
│
├── utils/
│   ├── shopifySync.js       # Shopify Admin API sync logic
│   ├── autoTag.js           # Auto-tagging engine
│   ├── personalization.js   # Recommendation algorithm
│   ├── logger.js            # Console logger utility
│   └── cron/
│       └── alerts.js        # Scheduled alert generators
│
├── server.js                # Express app entry point
└── package.json
```

---

## Data Models

```
┌──────────┐     ┌──────────┐     ┌──────────┐
│   Tag    │◄────│ Product  │────►│ Variant  │
│          │     │          │     │ (embedded)│
└──────────┘     └────┬─────┘     └──────────┘
                      │
              ┌───────┼────────┐
              │       │        │
         ┌────▼──┐ ┌──▼───┐ ┌─▼───────┐
         │ Order │ │Refund│ │Discount │
         │       │ │      │ │         │
         └───┬───┘ └──────┘ └─────────┘
             │
        ┌────▼─────┐
        │ Customer │
        │          │
        └────┬─────┘
             │
        ┌────▼─────┐
        │  Alert   │
        └──────────┘
```

### Models Summary

| Model      | Key Fields                                                        |
|------------|-------------------------------------------------------------------|
| **Product**    | shopifyProductId, name, price, stock, threshold, variants[], tags |
| **Customer**   | email, password, customerType (new/returning/loyal/risky), role   |
| **Order**      | shopifyOrderId, customer, orderItems[], totalAmount, payment/fulfillment status |
| **Refund**     | shopifyRefundId, order, reason, totalAmount, lineItems[]          |
| **Discount**   | shopifyDiscountId, code, discountType (percentage/fixed/free_shipping), value |
| **Alert**      | type (stock_low/refund_spike/sales_drop/daily_sales), message, read |
| **Tag**        | name (unique)                                                     |

---

## API Routes

### Authentication (`/api/auth`)
| Method | Endpoint   | Description          |
|--------|------------|----------------------|
| POST   | /register  | Create account       |
| POST   | /login     | Login + JWT token    |

### Products (`/api/products`)
| Method | Endpoint              | Description                    |
|--------|-----------------------|--------------------------------|
| GET    | /                     | List all products              |
| PUT    | /:id/threshold        | Set per-product threshold      |
| PUT    | /global-threshold     | Set threshold for all products |

### Orders (`/api/orders`)
| Method | Endpoint  | Description              |
|--------|-----------|--------------------------|
| GET    | /         | Admin: list all orders   |
| GET    | /my       | User: own order history  |

### Checkout (`/api/checkout`)
| Method | Endpoint  | Description                       |
|--------|-----------|-----------------------------------|
| POST   | /         | Place order via Shopify Admin API |

### Discounts (`/api/discounts`)
| Method | Endpoint          | Description                      |
|--------|--------------------|----------------------------------|
| GET    | /user              | Discounts for current user type  |
| GET    | /product/:id       | Discounts for a specific product |
| POST   | /validate          | Validate a discount code         |

### Analytics (`/api/analytics`)
| Method | Endpoint    | Description                             |
|--------|-------------|-----------------------------------------|
| GET    | /dashboard  | Full analytics: refunds, customers, products |

### Personalization (`/api/personalization`)
| Method | Endpoint         | Description                       |
|--------|-------------------|-----------------------------------|
| GET    | /recommendations  | Personalized product suggestions  |
| GET    | /offer            | Personalized discount offer       |

### Sync (`/api/sync`)
| Method | Endpoint       | Description                      |
|--------|----------------|----------------------------------|
| POST   | /all           | Full sync from Shopify           |
| POST   | /products      | Sync products only               |
| POST   | /orders        | Sync orders only                 |
| POST   | /discounts     | Sync discounts only              |

### Tags (`/api/tags`)
| Method | Endpoint  | Description               |
|--------|-----------|---------------------------|
| POST   | /run      | Run auto-tagging engine   |
| GET    | /         | List all tags             |

### Alerts (`/api/alerts`)
| Method | Endpoint       | Description            |
|--------|----------------|------------------------|
| GET    | /              | List alerts            |
| PUT    | /mark-all-read | Mark all as read       |
| DELETE | /:id           | Delete an alert        |

### Webhooks (`/webhook`)
| Method | Endpoint               | Description                    |
|--------|------------------------|--------------------------------|
| POST   | /orders/create         | New order from Shopify         |
| POST   | /orders/updated        | Order status change            |
| POST   | /orders/cancelled      | Order cancellation             |
| POST   | /refunds/create        | Refund processed               |
| POST   | /products/update       | Product data changed           |
| POST   | /customers/create      | New Shopify customer           |
| POST   | /customers/update      | Customer data changed          |

---

## Shopify Integration

### Sync Flow
```
Shopify Admin API ──► syncController ──► MongoDB
  Products              │
  Orders                │    shopifySync.js handles:
  Customers             │    - Product + variant mapping
  Discounts             │    - Order + line item mapping
  Refunds               │    - Customer upsert
                        │    - Sold count tracking
                        ▼    - Refund line items
                     MongoDB
```

### Webhook Flow
```
Shopify Store ──webhook──► webhookController
                               │
                    ┌───────────┼───────────┐
                    ▼           ▼           ▼
              Orders       Products    Customers
              Refunds      (upsert)    (upsert)
              (create)
                    │
                    ▼
            Alert generation
          (low stock, refund spike)
```

All webhooks are verified via HMAC signature using the `SHOPIFY_WEBHOOK_SECRET`.

---

## Cron Jobs

| Schedule       | Task                  | Description                           |
|----------------|-----------------------|---------------------------------------|
| 23:59 daily    | Daily Sales Summary   | Generates daily revenue alert         |
| Every 6 hours  | Refund Spike Check    | Detects unusual refund activity       |
| Midnight daily | Sales Drop Check      | Detects revenue drops vs. average     |
| Every 6h +30m  | Auto-Tagging          | Tags customers/products automatically |

---

## Customer Personalization Engine

The backend classifies customers into types and tailors responses:

1. **Auto-tagging** (`utils/autoTag.js`) — Analyzes order history to assign customer types:
   - `new` — First order or recent signup
   - `returning` — Multiple orders
   - `loyal` — High order count / spend
   - `risky` — High refund rate

2. **Recommendations** (`utils/personalization.js`) — Generates product suggestions based on order history, customer type, and product popularity

3. **Discounts** — Filtered by customer type: loyal customers get exclusive offers, risky customers get none

---

## Environment Variables

Create a `.env` file in the `backend/` root:

```env
# Server
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173

# MongoDB
MONGODB_URI=mongodb://localhost:27017/gyrovi

# JWT
JWT_SECRET=your_jwt_secret

# Shopify Admin API
SHOPIFY_STORE=your-store.myshopify.com
SHOPIFY_ACCESS_TOKEN=your_admin_api_token
SHOPIFY_WEBHOOK_SECRET=your_webhook_secret

# Email (optional — for alerts)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
```

---

## Getting Started

```bash
# Install dependencies
npm install

# Start dev server with auto-reload (http://localhost:5000)
npm run dev

# Start production server
npm start
```

---

## System Design

```
┌────────────────────────────────────────────────────────────────┐
│                    Shopify Store                                 │
│                                                                 │
│  ┌──────────────┐  ┌───────────────┐  ┌──────────────────┐    │
│  │  Admin API   │  │  Webhooks     │  │ Storefront API   │    │
│  └──────┬───────┘  └───────┬───────┘  └────────┬─────────┘    │
└─────────┼──────────────────┼───────────────────┼───────────────┘
          │                  │                   │
          ▼                  ▼                   │
┌─────────────────────────────────┐              │
│        Express Backend          │              │
│                                 │              │
│  ┌────────┐ ┌─────────────┐    │              │
│  │  Auth  │ │ Controllers │    │              │
│  │  (JWT) │ │ (11 total)  │    │              │
│  └────────┘ └──────┬──────┘    │              │
│                    │           │              │
│  ┌─────────────────▼────┐     │              │
│  │   MongoDB / Mongoose  │     │              │
│  │   (8 collections)    │     │              │
│  └──────────────────────┘     │              │
│                                │              │
│  ┌──────────────────────┐     │              │
│  │   Cron Jobs (4)      │     │              │
│  │   Auto-tag, Alerts   │     │              │
│  └──────────────────────┘     │              │
└────────────────────────────────┘              │
          ▲                                     │
          │              ┌──────────────────────┘
          │              │
┌─────────┼──────────────┼──────────────────────┐
│         │   React Frontend                     │
│         │              │                       │
│    REST API       GraphQL Cart/Products        │
│    (axios)        (Shopify Storefront)          │
└────────────────────────────────────────────────┘
```
