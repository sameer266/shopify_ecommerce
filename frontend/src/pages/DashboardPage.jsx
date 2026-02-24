import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiUser, HiShoppingBag, HiTag, HiOutlineChevronDown, HiOutlineChevronUp } from 'react-icons/hi';
import useAuthStore from '../store/authStore';
import { getMyOrders } from '../api/orderApi';
import { getPersonalizedOffer } from '../api/personalizationApi';
import StatusBadge from '../components/ui/StatusBadge';
import DiscountBadge from '../components/ui/DiscountBadge';
import Spinner from '../components/ui/Spinner';

const TYPE_COLOR = {
  new:       'bg-blue-100 text-blue-700',
  returning: 'bg-purple-100 text-purple-700',
  loyal:     'bg-amber-100 text-amber-700',
  risky:     'bg-red-100 text-red-700',
};

export default function DashboardPage() {
  const { user } = useAuthStore();
  const [orders, setOrders]   = useState([]);
  const [offer,  setOffer]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [oRes, ofRes] = await Promise.all([
          getMyOrders(),
          getPersonalizedOffer(),
        ]);
        
        setOrders(oRes.data.orders || []);
        setOffer(ofRes.data.offer);
      } catch {
        setOrders([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <div className="flex justify-center py-24"><Spinner size="lg" /></div>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8 fade-in">
      <h1 className="text-2xl font-bold text-slate-900">My Account</h1>

      {/* Profile card */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 flex flex-col sm:flex-row gap-5">
        <div className="w-16 h-16 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
          <HiUser size={30} className="text-indigo-600" />
        </div>
        <div className="space-y-2 flex-1">
          <h2 className="text-xl font-semibold text-slate-800">{user.name}</h2>
          <p className="text-sm text-slate-500">{user.email}</p>
          <div className="flex flex-wrap gap-2 mt-1">
            <span className={`text-xs font-semibold px-3 py-1 rounded-full capitalize ${TYPE_COLOR[user.customerType] || 'bg-slate-100 text-slate-600'}`}>
              <HiTag className="inline mr-1" size={11} />
              {user.customerType} customer
            </span>
            {user.role === 'admin' && (
              <span className="text-xs font-semibold bg-slate-800 text-white px-3 py-1 rounded-full">Admin</span>
            )}
          </div>
        </div>
      </div>

      {/* Personalized offer */}
      {offer && (
        <div className="bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-100 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-indigo-500 font-semibold uppercase tracking-wide mb-1">Your exclusive offer</p>
            <p className="text-slate-800 font-semibold text-base">
              Use code <span className="text-indigo-700 font-bold">{offer.code}</span> for <DiscountBadge discount={offer} />
            </p>
            {offer.endDate && (
              <p className="text-xs text-slate-400 mt-0.5">
                Expires {new Date(offer.endDate).toLocaleDateString()}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Orders */}
      <div>
        <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
          <HiShoppingBag className="text-indigo-600" size={20} />
          My Orders ({orders.length})
        </h2>

        {orders.length === 0 ? (
          <div className="text-center py-12 text-slate-400 bg-white rounded-2xl border border-slate-100">
            <HiShoppingBag size={36} className="mx-auto mb-2" />
            <p className="font-medium">No orders yet</p>
            <Link to="/products" className="text-sm text-indigo-600 hover:underline mt-1 block">
              Start shopping →
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
              <div key={order._id} className="bg-white border border-slate-100 rounded-2xl overflow-hidden">
                {/* Order header */}
                <button
                  onClick={() => setExpanded(expanded === order._id ? null : order._id)}
                  className="w-full flex flex-col sm:flex-row sm:items-center gap-3 p-4 hover:bg-slate-50 transition-colors text-left"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-400 font-mono">#{order.shopifyOrderId || order._id}</p>
                    <p className="text-sm font-medium text-slate-800 mt-0.5">
                      {new Date(order.orderDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={order.paymentStatus} />
                    <StatusBadge status={order.fulfillmentStatus} />
                    <span className="text-sm font-bold text-slate-900">${parseFloat(order.totalAmount || 0).toFixed(2)}</span>
                    {expanded === order._id ? <HiOutlineChevronUp size={16} className="text-slate-400" /> : <HiOutlineChevronDown size={16} className="text-slate-400" />}
                  </div>
                </button>

                {/* Expanded order items */}
                {expanded === order._id && (
                  <div className="border-t border-slate-100 px-4 py-3 space-y-2 fade-in">
                    {order.orderItems?.length > 0 ? (
                      order.orderItems.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between text-sm py-1.5">
                          <div>
                            <p className="font-medium text-slate-700">{item.title || 'Product'}</p>
                            <p className="text-xs text-slate-400">Qty: {item.quantity}</p>
                          </div>
                          <p className="font-semibold text-slate-800">${parseFloat(item.price * item.quantity).toFixed(2)}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-slate-400">No item details available</p>
                    )}
                    {order.refundReason && (
                      <div className="mt-2 p-2.5 bg-red-50 rounded-lg text-xs text-red-700">
                        Refund reason: {order.refundReason}
                      </div>
                    )}
                    <div className="flex justify-end pt-1">
                      <p className="text-sm font-bold text-slate-900">Total: ${parseFloat(order.totalAmount || 0).toFixed(2)}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
