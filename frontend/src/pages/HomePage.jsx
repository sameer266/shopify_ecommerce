

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiArrowRight, HiOutlineShoppingBag } from 'react-icons/hi';
import { fetchProducts } from '../api/shopifyApi';
import useCartStore from '../store/cartStore';
import ProductCard from '../components/ui/ProductCard';
import Spinner from '../components/ui/Spinner';

export default function HomePage() {
  const { loadCart } = useCartStore();

  const [products, setProducts] = useState([]);
  const [pageInfo, setPageInfo] = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [cursors,  setCursors]  = useState([null]); // index 0 = first page (no cursor)
  const [pageIdx,  setPageIdx]  = useState(0);

  // Restore Shopify cart from localStorage on first mount
  useEffect(() => { loadCart(); }, []);

  // Load products with NO sortKey — Shopify returns its own default order
  const loadPage = async (after) => {
    setLoading(true);
    try {
      // sortKey is intentionally omitted — no best-selling, no latest, no trending
      const result = await fetchProducts({ first: 12, after });
      setProducts(result.products);
      setPageInfo(result.pageInfo);
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadPage(null); }, []);

  const goNext = () => {
    if (!pageInfo?.hasNextPage) return;
    const newCursors = [...cursors, pageInfo.endCursor];
    setCursors(newCursors);
    const next = pageIdx + 1;
    setPageIdx(next);
    loadPage(newCursors[next]);
  };

  const goPrev = () => {
    if (pageIdx <= 0) return;
    const prev = pageIdx - 1;
    setPageIdx(prev);
    loadPage(cursors[prev]);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-10">

      {/* ─── Hero ──────────────────────────────────────────── */}
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white px-8 py-14 flex flex-col items-start gap-4">
        <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
          Our Store
        </span>
        <h1 className="text-4xl md:text-5xl font-bold leading-tight max-w-lg">
          Shop everything <br />in one place
        </h1>
        <p className="text-slate-400 max-w-sm text-sm leading-relaxed">
          Browse our full catalogue — always in sync with our Shopify store.
        </p>
        <Link
          to="/products"
          className="mt-2 bg-white text-slate-900 hover:bg-slate-100 font-semibold px-6 py-2.5 rounded-xl transition-colors flex items-center gap-2"
        >
          Browse All Products <HiArrowRight size={16} />
        </Link>
      </section>

      {/* ─── Product grid — no sort, no filter, no personalization ─── */}
      <section>
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <HiOutlineShoppingBag className="text-indigo-600" size={20} />
              All Products
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {loading ? 'Loading…' : `${products.length} products · Page ${pageIdx + 1}`}
            </p>
          </div>
          <Link
            to="/products"
            className="text-sm text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-medium"
          >
            See all <HiArrowRight size={14} />
          </Link>
        </div>

        {loading ? (
          <div className="flex justify-center py-24">
            <Spinner size="lg" />
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-20 text-slate-400">
            <HiOutlineShoppingBag size={48} className="mx-auto mb-3" />
            <p className="font-medium">No products available</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 fade-in">
            {products.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        )}

        {/* Cursor-based pagination */}
        {(pageIdx > 0 || pageInfo?.hasNextPage) && !loading && (
          <div className="flex items-center justify-center gap-3 mt-10">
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
      </section>
    </div>
  );
}
