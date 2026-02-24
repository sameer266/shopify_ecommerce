import { useState } from 'react';
import { HiOutlineTrash, HiMinus, HiPlus, HiX, HiOutlineShoppingBag, HiTag } from 'react-icons/hi';
import { Link, useNavigate } from 'react-router-dom';
import useCartStore from '../../store/cartStore';
import useAuthStore from '../../store/authStore';
import { validateDiscount } from '../../api/discountApi';
import toast from 'react-hot-toast';

export default function CartDrawer() {
  const {
    items,
    isOpen,
    closeCart,
    removeItem,
    updateQuantity,
    applyDiscount,
    removeDiscount,
    discountCodes,
    appliedDiscountData,
    subtotal,
    total,
    loading,
  } = useCartStore();

  const { user }  = useAuthStore();
  const navigate  = useNavigate();

  const [code,     setCode]     = useState('');
  const [checking, setChecking] = useState(''); // 'applying' | 'removing' | ''

  // Discount amount = difference Shopify computed (subtotalAmount – totalAmount)
  const discountAmount = Math.max(0, subtotal - total);
  const currency       = 'NPR';
  const itemCount      = items.reduce((s, i) => s + i.quantity, 0);

  // The "active" discount: prefer full data object, fall back to code string
  const hasDiscount    = discountCodes.length > 0 || appliedDiscountData !== null;
  const displayCode    = appliedDiscountData?.code || discountCodes[0] || '';
  const displayDetail  = appliedDiscountData
    ? appliedDiscountData.discountType === 'percentage'
      ? `${appliedDiscountData.value}% off`
      : `NPR ${appliedDiscountData.value} off`
    : discountAmount > 0
      ? `NPR ${discountAmount.toFixed(2)} off`
      : 'Applied';

  // ── Apply discount ────────────────────────────────────────
  const handleApply = async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    if (items.length === 0) { toast.error('Add items to cart first'); return; }

    setChecking('applying');
    try {
      // Step 1 — validate against our backend
      const { data } = await validateDiscount(trimmed);
      if (!data.success) { toast.error('Invalid or expired discount code'); return; }

      // Step 2 — apply to Shopify cart, passing discount data for display
      const wasApplied = await applyDiscount(trimmed, data.discount);

      if (wasApplied) {
        toast.success(`Discount "${trimmed}" applied!`);
        setCode('');
      } else {
        toast.error('Shopify could not apply this discount code to your cart');
      }
    } catch {
      toast.error('Could not apply discount code');
    } finally {
      setChecking('');
    }
  };

  // ── Remove discount ───────────────────────────────────────
  const handleRemove = async () => {
    setChecking('removing');
    try {
      await removeDiscount();
      toast.success('Discount removed');
    } catch {
      toast.error('Could not remove discount');
    } finally {
      setChecking('');
    }
  };

  // ── Checkout ──────────────────────────────────────────────
  const handleCheckout = () => {
    if (!user) {
      closeCart();
      navigate('/login?redirect=checkout');
      toast('Please login to continue', { icon: '🔒' });
      return;
    }
    closeCart();
    navigate('/checkout');
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" onClick={closeCart} />

      {/* Drawer */}
      <aside className="fixed top-0 right-0 h-full w-full max-w-md z-50 bg-white shadow-2xl flex flex-col slide-in-right">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2 className="font-semibold text-slate-800 flex items-center gap-2">
            <HiOutlineShoppingBag size={20} />
            Cart ({itemCount})
          </h2>
          <button
            onClick={closeCart}
            className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors text-slate-500"
          >
            <HiX size={20} />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-400 gap-3">
              <HiOutlineShoppingBag size={48} />
              <p className="text-sm">Your cart is empty</p>
              <Link to="/products" onClick={closeCart} className="text-sm text-indigo-600 hover:underline">
                Browse products →
              </Link>
            </div>
          ) : (
            // FIX: destructure lineId (not key — cart items never had a key field)
            items.map(({ lineId, product, quantity }) => (
              <div key={lineId} className="flex gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">

                {/* Thumbnail */}
                <div className="w-16 h-16 rounded-lg bg-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                  {product.imageUrl
                    ? <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                    : <HiOutlineShoppingBag size={22} className="text-slate-400" />
                  }
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{product.name}</p>
                  {product.variantTitle && product.variantTitle !== 'Default Title' && (
                    <p className="text-xs text-indigo-600 font-medium mt-0.5">{product.variantTitle}</p>
                  )}
                  <p className="text-xs text-slate-500 mt-0.5">
                    NPR {product.price.toFixed(2)} each
                  </p>

                  {/* Qty controls — use lineId for Shopify mutations */}
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      onClick={() => updateQuantity(lineId, quantity - 1)}
                      disabled={loading}
                      className="p-1 rounded bg-white border border-slate-200 hover:border-slate-300 transition-colors disabled:opacity-40"
                    >
                      <HiMinus size={12} />
                    </button>
                    <span className="text-sm font-medium w-5 text-center">{quantity}</span>
                    <button
                      onClick={() => updateQuantity(lineId, quantity + 1)}
                      disabled={loading}
                      className="p-1 rounded bg-white border border-slate-200 hover:border-slate-300 transition-colors disabled:opacity-40"
                    >
                      <HiPlus size={12} />
                    </button>
                  </div>
                </div>

                {/* Line total + remove */}
                <div className="flex flex-col items-end justify-between">
                  {/* FIX: use lineId (Shopify cart line ID) not product id */}
                  <button
                    onClick={() => removeItem(lineId)}
                    disabled={loading}
                    className="text-slate-400 hover:text-red-500 transition-colors p-1 disabled:opacity-40"
                    aria-label="Remove item"
                  >
                    <HiOutlineTrash size={16} />
                  </button>
                  <p className="text-sm font-semibold text-slate-900">
                    NPR {(product.price * quantity).toFixed(2)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-4">

            {/* ── Discount section ── */}
            {!hasDiscount ? (
              /* Code input — shown when no discount is applied */
              <div className="flex gap-2">
                <input
                  value={code}
                  onChange={e => setCode(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleApply()}
                  placeholder="Discount code"
                  className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
                <button
                  onClick={handleApply}
                  disabled={checking === 'applying' || loading}
                  className="text-sm font-medium bg-slate-900 text-white px-4 py-2 rounded-lg hover:bg-slate-700 transition-colors disabled:opacity-50"
                >
                  {checking === 'applying' ? '...' : 'Apply'}
                </button>
              </div>
            ) : (
              /* Applied discount pill — always visible, always removable */
              <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-xl px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <HiTag size={14} className="text-green-600 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-green-800">{displayCode}</p>
                    <p className="text-xs text-green-600">{displayDetail}</p>
                  </div>
                </div>
                <button
                  onClick={handleRemove}
                  disabled={checking === 'removing' || loading}
                  className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700 font-medium transition-colors disabled:opacity-50 ml-3 shrink-0"
                  aria-label="Remove discount"
                >
                  {checking === 'removing' ? 'Removing…' : <><HiX size={12} /> Remove</>}
                </button>
              </div>
            )}

            {/* Totals */}
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{currency} {subtotal.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-green-600 font-medium">
                  <span>Discount {displayCode ? `(${displayCode})` : ''}</span>
                  <span>−{currency} {discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-slate-900 text-base pt-1 border-t border-slate-100">
                <span>Total</span>
                <span>{currency} {total.toFixed(2)}</span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 rounded-xl transition-colors disabled:opacity-60"
            >
              {user ? 'Proceed to Checkout' : 'Login to Checkout'}
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
