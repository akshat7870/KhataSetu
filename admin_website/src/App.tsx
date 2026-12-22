import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './hooks/useAuth';
import { DialogProvider } from './hooks/useDialog';
import { OfflineSyncProvider } from './hooks/useOfflineSync';
import { BillingPage } from './pages/BillingPage';
import { CaReportsPage } from './pages/CaReportsPage';
import { DashboardPage } from './pages/DashboardPage';
import { InventoryPage } from './pages/InventoryPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { StaffManagementPage } from './pages/StaffManagementPage';

export function App() {
  return (
    <DialogProvider>
      <AuthProvider>
        <OfflineSyncProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/profile" element={<ProfilePage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={['admin', 'staff']} />}>
                <Route path="/billing" element={<BillingPage />} />
              </Route>

              <Route
                element={
                  <ProtectedRoute allowedRoles={['admin', 'staff']} requiredPermission="products.view" />
                }
              >
                <Route path="/inventory" element={<InventoryPage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={['admin', 'ca']} />}>
                <Route path="/ca-reports" element={<CaReportsPage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                <Route path="/staff" element={<StaffManagementPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
        </OfflineSyncProvider>
      </AuthProvider>
    </DialogProvider>
  );
}

export default App;
