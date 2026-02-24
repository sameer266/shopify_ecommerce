import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  HiOutlineShoppingBag, HiOutlineLockClosed, HiTag, HiCheck,
} from 'react-icons/hi';
import useCartStore from '../store/cartStore';
import useAuthStore from '../store/authStore';
import { placeOrder } from '../api/checkoutApi';
import toast from 'react-hot-toast';

const EMPTY_ADDRESS = {
  firstName: '', lastName: '', address1: '', address2: '',
  city: '', province: '', zip: '', country: '', phone: '',
};

// ─── Field must be OUTSIDE CheckoutPage ──────────────────────────────────────
// If defined inside, React treats it as a new component type on every render
// (because the function reference changes). This causes the input to unmount
// and remount on every keystroke, destroying focus after each character typed.
function Field({ label, field, required, half, address, errors, onChange }) {
  return (
    <div className={half ? 'flex-1' : 'w-full'}>
      <label className="block text-xs font-medium text-slate-500 mb-1">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      <input
        type="text"
        value={address[field]}
        onChange={e => onChange(field, e.target.value)}
        placeholder={label}
        className={`w-full text-sm border rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-colors ${
          errors[field] ? 'border-red-400 bg-red-50' : 'border-slate-200'
        }`}
      />
      {errors[field] && (
        <p className="text-xs text-red-500 mt-0.5">{errors[field]}</p>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

export default function CheckoutPage() {
  const { user } = useAuthStore();
  const {
    items,
    subtotal,
    total,
    discountCodes,
    appliedDiscountData,
    clearCart,
  } = useCartStore();
  const navigate = useNavigate();

  const [address,   setAddress]  = useState(EMPTY_ADDRESS);
  const [placing,   setPlacing]  = useState(false);
  const [errors,    setErrors]   = useState({});
  const [completed, setCompleted] = useState(null);

  useEffect(() => {
    if (!user) navigate('/login?redirect=checkout');
  }, [user, navigate]);

  if (!user) return null;

  if (items.length === 0 && !completed) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <HiOutlineShoppingBag size={48} className="text-slate-300 mx-auto mb-4" />
        <p className="text-slate-500 mb-4">Your cart is empty</p>
        <Link to="/products" className="text-indigo-600 hover:underline">
          Browse products →
        </Link>
      </div>
    );
  }

  const discountAmount = Math.max(0, subtotal - total);
  const currency       = 'NPR';
  const discountCode   = appliedDiscountData?.code || discountCodes[0] || null;
  const discountDetail = appliedDiscountData
    ? appliedDiscountData.discountType === 'percentage'
      ? `${appliedDiscountData.value}% off`
      : `NPR ${appliedDiscountData.value} off`
    : null;

  // Stable onChange handler — updates one address field and clears its error
  const handleField = (field, value) => {
    setAddress(prev => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: '' }));
  };

  const validate = () => {
    const e = {};
    if (!address.firstName.trim()) e.firstName = 'Required';
    if (!address.lastName.trim())  e.lastName  = 'Required';
    if (!address.address1.trim())  e.address1  = 'Required';
    if (!address.city.trim())      e.city      = 'Required';
    if (!address.zip.trim())       e.zip       = 'Required';
    if (!address.country.trim())   e.country   = 'Required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handlePlaceOrder = async () => {
    if (!validate()) { toast.error('Please fill in all required fields'); return; }
    setPlacing(true);
    try {
      const payload = {
        items: items.map(i => ({
          shopifyProductId: i.product.shopifyId,
          shopifyVariantId: i.product.variantId
            ? i.product.variantId.split('/').pop()
            : '',
          title: i.product.name +
            (i.product.variantTitle && i.product.variantTitle !== 'Default Title'
              ? ` - ${i.product.variantTitle}`
              : ''),
          quantity: i.quantity,
          price:    i.product.price,
        })),
        shippingAddress: address,
        discountCode:    discountCode || null,
        email:           user.email,
      };

      const { data } = await placeOrder(payload);
      setCompleted(data.order);
      clearCart();
      toast.success('Order placed successfully!');
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to place order. Please try again.';
      toast.error(msg);
    } finally {
      setPlacing(false);
    }
  };

  // ── Success screen ───────────────────────────────────────
  if (completed) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto">
          <HiCheck size={32} className="text-green-600" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Order Confirmed!</h1>
        <p className="text-slate-500 text-sm">
          Thank you! A confirmation has been sent to{' '}
          <strong>{user.email}</strong>.
        </p>
        <div className="bg-white border border-slate-100 rounded-2xl p-5 text-left space-y-2 text-sm">
          <p className="text-slate-500">
            Order ID:{' '}
            <span className="font-mono font-medium text-slate-800">
              #{completed.shopifyOrderId}
            </span>
          </p>
          <p className="text-slate-500">
            Total:{' '}
            <span className="font-bold text-slate-800">
              {currency} {completed.totalAmount?.toFixed(2)}
            </span>
          </p>
          {completed.discountAmount > 0 && (
            <p className="text-green-600">
              You saved: {currency} {completed.discountAmount.toFixed(2)}
            </p>
          )}
          <p className="text-slate-500">
            Status:{' '}
            <span className="font-medium capitalize text-amber-600">
              {completed.paymentStatus}
            </span>
          </p>
        </div>
        <div className="flex gap-4 justify-center">
          <Link to="/products"  className="text-sm text-indigo-600 hover:underline">
            Continue Shopping →
          </Link>
          <Link to="/dashboard" className="text-sm text-indigo-600 hover:underline">
            View Orders →
          </Link>
        </div>
      </div>
    );
  }

  // ── Main layout ──────────────────────────────────────────
  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-slate-900 mb-8">Checkout</h1>

      <div className="grid md:grid-cols-5 gap-8">

        {/* Left: form + items */}
        <div className="md:col-span-3 space-y-6">

          <div className="bg-white border border-slate-100 rounded-2xl p-6 space-y-4">
            <h2 className="font-semibold text-slate-800">Shipping Address</h2>

            <div className="flex gap-3">
              <Field label="First Name" field="firstName" required half
                address={address} errors={errors} onChange={handleField} />
              <Field label="Last Name"  field="lastName"  required half
                address={address} errors={errors} onChange={handleField} />
            </div>

            <Field label="Address Line 1" field="address1" required
              address={address} errors={errors} onChange={handleField} />

            <Field label="Address Line 2 (optional)" field="address2"
              address={address} errors={errors} onChange={handleField} />

            <div className="flex gap-3">
              <Field label="City"           field="city"     required half
                address={address} errors={errors} onChange={handleField} />
              <Field label="State / Province" field="province" half
                address={address} errors={errors} onChange={handleField} />
            </div>

            <div className="flex gap-3">
              <Field label="ZIP / Postal Code" field="zip"     required half
                address={address} errors={errors} onChange={handleField} />
              <Field label="Country"           field="country" required half
                address={address} errors={errors} onChange={handleField} />
            </div>

            <Field label="Phone (optional)" field="phone"
              address={address} errors={errors} onChange={handleField} />
          </div>

          {/* Order items */}
          <div className="bg-white border border-slate-100 rounded-2xl p-6">
            <h2 className="font-semibold text-slate-800 mb-4">Order Items</h2>
            <div className="space-y-3">
              {items.map(({ lineId, product, quantity }) => (
                <div key={lineId} className="flex gap-3 items-center">
                  <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 overflow-hidden">
                    {product.imageUrl
                      ? <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                      : <HiOutlineShoppingBag size={18} className="text-slate-400" />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{product.name}</p>
                    {product.variantTitle && product.variantTitle !== 'Default Title' && (
                      <p className="text-xs text-indigo-600">{product.variantTitle}</p>
                    )}
                    <p className="text-xs text-slate-400">Qty: {quantity}</p>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 shrink-0">
                    NPR {(product.price * quantity).toFixed(2)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: order summary */}
        <div className="md:col-span-2">
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 space-y-4 sticky top-24">
            <h2 className="font-semibold text-slate-800">Order Summary</h2>

            {discountCode && (
              <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-3 py-2">
                <HiTag size={14} className="text-green-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-green-800 truncate">{discountCode}</p>
                  {discountDetail && (
                    <p className="text-xs text-green-600">{discountDetail}</p>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{currency} {subtotal.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-green-600 font-medium">
                  <span>Discount {discountCode ? `(${discountCode})` : ''}</span>
                  <span>−{currency} {discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Shipping</span>
                <span className="text-slate-400 text-xs">Calculated at Shopify checkout</span>
              </div>
              <div className="border-t border-slate-100 pt-2 flex justify-between font-bold text-slate-900 text-base">
                <span>Total</span>
                <span>{currency} {total.toFixed(2)}</span>
              </div>
            </div>

            <button
              onClick={handlePlaceOrder}
              disabled={placing}
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              {placing ? (
                <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : (
                <><HiOutlineLockClosed size={16} /> Place Order</>
              )}
            </button>

            <p className="text-xs text-center text-slate-400">
              Secure checkout · Order created via Shopify
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
