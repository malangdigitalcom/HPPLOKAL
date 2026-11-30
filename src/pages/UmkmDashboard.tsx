import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Calculator, Plus, Save, ShoppingBag, Trash2 } from 'lucide-react';
import { calculateHpp, formatAngka, formatRupiah } from '../../shared/hpp';
import type { BahanResep, Katalog, Resep, UmkmPoolingView, User } from '../../shared/types';
import { DashboardLayout } from '../components/DashboardLayout';
import { apiRequest } from '../lib/api';
import { auth } from '../lib/firebase';
import { seedUmkmDummyResep } from '../lib/firestoreService';

function createEmptyBahan(): BahanResep {
  return {
    id: `tmp-${Math.random().toString(36).slice(2, 8)}`,
    nama: '',
    takaranGram: 500,
    hargaEceranPerKg: 50000,
  };
}

export function UmkmDashboard() {
  const [resepList, setResepList] = useState<Resep[]>([]);
  const [katalogList, setKatalogList] = useState<Katalog[]>([]);
  const [poolingList, setPoolingList] = useState<UmkmPoolingView[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // Active calculator state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [namaProduk, setNamaProduk] = useState('');
  const [jumlahUnit, setJumlahUnit] = useState<number>(100);
  const [hargaJualPerUnit, setHargaJualPerUnit] = useState<number>(18000);
  const [bahanList, setBahanList] = useState<BahanResep[]>([createEmptyBahan()]);
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingResep, setSavingResep] = useState(false);

  // Quota join state per katalogId
  const [kgInputs, setKgInputs] = useState<Record<string, string>>({});
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [joinFeedback, setJoinFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const selectResepIntoEditor = useCallback((r: Resep) => {
    setEditingId(r.id);
    setNamaProduk(r.namaProduk);
    setJumlahUnit(r.jumlahUnit);
    setHargaJualPerUnit(r.hargaJualPerUnit);
    setBahanList(r.bahan.map((b) => ({ ...b })));
    setSaveFeedback(null);
  }, []);

  const loadAllData = useCallback(async () => {
    setLoadingData(true);
    const [resResep, resKat, resPool] = await Promise.all([
      apiRequest<Resep[]>('/api/resep'),
      apiRequest<Katalog[]>('/api/katalog'),
      apiRequest<UmkmPoolingView[]>('/api/pooling'),
    ]);

    if (resKat.ok && Array.isArray(resKat.data)) {
      setKatalogList(resKat.data);
    }
    if (resPool.ok && Array.isArray(resPool.data)) {
      setPoolingList(resPool.data);
      setKgInputs((prev) => {
        const next = { ...prev };
        for (const p of resPool.data!) {
          if (next[p.katalogId] === undefined) {
            next[p.katalogId] = p.sisaKg > 0 ? String(Math.min(10, p.sisaKg)) : '1';
          }
        }
        return next;
      });
    }
    if (resResep.ok && Array.isArray(resResep.data)) {
      setResepList(resResep.data);
      if (resResep.data.length > 0 && !editingId) {
        selectResepIntoEditor(resResep.data[0]);
      }
    }
    setLoadingData(false);
  }, [editingId, selectResepIntoEditor]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  const hasilHpp = useMemo(
    () =>
      calculateHpp(
        bahanList,
        jumlahUnit,
        hargaJualPerUnit,
        katalogList,
        poolingList
      ),
    [bahanList, jumlahUnit, hargaJualPerUnit, katalogList, poolingList]
  );

  function startNewResep() {
    setEditingId(undefined);
    setNamaProduk('Produk Baru');
    setJumlahUnit(50);
    setHargaJualPerUnit(20000);
    setBahanList([createEmptyBahan()]);
    setSaveFeedback(null);
  }

  function updateBahan(index: number, patch: Partial<BahanResep>) {
    setBahanList((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  }

  function handleSelectKatalogForBahan(index: number, katalogId: string) {
    const selectedKat = katalogList.find((k) => k.id === katalogId);
    setBahanList((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (!selectedKat) {
          return { ...item, katalogId: undefined };
        }
        return {
          ...item,
          katalogId: selectedKat.id,
          nama: item.nama.trim() ? item.nama : selectedKat.namaBahan,
          hargaEceranPerKg: selectedKat.hargaPasarPerKg,
        };
      })
    );
  }

  async function handleSaveResep(e: FormEvent) {
    e.preventDefault();
    setSavingResep(true);
    setSaveFeedback(null);

    const payload = {
      namaProduk,
      jumlahUnit: Math.round(jumlahUnit),
      hargaJualPerUnit: Math.round(hargaJualPerUnit),
      bahan: bahanList,
    };

    const res = editingId
      ? await apiRequest<Resep>(`/api/resep/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
      : await apiRequest<Resep>('/api/resep', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

    if (res.ok && res.data) {
      setSaveFeedback({ ok: true, text: res.message ?? 'Resep tersimpan.' });
      setEditingId(res.data.id);
      const listRes = await apiRequest<Resep[]>('/api/resep');
      if (listRes.ok && Array.isArray(listRes.data)) {
        setResepList(listRes.data);
      }
    } else {
      setSaveFeedback({ ok: false, text: res.message ?? 'Gagal menyimpan resep.' });
    }
    setSavingResep(false);
  }

  async function handleJoinQuota(katalogId: string) {
    setJoiningId(katalogId);
    setJoinFeedback(null);

    const kgValue = Number(kgInputs[katalogId] ?? 0);
    const res = await apiRequest<UmkmPoolingView>(`/api/pooling/${katalogId}/join`, {
      method: 'POST',
      body: JSON.stringify({ kg: kgValue }),
    });

    if (res.ok && res.data) {
      setJoinFeedback({ ok: true, text: res.message ?? 'Berhasil bergabung kuota.' });
      const poolRes = await apiRequest<UmkmPoolingView[]>('/api/pooling');
      if (poolRes.ok && Array.isArray(poolRes.data)) {
        setPoolingList(poolRes.data);
      }
    } else {
      setJoinFeedback({ ok: false, text: res.message ?? 'Gagal bergabung kuota.' });
    }
    setJoiningId(null);
  }

  async function handleSeedUmkm(user: User) {
    const res = await seedUmkmDummyResep(user);
    setSaveFeedback({ ok: res.ok, text: res.message });
    await loadAllData();
  }

  return (
    <DashboardLayout
      requiredRole="umkm"
      pageTitle="Kalkulator HPP Privat & Patungan Kuota"
      breadcrumb="Dasbor / UMKM"
    >
      {(user) => (
        <div className="space-y-6">
          {auth.currentUser && resepList.length === 0 && !loadingData && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
              <div>
                Belum ada resep tersimpan di akun UMKM Firestore Anda. Isi 2 contoh resep produksi dalam satu klik untuk langsung mencoba kalkulator HPP.
              </div>
              <button
                type="button"
                onClick={() => void handleSeedUmkm(user)}
                className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap"
              >
                Isi Contoh Resep UMKM
              </button>
            </div>
          )}
          {/* Section 1: Kalkulator HPP Privat */}
          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
              <div className="flex items-center gap-2.5">
                <Calculator className="h-5 w-5 text-emerald-800" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-stone-900">
                    Kalkulator HPP Privat
                  </h2>
                  <p className="text-xs text-stone-500">
                    Resep dan takaran bahan hanya tersimpan dan terbaca untuk akun UMKM Anda.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {resepList.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => selectResepIntoEditor(r)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      editingId === r.id
                        ? 'border-emerald-800 bg-emerald-800 text-white'
                        : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    {r.namaProduk}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={startNewResep}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Resep Baru
                </button>
              </div>
            </div>

            {loadingData ? (
              <div className="mt-6 h-48 rounded-lg bg-stone-100 animate-pulse" />
            ) : (
              <div className="mt-6 grid gap-6 lg:grid-cols-12">
                <form onSubmit={(e) => void handleSaveResep(e)} className="space-y-5 lg:col-span-7">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium text-stone-700">
                        Nama Produk / Batch
                      </label>
                      <input
                        type="text"
                        required
                        value={namaProduk}
                        onChange={(e) => setNamaProduk(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700">
                        Jumlah Unit / Batch
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={jumlahUnit}
                        onChange={(e) => setJumlahUnit(Number(e.target.value))}
                        className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm tabular-nums text-stone-900 focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-stone-700">
                        Harga Jual per Unit (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={hargaJualPerUnit}
                        onChange={(e) => setHargaJualPerUnit(Number(e.target.value))}
                        className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm tabular-nums text-stone-900 focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-stone-700">Daftar Bahan Baku</span>
                      <button
                        type="button"
                        onClick={() => setBahanList((prev) => [...prev, createEmptyBahan()])}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:text-emerald-900"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Tambah Bahan
                      </button>
                    </div>

                    <div className="mt-2 space-y-3">
                      {bahanList.map((bahan, idx) => (
                        <div
                          key={bahan.id}
                          className="grid gap-2.5 rounded-lg border border-stone-200 bg-[#F9F8F6] p-3 sm:grid-cols-12"
                        >
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] text-stone-500">Nama Bahan</label>
                            <input
                              type="text"
                              required
                              value={bahan.nama}
                              onChange={(e) => updateBahan(idx, { nama: e.target.value })}
                              placeholder="Mis. Biji Kopi"
                              className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-emerald-800 focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-stone-500">Takaran (g)</label>
                            <input
                              type="number"
                              min={0}
                              required
                              value={bahan.takaranGram}
                              onChange={(e) =>
                                updateBahan(idx, { takaranGram: Number(e.target.value) })
                              }
                              className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-stone-900 focus:border-emerald-800 focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] text-stone-500">
                              Harga Eceran / kg
                            </label>
                            <input
                              type="number"
                              min={0}
                              required
                              value={bahan.hargaEceranPerKg}
                              onChange={(e) =>
                                updateBahan(idx, { hargaEceranPerKg: Number(e.target.value) })
                              }
                              className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-stone-900 focus:border-emerald-800 focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-3 flex items-end gap-1.5">
                            <div className="flex-1 min-w-0">
                              <label className="block text-[11px] text-stone-500">
                                Katalog Grosir
                              </label>
                              <select
                                value={bahan.katalogId ?? ''}
                                onChange={(e) => handleSelectKatalogForBahan(idx, e.target.value)}
                                className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-xs text-stone-900 focus:border-emerald-800 focus:outline-none"
                              >
                                <option value="">Eceran saja</option>
                                {katalogList.map((k) => (
                                  <option key={k.id} value={k.id}>
                                    {k.namaBahan} ({formatRupiah(k.hargaGrosirPerKg)}/kg)
                                  </option>
                                ))}
                              </select>
                            </div>
                            {bahanList.length > 1 && (
                              <button
                                type="button"
                                aria-label="Hapus bahan"
                                onClick={() =>
                                  setBahanList((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="rounded-md border border-stone-300 bg-white p-1.5 text-stone-500 hover:text-rose-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {saveFeedback && (
                    <div
                      className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                        saveFeedback.ok
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-rose-300 bg-rose-50 text-rose-900'
                      }`}
                    >
                      {saveFeedback.text}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingResep}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingResep ? 'Menyimpan...' : 'Simpan Resep Privat'}
                    </button>
                  </div>
                </form>

                {/* Live HPP Result Panel */}
                <div className="flex flex-col justify-between rounded-xl border border-stone-200 bg-[#F9F8F6] p-5 lg:col-span-5">
                  <div>
                    <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                      <span className="text-xs font-medium text-stone-600">
                        Hasil Perhitungan Instan
                      </span>
                      <span className="font-mono text-xs font-semibold text-emerald-800">
                        {hasilHpp.statusKeseluruhan === 'berlaku'
                          ? 'HPP BERLAKU (KUOTA PENUH)'
                          : hasilHpp.statusKeseluruhan === 'estimasi'
                            ? 'ESTIMASI HARGA GROSIR'
                            : 'HARGA ECERAN'}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-xs text-stone-500">HPP Eceran / Unit</div>
                        <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-stone-900">
                          {formatRupiah(hasilHpp.hppEceran)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-stone-500">
                          {hasilHpp.statusKeseluruhan === 'berlaku'
                            ? 'HPP Grosir Berlaku'
                            : 'Estimasi HPP Grosir'}
                        </div>
                        <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-800">
                          {formatRupiah(hasilHpp.hppGrosir)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-4 border-t border-stone-200 pt-4">
                      <div>
                        <div className="text-xs text-stone-500">Penghematan / Unit</div>
                        <div className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-800">
                          {formatRupiah(hasilHpp.penghematanPerUnit)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-stone-500">Hemat Total Batch</div>
                        <div className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-800">
                          {formatRupiah(hasilHpp.penghematanTotalBatch)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-3 border-t border-stone-200 pt-4 text-xs">
                      <div>
                        <div className="text-stone-500">Margin Eceran</div>
                        <div className="mt-1 font-mono font-semibold tabular-nums text-stone-900">
                          {formatAngka(hasilHpp.marginEceranPersen, 1)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-stone-500">Margin Grosir</div>
                        <div className="mt-1 font-mono font-semibold tabular-nums text-stone-900">
                          {formatAngka(hasilHpp.marginGrosirPersen, 1)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-stone-500">Kenaikan</div>
                        <div className="mt-1 font-mono font-semibold tabular-nums text-emerald-800">
                          +{formatAngka(hasilHpp.kenaikanMarginPoin, 2)} poin
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 border-t border-stone-200 pt-4">
                    <div className="text-xs font-medium text-stone-700">Status Sumber Harga Bahan</div>
                    <ul className="mt-2 space-y-1.5 text-xs text-stone-600">
                      {hasilHpp.rincian.map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-2">
                          <span className="truncate">{item.nama || 'Bahan tanpa nama'}</span>
                          <span className="font-mono text-[11px] shrink-0 text-stone-700">
                            {item.statusHarga === 'berlaku'
                              ? 'Grosir Berlaku'
                              : item.statusHarga === 'estimasi'
                                ? 'Estimasi Grosir'
                                : 'Eceran'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Section 2: Patungan Kuota Anonim */}
          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-emerald-800" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-stone-900">
                    Patungan Kuota Grosir Anonim
                  </h2>
                  <p className="text-xs text-stone-500">
                    Hanya menampilkan katalog yang disetujui Admin. Identitas UMKM peserta lain tidak dikirim oleh server.
                  </p>
                </div>
              </div>
            </div>

            {joinFeedback && (
              <div
                className={`mt-4 rounded-lg border px-4 py-3 text-xs ${
                  joinFeedback.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-rose-300 bg-rose-50 text-rose-900'
                }`}
              >
                {joinFeedback.text}
              </div>
            )}

            {poolingList.length === 0 ? (
              <p className="mt-6 text-sm text-stone-500">
                Belum ada katalog bahan yang disetujui Admin untuk patungan kuota.
              </p>
            ) : (
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {poolingList.map((pool) => {
                  const progressPct = Math.min(
                    100,
                    Math.round((pool.totalKg / pool.minKuotaKg) * 100)
                  );
                  const isFull = pool.status === 'penuh' || pool.status === 'po_terbit';

                  return (
                    <div
                      key={pool.katalogId}
                      className="flex flex-col justify-between rounded-xl border border-stone-200 bg-[#F9F8F6] p-5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-display text-base font-semibold text-stone-900">
                              {pool.namaBahan}
                            </h3>
                            <div className="mt-1 text-xs text-stone-600 tabular-nums">
                              Pasar {formatRupiah(pool.hargaPasarPerKg)}/kg ·{' '}
                              <span className="font-semibold text-emerald-800">
                                Grosir {formatRupiah(pool.hargaGrosirPerKg)}/kg
                              </span>
                            </div>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold shrink-0 ${
                              isFull ? 'text-emerald-800' : 'text-amber-700'
                            }`}
                          >
                            {pool.status === 'po_terbit'
                              ? 'PO TERBIT'
                              : pool.status === 'penuh'
                                ? 'KUOTA PENUH'
                                : 'TERBUKA'}
                          </span>
                        </div>

                        <div className="mt-4">
                          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                            <span className="text-stone-700">
                              Terkumpul {pool.totalKg}/{pool.minKuotaKg} kg ({progressPct}%)
                            </span>
                            <span className="text-stone-500">Sisa {pool.sisaKg} kg</span>
                          </div>
                          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-stone-200">
                            <div
                              className={`h-full transition-all duration-200 ${
                                isFull ? 'bg-emerald-700' : 'bg-amber-600'
                              }`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>

                        <div className="mt-3 text-xs text-stone-600 tabular-nums">
                          Kontribusi saya:{' '}
                          <strong className="font-mono text-stone-900">
                            {pool.kontribusiSaya} kg
                          </strong>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center gap-2 border-t border-stone-200 pt-4">
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, pool.sisaKg)}
                          step={1}
                          disabled={isFull || joiningId !== null}
                          value={kgInputs[pool.katalogId] ?? '1'}
                          onChange={(e) =>
                            setKgInputs((prev) => ({
                              ...prev,
                              [pool.katalogId]: e.target.value,
                            }))
                          }
                          aria-label={`Jumlah kg untuk ${pool.namaBahan}`}
                          className="w-24 rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-stone-900 disabled:bg-stone-100 focus:border-emerald-800 focus:outline-none"
                        />
                        <span className="text-xs text-stone-500">kg</span>
                        <button
                          type="button"
                          disabled={isFull || joiningId !== null}
                          onClick={() => void handleJoinQuota(pool.katalogId)}
                          className="ml-auto rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:bg-stone-300 disabled:text-stone-600 transition-colors whitespace-nowrap"
                        >
                          {joiningId === pool.katalogId
                            ? 'Memproses...'
                            : isFull
                              ? 'Kuota Penuh'
                              : 'Gabung Kuota'}
                        </button>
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
