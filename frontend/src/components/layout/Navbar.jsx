import { Link, NavLink, useNavigate } from 'react-router-dom';
import { HiOutlineShoppingBag, HiOutlineUser, HiOutlineMenu, HiX } from 'react-icons/hi';
import { useState } from 'react';
import useAuthStore from '../../store/authStore';
import useCartStore from '../../store/cartStore';
import toast from 'react-hot-toast';

export default function Navbar() {
  const { user, logout } = useAuthStore();
  const { items, openCart } = useCartStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const itemCount = items.reduce((s, i) => s + i.quantity, 0);

  const handleLogout = () => {
    logout();
    toast.success('Logged out');
    navigate('/');
  };

  const navLink = 'text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors';
  const activeLink = 'text-slate-900 font-semibold';

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-100 shadow-sm">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link to="/" className="text-xl font-bold tracking-tight text-slate-900">
          GYRO<span className="text-indigo-600">VI</span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-8">
          <NavLink to="/"        className={({ isActive }) => `${navLink} ${isActive ? activeLink : ''}`}>Home</NavLink>
          <NavLink to="/products" className={({ isActive }) => `${navLink} ${isActive ? activeLink : ''}`}>Products</NavLink>
          {user?.role === 'admin' && (
            <NavLink to="/admin" className={({ isActive }) => `${navLink} ${isActive ? activeLink : ''}`}>Admin</NavLink>
          )}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-3">
          {/* Cart */}
          <button
            onClick={openCart}
            className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
            aria-label="Open cart"
          >
            <HiOutlineShoppingBag size={22} />
            {itemCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-indigo-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                {itemCount > 9 ? '9+' : itemCount}
              </span>
            )}
          </button>

          {/* Auth */}
          {user ? (
            <div className="hidden md:flex items-center gap-2">
              <Link to="/dashboard" className="flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition-colors">
                <HiOutlineUser size={18} />
                {user.name?.split(' ')[0] || 'Profile'}
              </Link>
              <button
                onClick={handleLogout}
                className="text-sm font-medium text-slate-500 hover:text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
              >
                Logout
              </button>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2">
              <Link to="/login" className="text-sm font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition-colors">
                Login
              </Link>
              <Link to="/register" className="text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-1.5 rounded-lg transition-colors">
                Sign Up
              </Link>
            </div>
          )}

          {/* Mobile menu button */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
          >
            {menuOpen ? <HiX size={22} /> : <HiOutlineMenu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile dropdown */}
      {menuOpen && (
        <div className="md:hidden border-t border-slate-100 bg-white px-4 py-3 space-y-1">
          <MobileLink to="/"          label="Home"     close={() => setMenuOpen(false)} />
          <MobileLink to="/products"  label="Products" close={() => setMenuOpen(false)} />
          {user?.role === 'admin' && (
            <MobileLink to="/admin" label="Admin Dashboard" close={() => setMenuOpen(false)} />
          )}
          <div className="border-t border-slate-100 mt-2 pt-2 space-y-1">
            {user ? (
              <>
                <MobileLink to="/dashboard" label={`My Profile (${user.name?.split(' ')[0]})`} close={() => setMenuOpen(false)} />
                <button
                  onClick={() => { handleLogout(); setMenuOpen(false); }}
                  className="w-full text-left text-sm font-medium text-red-500 px-3 py-2 rounded-lg hover:bg-red-50 transition-colors"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <MobileLink to="/login"    label="Login"   close={() => setMenuOpen(false)} />
                <MobileLink to="/register" label="Sign Up" close={() => setMenuOpen(false)} />
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

function MobileLink({ to, label, close }) {
  return (
    <NavLink
      to={to}
      onClick={close}
      className={({ isActive }) =>
        `block text-sm font-medium px-3 py-2 rounded-lg transition-colors ${
          isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`
      }
    >
      {label}
    </NavLink>
  );
}
