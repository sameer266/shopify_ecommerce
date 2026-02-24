import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  HiOutlineCurrencyDollar, HiOutlineShoppingBag, HiOutlineRefresh,
  HiBell, HiExclamationCircle, HiOutlineChartBar, HiCheck,
  HiOutlineUsers, HiOutlineTag, HiTrendingDown
} from 'react-icons/hi';
import useAuthStore from '../store/authStore';
import {
  getAlerts, markAllRead, deleteAlert as deleteAlertApi,
  getAllOrders, syncAll, runTagging, getDashboardAnalytics
} from '../api/adminApi';
import { getAllProducts, setThreshold, setGlobalThreshold } from '../api/productApi';
import Spinner from '../components/ui/Spinner';
import StatusBadge from '../components/ui/StatusBadge';
import toast from 'react-hot-toast';

export default function AdminDashboardPage() {
  const { user } = useAuthStore();

  const [stats,     setStats]     = useState(null);
  const [alerts,    setAlerts]    = useState([]);
  const [orders,    setOrders]    = useState([]);
  const [products,  setProducts]  = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [syncing,   setSyncing]   = useState(false);
  const [tab,       setTab]       = useState('overview');

  // Settings state
  const [globalThresh,    setGlobalThresh]    = useState(2);
  const [savingGlobal,    setSavingGlobal]    = useState(false);
  const [editThreshId,    setEditThreshId]    = useState(null);
  const [editThreshVal,   setEditThreshVal]   = useState('');
  const [savingThresh,    setSavingThresh]    = useState(false);

  if (!user || user.role !== 'admin') return <Navigate to="/" replace />;

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const [aRes, oRes, pRes, anRes] = await Promise.all([
        getAlerts({ limit: 50 }),
        getAllOrders({ limit: 50 }),
        getAllProducts(),
        getDashboardAnalytics(),
      ]);

      const a = aRes.data.alerts   || [];
      const o = oRes.data.orders   || [];
      const p = pRes.data.products || [];
      const an = anRes.data;

      setAlerts(a);
      setOrders(o);
      setProducts(p);
      setAnalytics(an);

      const paid     = o.filter(x => x.paymentStatus === 'paid');
      const refunded = o.filter(x => ['refunded', 'partially_refunded'].includes(x.paymentStatus));
      const gross    = paid.reduce((s, x)     => s + (x.totalAmount || 0), 0);
      const refAmt   = refunded.reduce((s, x) => s + (x.totalAmount || 0), 0);
      const lowStock = p.filter(x => x.stock <= (x.threshold || 2));

      setStats({
        revenue:      gross - refAmt,
        gross,
        orders:       o.length,
        refunds:      refunded.length,
        refundAmt:    refAmt,
        lowStock:     lowStock.length,
        unreadAlerts: a.filter(x => !x.read).length,
      });
    } catch {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await syncAll();
      toast.success('Sync complete!');
      load();
    } catch {
      toast.error('Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleTagRun = async () => {
    try {
      await runTagging();
      toast.success('Auto-tagging complete');
    } catch {
      toast.error('Tagging failed');
    }
  };

  const handleMarkAllRead = async () => {
    await markAllRead();
    setAlerts(prev => prev.map(a => ({ ...a, read: true })));
    toast.success('All alerts marked as read');
  };

  const handleDeleteAlert = async (id) => {
    await deleteAlertApi(id);
    setAlerts(prev => prev.filter(a => a._id !== id));
  };

  if (loading) return <div className="flex justify-center py-24"><Spinner size="lg" /></div>;

  const topSelling    = [...products].sort((a, b) => b.soldCount - a.soldCount).slice(0, 5);
  const lowStockItems = products.filter(p => p.stock <= (p.threshold || 2));

  const handleGlobalThreshold = async () => {
    const val = Number(globalThresh);
    if (isNaN(val) || val < 0) return toast.error('Enter a valid threshold');
    setSavingGlobal(true);
    try {
      await setGlobalThreshold(val);
      toast.success(`Global threshold set to ${val} for all products`);
      load();
    } catch {
      toast.error('Failed to set global threshold');
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleSaveThreshold = async (id) => {
    const val = Number(editThreshVal);
    if (isNaN(val) || val < 0) return toast.error('Invalid threshold');
    setSavingThresh(true);
    try {
      await setThreshold(id, val);
      toast.success('Threshold updated');
      setEditThreshId(null);
      load();
    } catch {
      toast.error('Failed to update threshold');
    } finally {
      setSavingThresh(false);
    }
  };

  const TABS = ['overview', 'refunds', 'customers', 'products', 'orders', 'alerts', 'settings'];

  const TAB_CLS = (t) =>
    `px-4 py-2 text-sm font-medium rounded-xl transition-colors ${
      tab === t
        ? 'bg-indigo-600 text-white'
        : 'text-slate-600 hover:bg-slate-100'
    }`;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8 fade-in">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">Store analytics and management</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={handleTagRun}
            className="flex items-center gap-2 text-sm font-medium border border-slate-200 px-4 py-2 rounded-xl hover:bg-slate-50 transition-colors"
          >
            <HiOutlineChartBar size={16} /> Auto-Tag All
          </button>
          <button
            onClick={handleSync}
            disabled={syncing}
            className="flex items-center gap-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl transition-colors disabled:opacity-60"
          >
            <HiOutlineRefresh size={16} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Syncing...' : 'Sync Shopify'}
          </button>
        </div>
      </div>

      {/* ── Stat Cards ── */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={<HiOutlineCurrencyDollar size={20} />} label="Net Revenue"   value={`NPR ${stats.revenue.toFixed(2)}`}                             color="text-green-600"  bg="bg-green-50" />
          <StatCard icon={<HiOutlineShoppingBag    size={20} />} label="Total Orders"  value={stats.orders}                                                color="text-blue-600"   bg="bg-blue-50" />
          <StatCard icon={<HiOutlineRefresh        size={20} />} label="Refunds"       value={`${stats.refunds} (-NPR ${stats.refundAmt.toFixed(0)})`}  color="text-red-600"    bg="bg-red-50" />
          <StatCard icon={<HiBell                  size={20} />} label="Unread Alerts" value={stats.unreadAlerts}                                        color="text-amber-600"  bg="bg-amber-50" />
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="flex gap-2 flex-wrap">
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)} className={TAB_CLS(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {/* ──────────────────────────────────────────
          TAB: OVERVIEW
      ────────────────────────────────────────── */}
      {tab === 'overview' && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-100 rounded-2xl p-5">
            <h3 className="font-semibold text-slate-800 mb-4">Top Selling Products</h3>
            {topSelling.length === 0 ? (
              <p className="text-sm text-slate-400">No data yet</p>
            ) : (
              <div className="space-y-3">
                {topSelling.map((p, i) => (
                  <div key={p._id} className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-slate-100 text-xs font-bold flex items-center justify-center text-slate-600">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{p.name}</p>
                      <div className="w-full bg-slate-100 rounded-full h-1.5 mt-1">
                        <div
                          className="bg-indigo-500 h-1.5 rounded-full"
                          style={{ width: `${Math.min(100, (p.soldCount / (topSelling[0]?.soldCount || 1)) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-slate-600">{p.soldCount} sold</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-100 rounded-2xl p-5">
            <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
              <HiExclamationCircle className="text-orange-500" size={18} />
              Low Stock ({lowStockItems.length})
            </h3>
            {lowStockItems.length === 0 ? (
              <p className="text-sm text-green-600 flex items-center gap-1"><HiCheck size={16} /> All products well-stocked</p>
            ) : (
              <div className="space-y-2">
                {lowStockItems.slice(0, 8).map(p => (
                  <div key={p._id} className="flex items-center justify-between text-sm">
                    <span className="text-slate-700 truncate flex-1 mr-2">{p.name}</span>
                    <span className={`font-semibold px-2 py-0.5 rounded text-xs ${p.stock === 0 ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>
                      {p.stock === 0 ? 'Out' : `${p.stock} left`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────
          TAB: REFUNDS
      ────────────────────────────────────────── */}
      {tab === 'refunds' && analytics && (
        <div className="space-y-6">
          {/* Refund summary cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon={<HiTrendingDown size={20} />}          label="Total Refunds"   value={analytics.refundAnalysis.totalRefunds}                                   color="text-red-600"    bg="bg-red-50" />
            <StatCard icon={<HiOutlineCurrencyDollar size={20} />} label="Refund Amount"   value={`NPR ${(analytics.refundAnalysis.totalRefundAmount || 0).toFixed(2)}`} color="text-orange-600" bg="bg-orange-50" />
            <StatCard icon={<HiOutlineChartBar size={20} />}       label="Refund Rate"     value={`${analytics.refundAnalysis.refundRate}%`}                          color="text-amber-600"  bg="bg-amber-50" />
            <StatCard icon={<HiOutlineTag size={20} />}            label="Top Reason"      value={analytics.refundAnalysis.topReason?.reason || 'N/A'}               color="text-slate-600"  bg="bg-slate-100" small />
          </div>

          {/* Refund reasons */}
          <div className="bg-white border border-slate-100 rounded-2xl p-5">
            <h3 className="font-semibold text-slate-800 mb-1">Why Are Customers Refunding?</h3>
            <p className="text-xs text-slate-400 mb-4">Sorted by most frequent — top reason highlighted</p>
            {analytics.refundAnalysis.reasons.length === 0 ? (
              <p className="text-sm text-slate-400">No refund reasons recorded</p>
            ) : (
              <div className="space-y-3">
                {analytics.refundAnalysis.reasons.map((r, i) => (
                  <div key={r.reason} className={`flex items-center gap-3 p-3 rounded-xl ${i === 0 ? 'bg-red-50 border border-red-100' : 'bg-slate-50'}`}>
                    <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${i === 0 ? 'bg-red-500 text-white' : 'bg-slate-200 text-slate-600'}`}>{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium truncate ${i === 0 ? 'text-red-700' : 'text-slate-700'}`}>{r.reason}</p>
                      <div className="w-full bg-slate-200 rounded-full h-1.5 mt-1">
                        <div
                          className={`h-1.5 rounded-full ${i === 0 ? 'bg-red-500' : 'bg-slate-400'}`}
                          style={{ width: `${Math.min(100, (r.count / (analytics.refundAnalysis.reasons[0]?.count || 1)) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-slate-700">{r.count} refunds</p>
                    <p className="text-xs text-slate-400">NPR {(r.totalAmount || 0).toFixed(2)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Most refunded products */}
          <div className="bg-white border border-slate-100 rounded-2xl p-5">
            <h3 className="font-semibold text-slate-800 mb-4">Most Refunded Products</h3>
            {analytics.refundAnalysis.mostRefundedProducts.length === 0 ? (
              <p className="text-sm text-slate-400">No refund data</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs text-slate-400 uppercase tracking-wide">
                      <th className="text-left py-2 pr-4">#</th>
                      <th className="text-left py-2 pr-4">Product</th>
                      <th className="text-right py-2 pr-4">Refund Count</th>
                      <th className="text-right py-2">Refund Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.refundAnalysis.mostRefundedProducts.map((p, i) => (
                      <tr key={p.productId} className="border-b border-slate-50 hover:bg-slate-50">
                        <td className="py-2.5 pr-4 text-slate-400 font-mono text-xs">{i + 1}</td>
                        <td className="py-2.5 pr-4 font-medium text-slate-700">{p.name}</td>
                        <td className="py-2.5 pr-4 text-right">
                          <span className="font-bold text-red-600">{p.refundCount}</span>
                        </td>
                        <td className="py-2.5 text-right font-semibold text-slate-600">NPR {(p.refundAmount || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Most refunded customers */}
          <div className="bg-white border border-slate-100 rounded-2xl p-5">
            <h3 className="font-semibold text-slate-800 mb-4">Most Refunded Customers</h3>
            {analytics.refundAnalysis.mostRefundedCustomers.length === 0 ? (
              <p className="text-sm text-slate-400">No refund data</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs text-slate-400 uppercase tracking-wide">
                      <th className="text-left py-2 pr-4">#</th>
                      <th className="text-left py-2 pr-4">Customer</th>
                      <th className="text-left py-2 pr-4">Type</th>
                      <th className="text-right py-2 pr-4">Refunds</th>
                      <th className="text-right py-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.refundAnalysis.mostRefundedCustomers.map((c, i) => (
                      <tr key={c.customerId} className="border-b border-slate-50 hover:bg-slate-50">
                        <td className="py-2.5 pr-4 text-slate-400 font-mono text-xs">{i + 1}</td>
                        <td className="py-2.5 pr-4">
                          <p className="font-medium text-slate-700">{c.name}</p>
                          <p className="text-xs text-slate-400">{c.email}</p>
                        </td>
                        <td className="py-2.5 pr-4">
                          <CustomerTypeBadge type={c.customerType} />
                        </td>
                        <td className="py-2.5 pr-4 text-right font-bold text-red-600">{c.refundCount}</td>
                        <td className="py-2.5 text-right font-semibold text-slate-600">NPR {(c.refundAmount || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────
          TAB: CUSTOMERS
      ────────────────────────────────────────── */}
      {tab === 'customers' && analytics && (
        <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="font-semibold text-slate-800">Customer Performance</h3>
            <p className="text-xs text-slate-400 mt-0.5">Sorted by total spend — descending</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-400 uppercase tracking-wide bg-slate-50">
                  <th className="text-left px-5 py-3">#</th>
                  <th className="text-left px-5 py-3">Customer</th>
                  <th className="text-left px-5 py-3">Type</th>
                  <th className="text-left px-5 py-3">Tags</th>
                  <th className="text-right px-5 py-3">Orders</th>
                  <th className="text-right px-5 py-3">Avg. Order</th>
                  <th className="text-right px-5 py-3">Total Spent</th>
                  <th className="text-right px-5 py-3">Last Order</th>
                </tr>
              </thead>
              <tbody>
                {analytics.customerPerformance.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center text-slate-400 py-8">No customer data</td>
                  </tr>
                ) : (
                  analytics.customerPerformance.map((c, i) => (
                    <tr key={c.customerId} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3 text-slate-400 font-mono text-xs">{i + 1}</td>
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-800">{c.name}</p>
                        <p className="text-xs text-slate-400">{c.email}</p>
                      </td>
                      <td className="px-5 py-3">
                        <CustomerTypeBadge type={c.customerType} />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap gap-1">
                          {c.tags.length === 0
                            ? <span className="text-xs text-slate-300">—</span>
                            : c.tags.map(tag => <TagPill key={tag} label={tag} />)
                          }
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-slate-700">{c.orderCount}</td>
                      <td className="px-5 py-3 text-right text-slate-600">NPR {c.avgOrderValue.toFixed(2)}</td>
                      <td className="px-5 py-3 text-right font-bold text-green-700">NPR {c.totalSpent.toFixed(2)}</td>
                      <td className="px-5 py-3 text-right text-xs text-slate-400">
                        {c.lastOrderDate ? new Date(c.lastOrderDate).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────
          TAB: PRODUCTS
      ────────────────────────────────────────── */}
      {tab === 'products' && analytics && (
        <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="font-semibold text-slate-800">Product Performance</h3>
            <p className="text-xs text-slate-400 mt-0.5">Sorted by revenue — descending</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-400 uppercase tracking-wide bg-slate-50">
                  <th className="text-left px-5 py-3">#</th>
                  <th className="text-left px-5 py-3">Product</th>
                  <th className="text-left px-5 py-3">Tags</th>
                  <th className="text-right px-5 py-3">Price</th>
                  <th className="text-right px-5 py-3">Stock</th>
                  <th className="text-right px-5 py-3">Sold</th>
                  <th className="text-right px-5 py-3">Revenue</th>
                  <th className="text-right px-5 py-3">Visible</th>
                </tr>
              </thead>
              <tbody>
                {analytics.productPerformance.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center text-slate-400 py-8">No product data</td>
                  </tr>
                ) : (
                  analytics.productPerformance.map((p, i) => (
                    <tr key={p._id} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3 text-slate-400 font-mono text-xs">{i + 1}</td>
                      <td className="px-5 py-3 font-medium text-slate-800 max-w-[180px]">
                        <p className="truncate">{p.name}</p>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap gap-1">
                          {p.tags.length === 0
                            ? <span className="text-xs text-slate-300">—</span>
                            : p.tags.map(tag => <TagPill key={tag} label={tag} color="indigo" />)
                          }
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right text-slate-600">NPR {(p.price || 0).toFixed(2)}</td>
                      <td className="px-5 py-3 text-right">
                        <span className={`font-semibold text-xs px-2 py-0.5 rounded ${
                          p.stock === 0
                            ? 'bg-red-100 text-red-700'
                            : p.stock <= 5
                            ? 'bg-orange-100 text-orange-700'
                            : 'bg-green-100 text-green-700'
                        }`}>
                          {p.stock}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-slate-700">{p.soldCount}</td>
                      <td className="px-5 py-3 text-right font-bold text-green-700">NPR {(p.revenue || 0).toFixed(2)}</td>
                      <td className="px-5 py-3 text-right">
                        <span className={`text-xs font-medium px-2 py-0.5 rounded ${p.isVisible ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400'}`}>
                          {p.isVisible ? 'Yes' : 'Hidden'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────
          TAB: ORDERS
      ────────────────────────────────────────── */}
      {tab === 'orders' && (
        <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 font-semibold text-slate-800">
            Recent Orders ({orders.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-400 uppercase tracking-wide">
                  <th className="text-left px-5 py-3">Order ID</th>
                  <th className="text-left px-5 py-3">Customer</th>
                  <th className="text-left px-5 py-3">Date</th>
                  <th className="text-left px-5 py-3">Payment</th>
                  <th className="text-left px-5 py-3">Fulfillment</th>
                  <th className="text-right px-5 py-3">Total</th>
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center text-slate-400 py-8">No orders found</td>
                  </tr>
                ) : (
                  orders.map(o => (
                    <tr key={o._id} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3 font-mono text-xs text-slate-500">#{o.shopifyOrderId?.slice(-8) || o._id?.slice(-6)}</td>
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-700">{o.customer?.name || '—'}</p>
                        <p className="text-xs text-slate-400">{o.customer?.email}</p>
                      </td>
                      <td className="px-5 py-3 text-slate-500 text-xs">{new Date(o.orderDate || o.createdAt).toLocaleDateString()}</td>
                      <td className="px-5 py-3"><StatusBadge status={o.paymentStatus} /></td>
                      <td className="px-5 py-3"><StatusBadge status={o.fulfillmentStatus} /></td>
                      <td className="px-5 py-3 text-right font-semibold text-slate-900">NPR {parseFloat(o.totalAmount || 0).toFixed(2)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────
          TAB: SETTINGS
      ────────────────────────────────────────── */}
      {tab === 'settings' && (
        <div className="space-y-6">
          {/* Global Threshold */}
          <div className="bg-white border border-slate-100 rounded-2xl p-6">
            <h3 className="font-semibold text-slate-800 text-base mb-1">Global Low-Stock Threshold</h3>
            <p className="text-sm text-slate-400 mb-4">Set a single threshold for <strong>all products</strong> at once. Products with stock ≤ threshold will be marked as low-stock.</p>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min="0"
                value={globalThresh}
                onChange={e => setGlobalThresh(e.target.value)}
                className="w-28 border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
                placeholder="e.g. 5"
              />
              <button
                onClick={handleGlobalThreshold}
                disabled={savingGlobal}
                className="flex items-center gap-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl transition-colors disabled:opacity-60"
              >
                {savingGlobal ? 'Saving...' : 'Apply to All Products'}
              </button>
            </div>
          </div>

          {/* Per-product threshold table */}
          <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="font-semibold text-slate-800">Per-Product Threshold</h3>
              <p className="text-xs text-slate-400 mt-0.5">Override the low-stock threshold for individual products</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs text-slate-400 uppercase tracking-wide bg-slate-50">
                    <th className="text-left px-5 py-3">Product</th>
                    <th className="text-right px-5 py-3">Current Stock</th>
                    <th className="text-right px-5 py-3">Threshold</th>
                    <th className="text-right px-5 py-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map(p => (
                    <tr key={p._id} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3 font-medium text-slate-800 max-w-[220px]">
                        <p className="truncate">{p.name}</p>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span className={`font-semibold text-xs px-2 py-0.5 rounded ${
                          p.stock === 0 ? 'bg-red-100 text-red-700'
                          : p.stock <= (p.threshold || 2) ? 'bg-orange-100 text-orange-700'
                          : 'bg-green-100 text-green-700'
                        }`}>{p.stock}</span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {editThreshId === p._id ? (
                          <input
                            type="number"
                            min="0"
                            value={editThreshVal}
                            onChange={e => setEditThreshVal(e.target.value)}
                            className="w-20 border border-indigo-300 rounded-lg px-2 py-1 text-sm text-right focus:outline-none focus:ring-2 focus:ring-indigo-300"
                            autoFocus
                          />
                        ) : (
                          <span className="font-mono text-slate-700">{p.threshold ?? 2}</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {editThreshId === p._id ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleSaveThreshold(p._id)}
                              disabled={savingThresh}
                              className="text-xs font-medium bg-indigo-600 text-white px-3 py-1 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
                            >
                              {savingThresh ? '...' : 'Save'}
                            </button>
                            <button
                              onClick={() => setEditThreshId(null)}
                              className="text-xs text-slate-400 hover:text-slate-600 px-2 py-1 rounded-lg hover:bg-slate-100"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => { setEditThreshId(p._id); setEditThreshVal(p.threshold ?? 2); }}
                            className="text-xs text-indigo-600 hover:underline font-medium"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────
          TAB: ALERTS
      ────────────────────────────────────────── */}
      {tab === 'alerts' && (
        <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <span className="font-semibold text-slate-800">System Alerts ({alerts.length})</span>
            {alerts.some(a => !a.read) && (
              <button onClick={handleMarkAllRead} className="text-xs text-indigo-600 hover:underline font-medium">
                Mark all read
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-50">
            {alerts.length === 0 ? (
              <p className="text-center text-slate-400 py-8 text-sm">No alerts</p>
            ) : (
              alerts.map(a => (
                <div key={a._id} className={`flex items-start gap-3 px-5 py-4 ${!a.read ? 'bg-amber-50/40' : ''}`}>
                  <AlertIcon type={a.type} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-700">{a.message}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{new Date(a.createdAt).toLocaleString()}</p>
                  </div>
                  <button
                    onClick={() => handleDeleteAlert(a._id)}
                    className="text-xs text-slate-400 hover:text-red-500 transition-colors shrink-0"
                  >
                    ✕
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function StatCard({ icon, label, value, color, bg, small = false }) {
  return (
    <div className="bg-white border border-slate-100 rounded-2xl p-5 flex items-center gap-4 shadow-sm">
      <div className={`w-10 h-10 rounded-xl ${bg} ${color} flex items-center justify-center shrink-0`}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs text-slate-400 font-medium">{label}</p>
        <p className={`font-bold text-slate-900 mt-0.5 ${small ? 'text-sm leading-tight' : 'text-xl'}`}>{value}</p>
      </div>
    </div>
  );
}

function CustomerTypeBadge({ type }) {
  const map = {
    new:       'bg-blue-100 text-blue-700',
    returning: 'bg-purple-100 text-purple-700',
    loyal:     'bg-green-100 text-green-700',
    risky:     'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${map[type] || 'bg-slate-100 text-slate-500'}`}>
      {type || '—'}
    </span>
  );
}

function TagPill({ label, color = 'slate' }) {
  const colors = {
    slate:  'bg-slate-100 text-slate-600',
    indigo: 'bg-indigo-50 text-indigo-600',
  };
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs px-2 py-0.5 rounded-full font-medium ${colors[color]}`}>
      <HiOutlineTag size={10} />
      {label}
    </span>
  );
}

function AlertIcon({ type }) {
  const map = {
    stock_low:    { icon: '📦', bg: 'bg-orange-100' },
    refund_spike: { icon: '⚠️', bg: 'bg-red-100' },
    sales_drop:   { icon: '📉', bg: 'bg-amber-100' },
    daily_sales:  { icon: '💰', bg: 'bg-green-100' },
    general:      { icon: 'ℹ️', bg: 'bg-blue-100' },
  };
  const { icon, bg } = map[type] || map.general;
  return (
    <div className={`w-8 h-8 rounded-full ${bg} flex items-center justify-center text-base shrink-0`}>{icon}</div>
  );
}
