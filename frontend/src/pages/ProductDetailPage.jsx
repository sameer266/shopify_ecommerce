import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { HiOutlineShoppingBag, HiArrowLeft, HiTag } from 'react-icons/hi';

// ✅ Product data from Shopify Storefront API
import { fetchProductByHandle, fetchProducts } from '../api/shopifyApi';

// ✅ Discounts from backend (allowed)
import { getProductDiscounts } from '../api/discountApi';

import useCartStore from '../store/cartStore';
import Spinner from '../components/ui/Spinner';
import DiscountBadge from '../components/ui/DiscountBadge';
import ProductCard from '../components/ui/ProductCard';
import toast from 'react-hot-toast';

export default function ProductDetailPage() {
  // Route uses :handle — Shopify's URL convention e.g. /products/blue-t-shirt
  const { handle } = useParams();
  const { addItem, openCart, loading: cartLoading } = useCartStore();

  const [product,       setProduct]       = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [discounts,     setDiscounts]     = useState([]);
  const [related,       setRelated]       = useState([]);
  const [qty,           setQty]           = useState(1);
  const [loading,       setLoading]       = useState(true);

  useEffect(() => {
    window.scrollTo(0, 0);
    const load = async () => {
      setLoading(true);
      try {
        // ✅ Shopify Storefront API for product data
        const p = await fetchProductByHandle(handle);
        setProduct(p);

        if (p) {
          setSelectedVariant({ id: p.variantId, price: p.price });

          // ✅ Related products — Shopify
          const relRes = await fetchProducts({ first: 4, sortKey: 'BEST_SELLING' });
          setRelated(relRes.products.filter((r) => r.handle !== handle).slice(0, 4));

          // ✅ Discounts — backend is fine for this
          try {
            const dRes = await getProductDiscounts(p.shopifyId);
            setDiscounts(dRes.data.discounts || []);
          } catch {
            // no discounts — fine
          }
        }
      } catch {
        setProduct(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [handle]);

  const handleAdd = async () => {
    if (!product || !selectedVariant) return;
    const productForCart = { ...product, variantId: selectedVariant.id };
    try {
      await addItem(productForCart, qty);
      toast.success(`${product.name} added to cart`);
      openCart();
    } catch {
      toast.error('Could not add to cart');
    }
  };

  if (loading) return <div className="flex justify-center py-32"><Spinner size="lg" /></div>;

  if (!product) return (
    <div className="max-w-6xl mx-auto px-4 py-16 text-center">
      <p className="text-slate-500 mb-4">Product not found</p>
      <Link to="/products" className="text-indigo-600 hover:underline">← Back to products</Link>
    </div>
  );

  const isOutOfStock = !product.availableForSale || product.stock === 0;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-14">

      {/* Back */}
      <Link
        to="/products"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors"
      >
        <HiArrowLeft size={16} /> Back to products
      </Link>

      {/* Product layout */}
      <div className="grid md:grid-cols-2 gap-10">

        {/* Image */}
        <div className="aspect-square rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center overflow-hidden">
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.imageAlt || product.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <HiOutlineShoppingBag size={80} className="text-slate-300" />
          )}
        </div>

        {/* Info */}
        <div className="space-y-5">

          {/* Tags */}
          {product.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {product.tags.map((t) => (
                <span
                  key={t}
                  className="text-xs font-medium bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full flex items-center gap-1"
                >
                  <HiTag size={11} /> {t}
                </span>
              ))}
            </div>
          )}

          {/* Vendor */}
          {product.vendor && (
            <p className="text-xs text-slate-400 uppercase tracking-wide">{product.vendor}</p>
          )}

          <h1 className="text-3xl font-bold text-slate-900 leading-snug">{product.name}</h1>

          {/* Price */}
          <div className="flex items-center gap-3">
            <span className="text-3xl font-bold text-slate-900">
              {product.currency} {(selectedVariant?.price ?? product.price).toFixed(2)}
            </span>
            {discounts[0] && <DiscountBadge discount={discounts[0]} />}
          </div>

          {/* Discount codes hint */}
          {discounts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {discounts.map((d) => (
                <div
                  key={d._id}
                  className="text-xs bg-green-50 text-green-700 border border-green-200 px-3 py-1.5 rounded-lg"
                >
                  Use <strong>{d.code || d.name}</strong> for <DiscountBadge discount={d} />
                </div>
              ))}
            </div>
          )}

          {/* Description */}
          {product.descriptionHtml ? (
            <div
              className="text-sm text-slate-600 leading-relaxed prose prose-sm max-w-none"
              dangerouslySetInnerHTML={{ __html: product.descriptionHtml }}
            />
          ) : product.description ? (
            <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>
          ) : null}

          {/* Stock status */}
          <p className={`text-sm font-medium ${isOutOfStock ? 'text-red-600' : 'text-green-600'}`}>
            {isOutOfStock ? 'Out of stock' : `In stock`}
          </p>

          {/* Qty + Add to cart */}
          {!isOutOfStock && (
            <div className="flex items-center gap-3 pt-2">
              <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden">
                <button
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-4 py-3 text-slate-600 hover:bg-slate-50 transition-colors font-medium"
                >
                  −
                </button>
                <span className="px-4 py-3 text-sm font-medium min-w-[2.5rem] text-center">
                  {qty}
                </span>
                <button
                  onClick={() => setQty((q) => q + 1)}
                  className="px-4 py-3 text-slate-600 hover:bg-slate-50 transition-colors font-medium"
                >
                  +
                </button>
              </div>

              <button
                onClick={handleAdd}
                disabled={cartLoading}
                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {cartLoading ? (
                  <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <HiOutlineShoppingBag size={18} /> Add to Cart
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Related products */}
      {related.length > 0 && (
        <section>
          <h2 className="text-xl font-bold text-slate-800 mb-4">You may also like</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {related.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
    </div>
  );
}
