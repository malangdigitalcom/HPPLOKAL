import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithPopup, type User as FirebaseUser } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { Role, User } from '../../shared/types';
import { Navbar } from '../components/Navbar';
import { apiRequest } from '../lib/api';
import { auth, googleProvider } from '../lib/firebase';
import { fetchFirebaseUserProfile, saveFirebaseUserProfile } from '../lib/firestoreService';

interface AdminStatus {
  envConfigured: boolean;
  claimed: boolean;
}

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({ envConfigured: false, claimed: false });

  // Admin Claim / Login state
  const [adminNama, setAdminNama] = useState('Admin Kurasi LokalHPP');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Google Auth fallback for Firestore Admin
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);
  const [profileNama, setProfileNama] = useState('');
  const [profileKota, setProfileKota] = useState('Bandung');
  const [profileSubmitting, setProfileSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function init() {
      await auth.authStateReady();
      if (!active) return;

      if (auth.currentUser) {
        try {
          const existing = await fetchFirebaseUserProfile(auth.currentUser.uid);
          if (!active) return;
          if (existing?.role === 'admin') {
            navigate('/dashboard/admin', { replace: true });
            return;
          }
        } catch {
          // Stay on page
        }
      }

      try {
        const sessionRes = await apiRequest<User>('/api/auth/session');
        if (active && sessionRes.ok && sessionRes.user?.role === 'admin') {
          navigate('/dashboard/admin', { replace: true });
          return;
        }
      } catch {
        // Not signed in
      }

      try {
        const statusRes = await apiRequest<AdminStatus>('/api/auth/admin-status');
        if (active && statusRes.ok && statusRes.data) {
          setAdminStatus(statusRes.data);
        }
      } catch {
        // Default status
      }

      if (active) {
        setCheckingAuth(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [navigate]);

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

    setSubmitting(true);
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
      setSubmitting(false);
      return;
    }

    navigate('/dashboard/admin', { replace: true });
  }

  async function handleAdminLogin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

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
      setSubmitting(false);
      return;
    }

    navigate('/dashboard/admin', { replace: true });
  }

  async function handleGoogleAdminLogin() {
    setGoogleLoading(true);
    setErrorMsg(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const existing = await fetchFirebaseUserProfile(cred.user.uid);
      if (existing) {
        if (existing.role !== 'admin') {
          await auth.signOut();
          setErrorMsg('Akun Google tersebut bukan akun Admin terdaftar.');
          return;
        }
        navigate('/dashboard/admin', { replace: true });
        return;
      }
      setGoogleUser(cred.user);
      setProfileNama(cred.user.displayName ?? 'Admin Kurasi LokalHPP');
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

  async function handleCompleteAdminGoogleProfile(e: FormEvent) {
    e.preventDefault();
    if (!googleUser) return;
    setProfileSubmitting(true);
    setErrorMsg(null);
    try {
      const saved = await saveFirebaseUserProfile({
        uid: googleUser.uid,
        email: googleUser.email ?? '',
        nama: profileNama,
        role: 'admin' as Role,
        kota: profileKota,
      });
      navigate(`/dashboard/${saved.role}`, { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan profil Admin ke Firestore.'
      );
      setProfileSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-800">
          <Lock className="h-3.5 w-3.5" />
          <span>Portal Pengelola Terbatas</span>
        </div>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
          Masuk Dasbor Admin
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Halaman khusus pengelola untuk kurasi katalog supplier, verifikasi transfer, dan penerbitan Purchase Order.
        </p>

        {errorMsg && (
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>{errorMsg}</div>
          </div>
        )}

        <section className="mt-6 rounded-xl border border-stone-200 bg-white p-6 sm:p-7">
          {checkingAuth ? (
            <div className="h-56 rounded-lg bg-stone-100 animate-pulse" />
          ) : needsProfileSetup && googleUser ? (
            <form onSubmit={(e) => void handleCompleteAdminGoogleProfile(e)} className="space-y-4">
              <div className="flex items-center gap-2.5 border-b border-stone-200 pb-4">
                <UserCheck className="h-5 w-5 text-emerald-800" />
                <div>
                  <h2 className="font-display text-base font-semibold text-stone-900">
                    Lengkapi Profil Admin Google
                  </h2>
                  <p className="text-xs text-stone-500">{googleUser.email}</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700">Nama Admin</label>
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

              <div>
                <label className="block text-xs font-medium text-stone-700">Kota</label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={profileKota}
                  onChange={(e) => setProfileKota(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={profileSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                {profileSubmitting ? 'Menyimpan...' : 'Simpan & Masuk Dasbor Admin'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <>
              {!adminStatus.envConfigured && !adminStatus.claimed ? (
                <form onSubmit={(e) => void handleAdminClaim(e)} className="space-y-4">
                  <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" />
                    <div className="leading-relaxed">
                      <strong className="font-semibold">Aktivasi Admin Pertama Kali:</strong> Tetapkan email dan kata sandi Admin utama untuk mengunci akses pengelola.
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
                    <label className="block text-xs font-medium text-stone-700">Email Admin</label>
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
                        Kata Sandi (Min. 8 huruf & angka)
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
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                  >
                    {submitting ? 'Mengaktifkan...' : 'Aktifkan & Masuk Dasbor Admin'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleAdminLogin(e)} className="space-y-4">
                  <div className="flex items-start gap-2.5 rounded-lg border border-stone-200 bg-[#F9F8F6] p-3.5 text-xs text-stone-700">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" />
                    <div className="leading-relaxed">
                      {adminStatus.envConfigured
                        ? 'Masuk menggunakan passcode Admin yang dikonfigurasi di server, atau gunakan tombol Google di bawah dengan akun Admin terdaftar.'
                        : 'Masuk dengan email dan kata sandi Admin yang telah diaktifkan, atau atur ADMIN_PASSCODE di Settings → Secrets jika perlu memulihkan akses.'}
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
                        placeholder={
                          adminStatus.envConfigured
                            ? 'Masukkan passcode Admin'
                            : 'Masukkan kata sandi Admin'
                        }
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
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                  >
                    {submitting ? 'Memverifikasi...' : 'Masuk Dasbor Admin'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )}

              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-stone-200" />
                <span className="text-xs text-stone-400">atau</span>
                <div className="h-px flex-1 bg-stone-200" />
              </div>

              <button
                type="button"
                onClick={() => void handleGoogleAdminLogin()}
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
                {googleLoading ? 'Menghubungkan ke Google...' : 'Masuk Admin dengan Google'}
              </button>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
