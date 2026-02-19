/**
 * PRODUCTS PAGE — THE ONLY PERSONALIZED PAGE
 *
 * Data flow per customerType:
 *
 *  guest / new  → Shopify (sortKey: BEST_SELLING)          no discounts
 *  returning    → Backend recs → resolve via Shopify IDs   limited discounts
 *  loyal        → Backend recs → resolve via Shopify IDs   full discounts + gifts
 *  bad          → Shopify (no sort, first: 6 only)         no discounts, no gifts
 *
 * WHY we call Shopify after getting backend recs:
 *   Backend recommendation products are stored in MongoDB and only have
 *   `shopifyProductId`, `name`, `price` — they have NO `handle` (needed for URL)
 *   and NO `variantId` (needed to add to Shopify cart).
 *   So we take the IDs from the backend, then call fetchProductsByShopifyIds()
 *   to get full Shopify product data (handle, variantId, images, stock).
 *
 * Backend API calls on this page:
 *   ✅ getRecommendations()  — returning / loyal only
 *   ✅ getUserDiscounts()    — returning / loyal only
 *   ❌ anything else         — never
 */

import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  HiSearch, HiOutlineSparkles, HiTrendingUp,
  HiGift, HiLockClosed, HiInformationCircle,
} from 'react-icons/hi';

import { fetchProducts, fetchProductsByShopifyIds } from '../api/shopifyApi';
import { getRecommendations }                        from '../api/personalizationApi';
import { getUserDiscounts }                          from '../api/discountApi';

import useAuthStore  from '../store/authStore';
import ProductCard   from '../components/ui/ProductCard';
import DiscountBadge from '../components/ui/DiscountBadge';
import Spinner       from '../components/ui/Spinner';

// ─── Per-type static config ───────────────────────────────────────────────────
const CONFIGS = {
  // Not logged in
  guest: {
    heading:      'Trending & Best Sellers',
    subheading:   'Our most popular products right now.',
    icon:         <HiTrendingUp size={18} />,
    banner:       null,
    shopifySort:  'BEST_SELLING',
    useBackend:   false,
    showDiscounts: false,
    showGifts:    false,
    limited:      false,
  },
  // Logged in — new customer
  new: {
    heading:      'Best Sellers',
    subheading:   'Top-selling products loved by our customers.',
    icon:         <HiTrendingUp size={18} />,
    banner: {
      text:  'Welcome! Explore our most popular products.',
      style: 'bg-blue-50 border-blue-200 text-blue-800',
    },
    shopifySort:  'BEST_SELLING',
    useBackend:   false,
    showDiscounts: false,
    showGifts:    false,
    limited:      false,
  },
  // Logged in — returning customer
  returning: {
    heading:      'Recommended for You',
    subheading:   'Personalised picks based on your order history.',
    icon:         <HiOutlineSparkles size={18} />,
    banner: {
      text:  'Welcome back! Here are personalised picks and special offers.',
      style: 'bg-purple-50 border-purple-200 text-purple-800',
    },
    shopifySort:  'BEST_SELLING',  // fallback if backend recs are empty
    useBackend:   true,
    showDiscounts: true,
    showGifts:    false,
    limited:      false,
  },
  // Logged in — loyal customer
  loyal: {
    heading:      'Exclusive Picks for You',
    subheading:   'Your loyalty unlocks exclusive products, gifts and discounts.',
    icon:         <HiGift size={18} />,
    banner: {
      text:  "🎁 You're a loyal customer! Exclusive discounts and gifts are unlocked.",
      style: 'bg-amber-50 border-amber-200 text-amber-800',
    },
    shopifySort:  'BEST_SELLING',  // fallback if backend recs are empty
    useBackend:   true,
    showDiscounts: true,
    showGifts:    true,
    limited:      false,
  },
  // Logged in — bad customer (high refunds)
  bad: {
    heading:      'Available Products',
    subheading:   'Browse our available selection.',
    icon:         <HiOutlineSparkles size={18} />,
    banner: {
      text:  'Some features are currently limited on your account.',
      style: 'bg-red-50 border-red-200 text-red-700',
    },
    shopifySort:  null,    // no sort — just Shopify default
    useBackend:   false,
    showDiscounts: false,  // ❌ no discounts
    showGifts:    false,   // ❌ no gifts
    limited:      true,    // only 6 products shown
  },
};

