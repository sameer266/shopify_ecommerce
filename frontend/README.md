# Gyrovi — Frontend

A modern React e-commerce storefront powered by Shopify's Storefront API. It provides personalized product recommendations, discount management, and a complete checkout flow with an admin analytics dashboard.

---

## Tech Stack

| Technology       | Purpose                              |
|------------------|--------------------------------------|
| React 19         | UI framework                         |
| Vite 7           | Dev server & build tool              |
| Tailwind CSS 4   | Utility-first styling                |
| Zustand          | Lightweight state management         |
| React Router 7   | Client-side routing                  |
| Axios            | HTTP client for backend API          |
| React Hot Toast  | Toast notifications                  |
| React Icons      | Icon library (Heroicons)             |

---

## Project Structure

```
frontend/
├── public/                  # Static assets
├── src/
│   ├── api/                 # API layer — all HTTP calls
│   │   ├── axiosInstance.js  # Axios base config + auth interceptor
│   │   ├── shopifyApi.js    # Shopify Storefront API (GraphQL)
│   │   ├── authApi.js       # Login / register
│   │   ├── adminApi.js      # Admin dashboard endpoints
│   │   ├── productApi.js    # Product management (thresholds)
│   │   ├── orderApi.js      # User order history
│   │   ├── discountApi.js   # Discount validation & listing
│   │   ├── checkoutApi.js   # Order placement
│   │   └── personalizationApi.js  # Recommendations & offers
│   │
│   ├── components/
│   │   ├── cart/
│   │   │   └── CartDrawer.jsx      # Slide-in cart with discounts
│   │   ├── layout/
│   │   │   ├── Navbar.jsx          # Sticky nav + mobile menu
│   │   │   └── Footer.jsx          # Site footer
│   │   └── ui/
│   │       ├── ProductCard.jsx     # Product grid card
│   │       ├── DiscountBadge.jsx   # Discount label pill
│   │       ├── StatusBadge.jsx     # Order status pill
│   │       ├── Spinner.jsx         # Loading spinner
│   │       ├── ErrorMsg.jsx        # Error banner
│   │       └── Modal.jsx           # Generic modal
│   │
│   ├── pages/
│   │   ├── HomePage.jsx            # Landing page + product grid
│   │   ├── ProductsPage.jsx        # Personalized product listing
│   │   ├── ProductDetailPage.jsx   # Single product + variants
│   │   ├── LoginPage.jsx           # Authentication
│   │   ├── RegisterPage.jsx        # Account creation
│   │   ├── DashboardPage.jsx       # User profile + order history
│   │   ├── CheckoutPage.jsx        # Shipping + order placement
│   │   └── AdminDashboardPage.jsx  # Admin analytics + management
│   │
│   ├── store/
│   │   ├── authStore.js     # Auth state (user, token, localStorage)
│   │   └── cartStore.js     # Cart state (Shopify cart API integration)
│   │
│   ├── App.jsx              # Routes + layout shell
│   ├── main.jsx             # React entry point
│   └── index.css            # Global styles + animations
│
├── index.html               # HTML entry
├── vite.config.js           # Vite config
└── package.json
```

---

## Pages & Features

### Public Pages
- **Home** — Hero banner, paginated product grid (Shopify default order)
- **Products** — Personalized for each customer type (guest, new, returning, loyal, risky). Backend recommendations for returning/loyal users. Order-level & product-specific discount display
- **Product Detail** — Variant selector (size, color), quantity picker, add-to-cart, related products, discount codes

### Auth Pages
- **Login / Register** — JWT authentication, cart merge after login, redirect support

### Protected Pages
- **Dashboard** — User profile card, customer type badge, personalized offer, expandable order history
- **Checkout** — Shipping address form, order summary with discounts, Shopify order creation
- **Admin Dashboard** — 7 tabs: Overview, Refunds, Customers, Products, Orders, Alerts, Settings. Includes analytics, low-stock alerts, per-product threshold management, Shopify sync

---

## Cart System

The cart is managed via **Shopify's Storefront Cart API** (GraphQL):

1. `createCart` → Creates a new Shopify cart
2. `addToCart` → Adds line items by variant ID
3. `updateCartLine` / `removeFromCart` → Quantity and removal
4. `applyDiscountCode` / `clearDiscountCodes` → Discount management

Cart ID is persisted in `localStorage`. Discount metadata is also cached for display continuity across page reloads.

---

## Customer Personalization

Products and discounts are tailored by `customerType`:

| Type       | Products Source          | Discounts | Notes                  |
|------------|--------------------------|-----------|------------------------|
| guest      | Shopify (best selling)   | None      | Login nudge shown      |
| new        | Shopify (best selling)   | None      | Welcome banner         |
| returning  | Backend recommendations  | Yes       | Personalized picks     |
| loyal      | Backend recommendations  | Yes       | Exclusive rewards      |
| risky      | Shopify (limited: 6)     | None      | Restricted features    |

---

## Environment Variables

Create a `.env` file in the `frontend/` root:

```env
VITE_SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
VITE_SHOPIFY_STOREFRONT_TOKEN=your_storefront_api_token
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## Getting Started

```bash
# Install dependencies
npm install

# Start dev server (http://localhost:5173)
npm run dev

# Production build
npm run build

# Preview production build
npm run preview
```

---

## System Design

```
┌─────────────────────────────────────────────────────────────┐
│                      React Frontend                          │
│                                                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │ authStore│  │ cartStore│  │  Pages   │  │Components│    │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └──────────┘   │
│       │              │             │                         │
│       ▼              ▼             ▼                         │
│  ┌─────────────────────────────────────┐                    │
│  │           API Layer (axios)         │                    │
│  └──────┬──────────────┬───────────────┘                    │
│         │              │                                     │
└─────────┼──────────────┼─────────────────────────────────────┘
          │              │
          ▼              ▼
   ┌─────────────┐ ┌──────────────────┐
   │ Backend API │ │ Shopify Storefront│
   │ (Express)   │ │ API (GraphQL)     │
   │ :5000       │ │                   │
   └─────────────┘ └──────────────────┘
```

**Data flow:**
- Product catalog → Shopify Storefront API (GraphQL)
- Cart management → Shopify Cart API (GraphQL)
- Auth, orders, discounts, analytics → Backend REST API
- Personalization & recommendations → Backend with MongoDB data