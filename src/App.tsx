import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AdminLayout } from '@/src/components/admin/AdminLayout';
import { CartDrawer } from '@/src/components/cart/CartDrawer';
import { GarageBar } from '@/src/components/garage/GarageBar';
import { Footer } from '@/src/components/layout/Footer';
import { Navbar } from '@/src/components/layout/Navbar';
import { StoreProvider } from '@/src/context/StoreContext';
import { CatalogPage } from '@/src/pages/CatalogPage';
import { CheckoutPage } from '@/src/pages/CheckoutPage';
import { HomePage } from '@/src/pages/HomePage';
import { OrdersLookupPage } from '@/src/pages/OrdersLookupPage';
import { ProductDetailPage } from '@/src/pages/ProductDetailPage';
import { AdminDashboardPage } from '@/src/pages/admin/AdminDashboardPage';
import { AdminImportPage } from '@/src/pages/admin/AdminImportPage';
import { AdminLoginPage } from '@/src/pages/admin/AdminLoginPage';
import { AdminOrdersPage } from '@/src/pages/admin/AdminOrdersPage';
import { AdminProductsPage } from '@/src/pages/admin/AdminProductsPage';

function AppShell(): React.ReactElement {
  const location = useLocation();
  const isInternalRoute =
    location.pathname.startsWith('/admin') || location.pathname.startsWith('/operator');

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar />
      {!isInternalRoute && <GarageBar />}

      <div className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/catalog" element={<CatalogPage />} />
          <Route path="/product/:slug" element={<ProductDetailPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/orders" element={<OrdersLookupPage />} />
          <Route path="/track-order" element={<OrdersLookupPage />} />

          <Route path="/operator/login" element={<AdminLoginPage />} />

          <Route path="/operator" element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="products" element={<AdminProductsPage />} />
            <Route path="import" element={<AdminImportPage />} />
            <Route path="orders" element={<AdminOrdersPage />} />
          </Route>

          <Route path="/admin/*" element={<AdminLayout legacyAdminRoute />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>

      {!isInternalRoute && <Footer />}
      <CartDrawer />
      <Toaster position="bottom-right" richColors />
    </div>
  );
}

export default function App(): React.ReactElement {
  return (
    <BrowserRouter>
      <StoreProvider>
        <AppShell />
      </StoreProvider>
    </BrowserRouter>
  );
}
