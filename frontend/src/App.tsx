import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { BillingPage } from './pages/BillingPage';
import { CustomerHomePage } from './pages/CustomerHomePage';
import { DashboardPage } from './pages/DashboardPage';
import { InventoryPage } from './pages/InventoryPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { ReservationsPage } from './pages/ReservationsPage';
import { ServiceTypesPage } from './pages/ServiceTypesPage';
import { UsersPage } from './pages/UsersPage';
import { VehicleServicesPage } from './pages/VehicleServicesPage';
import { VehiclesPage } from './pages/VehiclesPage';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route
              path="/home"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER']}>
                  <CustomerHomePage />
                </ProtectedRoute>
              }
            />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute allowedRoles={['WORKSHOP_MANAGER']}>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
            <Route
              path="/vehicles"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER', 'WORKSHOP_MANAGER']}>
                  <VehiclesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/service-types"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER', 'WORKSHOP_MANAGER']}>
                  <ServiceTypesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reservations"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER', 'WORKSHOP_MANAGER']}>
                  <ReservationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/vehicle-services"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER', 'TECHNICIAN', 'WORKSHOP_MANAGER']}>
                  <VehicleServicesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inventory"
              element={
                <ProtectedRoute
                  allowedRoles={['TECHNICIAN', 'WORKSHOP_MANAGER']}
                >
                  <InventoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/maintenance"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER', 'TECHNICIAN', 'WORKSHOP_MANAGER']}>
                  <MaintenancePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/billing"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER', 'WORKSHOP_MANAGER']}>
                  <BillingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/users"
              element={
                <ProtectedRoute allowedRoles={['WORKSHOP_MANAGER']}>
                  <UsersPage />
                </ProtectedRoute>
              }
            />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
