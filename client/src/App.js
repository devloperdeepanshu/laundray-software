import React from 'react';
import Logo from './components/common/Logo';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { useCapacitorBackButton } from './hooks/useCapacitorBackButton';

import AdminLayout from './components/layout/AdminLayout';
import AdminLoginPage from './pages/admin/AdminLoginPage';
import DashboardPage from './pages/admin/DashboardPage';
import CustomersPage from './pages/admin/CustomersPage';
import CustomerDetailPage from './pages/admin/CustomerDetailPage';
import OrdersPage from './pages/admin/OrdersPage';
import CreateOrderPage from './pages/admin/CreateOrderPage';
import OrderDetailPage from './pages/admin/OrderDetailPage';
import SettingsPage from './pages/admin/SettingsPage';
import AiAgentPage from './pages/admin/AiAgentPage';
import CustomerPortalPage from './pages/portal/CustomerPortalPage';
import DatabaseDisconnectedModal, {
  DATABASE_HIDE_LOCK,
} from './components/common/DatabaseDisconnectedModal';

function ProtectedAdminRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-app flex items-center justify-center bg-[#F5F8FC] dark:bg-[#0B1120]">
        <div className="flex flex-col items-center gap-3">
          <Logo size={44} tone="dark" subtitle={false} className="animate-pulse" />
          <p className="text-xs font-semibold text-slate-500">Loading Xpress Laundry...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  return children;
}

function AppRoutes() {
  useCapacitorBackButton();

  return (
    <Routes>
      {/* Customer Tracking Portal */}
      <Route path="/" element={<CustomerPortalPage />} />
      <Route path="/track" element={<CustomerPortalPage />} />
      <Route path="/track/:orderId" element={<CustomerPortalPage />} />

      {/* Admin Auth */}
      <Route path="/admin/login" element={<AdminLoginPage />} />

      {/* Protected Admin Panel */}
      <Route
        path="/admin"
        element={
          <ProtectedAdminRoute>
            <AdminLayout />
          </ProtectedAdminRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="orders/new" element={<CreateOrderPage />} />
        <Route path="orders/:id" element={<OrderDetailPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerDetailPage />} />
        <Route path="agent" element={<AiAgentPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            {DATABASE_HIDE_LOCK ? <DatabaseDisconnectedModal /> : <AppRoutes />}
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
