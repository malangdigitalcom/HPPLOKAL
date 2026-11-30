import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calculator,
  ClipboardCheck,
  LogOut,
  Menu,
  Package,
  Shield,
  ShieldAlert,
  Store,
  X,
} from 'lucide-react';
import type { Role, User } from '../../shared/types';
import { apiRequest } from '../lib/api';
import { SecuritySimulator } from './SecuritySimulator';

interface DashboardLayoutProps {
  requiredRole: Role;
  pageTitle: string;
  breadcrumb: string;
  children: (user: User) => ReactNode;
}

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin Platform',
  supplier: 'Supplier Lokal',
  umkm: 'UMKM / Pemilik',
};

export function DashboardLayout({
  requiredRole,
  pageTitle,
  breadcrumb,
  children,
}: DashboardLayoutProps) {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [roleMismatch, setRoleMismatch] = useState(false);
  const [showSimulator, setShowSimulator] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function checkSession() {
      setLoading(true);
      const res = await apiRequest<User>('/api/auth/session');
      if (!active) return;

      if (!res.ok || !res.user) {
        navigate('/login?reason=unauthorized', { replace: true });
        return;
      }

      setUser(res.user);
      setRoleMismatch(res.user.role !== requiredRole);
      setLoading(false);
    }
    void checkSession();
    return () => {
      active = false;
    };
  }, [navigate, requiredRole]);

  async function handleLogout() {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    navigate('/', { replace: true });
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F9F8F6] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-stone-200 bg-white p-6">
          <div className="h-5 w-40 rounded bg-stone-200 animate-pulse" />
          <div className="mt-4 h-4 w-full rounded bg-stone-100 animate-pulse" />
          <div className="mt-2 h-4 w-3/4 rounded bg-stone-100 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (roleMismatch) {
    return (
      <div className="min-h-screen bg-[#F9F8F6] flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-xl border border-rose-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2.5 text-rose-700">
            <ShieldAlert className="h-5 w-5" />
            <span className="font-mono text-xs font-semibold">HTTP 403 · AKSES DITOLAK</span>
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold text-stone-900">
            Dasbor Ini Khusus Peran {ROLE_LABELS[requiredRole]}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            Anda saat ini masuk sebagai <strong className="text-stone-900">{user.nama}</strong> ({ROLE_LABELS[user.role]}). Otorisasi server membatasi setiap rute dasbor sesuai peran sesi.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to={`/dashboard/${user.role}`}
              className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 transition-colors"
            >
              Kembali ke Dasbor {ROLE_LABELS[user.role]}
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 transition-colors"
            >
              Keluar & Ganti Akun
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    {
      label: 'Dasbor Utama',
      to: `/dashboard/${user.role}`,
      icon:
        user.role === 'admin'
          ? ClipboardCheck
          : user.role === 'supplier'
            ? Store
            : Calculator,
    },
    {
      label: 'Verifikasi PO',
      to: '/verifikasi',
      icon: Package,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-stone-900 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-stone-200 lg:bg-white">
        <div className="border-b border-stone-200 px-6 py-5">
          <Link to="/" className="font-display text-lg font-bold tracking-tight text-stone-900">
            LokalHPP
          </Link>
          <div className="mt-1 text-xs text-stone-500">
            {ROLE_LABELS[user.role]}
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-4 py-5" aria-label="Menu dasbor">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900 transition-colors"
              >
                <Icon className="h-4 w-4 text-stone-500" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setShowSimulator((v) => !v)}
            className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors text-left ${
              showSimulator
                ? 'bg-emerald-50 text-emerald-900'
                : 'text-stone-700 hover:bg-stone-100 hover:text-stone-900'
            }`}
          >
            <Shield className="h-4 w-4 text-emerald-800" />
            <span>Simulator Keamanan</span>
          </button>
        </nav>

        <div className="border-t border-stone-200 p-4">
          <div className="text-sm font-medium text-stone-900 truncate">{user.nama}</div>
          <div className="text-xs text-stone-500 truncate">
            {user.kota} · {user.id}
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Buka menu"
                className="lg:hidden rounded-lg border border-stone-200 p-2 text-stone-700 hover:bg-stone-50"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <div className="min-w-0">
                <div className="text-xs text-stone-500 truncate">{breadcrumb}</div>
                <h1 className="font-display text-lg font-bold text-stone-900 truncate">
                  {pageTitle}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowSimulator((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showSimulator
                    ? 'border-emerald-800 bg-emerald-800 text-white'
                    : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                {showSimulator ? 'Tutup Simulator' : 'Uji Keamanan'}
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="border-t border-stone-200 bg-white px-4 py-3 lg:hidden">
              <div className="mb-3 text-xs text-stone-500">
                Masuk sebagai <strong className="text-stone-900">{user.nama}</strong> ({ROLE_LABELS[user.role]})
              </div>
              <div className="flex flex-wrap gap-2">
                {navItems.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700"
                  >
                    {item.label}
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700"
                >
                  Keluar
                </button>
              </div>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          {showSimulator && <SecuritySimulator currentUser={user} />}
          {children(user)}
        </main>
      </div>
    </div>
  );
}
