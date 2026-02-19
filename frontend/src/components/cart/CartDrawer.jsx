import { useState } from 'react';
import { HiOutlineTrash, HiMinus, HiPlus, HiX, HiOutlineShoppingBag } from 'react-icons/hi';
import { Link, useNavigate } from 'react-router-dom';
import useCartStore from '../../store/cartStore';
import useAuthStore from '../../store/authStore';
import { validateDiscount } from '../../api/discountApi';
import toast from 'react-hot-toast';

export default function CartDrawer() {
  const {
    items, isOpen, closeCart,
    removeItem, updateQuantity,
    applyDiscount,
    subtotal, total, discountCodes,
    checkoutUrl, loading,
  } = useCartStore();

  const { user } = useAuthStore();
  const navigate = useNavigate();

  const [code, setCode]       = useState('');
  const [checking, setChecking] = useState(false);

  const discount = subtotal - total;   // difference is the discount Shopify applied

  // Validate code via backend first, then apply to Shopify cart
  const handleDiscount = async () => {
    if (!code.trim()) return;
    setChecking(true);
    try {
      // Step 1: validate code exists and is active via our backend
      const { data } = await validateDiscount(code.trim());
      if (!data.success) {
        toast.error('Invalid or expired discount code');
        return;
      }

      // Step 2: apply to Shopify cart (Shopify calculates the actual saving)
      if (items.length === 0) {
        toast.error('Add items to cart first');
        return;
      }
      const applied = await applyDiscount(code.trim());
      if (applied) {
        toast.success(`Discount "${code.trim()}" applied!`);
        setCode('');
      } else {
        toast.error('Discount code could not be applied to this cart');
      }
    } catch {
      toast.error('Could not apply discount code');
    } finally {
      setChecking(false);
    }
  };

  const handleCheckout = () => {
    if (!user) {
      closeCart();
      navigate('/login?redirect=checkout');
      toast('Please login to continue checkout', { icon: '🔒' });
      return;
    }
    // Redirect to Shopify's hosted checkout page
    if (checkoutUrl) {
  
      closeCart();
      navigate('/checkout');
    }
  };

  if (!isOpen) return null;

  const itemCount = items.reduce((s, i) => s + i.quantity, 0);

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
              <Link
                to="/products"
                onClick={closeCart}
                className="text-sm text-indigo-600 hover:underline"
              >
                Browse products →
              </Link>
            </div>
          ) : (
            items.map(({ lineId, product, quantity }) => (
              <div
                key={lineId}
                className="flex gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
              >
                {/* Thumbnail */}
                <div className="w-16 h-16 rounded-lg bg-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <HiOutlineShoppingBag size={22} className="text-slate-400" />
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{product.name}</p>
                  {product.variantTitle && product.variantTitle !== 'Default Title' && (
                    <p className="text-xs text-slate-400">{product.variantTitle}</p>
                  )}
                  <p className="text-sm text-slate-500">
                    {product.currency} {product.price.toFixed(2)}
                  </p>

                  {/* Qty controls — use lineId (not product id) */}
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
                  <button
                    onClick={() => removeItem(lineId)}
                    disabled={loading}
                    className="text-slate-400 hover:text-red-500 transition-colors p-1"
                  >
                    <HiOutlineTrash size={16} />
                  </button>
                  <p className="text-sm font-semibold text-slate-900">
                    {product.currency} {(product.price * quantity).toFixed(2)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-4">

            {/* Discount code input */}
            <div className="flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleDiscount()}
                placeholder="Discount code"
                className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
              <button
                onClick={handleDiscount}
                disabled={checking || loading}
                className="text-sm font-medium bg-slate-900 text-white px-4 py-2 rounded-lg hover:bg-slate-700 transition-colors disabled:opacity-50"
              >
                Apply
              </button>
            </div>

            {/* Applied Shopify discounts */}
            {discountCodes.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {discountCodes.map((c) => (
                  <span
                    key={c}
                    className="text-xs bg-green-100 text-green-800 font-semibold px-2.5 py-1 rounded-full"
                  >
                    {c} applied ✓
                  </span>
                ))}
              </div>
            )}

            {/* Totals */}
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{items[0]?.product.currency} {subtotal.toFixed(2)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-green-600 font-medium">
                  <span>Discount</span>
                  <span>-{items[0]?.product.currency} {discount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-slate-900 text-base pt-1 border-t border-slate-100">
                <span>Total</span>
                <span>{items[0]?.product.currency} {total.toFixed(2)}</span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 rounded-xl transition-colors disabled:opacity-60"
            >
              {user ? 'Checkout' : 'Login to Checkout'}
            </button>

 
          </div>
        )}
      </aside>
    </>
  );
}
