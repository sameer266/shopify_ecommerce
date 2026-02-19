import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HiOutlineShoppingBag, HiOutlineLockClosed } from 'react-icons/hi';
import useCartStore from '../store/cartStore';
import useAuthStore from '../store/authStore';
import { getPersonalizedOffer } from '../api/personalizationApi';
import DiscountBadge from '../components/ui/DiscountBadge';
import toast from 'react-hot-toast';

export default function CheckoutPage() {
  const { user } = useAuthStore();
  const { items, appliedDiscount, clearCart } = useCartStore();
  const navigate = useNavigate();
  const [offer, setOffer] = useState(null);

  // Guard: must be logged in
  useEffect(() => {
    if (!user) {
      navigate('/login?redirect=checkout');
    }
  }, [user, navigate]);

  useEffect(() => {
    if (user) {
      getPersonalizedOffer()
        .then(r => setOffer(r.data.offer))
        .catch(() => {});
    }
  }, [user]);

  if (!user || items.length === 0) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <HiOutlineShoppingBag size={48} className="text-slate-300 mx-auto mb-4" />
        <p className="text-slate-500 mb-4">Your cart is empty</p>
        <Link to="/products" className="text-indigo-600 hover:underline">Browse products →</Link>
      </div>
    );
  }

  const subtotal = items.reduce((s, i) => s + i.product.price * i.quantity, 0);
  const d = appliedDiscount;
  const discountAmt = d
    ? d.discountType === 'percentage'
      ? subtotal * (d.value / 100)
      : d.discountType === 'fixed'
      ? Math.min(d.value, subtotal)
      : 0
    : 0;
  const total = subtotal - discountAmt;

  const handlePlaceOrder = () => {
    // In a real integration: create a Shopify checkout via Storefront API
    // and redirect to Shopify's hosted checkout URL.
    // For demo: confirm and clear cart.
    toast.success('Order placed! Redirecting to payment...');
    clearCart();
    navigate('/dashboard');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-slate-900 mb-8">Checkout</h1>

      <div className="grid md:grid-cols-5 gap-8">
        {/* Items list */}
        <div className="md:col-span-3 space-y-3">
          <h2 className="font-semibold text-slate-700 mb-3">Order Items</h2>
          {items.map(({ product, quantity }) => (
            <div key={product._id} className="flex gap-3 bg-white border border-slate-100 rounded-xl p-4">
              <div className="w-14 h-14 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 overflow-hidden">
                {product.imageUrl
                  ? <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                  : <HiOutlineShoppingBag size={20} className="text-slate-400" />
                }
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-slate-800">{product.name}</p>
                <p className="text-xs text-slate-400 mt-0.5">Qty: {quantity}</p>
              </div>
              <p className="text-sm font-semibold text-slate-900">${(product.price * quantity).toFixed(2)}</p>
            </div>
          ))}
        </div>

        {/* Order summary */}
        <div className="md:col-span-2">
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 space-y-4 sticky top-24">
            <h2 className="font-semibold text-slate-800">Order Summary</h2>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>${subtotal.toFixed(2)}</span>
              </div>
              {discountAmt > 0 && (
                <div className="flex justify-between text-green-600">
                  <span className="flex items-center gap-1">
                    Discount <DiscountBadge discount={d} />
                  </span>
                  <span>-${discountAmt.toFixed(2)}</span>
                </div>
              )}
              <div className="border-t border-slate-100 pt-2 flex justify-between font-bold text-slate-900 text-base">
                <span>Total</span>
                <span>${total.toFixed(2)}</span>
              </div>
            </div>

            {/* Loyalty offer reminder */}
            {offer && !appliedDiscount && (
              <div className="p-3 bg-indigo-50 rounded-xl text-xs text-indigo-700">
                You have an offer: <strong>{offer.code}</strong> for <DiscountBadge discount={offer} />
                <br />Add it in your cart before checkout!
              </div>
            )}

            <button
              onClick={handlePlaceOrder}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              <HiOutlineLockClosed size={16} />
              Place Order
            </button>

            <p className="text-xs text-center text-slate-400">
              Secure checkout · Payments handled by Shopify
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
