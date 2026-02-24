/**
 * PRODUCTS PAGE
 *
 * Discount display rules:
 *   • Order-level discounts  (products array empty)  → shown in the page heading area
 *   • Product-specific discounts (products array set) → shown on each matching product card only
 *
 * Data flow per customerType:
 *  guest / new  → Shopify (sortKey: BEST_SELLING)          no discounts
 *  returning    → Backend recs → resolve via Shopify IDs   discounts shown
 *  loyal        → Backend recs → resolve via Shopify IDs   discounts shown
 *  bad          → Shopify (no sort, first: 6 only)         no discounts
 */

import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  HiSearch, HiOutlineSparkles, HiTrendingUp,
  HiGift, HiLockClosed, HiInformationCircle, HiTicket,
} from 'react-icons/hi';

import { fetchProducts, fetchProductsByShopifyIds } from '../api/shopifyApi';
import { getRecommendations }                        from '../api/personalizationApi';
import { getUserDiscounts }                          from '../api/discountApi';

import useAuthStore  from '../store/authStore';
import ProductCard   from '../components/ui/ProductCard';
import Spinner       from '../components/ui/Spinner';

// ─── Per-type static config ───────────────────────────────────────────────────
const CONFIGS = {
  guest: {
    heading:      'Trending & Best Sellers',
    subheading:   'Our most popular products right now.',
    icon:         <HiTrendingUp size={20} />,
    banner:       null,
    shopifySort:  'BEST_SELLING',
    useBackend:   false,
    showDiscounts: false,
    limited:      false,
  },
  new: {
    heading:      'Best Sellers',
    subheading:   'Top-selling products loved by our customers.',
    icon:         <HiTrendingUp size={20} />,
    banner: {
      text:  'Welcome! Explore our most popular products.',
      style: 'bg-blue-50 border-blue-200 text-blue-800',
    },
    shopifySort:  'BEST_SELLING',
    useBackend:   false,
    showDiscounts: false,
    limited:      false,
  },
  returning: {
    heading:      'Recommended for You',
    subheading:   'Personalised picks based on your order history.',
    icon:         <HiOutlineSparkles size={20} />,
    banner: {
      text:  'Welcome back! Here are personalised picks and special offers.',
      style: 'bg-purple-50 border-purple-200 text-purple-800',
    },
    shopifySort:  'BEST_SELLING',
    useBackend:   true,
    showDiscounts: true,
    limited:      false,
  },
  loyal: {
    heading:      'Exclusive Picks for You',
    subheading:   'Your loyalty unlocks exclusive products, gifts and discounts.',
    icon:         <HiGift size={20} />,
    banner: {
      text:  "You're a loyal customer! Exclusive discounts and gifts are unlocked.",
      style: 'bg-amber-50 border-amber-200 text-amber-800',
    },
    shopifySort:  'BEST_SELLING',
    useBackend:   true,
    showDiscounts: true,
    limited:      false,
  },
  bad: {
    heading:      'Available Products',
    subheading:   'Browse our available selection.',
    icon:         <HiOutlineSparkles size={20} />,
    banner: {
      text:  'Some features are currently limited on your account.',
      style: 'bg-red-50 border-red-200 text-red-700',
    },
    shopifySort:  null,
    useBackend:   false,
    showDiscounts: false,
    limited:      true,
  },
};

