import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppDataProvider } from './context/AppDataContext';
import { AuthProvider } from './context/AuthContext';
import { QuoteCartProvider } from './context/QuoteCartContext';
import { PublicLayout } from './components/PublicLayout';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { ProductsPage } from './pages/ProductsPage';
import { ManufacturingPage } from './pages/ManufacturingPage';
import { CalculatorPage } from './pages/CalculatorPage';
import { ContactPage } from './pages/ContactPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { RequireAdmin } from './pages/admin/RequireAdmin';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminProductsPage } from './pages/admin/AdminProductsPage';
import { AdminPricingPage } from './pages/admin/AdminPricingPage';
import { AdminQuotationsPage } from './pages/admin/AdminQuotationsPage';
import { AdminEnquiriesPage } from './pages/admin/AdminEnquiriesPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';

export function App() {
  return (
    <AuthProvider>
      <AppDataProvider>
        <QuoteCartProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Manufacturing Website & Online Quotation System */}
              <Route element={<PublicLayout />}>
                <Route index element={<HomePage />} />
                <Route path="about" element={<AboutPage />} />
                <Route path="products" element={<ProductsPage />} />
                <Route path="manufacturing" element={<ManufacturingPage />} />
                <Route path="calculator" element={<CalculatorPage />} />
                <Route path="contact" element={<ContactPage />} />
              </Route>

              {/* Secure Administrator Authentication & Dashboard */}
              <Route path="admin/login" element={<AdminLoginPage />} />
              <Route
                path="admin"
                element={
                  <RequireAdmin>
                    <AdminLayout />
                  </RequireAdmin>
                }
              >
                <Route index element={<AdminOverviewPage />} />
                <Route path="products" element={<AdminProductsPage />} />
                <Route path="pricing" element={<AdminPricingPage />} />
                <Route path="quotations" element={<AdminQuotationsPage />} />
                <Route path="enquiries" element={<AdminEnquiriesPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </QuoteCartProvider>
      </AppDataProvider>
    </AuthProvider>
  );
}
