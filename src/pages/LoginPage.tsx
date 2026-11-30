import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { signInWithPopup, type User as FirebaseUser } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { Role, User } from '../../shared/types';
import { Navbar } from '../components/Navbar';
import { apiRequest } from '../lib/api';
import { auth, googleProvider } from '../lib/firebase';
import { fetchFirebaseUserProfile, saveFirebaseUserProfile } from '../lib/firestoreService';

type AuthTab = 'login' | 'signup' | 'admin';

interface AdminStatus {
  envConfigured: boolean;
  claimed: boolean;
}

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode');
  const [activeTab, setActiveTab] = useState<AuthTab>(
    initialMode === 'signup' ? 'signup' : initialMode === 'admin' ? 'admin' : 'login'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Email & Password Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  // Sign Up form
  const [signupNama, setSignupNama] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupRole, setSignupRole] = useState<'umkm' | 'supplier'>('umkm');
  const [signupKota, setSignupKota] = useState('');
  const [signupWhatsapp, setSignupWhatsapp] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupSubmitting, setSignupSubmitting] = useState(false);

  // Google Auth + First-time Firestore profile setup
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [profileNama, setProfileNama] = useState('');
  const [profileRole, setProfileRole] = useState<Role>('umkm');
  const [profileKota, setProfileKota] = useState('');
  const [profileWhatsapp, setProfileWhatsapp] = useState('');
  const [profileSubmitting, setProfileSubmitting] = useState(false);

  // Admin Access (first-run bootstrap claim or passcode/password login)
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({ envConfigured: false, claimed: false });
  const [adminNama, setAdminNama] = useState('Admin Kurasi LokalHPP');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminSubmitting, setAdminSubmitting] = useState(false);

  const unauthorizedReason = searchParams.get('reason') === 'unauthorized';

  useEffect(() => {
    let active = true;
    async function checkAuthState() {
      await auth.authStateReady();
      if (!active) return;

      if (auth.currentUser) {
        try {
          const existing = await fetchFirebaseUserProfile(auth.currentUser.uid);
          if (!active) return;
          if (existing) {
            navigate(`/dashboard/${existing.role}`, { replace: true });
            return;
          }
          setGoogleUser(auth.currentUser);
          setProfileNama(auth.currentUser.displayName ?? '');
          if (auth.currentUser.email?.toLowerCase() === 'karyamawan@gmail.com') {
            setProfileRole('admin');
          }
          setNeedsProfileSetup(true);
        } catch {
          // Stay on login screen if profile fetch fails
        }
      }

      try {
        const statusRes = await apiRequest<AdminStatus>('/api/auth/admin-status');
        if (active && statusRes.ok && statusRes.data) {
          setAdminStatus(statusRes.data);
        }
      } catch {
        // Keep default status if unavailable
      }

      if (active) {
        setCheckingAuth(false);
      }
    }
    void checkAuthState();
    return () => {
      active = false;
    };
  }, [navigate]);

  async function handlePasswordLogin(e: FormEvent) {
    e.preventDefault();
    setLoginSubmitting(true);
    setErrorMsg(null);

    if (auth.currentUser) {
      await auth.signOut();
    }

    const res = await apiRequest<User>('/api/auth/password-login', {
      method: 'POST',
      body: JSON.stringify({
        email: loginEmail,
        password: loginPassword,
      }),
    });

    if (!res.ok || !res.user) {
      setErrorMsg(res.message ?? 'Email atau kata sandi salah.');
      setLoginSubmitting(false);
      return;
    }

    navigate(`/dashboard/${res.user.role}`, { replace: true });
  }

  async function handleSignup(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (
      signupPassword.length < 8 ||
      !/[a-zA-Z]/.test(signupPassword) ||
      !/\d/.test(signupPassword)
    ) {
      setErrorMsg('Kata sandi minimal 8 karakter dan wajib mengandung huruf serta angka.');
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSignupSubmitting(true);
    if (auth.currentUser) {
      await auth.signOut();
    }

    const res = await apiRequest<User>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        nama: signupNama,
        email: signupEmail,
        password: signupPassword,
        role: signupRole,
        kota: signupKota,
        whatsapp: signupRole === 'supplier' ? signupWhatsapp : undefined,
      }),
    });

    if (!res.ok || !res.user) {
      setErrorMsg(res.message ?? 'Gagal mendaftarkan akun baru.');
      setSignupSubmitting(false);
      return;
    }

    navigate(`/dashboard/${res.user.role}`, { replace: true });
  }

  async function handleAdminClaim(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (
      adminPassword.length < 8 ||
      !/[a-zA-Z]/.test(adminPassword) ||
      !/\d/.test(adminPassword)
    ) {
      setErrorMsg('Kata sandi Admin minimal 8 karakter dan wajib mengandung huruf serta angka.');
      return;
    }
    if (adminPassword !== adminConfirmPassword) {
      setErrorMsg('Konfirmasi kata sandi Admin tidak cocok.');
      return;
    }

    setAdminSubmitting(true);
    if (auth.currentUser) {
      await auth.signOut();
    }

    const res = await apiRequest<User>('/api/auth/admin-claim', {
      method: 'POST',
      body: JSON.stringify({
        nama: adminNama,
        email: adminEmail,
        password: adminPassword,
      }),
    });

    if (!res.ok || !res.user) {
      setErrorMsg(res.message ?? 'Gagal mengaktifkan akses Admin.');
      setAdminSubmitting(false);
      return;
    }

    navigate('/dashboard/admin', { replace: true });
  }

  async function handleAdminLogin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setAdminSubmitting(true);

    if (auth.currentUser) {
      await auth.signOut();
    }

    const res = await apiRequest<User>('/api/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify({
        email: adminStatus.envConfigured ? undefined : adminEmail,
        password: adminPassword,
      }),
    });

    if (!res.ok || !res.user) {
      setErrorMsg(res.message ?? 'Kredensial Admin tidak sesuai.');
      setAdminSubmitting(false);
      return;
    }

    navigate('/dashboard/admin', { replace: true });
  }

  async function handleGoogleLogin() {
    setGoogleLoading(true);
    setErrorMsg(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const existing = await fetchFirebaseUserProfile(cred.user.uid);
      if (existing) {
        navigate(`/dashboard/${existing.role}`, { replace: true });
        return;
      }
      setGoogleUser(cred.user);
      setProfileNama(cred.user.displayName ?? '');
      if (cred.user.email?.toLowerCase() === 'karyamawan@gmail.com') {
        setProfileRole('admin');
      }
      setNeedsProfileSetup(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Gagal masuk dengan Google: ${err.message}`
          : 'Gagal masuk dengan Google.'
      );
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleCompleteGoogleProfile(e: FormEvent) {
    e.preventDefault();
    if (!googleUser) return;
    setProfileSubmitting(true);
    setErrorMsg(null);
    try {
      const saved = await saveFirebaseUserProfile({
        uid: googleUser.uid,
        email: googleUser.email ?? '',
        nama: profileNama,
        role: profileRole,
        kota: profileKota,
        whatsapp: profileRole === 'supplier' ? profileWhatsapp : undefined,
      });
      navigate(`/dashboard/${saved.role}`, { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan profil ke Firestore.'
      );
      setProfileSubmitting(false);
    }
  }

  const isAdminGoogleEmail = googleUser?.email?.toLowerCase() === 'karyamawan@gmail.com';

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left column: Context & Benefits */}
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-800">
              <Lock className="h-3.5 w-3.5" />
              <span>Akses Terautentikasi</span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-stone-900">
              Masuk atau Daftar Akun LokalHPP
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-stone-600">
              Dasbor UMKM, Supplier, dan Admin hanya dapat diakses setelah autentikasi menggunakan akun terdaftar atau akun Google Anda.
            </p>

            <div className="mt-8 space-y-4 border-t border-stone-200 pt-6 text-sm">
              <div>
                <h2 className="font-display font-semibold text-stone-900">
                  1. Kalkulator HPP Privat
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  Resep produksi dan komposisi bahan tersimpan khusus untuk akun pemilik usaha Anda.
                </p>
              </div>
              <div>
                <h2 className="font-display font-semibold text-stone-900">
                  2. Patungan Kuota Grosir
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  Gabungkan kebutuhan bahan baku bersama UMKM lain secara anonim tanpa membuka resep.
                </p>
              </div>
              <div>
                <h2 className="font-display font-semibold text-stone-900">
                  3. Dokumen PO Terverifikasi
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  Supplier menerima Purchase Order resmi dengan tanda tangan kriptografis.
                </p>
              </div>
            </div>

            <div className="mt-8 rounded-xl border border-stone-200 bg-white p-4 text-xs text-stone-600">
              Ingin mencoba simulasi alur antar-peran tanpa membuat akun atau kata sandi?{' '}
              <Link
                to="/loginsimulasi"
                className="font-semibold text-emerald-800 hover:underline underline-offset-4"
              >
                Buka Halaman Simulasi
              </Link>
              .
            </div>
          </div>

          {/* Right column: Auth Card */}
          <div className="lg:col-span-7">
            {unauthorizedReason && (
              <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  Anda wajib masuk terlebih dahulu sebelum mengakses halaman dasbor.
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>{errorMsg}</div>
              </div>
            )}

            <section className="rounded-xl border border-stone-200 bg-white p-6 sm:p-8">
              {checkingAuth ? (
                <div className="h-64 rounded-lg bg-stone-100 animate-pulse" />
              ) : needsProfileSetup && googleUser ? (
                <form onSubmit={(e) => void handleCompleteGoogleProfile(e)} className="space-y-4">
                  <div className="flex items-center gap-2.5 border-b border-stone-200 pb-4">
                    <UserCheck className="h-5 w-5 text-emerald-800" />
                    <div>
                      <h2 className="font-display text-lg font-semibold text-stone-900">
                        Lengkapi Profil Akun Google
                      </h2>
                      <p className="text-xs text-stone-500">
                        Terhubung sebagai <strong className="text-stone-800">{googleUser.email}</strong>
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      Nama Usaha / Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={profileNama}
                      onChange={(e) => setProfileNama(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-stone-700">Peran Dasbor</label>
                      <select
                        value={profileRole}
                        onChange={(e) => setProfileRole(e.target.value as Role)}
                        className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                      >
                        <option value="umkm">UMKM / Pemilik Usaha</option>
                        <option value="supplier">Supplier Lokal</option>
                        {isAdminGoogleEmail && <option value="admin">Admin Platform</option>}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700">Kota</label>
                      <input
                        type="text"
                        required
                        maxLength={40}
                        value={profileKota}
                        onChange={(e) => setProfileKota(e.target.value)}
                        placeholder="Bandung"
                        className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                  </div>

                  {profileRole === 'supplier' && (
                    <div>
                      <label className="block text-xs font-medium text-stone-700">
                        Nomor WhatsApp Supplier (Opsional, diawali 62)
                      </label>
                      <input
                        type="text"
                        value={profileWhatsapp}
                        onChange={(e) => setProfileWhatsapp(e.target.value)}
                        placeholder="6281234567890"
                        className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await auth.signOut();
                        setGoogleUser(null);
                        setNeedsProfileSetup(false);
                      }}
                      className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                    >
                      Ganti Akun Google
                    </button>
                    <button
                      type="submit"
                      disabled={profileSubmitting}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                    >
                      {profileSubmitting ? 'Menyimpan...' : 'Simpan Profil & Masuk Dasbor'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {/* Mode Switcher Tabs: Login / Sign Up / Admin */}
                  <div className="grid grid-cols-3 rounded-lg border border-stone-200 bg-[#F9F8F6] p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('login');
                        setErrorMsg(null);
                      }}
                      className={`rounded-md py-2 text-xs sm:text-sm font-semibold transition-colors ${
                        activeTab === 'login'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Masuk
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('signup');
                        setErrorMsg(null);
                      }}
                      className={`rounded-md py-2 text-xs sm:text-sm font-semibold transition-colors ${
                        activeTab === 'signup'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Daftar Akun
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('admin');
                        setErrorMsg(null);
                      }}
                      className={`rounded-md py-2 text-xs sm:text-sm font-semibold transition-colors ${
                        activeTab === 'admin'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Akses Admin
                    </button>
                  </div>

                  {activeTab === 'login' ? (
                    <form onSubmit={(e) => void handlePasswordLogin(e)} className="mt-6 space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-stone-700">
                          Alamat Email
                        </label>
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="nama@usahaanda.id"
                          className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-stone-700">
                          Kata Sandi
                        </label>
                        <div className="relative mt-1.5">
                          <input
                            type={showLoginPassword ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="Masukkan kata sandi"
                            className="w-full rounded-lg border border-stone-300 px-3 py-2.5 pr-10 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label={showLoginPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                            onClick={() => setShowLoginPassword((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800"
                          >
                            {showLoginPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loginSubmitting}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                      >
                        {loginSubmitting ? 'Memverifikasi...' : 'Masuk ke Dasbor'}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </form>
                  ) : activeTab === 'signup' ? (
                    <form onSubmit={(e) => void handleSignup(e)} className="mt-6 space-y-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-stone-700">
                            Nama Usaha / Nama Lengkap
                          </label>
                          <input
                            type="text"
                            required
                            minLength={2}
                            maxLength={60}
                            value={signupNama}
                            onChange={(e) => setSignupNama(e.target.value)}
                            placeholder="Contoh: Kopi Malam Nusantara"
                            className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-stone-700">
                            Alamat Email
                          </label>
                          <input
                            type="email"
                            required
                            autoComplete="email"
                            value={signupEmail}
                            onChange={(e) => setSignupEmail(e.target.value)}
                            placeholder="nama@usahaanda.id"
                            className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-stone-700">
                            Peran Akun
                          </label>
                          <select
                            value={signupRole}
                            onChange={(e) => setSignupRole(e.target.value as 'umkm' | 'supplier')}
                            className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                          >
                            <option value="umkm">UMKM / Pemilik Usaha</option>
                            <option value="supplier">Supplier Lokal</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-stone-700">
                            Kota Asal
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={40}
                            value={signupKota}
                            onChange={(e) => setSignupKota(e.target.value)}
                            placeholder="Bandung"
                            className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                          />
                        </div>

                        {signupRole === 'supplier' && (
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-stone-700">
                              Nomor WhatsApp Supplier (Opsional, diawali 62)
                            </label>
                            <input
                              type="text"
                              value={signupWhatsapp}
                              onChange={(e) => setSignupWhatsapp(e.target.value)}
                              placeholder="6281234567890"
                              className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-medium text-stone-700">
                            Kata Sandi (Min. 8 karakter)
                          </label>
                          <div className="relative mt-1.5">
                            <input
                              type={showSignupPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              maxLength={128}
                              autoComplete="new-password"
                              value={signupPassword}
                              onChange={(e) => setSignupPassword(e.target.value)}
                              placeholder="Minimal 8 karakter"
                              className="w-full rounded-lg border border-stone-300 px-3 py-2 pr-10 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label={showSignupPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                              onClick={() => setShowSignupPassword((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800"
                            >
                              {showSignupPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-stone-700">
                            Konfirmasi Kata Sandi
                          </label>
                          <input
                            type={showSignupPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            maxLength={128}
                            autoComplete="new-password"
                            value={signupConfirmPassword}
                            onChange={(e) => setSignupConfirmPassword(e.target.value)}
                            placeholder="Ulangi kata sandi"
                            className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={signupSubmitting}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                      >
                        {signupSubmitting ? 'Mendaftarkan...' : 'Daftar & Masuk Dasbor'}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </form>
                  ) : !adminStatus.envConfigured && !adminStatus.claimed ? (
                    <form onSubmit={(e) => void handleAdminClaim(e)} className="mt-6 space-y-4">
                      <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" />
                        <div className="leading-relaxed">
                          <strong className="font-semibold">Aktivasi Admin Pertama Kali:</strong> Tetapkan email dan kata sandi Admin utama untuk mengunci akses pengelola. Jika menggunakan Google Cloud Firestore, Anda juga dapat langsung menekan tombol Google di bawah dengan akun <span className="font-mono">karyamawan@gmail.com</span>.
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-stone-700">
                          Nama Admin Platform
                        </label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={60}
                          value={adminNama}
                          onChange={(e) => setAdminNama(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-stone-700">
                          Email Admin
                        </label>
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          value={adminEmail}
                          onChange={(e) => setAdminEmail(e.target.value)}
                          placeholder="admin@lokalhpp.id"
                          className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                        />
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-stone-700">
                            Kata Sandi Admin (Min. 8 karakter)
                          </label>
                          <div className="relative mt-1.5">
                            <input
                              type={showAdminPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              maxLength={128}
                              autoComplete="new-password"
                              value={adminPassword}
                              onChange={(e) => setAdminPassword(e.target.value)}
                              placeholder="Minimal 8 karakter"
                              className="w-full rounded-lg border border-stone-300 px-3 py-2 pr-10 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label={showAdminPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                              onClick={() => setShowAdminPassword((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800"
                            >
                              {showAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-stone-700">
                            Konfirmasi Kata Sandi
                          </label>
                          <input
                            type={showAdminPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            maxLength={128}
                            autoComplete="new-password"
                            value={adminConfirmPassword}
                            onChange={(e) => setAdminConfirmPassword(e.target.value)}
                            placeholder="Ulangi kata sandi"
                            className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={adminSubmitting}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                      >
                        {adminSubmitting ? 'Mengaktifkan...' : 'Aktifkan & Masuk Dasbor Admin'}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={(e) => void handleAdminLogin(e)} className="mt-6 space-y-4">
                      <div className="flex items-start gap-2.5 rounded-lg border border-stone-200 bg-[#F9F8F6] p-3.5 text-xs text-stone-700">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" />
                        <div className="leading-relaxed">
                          {adminStatus.envConfigured ? (
                            'Masuk menggunakan passcode Admin yang dikonfigurasi pada secret server (ADMIN_PASSCODE), atau gunakan tombol Google di bawah dengan akun karyawan Admin terdaftar.'
                          ) : (
                            <>
                              Masuk dengan email dan kata sandi Admin yang telah diaktifkan. Jika lupa sandi Admin, gunakan tombol Google di bawah dengan akun <span className="font-mono">karyamawan@gmail.com</span> atau atur ulang <span className="font-mono">ADMIN_PASSCODE</span> pada Settings → Secrets server.
                            </>
                          )}
                        </div>
                      </div>

                      {!adminStatus.envConfigured && (
                        <div>
                          <label className="block text-xs font-medium text-stone-700">
                            Email Admin
                          </label>
                          <input
                            type="email"
                            required
                            autoComplete="email"
                            value={adminEmail}
                            onChange={(e) => setAdminEmail(e.target.value)}
                            placeholder="admin@lokalhpp.id"
                            className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-stone-700">
                          {adminStatus.envConfigured ? 'Passcode Admin' : 'Kata Sandi Admin'}
                        </label>
                        <div className="relative mt-1.5">
                          <input
                            type={showAdminPassword ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={adminPassword}
                            onChange={(e) => setAdminPassword(e.target.value)}
                            placeholder={adminStatus.envConfigured ? 'Masukkan passcode Admin' : 'Masukkan kata sandi Admin'}
                            className="w-full rounded-lg border border-stone-300 px-3 py-2.5 pr-10 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label={showAdminPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                            onClick={() => setShowAdminPassword((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800"
                          >
                            {showAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={adminSubmitting}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                      >
                        {adminSubmitting ? 'Memverifikasi...' : 'Masuk Dasbor Admin'}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </form>
                  )}

                  {/* Divider + Google Sign-In */}
                  <div className="my-6 flex items-center gap-3">
                    <div className="h-px flex-1 bg-stone-200" />
                    <span className="text-xs text-stone-400">atau</span>
                    <div className="h-px flex-1 bg-stone-200" />
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleGoogleLogin()}
                    disabled={googleLoading}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50 transition-colors"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    {googleLoading ? 'Menghubungkan ke Google...' : 'Lanjutkan dengan Google'}
                  </button>
                </>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