export default function ProductsPage() {
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products,          setProducts]          = useState([]);
  const [productDiscountMap, setProductDiscountMap] = useState({});  // { shopifyProductId: discount[] }
  const [orderDiscounts,    setOrderDiscounts]    = useState([]);    // discounts with no products
  const [loading,   setLoading]   = useState(true);
  const [pageInfo,  setPageInfo]  = useState(null);
  const [cursors,   setCursors]   = useState([null]);
  const [pageIdx,   setPageIdx]   = useState(0);

  const customerType = user?.customerType || 'guest';
  const cfg          = CONFIGS[customerType] || CONFIGS.guest;
  const search       = searchParams.get('search') || '';
  const isLoyal      = customerType === 'loyal';

  // ─── Load products ────────────────────────────────────────
  const loadPage = useCallback(async (after) => {
    setLoading(true);
    try {
      let result = [], pInfo = null;

      if (cfg.useBackend) {
        let backendProducts = [];
        try {
          const res = await getRecommendations();
          backendProducts = res.data.products || [];
        } catch { backendProducts = []; }

        if (backendProducts.length > 0) {
          const ids = backendProducts.map(p => p.shopifyProductId).filter(Boolean);
          result = await fetchProductsByShopifyIds(ids);
        } else {
          const r = await fetchProducts({ first: 12, after, sortKey: cfg.shopifySort, query: search ? `title:*${search}*` : '' });
          result = r.products; pInfo = r.pageInfo;
        }
      } else {
        const r = await fetchProducts({ first: cfg.limited ? 6 : 12, after, sortKey: cfg.shopifySort || null, query: search && !cfg.limited ? `title:*${search}*` : '' });
        result = r.products; pInfo = cfg.limited ? null : r.pageInfo;
      }

      setProducts(result);
      setPageInfo(pInfo);
    } catch {
      setProducts([]); setPageInfo(null);
    } finally {
      setLoading(false);
    }
  }, [customerType, search]);

  // ─── Load & split discounts ───────────────────────────────
  const loadDiscounts = useCallback(async () => {
    if (!cfg.showDiscounts || !user) {
      setProductDiscountMap({}); setOrderDiscounts([]); return;
    }
    try {
      const res = await getUserDiscounts();
      const all = res.data.discounts || [];

      // Order-level: no products attached — show in heading
      console.log(all);
      const orderLevel = all.filter(d => !d.products || d.products.length === 0);

      // Product-specific: build map shopifyProductId → discount[]
      const productMap = {};
      for (const d of all) {
        if (d.products?.length > 0) {
          for (const p of d.products) {
            const pid = p?.shopifyProductId || (typeof p === 'string' ? p : null);
            if (!pid) continue;
            if (!productMap[pid]) productMap[pid] = [];
            productMap[pid].push(d);
          }
        }
      }

      setOrderDiscounts(orderLevel);
      setProductDiscountMap(productMap);
    } catch {
      setOrderDiscounts([]); setProductDiscountMap({});
    }
  }, [cfg.showDiscounts, user]);

  useEffect(() => {
    setCursors([null]); setPageIdx(0);
    loadPage(null);
    loadDiscounts();
  }, [customerType, search]);

  const goNext = () => {
    if (!pageInfo?.hasNextPage) return;
    const next = pageIdx + 1;
    const newCursors = [...cursors, pageInfo.endCursor];
    setCursors(newCursors); setPageIdx(next);
    loadPage(newCursors[next]);
  };
  const goPrev = () => {
    if (pageIdx <= 0) return;
    const prev = pageIdx - 1;
    setPageIdx(prev); loadPage(cursors[prev]);
  };
  const setSearch = (val) =>
    setSearchParams(prev => { const n = new URLSearchParams(prev); val ? n.set('search', val) : n.delete('search'); return n; });

  // ─── Render ───────────────────────────────────────────────
  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">

      {/* ════════════════════════════════════════════════════
          HEADING AREA — title + order-level discounts only
          ════════════════════════════════════════════════════ */}
      <div className="space-y-3">

        {/* Title row */}
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <span className="text-indigo-600">{cfg.icon}</span>
            {cfg.heading}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{cfg.subheading}</p>
        </div>

        {/* Order-level discounts — right under the title, nowhere else */}
        {cfg.showDiscounts && orderDiscounts.length > 0 && (
          <div className={`rounded-xl border px-4 py-3 ${
            isLoyal
              ? 'bg-gradient-to-r from-amber-50 to-yellow-50 border-amber-200'
              : 'bg-purple-50 border-purple-200'
          }`}>
            <div className="flex items-center gap-2 mb-2">
              {isLoyal
                ? <HiGift size={16} className="text-amber-600 shrink-0" />
                : <HiTicket size={16} className="text-purple-600 shrink-0" />
              }
              <span className={`text-xs font-semibold uppercase tracking-wide ${
                isLoyal ? 'text-amber-700' : 'text-purple-700'
              }`}>
                {isLoyal ? 'Loyalty rewards — apply to any order' : 'Offers — apply at checkout'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {orderDiscounts.map(d => {
                const valueLabel =
                  d.discountType === 'percentage' ? `${d.value}% OFF`
                  : d.discountType === 'fixed'    ? `NPR ${d.value} OFF`
                  : 'Free Shipping';
                return (
                  <div
                    key={d._id}
                    className={`flex items-center gap-2 bg-white rounded-lg px-3 py-1.5 border ${
                      isLoyal ? 'border-amber-200' : 'border-purple-200'
                    }`}
                  >
                    <span className={`text-xs font-bold tracking-wider ${
                      isLoyal ? 'text-amber-800' : 'text-purple-800'
                    }`}>
                      {d.code || d.name}
                    </span>
                    <span className="text-xs font-semibold bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">
                      {valueLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {/* ════════════════════════════════════════════════════ */}

      {/* Customer-type info banner */}
      {cfg.banner && (
        <div className={`flex items-start gap-2.5 px-4 py-3 rounded-xl border text-sm ${cfg.banner.style}`}>
          <HiInformationCircle size={18} className="shrink-0 mt-0.5" />
          <span>{cfg.banner.text}</span>
        </div>
      )}

      {/* Bad customer restriction notice */}
      {customerType === 'bad' && (
        <div className="flex items-center gap-2.5 px-4 py-3 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-600">
          <HiLockClosed size={16} className="shrink-0" />
          Discounts, gifts and special offers are not available on this account.
        </div>
      )}

      {/* Search */}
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

      {/* Guest login nudge */}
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

      {/* Product grid — each card gets only its own matching product discounts */}
      {loading ? (
        <div className="flex justify-center py-24"><Spinner size="lg" /></div>
      ) : products.length === 0 ? (
        <div className="text-center py-20 text-slate-400">
          <p className="text-lg font-medium">No products found</p>
          {!cfg.limited && <p className="text-sm mt-1">Try a different search term</p>}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 fade-in">
          {products.map(p => (
            <ProductCard
              key={p.id}
              product={p}
              discounts={cfg.showDiscounts ? (productDiscountMap[p.shopifyId] || []) : []}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {!cfg.limited && (pageIdx > 0 || pageInfo?.hasNextPage) && !loading && (
        <div className="flex items-center justify-center gap-3 mt-6">
          <button disabled={pageIdx <= 0} onClick={goPrev}
            className="px-5 py-2 text-sm font-medium border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
            ← Previous
          </button>
          <span className="text-sm text-slate-500">Page {pageIdx + 1}</span>
          <button disabled={!pageInfo?.hasNextPage} onClick={goNext}
            className="px-5 py-2 text-sm font-medium border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