export default function ProductsPage() {
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products,  setProducts]  = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [pageInfo,  setPageInfo]  = useState(null);
  const [cursors,   setCursors]   = useState([null]);
  const [pageIdx,   setPageIdx]   = useState(0);

  // customerType comes from the stored user object — no extra backend call needed
  const customerType = user?.customerType || 'guest';
  const cfg = CONFIGS[customerType] || CONFIGS.guest;

  const search = searchParams.get('search') || '';

  // ─── Load products ────────────────────────────────────────
  const loadPage = useCallback(async (after) => {
    setLoading(true);
    try {
      let result = [];
      let pInfo  = null;

      if (cfg.useBackend) {
        // Step 1: ask backend for recommendation product list
        let backendProducts = [];
        try {
          const res = await getRecommendations();
          backendProducts = res.data.products || [];
        } catch {
          backendProducts = [];
        }

        if (backendProducts.length > 0) {
          // Step 2: extract shopifyProductId values
          const ids = backendProducts
            .map(p => p.shopifyProductId)
            .filter(Boolean);

          // Step 3: fetch FULL Shopify data (handle, variantId, images, stock)
          //         so ProductCard works correctly with handle-based URLs
          //         and cart addItem has the variantId it needs
          result = await fetchProductsByShopifyIds(ids);
          pInfo  = null; // backend recs don't use cursor pagination
        } else {
          // Backend returned nothing — fall back to Shopify best sellers
          const shopifyRes = await fetchProducts({
            first:   12,
            after,
            sortKey: cfg.shopifySort,
            query:   search ? `title:*${search}*` : '',
          });
          result = shopifyRes.products;
          pInfo  = shopifyRes.pageInfo;
        }
      } else {
        // guest / new / bad → Shopify Storefront directly
        const shopifyRes = await fetchProducts({
          first:   cfg.limited ? 6 : 12,
          after,
          // sortKey null for "bad" (no sort), BEST_SELLING for guest/new
          sortKey: cfg.shopifySort || null,
          // search disabled for "bad" customers — they get a fixed limited set
          query:   search && !cfg.limited ? `title:*${search}*` : '',
        });
        result = shopifyRes.products;
        pInfo  = cfg.limited ? null : shopifyRes.pageInfo;
      }

      setProducts(result);
      setPageInfo(pInfo);
    } catch {
      setProducts([]);
      setPageInfo(null);
    } finally {
      setLoading(false);
    }
  }, [customerType, search]);

  // ─── Load discounts (returning / loyal only) ──────────────
  const loadDiscounts = useCallback(async () => {
    if (!cfg.showDiscounts || !user) {
      setDiscounts([]);
      return;
    }
    try {
      const res = await getUserDiscounts();
      setDiscounts(res.data.discounts || []);
    } catch {
      setDiscounts([]);
    }
  }, [cfg.showDiscounts, user]);

  // Reload everything when customerType or search changes
  useEffect(() => {
    setCursors([null]);
    setPageIdx(0);
    loadPage(null);
    loadDiscounts();
  }, [customerType, search]);

  const goNext = () => {
    if (!pageInfo?.hasNextPage) return;
    const next       = pageIdx + 1;
    const newCursors = [...cursors, pageInfo.endCursor];
    setCursors(newCursors);
    setPageIdx(next);
    loadPage(newCursors[next]);
  };

  const goPrev = () => {
    if (pageIdx <= 0) return;
    const prev = pageIdx - 1;
    setPageIdx(prev);
    loadPage(cursors[prev]);
  };

  const setSearch = (val) =>
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      val ? next.set('search', val) : next.delete('search');
      return next;
    });

  // ─── Render ───────────────────────────────────────────────
  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">

      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <span className="text-indigo-600">{cfg.icon}</span>
          {cfg.heading}
        </h1>
        <p className="text-sm text-slate-500 mt-1">{cfg.subheading}</p>
      </div>

      {/* Customer-type info banner */}
      {cfg.banner && (
        <div className={`flex items-start gap-2.5 px-4 py-3 rounded-xl border text-sm ${cfg.banner.style}`}>
          <HiInformationCircle size={18} className="shrink-0 mt-0.5" />
          <span>{cfg.banner.text}</span>
        </div>
      )}

      {/* Bad customer — hard restriction notice */}
      {customerType === 'bad' && (
        <div className="flex items-center gap-2.5 px-4 py-3 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-600">
          <HiLockClosed size={16} className="shrink-0" />
          Discounts, gifts and special offers are not available on this account.
        </div>
      )}

      {/* Loyal — gifts + full discount rewards */}
      {cfg.showGifts && discounts.length > 0 && (
        <div className="bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-200 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <HiGift className="text-amber-600" size={20} />
            <h3 className="font-semibold text-amber-800">Your Loyalty Rewards</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {discounts.map(d => (
              <div key={d._id} className="flex items-center gap-2 bg-white border border-amber-200 rounded-xl px-3 py-2">
                <DiscountBadge discount={d} />
                <span className="text-sm font-semibold text-amber-900">{d.code || d.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Returning — limited special offers only */}
      {cfg.showDiscounts && !cfg.showGifts && discounts.length > 0 && (
        <div className="bg-purple-50 border border-purple-200 rounded-2xl p-4">
          <p className="text-sm font-semibold text-purple-800 mb-2 flex items-center gap-1.5">
            <HiOutlineSparkles size={16} /> Special Offers for You
          </p>
          <div className="flex flex-wrap gap-2">
            {discounts.map(d => (
              <div key={d._id} className="flex items-center gap-2 bg-white border border-purple-200 rounded-lg px-3 py-1.5">
                <DiscountBadge discount={d} />
                <span className="text-xs font-medium text-purple-700">{d.code || d.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search — hidden for "bad" (they see a fixed limited set, searching makes no sense) */}
      {!cfg.limited && (
        <div className="relative max-w-md">
          <HiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            defaultValue={search}
            placeholder="Search products…"
            onKeyDown={e => e.key === 'Enter' && setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
          />
        </div>
      )}

      {/* Login nudge for guest users */}
      {!user && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-indigo-50 border border-indigo-100 rounded-xl px-4 py-3">
          <p className="text-sm text-indigo-700">
            <span className="font-semibold">Sign in</span> for personalised recommendations, exclusive offers and discounts.
          </p>
          <Link
            to="/login?redirect=products"
            className="text-xs font-semibold bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            Sign In
          </Link>
        </div>
      )}

      {/* Product grid */}
      {loading ? (
        <div className="flex justify-center py-24"><Spinner size="lg" /></div>
      ) : products.length === 0 ? (
        <div className="text-center py-20 text-slate-400">
          <p className="text-lg font-medium">No products found</p>
          {!cfg.limited && <p className="text-sm mt-1">Try a different search term</p>}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 fade-in">
          {products.map(p => <ProductCard key={p.id} product={p} />)}
        </div>
      )}

      {/* Pagination — not shown for "bad" (limited fixed set) or backend recs (no cursor) */}
      {!cfg.limited && (pageIdx > 0 || pageInfo?.hasNextPage) && !loading && (
        <div className="flex items-center justify-center gap-3 mt-6">
          <button
            disabled={pageIdx <= 0}
            onClick={goPrev}
            className="px-5 py-2 text-sm font-medium border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            ← Previous
          </button>
          <span className="text-sm text-slate-500">Page {pageIdx + 1}</span>
          <button
            disabled={!pageInfo?.hasNextPage}
            onClick={goNext}
            className="px-5 py-2 text-sm font-medium border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
