import { useEffect, useState, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { HiOutlineShoppingBag, HiArrowLeft, HiTag } from 'react-icons/hi';

// Product data from Shopify Storefront API
import { fetchProductByHandle, fetchProducts } from '../api/shopifyApi';

// Discounts from backend (allowed)
import { getProductDiscounts } from '../api/discountApi';

import useCartStore from '../store/cartStore';
import Spinner from '../components/ui/Spinner';
import DiscountBadge from '../components/ui/DiscountBadge';
import ProductCard from '../components/ui/ProductCard';
import toast from 'react-hot-toast';

// ─── Helper: build option groups from variant list ────────────────────────────
// e.g. { Size: ['S','M','L'], Color: ['Red','Blue'] }
function buildOptionGroups(variants = []) {
  const groups = {};
  for (const v of variants) {
    for (const opt of v.options) {
      if (!groups[opt.name]) groups[opt.name] = [];
      if (!groups[opt.name].includes(opt.value)) groups[opt.name].push(opt.value);
    }
  }
  return groups;
}

// ─── Helper: find the variant that matches all selected options ───────────────
function findMatchingVariant(variants = [], selectedOptions = {}) {
  return variants.find((v) =>
    v.options.every((opt) => selectedOptions[opt.name] === opt.value)
  ) || null;
}

export default function ProductDetailPage() {
  const { handle } = useParams();
  const { addItem, openCart, loading: cartLoading } = useCartStore();

  const [product,         setProduct]         = useState(null);
  const [selectedOptions, setSelectedOptions] = useState({});  // { Size: 'M', Color: 'Red' }
  const [discounts,       setDiscounts]       = useState([]);
  const [related,         setRelated]         = useState([]);
  const [qty,             setQty]             = useState(1);
  const [loading,         setLoading]         = useState(true);

  useEffect(() => {
    window.scrollTo(0, 0);
    const load = async () => {
      setLoading(true);
      try {
        const p = await fetchProductByHandle(handle);
        setProduct(p);

        if (p) {
          // Pre-select first value for each option group
          const groups   = buildOptionGroups(p.variants || []);
          const defaults = {};
          for (const [name, values] of Object.entries(groups)) {
            defaults[name] = values[0];
          }
          setSelectedOptions(defaults);

          // Related products
          const relRes = await fetchProducts({ first: 4, sortKey: 'BEST_SELLING' });
          setRelated(relRes.products.filter((r) => r.handle !== handle).slice(0, 4));

          // Discounts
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

  // Derive the currently selected variant and option groups
  const optionGroups    = useMemo(() => buildOptionGroups(product?.variants || []), [product]);
  const hasOptions      = Object.keys(optionGroups).length > 0;
  const selectedVariant = useMemo(
    () => findMatchingVariant(product?.variants || [], selectedOptions),
    [product, selectedOptions]
  );

  // Active price / stock come from the selected variant (falls back to product)
  const activePrice = selectedVariant?.price ?? product?.price ?? 0;
  const activeStock = selectedVariant?.stock ?? product?.stock ?? 0;
  const isOutOfStock = !(selectedVariant?.availableForSale ?? product?.availableForSale) || activeStock === 0;

  const handleOptionChange = (optionName, value) => {
    setSelectedOptions((prev) => ({ ...prev, [optionName]: value }));
    setQty(1); // reset qty when variant changes
  };

  const handleAdd = async () => {
    if (!product) return;
    const variantId = selectedVariant?.id || product.variantId;
    if (!variantId) return;
    const productForCart = { ...product, variantId };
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
              NPR {activePrice.toFixed(2)}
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

          {/* ─── Variant Option Selectors ─────────────────────────── */}
          {hasOptions && (
            <div className="space-y-4">
              {Object.entries(optionGroups).map(([optionName, values]) => (
                <div key={optionName}>
                  <p className="text-sm font-semibold text-slate-700 mb-2">
                    {optionName}
                    {selectedOptions[optionName] && (
                      <span className="ml-2 font-normal text-slate-500">
                        — {selectedOptions[optionName]}
                      </span>
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {values.map((value) => {
                      // Check if this option value leads to an available variant
                      const testOptions = { ...selectedOptions, [optionName]: value };
                      const matchedVariant = findMatchingVariant(product.variants, testOptions);
                      const unavailable = matchedVariant && !matchedVariant.availableForSale;
                      const isSelected = selectedOptions[optionName] === value;

                      return (
                        <button
                          key={value}
                          onClick={() => handleOptionChange(optionName, value)}
                          disabled={unavailable}
                          className={`
                            px-3.5 py-1.5 rounded-lg border text-sm font-medium transition-all
                            ${isSelected
                              ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                              : unavailable
                                ? 'border-slate-200 text-slate-300 cursor-not-allowed line-through'
                                : 'border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-600'
                            }
                          `}
                        >
                          {value}
                        </button>
                      );
                    })}
                  </div>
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
