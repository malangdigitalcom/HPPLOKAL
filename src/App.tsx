import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AdminDashboard } from './pages/AdminDashboard';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { SimulationLoginPage } from './pages/SimulationLoginPage';
import { SupplierDashboard } from './pages/SupplierDashboard';
import { UmkmDashboard } from './pages/UmkmDashboard';
import { VerifyPoPage } from './pages/VerifyPoPage';

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/adminlogin" element={<AdminLoginPage />} />
          <Route path="/loginsimulasi" element={<SimulationLoginPage />} />
          <Route path="/verifikasi" element={<VerifyPoPage />} />
          <Route path="/dashboard/admin" element={<AdminDashboard />} />
          <Route path="/dashboard/supplier" element={<SupplierDashboard />} />
          <Route path="/dashboard/umkm" element={<UmkmDashboard />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
