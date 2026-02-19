import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-400 mt-20">
      <div className="max-w-6xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div>
          <p className="text-white font-bold text-lg mb-2">GYRO<span className="text-indigo-400">VI</span></p>
          <p className="text-sm leading-relaxed">Modern e-commerce powered by Shopify & MERN stack.</p>
        </div>
        <div>
          <p className="text-white font-semibold mb-3 text-sm uppercase tracking-wide">Shop</p>
          <div className="space-y-2 text-sm">
            <Link to="/products" className="block hover:text-white transition-colors">All Products</Link>
            <Link to="/"         className="block hover:text-white transition-colors">New Arrivals</Link>
          </div>
        </div>
        <div>
          <p className="text-white font-semibold mb-3 text-sm uppercase tracking-wide">Account</p>
          <div className="space-y-2 text-sm">
            <Link to="/login"    className="block hover:text-white transition-colors">Login</Link>
            <Link to="/register" className="block hover:text-white transition-colors">Register</Link>
            <Link to="/dashboard" className="block hover:text-white transition-colors">Dashboard</Link>
          </div>
        </div>
      </div>
      <div className="border-t border-slate-800 text-center py-4 text-xs text-slate-600">
        © {new Date().getFullYear()} Gyrovi Store. All rights reserved.
      </div>
    </footer>
  );
}
