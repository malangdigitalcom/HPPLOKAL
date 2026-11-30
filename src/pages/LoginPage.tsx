import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, ShieldAlert } from 'lucide-react';
import type { Role, User } from '../../shared/types';
import { Navbar } from '../components/Navbar';
import { apiRequest } from '../lib/api';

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

  const unauthorizedReason = searchParams.get('reason') === 'unauthorized';

  useEffect(() => {
    let active = true;
    async function loadDemoUsers() {
      const res = await apiRequest<User[]>('/api/auth/demo-users');
      if (!active) return;
      if (res.ok && Array.isArray(res.users)) {
        setUsers(res.users);
      } else {
        setErrorMsg('Gagal memuat daftar akun demo dari server.');
      }
      setLoading(false);
    }
    void loadDemoUsers();
    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(demoUserId: string) {
    setSubmittingId(demoUserId);
    setErrorMsg(null);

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

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-stone-900">
            Masuk ke Prototipe LokalHPP
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            Pilih salah satu akun demo terdaftar di bawah ini. Server akan menerbitkan cookie sesi HTTP-Only bertanda tangan HMAC-SHA256 sesuai peran akun tersebut.
          </p>
        </div>

        {unauthorizedReason && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              Sesi tidak ditemukan, kedaluwarsa, atau cookie telah dimodifikasi. Silakan masuk kembali menggunakan akun demo.
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>{errorMsg}</div>
          </div>
        )}

        <div className="mt-6 rounded-xl border border-stone-200 bg-white p-4 text-xs leading-relaxed text-stone-600">
          <strong className="text-stone-900">Catatan Prototipe:</strong> Akun demo cepat memungkinkan penguji berpindah peran (termasuk Admin) tanpa kata sandi. Jangan gunakan data produksi atau rahasia usaha asli di lingkungan prototipe Fase 1 ini.
        </div>

        {loading ? (
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-52 rounded-xl border border-stone-200 bg-white p-5 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="mt-8 space-y-8">
            {rolesOrder.map((role) => {
              const info = ROLE_GROUP_INFO[role];
              const roleUsers = users.filter((u) => u.role === role);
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
                          onClick={() => void handleLogin(u.id)}
                          disabled={submittingId !== null}
                          className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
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
      </main>
    </div>
  );
}
