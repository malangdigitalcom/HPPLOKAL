import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, FileSignature, Plus, Store } from 'lucide-react';
import { formatRupiah } from '../../shared/hpp';
import type { Katalog, PurchaseOrder, SupplierPoolingView, User } from '../../shared/types';
import { DashboardLayout } from '../components/DashboardLayout';
import { apiRequest } from '../lib/api';
import { auth } from '../lib/firebase';
import { seedSupplierDummyKatalog } from '../lib/firestoreService';

export function SupplierDashboard() {
  const [katalogList, setKatalogList] = useState<Katalog[]>([]);
  const [poolingList, setPoolingList] = useState<SupplierPoolingView[]>([]);
  const [poList, setPoList] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const [namaBahan, setNamaBahan] = useState('');
  const [hargaPasarPerKg, setHargaPasarPerKg] = useState('');
  const [hargaGrosirPerKg, setHargaGrosirPerKg] = useState('');
  const [minKuotaKg, setMinKuotaKg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [resKat, resPool, resPo] = await Promise.all([
      apiRequest<Katalog[]>('/api/katalog'),
      apiRequest<SupplierPoolingView[]>('/api/pooling'),
      apiRequest<PurchaseOrder[]>('/api/po'),
    ]);

    if (resKat.ok && Array.isArray(resKat.data)) {
      setKatalogList(resKat.data);
    }
    if (resPool.ok && Array.isArray(resPool.data)) {
      setPoolingList(resPool.data);
    }
    if (resPo.ok && Array.isArray(resPo.data)) {
      setPoList(resPo.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateKatalog(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    const res = await apiRequest<Katalog>('/api/katalog', {
      method: 'POST',
      body: JSON.stringify({
        namaBahan,
        hargaPasarPerKg: Number(hargaPasarPerKg),
        hargaGrosirPerKg: Number(hargaGrosirPerKg),
        minKuotaKg: Number(minKuotaKg),
      }),
    });

    if (res.ok) {
      setFeedback({ ok: true, text: res.message ?? 'Katalog berhasil ditambahkan.' });
      setNamaBahan('');
      setHargaPasarPerKg('');
      setHargaGrosirPerKg('');
      setMinKuotaKg('');
      await loadData();
    } else {
      setFeedback({ ok: false, text: res.message ?? 'Gagal menambahkan katalog.' });
    }
    setSubmitting(false);
  }

  async function handleSeedSupplier(user: User) {
    const res = await seedSupplierDummyKatalog(user);
    setFeedback({ ok: res.ok, text: res.message });
    await loadData();
  }

  return (
    <DashboardLayout
      requiredRole="supplier"
      pageTitle="Katalog Grosir & Purchase Order Masuk"
      breadcrumb="Dasbor / Supplier"
    >
      {(user) => (
        <div className="space-y-6">
          {auth.currentUser && katalogList.length === 0 && !loading && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
              <div>
                Akun Supplier Firestore Anda belum memiliki katalog produk. Isi 2 contoh katalog bahan grosir dalam satu klik.
              </div>
              <button
                type="button"
                onClick={() => void handleSeedSupplier(user)}
                className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap"
              >
                Isi Contoh Katalog Supplier
              </button>
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Form Tambah Katalog */}
            <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6 lg:col-span-5">
              <div className="flex items-center gap-2.5 border-b border-stone-200 pb-4">
                <Plus className="h-5 w-5 text-emerald-800" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-stone-900">
                    Ajukan Katalog Baru
                  </h2>
                  <p className="text-xs text-stone-500">
                    Produk baru berstatus pending hingga disetujui Admin.
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void handleCreateKatalog(e)} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Nama Bahan</label>
                  <input
                    type="text"
                    required
                    value={namaBahan}
                    onChange={(e) => setNamaBahan(e.target.value)}
                    placeholder="Contoh: Tepung Mocaf Lokal"
                    className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      Harga Pasar / kg (Rp)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={hargaPasarPerKg}
                      onChange={(e) => setHargaPasarPerKg(e.target.value)}
                      placeholder="32000"
                      className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm tabular-nums text-stone-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      Harga Grosir / kg (Rp)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={hargaGrosirPerKg}
                      onChange={(e) => setHargaGrosirPerKg(e.target.value)}
                      placeholder="24000"
                      className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm tabular-nums text-stone-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Minimal Kuota Grosir (kg)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={minKuotaKg}
                    onChange={(e) => setMinKuotaKg(e.target.value)}
                    placeholder="50"
                    className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm tabular-nums text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                {feedback && (
                  <div
                    className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                      feedback.ok
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'border-rose-300 bg-rose-50 text-rose-900'
                    }`}
                  >
                    {feedback.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                >
                  {submitting ? 'Mengirim...' : 'Simpan Katalog (Pending)'}
                </button>
              </form>
            </section>

            {/* Daftar Katalog Milik Sendiri */}
            <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6 lg:col-span-7">
              <div className="flex items-center gap-2.5 border-b border-stone-200 pb-4">
                <Store className="h-5 w-5 text-emerald-800" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-stone-900">
                    Katalog Milik Anda
                  </h2>
                  <p className="text-xs text-stone-500">
                    Hanya menampilkan produk Anda sendiri beserta total progres kuota (tanpa identitas UMKM).
                  </p>
                </div>
              </div>

              {loading ? (
                <div className="mt-4 h-40 rounded-lg bg-stone-100 animate-pulse" />
              ) : katalogList.length === 0 ? (
                <p className="mt-6 text-sm text-stone-500">
                  Anda belum memiliki katalog bahan. Tambahkan produk pertama di formulir sebelah kiri.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-stone-200 text-xs text-stone-500">
                      <tr>
                        <th className="py-2.5 pr-3">Bahan</th>
                        <th className="py-2.5 px-3 text-right">Pasar</th>
                        <th className="py-2.5 px-3 text-right">Grosir</th>
                        <th className="py-2.5 px-3 text-right">Progres Kuota</th>
                        <th className="py-2.5 pl-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {katalogList.map((item) => {
                        const pool = poolingList.find((p) => p.katalogId === item.id);
                        return (
                          <tr key={item.id}>
                            <td className="py-3 pr-3 font-medium text-stone-900">
                              {item.namaBahan}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-600">
                              {formatRupiah(item.hargaPasarPerKg)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-emerald-800">
                              {formatRupiah(item.hargaGrosirPerKg)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-700">
                              {pool ? `${pool.totalKg}/${item.minKuotaKg} kg` : `0/${item.minKuotaKg} kg`}
                            </td>
                            <td className="py-3 pl-3 text-right font-mono text-xs">
                              {item.status === 'approved' ? (
                                <span className="font-semibold text-emerald-800">DISETUJUI</span>
                              ) : (
                                <span className="font-semibold text-amber-700">PENDING</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Purchase Orders Milik Supplier */}
          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-stone-200 pb-4">
              <FileSignature className="h-5 w-5 text-emerald-800" />
              <div>
                <h2 className="font-display text-lg font-semibold text-stone-900">
                  Purchase Order Gabungan Masuk
                </h2>
                <p className="text-xs text-stone-500">
                  PO bertanda tangan HMAC-SHA256 yang diterbitkan Admin khusus untuk supplier Anda.
                </p>
              </div>
            </div>

            {poList.length === 0 ? (
              <p className="mt-5 text-sm text-stone-500">
                Belum ada PO yang diterbitkan untuk katalog Anda. PO akan muncul otomatis setelah kuota mencapai 100% dan diterbitkan oleh Admin.
              </p>
            ) : (
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {poList.map((po) => {
                  const verifyQuery = new URLSearchParams({
                    idPo: po.idPo,
                    supplierId: po.supplierId,
                    namaBahan: po.namaBahan,
                    totalKg: String(po.totalKg),
                    hargaGrosirPerKg: String(po.hargaGrosirPerKg),
                    timestamp: po.timestamp,
                    signature: po.signature,
                  }).toString();

                  return (
                    <div
                      key={po.idPo}
                      className="rounded-xl border border-stone-200 bg-[#F9F8F6] p-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-mono text-xs font-semibold text-emerald-800">
                            {po.idPo} · PO TERBIT
                          </div>
                          <h3 className="mt-1 font-display text-base font-semibold text-stone-900">
                            {po.namaBahan}
                          </h3>
                        </div>
                        <div className="text-right font-mono text-sm font-bold tabular-nums text-stone-900">
                          {po.totalKg} kg
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-stone-200 pt-3 text-xs">
                        <div>
                          <span className="text-stone-500">Harga Grosir:</span>
                          <div className="font-mono font-medium tabular-nums text-stone-900">
                            {formatRupiah(po.hargaGrosirPerKg)}/kg
                          </div>
                        </div>
                        <div>
                          <span className="text-stone-500">Total Nilai PO:</span>
                          <div className="font-mono font-semibold tabular-nums text-emerald-800">
                            {formatRupiah(po.totalKg * po.hargaGrosirPerKg)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 border-t border-stone-200 pt-3">
                        <div className="text-[11px] text-stone-500">Timestamp: {po.timestamp}</div>
                        <div className="mt-1 break-all font-mono text-[11px] text-stone-700">
                          Signature: {po.signature}
                        </div>
                      </div>

                      <div className="mt-4 flex justify-end">
                        <Link
                          to={`/verifikasi?${verifyQuery}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50 transition-colors"
                        >
                          Uji di Halaman Verifikasi
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}
