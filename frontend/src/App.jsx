import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import CartDrawer from './components/cart/CartDrawer';
import useAuthStore from './store/authStore';

import HomePage           from './pages/HomePage';
import ProductsPage       from './pages/ProductsPage';
import ProductDetailPage  from './pages/ProductDetailPage';
import LoginPage          from './pages/LoginPage';
import RegisterPage       from './pages/RegisterPage';
import DashboardPage      from './pages/DashboardPage';
import CheckoutPage       from './pages/CheckoutPage';
import AdminDashboardPage from './pages/AdminDashboardPage';

function RequireAuth({ children }) {
  const { user } = useAuthStore();
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <CartDrawer />

        <main className="flex-1">
          <Routes>
            <Route path="/"                  element={<HomePage />} />
            <Route path="/products"          element={<ProductsPage />} />

            {/*  Uses :handle — matches Shopify's URL convention */}
            <Route path="/products/:handle"  element={<ProductDetailPage />} />

            <Route path="/login"             element={<LoginPage />} />
            <Route path="/register"          element={<RegisterPage />} />

            <Route path="/dashboard" element={
              <RequireAuth><DashboardPage /></RequireAuth>
            } />
            <Route path="/checkout" element={
              <RequireAuth><CheckoutPage /></RequireAuth>
            } />
            <Route path="/admin" element={
              <RequireAuth><AdminDashboardPage /></RequireAuth>
            } />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <Footer />
      </div>

      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            fontSize: '13px',
            borderRadius: '10px',
            fontFamily: 'Inter, sans-serif',
          },
          success: { duration: 2500 },
          error:   { duration: 3500 },
        }}
      />
    </BrowserRouter>
  );
}
