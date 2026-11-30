import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { signInWithPopup, type User as FirebaseUser } from 'firebase/auth';
import { AlertCircle, ArrowRight, Database, ShieldAlert, UserPlus } from 'lucide-react';
import type { Role, User } from '../../shared/types';
import { Navbar } from '../components/Navbar';
import { apiRequest } from '../lib/api';
import { auth, googleProvider } from '../lib/firebase';
import { fetchFirebaseUserProfile, saveFirebaseUserProfile } from '../lib/firestoreService';

const ROLE_GROUP_INFO: Record<Role, { judul: string; keterangan: string }> = {
  umkm: {
    judul: 'Pelaku UMKM / Pemilik Usaha',
    keterangan: 'Hitung HPP resep secara privat dan gabung patungan kuota bahan grosir.',
  },
  supplier: {
    judul: 'Supplier Lokal',
    keterangan: 'Ajukan katalog bahan grosir dan pantau PO resmi bertanda tangan.',
  },
  admin: {
    judul: 'Admin Kurasi Platform',
    keterangan: 'Setujui katalog supplier, pantau kuota 100%, dan terbitkan PO gabungan.',
  },
};

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Firebase Google Auth state
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Shared custom / onboarding form state
  const [customNama, setCustomNama] = useState('');
  const [customRole, setCustomRole] = useState<Role>('umkm');
  const [customKota, setCustomKota] = useState('');
  const [customWhatsapp, setCustomWhatsapp] = useState('');
  const [customSubmitting, setCustomSubmitting] = useState(false);

  const unauthorizedReason = searchParams.get('reason') === 'unauthorized';

  useEffect(() => {
    let active = true;
    async function init() {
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
          setCustomNama(auth.currentUser.displayName ?? '');
          if (auth.currentUser.email?.toLowerCase() === 'karyamawan@gmail.com') {
            setCustomRole('admin');
          }
          setNeedsProfileSetup(true);
        } catch {
          // Allow user to retry or use quick login
        }
      }

      const res = await apiRequest<User[]>('/api/auth/demo-users');
      if (!active) return;
      if (res.ok && Array.isArray(res.users)) {
        setUsers(res.users);
      }
      setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [navigate]);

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
      setCustomNama(cred.user.displayName ?? '');
      if (cred.user.email?.toLowerCase() === 'karyamawan@gmail.com') {
        setCustomRole('admin');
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
    setCustomSubmitting(true);
    setErrorMsg(null);
    try {
      const saved = await saveFirebaseUserProfile({
        uid: googleUser.uid,
        email: googleUser.email ?? '',
        nama: customNama,
        role: customRole,
        kota: customKota,
        whatsapp: customRole === 'supplier' ? customWhatsapp : undefined,
      });
      navigate(`/dashboard/${saved.role}`, { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan profil ke Firestore.'
      );
      setCustomSubmitting(false);
    }
  }

  async function handleCustomLogin(e: FormEvent) {
    e.preventDefault();
    setCustomSubmitting(true);
    setErrorMsg(null);

    if (auth.currentUser) {
      await auth.signOut();
    }

    const res = await apiRequest<User>('/api/auth/custom-login', {
      method: 'POST',
      body: JSON.stringify({
        nama: customNama,
        role: customRole,
        kota: customKota,
        whatsapp: customRole === 'supplier' ? customWhatsapp : undefined,
      }),
    });

    if (!res.ok || !res.user) {
      setErrorMsg(res.message ?? 'Gagal masuk ke dasbor.');
      setCustomSubmitting(false);
      return;
    }

    navigate(`/dashboard/${res.user.role}`, { replace: true });
  }

  async function handleDemoLogin(demoUserId: string) {
    setSubmittingId(demoUserId);
    setErrorMsg(null);

    if (auth.currentUser) {
      await auth.signOut();
    }

    const res = await apiRequest<User>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ demoUserId }),
    });

    if (!res.ok || !res.user) {
      setErrorMsg(res.message ?? 'Login gagal.');
      setSubmittingId(null);
      return;
    }

    navigate(`/dashboard/${res.user.role}`, { replace: true });
  }

  const rolesOrder: Role[] = ['umkm', 'supplier', 'admin'];
  const isAdminGoogleEmail = googleUser?.email?.toLowerCase() === 'karyamawan@gmail.com';

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-stone-900">
            Masuk ke Dasbor LokalHPP
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            Masuk dengan akun Google Anda untuk menyimpan resep, katalog, dan patungan kuota secara permanen di database Cloud Firestore, atau gunakan mode cepat di bawah.
          </p>
        </div>

        {unauthorizedReason && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              Sesi Anda telah berakhir atau belum masuk. Silakan masuk kembali di bawah ini.
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>{errorMsg}</div>
          </div>
        )}

        {/* Section 1: Google Sign-In + Firestore Persistence */}
        <section className="mt-8 rounded-xl border border-emerald-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
            <div className="flex items-center gap-2.5">
              <Database className="h-5 w-5 text-emerald-800" />
              <div>
                <h2 className="font-display text-lg font-semibold text-stone-900">
                  Masuk dengan Google (Database Firestore)
                </h2>
                <p className="text-xs text-stone-500">
                  Data resep, katalog, kuota, dan PO tersimpan permanen di Cloud Firestore.
                </p>
              </div>
            </div>

            {!needsProfileSetup && (
              <button
                type="button"
                onClick={() => void handleGoogleLogin()}
                disabled={googleLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {googleLoading ? 'Menghubungkan...' : 'Masuk dengan Google'}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>

          {needsProfileSetup && googleUser ? (
            <form
              onSubmit={(e) => void handleCompleteGoogleProfile(e)}
              className="mt-5 grid gap-4 sm:grid-cols-12"
            >
              <div className="sm:col-span-12 text-xs text-stone-600">
                Terhubung sebagai <strong className="text-stone-900">{googleUser.email}</strong>. Lengkapi profil usaha Anda untuk pertama kali:
              </div>
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-stone-700">
                  Nama Usaha / Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={customNama}
                  onChange={(e) => setCustomNama(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-stone-700">Peran Dasbor</label>
                <select
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value as Role)}
                  className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                >
                  <option value="umkm">UMKM / Pemilik Usaha</option>
                  <option value="supplier">Supplier Lokal</option>
                  {isAdminGoogleEmail && <option value="admin">Admin Platform</option>}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-stone-700">Kota</label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={customKota}
                  onChange={(e) => setCustomKota(e.target.value)}
                  placeholder="Bandung"
                  className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              {customRole === 'supplier' && (
                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-stone-700">
                    Nomor WhatsApp Supplier (Opsional, diawali 62)
                  </label>
                  <input
                    type="text"
                    value={customWhatsapp}
                    onChange={(e) => setCustomWhatsapp(e.target.value)}
                    placeholder="6281234567890"
                    className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              )}

              <div className="sm:col-span-12 flex items-center justify-end gap-3 pt-1">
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
                  disabled={customSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {customSubmitting ? 'Menyimpan...' : 'Simpan Profil & Masuk Dasbor'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          ) : (
            <p className="mt-3 text-xs text-stone-600">
              Cocok untuk penggunaan nyata dan penyimpanan persisten lintas sesi maupun perangkat.
            </p>
          )}
        </section>

        {/* Section 2: Quick Custom Login without Google */}
        {!needsProfileSetup && (
          <section className="mt-6 rounded-xl border border-stone-200 bg-white p-6">
            <div className="flex items-center gap-2.5 border-b border-stone-200 pb-4">
              <UserPlus className="h-5 w-5 text-stone-700" />
              <div>
                <h2 className="font-display text-lg font-semibold text-stone-900">
                  Masuk Cepat Tanpa Google (Mode Sesi Lokal)
                </h2>
                <p className="text-xs text-stone-500">
                  Buat akun cepat untuk langsung mencoba alur UMKM, Supplier, atau Admin.
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleCustomLogin(e)} className="mt-5 grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-stone-700">
                  Nama Usaha / Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={customNama}
                  onChange={(e) => setCustomNama(e.target.value)}
                  placeholder="Contoh: Kopi Malam Nusantara"
                  className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-stone-700">Peran Dasbor</label>
                <select
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value as Role)}
                  className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                >
                  <option value="umkm">UMKM / Pemilik Usaha</option>
                  <option value="supplier">Supplier Lokal</option>
                  <option value="admin">Admin Kurasi</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-stone-700">Kota (Opsional)</label>
                <input
                  type="text"
                  maxLength={40}
                  value={customKota}
                  onChange={(e) => setCustomKota(e.target.value)}
                  placeholder="Mis. Bandung"
                  className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              {customRole === 'supplier' && (
                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-stone-700">
                    Nomor WhatsApp Supplier (Opsional, diawali 62)
                  </label>
                  <input
                    type="text"
                    value={customWhatsapp}
                    onChange={(e) => setCustomWhatsapp(e.target.value)}
                    placeholder="6281234567890"
                    className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              )}

              <div className="sm:col-span-12 flex flex-wrap items-center justify-end gap-3 pt-1">
                <button
                  type="submit"
                  disabled={customSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50 transition-colors"
                >
                  {customSubmitting ? 'Membuka Dasbor...' : 'Masuk ke Dasbor Saya'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Section 3: Akun Demo Siap Pakai */}
        <div className="mt-10">
          <div className="rounded-xl border border-stone-200 bg-white p-4 text-xs leading-relaxed text-stone-600">
            <strong className="text-stone-900">Akun Demo Cepat:</strong> Gunakan salah satu akun di bawah ini untuk mencoba contoh resep, katalog pending, dan patungan kuota yang sudah terisi.
          </div>

          {loading ? (
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-52 rounded-xl border border-stone-200 bg-white p-5 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="mt-8 space-y-8">
              {rolesOrder.map((role) => {
                const info = ROLE_GROUP_INFO[role];
                const roleUsers = users.filter((u) => u.role === role);
                if (roleUsers.length === 0) return null;
                return (
                  <section key={role}>
                    <div className="border-b border-stone-200 pb-2">
                      <h2 className="font-display text-lg font-semibold text-stone-900">
                        {info.judul}
                      </h2>
                      <p className="text-xs text-stone-600">{info.keterangan}</p>
                    </div>

                    <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {roleUsers.map((u) => (
                        <div
                          key={u.id}
                          className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5"
                        >
                          <div>
                            <div className="text-xs font-mono text-stone-500">
                              {u.id} · {u.kota}
                            </div>
                            <h3 className="mt-1.5 font-display text-base font-semibold text-stone-900">
                              {u.nama}
                            </h3>
                            <p className="mt-1 text-xs leading-relaxed text-stone-600">
                              {u.tagline}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleDemoLogin(u.id)}
                            disabled={submittingId !== null}
                            className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-800 bg-white px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50 transition-colors"
                          >
                            {submittingId === u.id ? 'Membuat Sesi...' : `Masuk sebagai ${u.role.toUpperCase()}`}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
