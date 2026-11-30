import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ClipboardCheck, ExternalLink, FileSignature, MessageCircle, ShieldAlert } from 'lucide-react';
import { formatRupiah } from '../../shared/hpp';
import type {
  AdminPoolingView,
  Katalog,
  PurchaseOrder,
  SecurityLogEntry,
} from '../../shared/types';
import { DashboardLayout } from '../components/DashboardLayout';
import { apiRequest } from '../lib/api';

function buildWhatsappUrl(po: PurchaseOrder): string | null {
  if (!po.supplierWhatsapp) return null;
  const cleanNumber = po.supplierWhatsapp.replace(/\D/g, '');
  if (!cleanNumber) return null;

  const message = [
    `*PURCHASE ORDER RESMI LOKALHPP*`,
    `ID PO: ${po.idPo}`,
    `Supplier ID: ${po.supplierId}`,
    `Bahan: ${po.namaBahan}`,
    `Total Kuantitas: ${po.totalKg} kg`,
    `Harga Grosir: Rp ${po.hargaGrosirPerKg.toLocaleString('id-ID')}/kg`,
    `Total Nilai: Rp ${(po.totalKg * po.hargaGrosirPerKg).toLocaleString('id-ID')}`,
    `Timestamp: ${po.timestamp}`,
    `Signature HMAC-SHA256: ${po.signature}`,
  ].join('\n');

  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`;
}

export function AdminDashboard() {
  const [katalogList, setKatalogList] = useState<Katalog[]>([]);
  const [poolingList, setPoolingList] = useState<AdminPoolingView[]>([]);
  const [poList, setPoList] = useState<PurchaseOrder[]>([]);
  const [securityLogs, setSecurityLogs] = useState<SecurityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [issuingId, setIssuingId] = useState<string | null>(null);
  const [verifiedChecks, setVerifiedChecks] = useState<Record<string, boolean>>({});
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [resKat, resPool, resPo, resLog] = await Promise.all([
      apiRequest<Katalog[]>('/api/katalog'),
      apiRequest<AdminPoolingView[]>('/api/pooling'),
      apiRequest<PurchaseOrder[]>('/api/po'),
      apiRequest<SecurityLogEntry[]>('/api/security/logs'),
    ]);

    if (resKat.ok && Array.isArray(resKat.data)) setKatalogList(resKat.data);
    if (resPool.ok && Array.isArray(resPool.data)) setPoolingList(resPool.data);
    if (resPo.ok && Array.isArray(resPo.data)) setPoList(resPo.data);
    if (resLog.ok && Array.isArray(resLog.data)) setSecurityLogs(resLog.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleApprove(katalogId: string) {
    setApprovingId(katalogId);
    setActionMsg(null);
    const res = await apiRequest(`/api/katalog/${katalogId}/approve`, {
      method: 'POST',
    });
    setActionMsg({
      ok: res.ok,
      text: res.message ?? (res.ok ? 'Katalog disetujui.' : 'Gagal menyetujui katalog.'),
    });
    setApprovingId(null);
    await loadAll();
  }

  async function handleIssuePo(katalogId: string) {
    setIssuingId(katalogId);
    setActionMsg(null);
    const res = await apiRequest<PurchaseOrder>(`/api/pooling/${katalogId}/issue-po`, {
      method: 'POST',
      body: JSON.stringify({
        transferVerified: Boolean(verifiedChecks[katalogId]),
      }),
    });
    setActionMsg({
      ok: res.ok,
      text: res.message ?? (res.ok ? 'PO diterbitkan.' : 'Gagal menerbitkan PO.'),
    });
    setIssuingId(null);
    await loadAll();
  }

  const pendingKatalog = katalogList.filter((k) => k.status === 'pending');

  return (
    <DashboardLayout
      requiredRole="admin"
      pageTitle="Kurasi Katalog, Pantauan Kuota & Penerbitan PO"
      breadcrumb="Dasbor / Admin"
    >
      {() => (
        <div className="space-y-6">
          {actionMsg && (
            <div
              className={`rounded-xl border px-4 py-3 text-sm ${
                actionMsg.ok
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-rose-300 bg-rose-50 text-rose-900'
              }`}
            >
              {actionMsg.text}
            </div>
          )}

          {/* Section 1: Antrean Kurasi Katalog */}
          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
              <div className="flex items-center gap-2.5">
                <ClipboardCheck className="h-5 w-5 text-emerald-800" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-stone-900">
                    Antrean Kurasi Katalog ({pendingKatalog.length} Menunggu)
                  </h2>
                  <p className="text-xs text-stone-500">
                    Katalog baru dari supplier harus disetujui Admin sebelum tampil ke UMKM.
                  </p>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="mt-4 h-24 rounded-lg bg-stone-100 animate-pulse" />
            ) : pendingKatalog.length === 0 ? (
              <p className="mt-4 text-sm text-stone-500">
                Tidak ada katalog pending saat ini. Semua pengajuan katalog telah dikurasi.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-stone-200 text-xs text-stone-500">
                    <tr>
                      <th className="py-2.5 pr-3">Bahan & Supplier</th>
                      <th className="py-2.5 px-3 text-right">Harga Pasar</th>
                      <th className="py-2.5 px-3 text-right">Harga Grosir</th>
                      <th className="py-2.5 px-3 text-right">Min. Kuota</th>
                      <th className="py-2.5 pl-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {pendingKatalog.map((item) => (
                      <tr key={item.id}>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-stone-900">{item.namaBahan}</div>
                          <div className="text-xs text-stone-500">{item.supplierNama}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-600">
                          {formatRupiah(item.hargaPasarPerKg)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-emerald-800">
                          {formatRupiah(item.hargaGrosirPerKg)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-700">
                          {item.minKuotaKg} kg
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            disabled={approvingId !== null}
                            onClick={() => void handleApprove(item.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {approvingId === item.id ? 'Menyetujui...' : 'Approve Katalog'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Section 2: Pantauan Kuota & Terbitkan PO */}
          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="border-b border-stone-200 pb-4">
              <h2 className="font-display text-lg font-semibold text-stone-900">
                Pantauan Kuota Patungan & Penerbitan PO
              </h2>
              <p className="text-xs text-stone-500">
                Tombol Terbitkan PO hanya aktif jika status kuota penuh (100%) dan transfer telah diverifikasi.
              </p>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {poolingList
                .filter((p) => katalogList.find((k) => k.id === p.katalogId)?.status === 'approved')
                .map((pool) => {
                  const pct = Math.min(100, Math.round((pool.totalKg / pool.minKuotaKg) * 100));
                  const isReadyForPo = pool.status === 'penuh';
                  const isIssued = pool.status === 'po_terbit';
                  const isChecked = Boolean(verifiedChecks[pool.katalogId]);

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
                            <div className="text-xs text-stone-500">
                              {pool.supplierNama} · {pool.jumlahPeserta} peserta UMKM
                            </div>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold shrink-0 ${
                              isIssued || isReadyForPo ? 'text-emerald-800' : 'text-amber-700'
                            }`}
                          >
                            {isIssued
                              ? 'PO TERBIT'
                              : isReadyForPo
                                ? 'KUOTA PENUH'
                                : 'TERBUKA'}
                          </span>
                        </div>

                        <div className="mt-4">
                          <div className="flex justify-between text-xs font-mono tabular-nums text-stone-700">
                            <span>
                              {pool.totalKg}/{pool.minKuotaKg} kg ({pct}%)
                            </span>
                            <span>{formatRupiah(pool.hargaGrosirPerKg)}/kg</span>
                          </div>
                          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-stone-200">
                            <div
                              className={`h-full ${
                                isIssued || isReadyForPo ? 'bg-emerald-700' : 'bg-amber-600'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 border-t border-stone-200 pt-4">
                        {isIssued && pool.po ? (
                          <div className="text-xs font-mono text-emerald-800">
                            PO telah diterbitkan: {pool.po.idPo}
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <label className="flex items-center gap-2 text-xs text-stone-700 select-none">
                              <input
                                type="checkbox"
                                disabled={!isReadyForPo}
                                checked={isChecked}
                                onChange={(e) =>
                                  setVerifiedChecks((prev) => ({
                                    ...prev,
                                    [pool.katalogId]: e.target.checked,
                                  }))
                                }
                                className="h-4 w-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-800"
                              />
                              <span>Transfer sudah diverifikasi</span>
                            </label>
                            <button
                              type="button"
                              disabled={!isReadyForPo || !isChecked || issuingId !== null}
                              onClick={() => void handleIssuePo(pool.katalogId)}
                              className="w-full rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:bg-stone-300 disabled:text-stone-600 transition-colors"
                            >
                              {issuingId === pool.katalogId ? 'Menerbitkan...' : 'Terbitkan PO'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>

          {/* Section 3: Daftar PO Terbit */}
          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-stone-200 pb-4">
              <FileSignature className="h-5 w-5 text-emerald-800" />
              <div>
                <h2 className="font-display text-lg font-semibold text-stone-900">
                  Purchase Order Terbit ({poList.length})
                </h2>
                <p className="text-xs text-stone-500">
                  PO langsung tersedia di dasbor supplier pemiliknya. Tautan WhatsApp opsional tidak memengaruhi status PO.
                </p>
              </div>
            </div>

            {poList.length === 0 ? (
              <p className="mt-4 text-sm text-stone-500">
                Belum ada PO yang diterbitkan.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {poList.map((po) => {
                  const waUrl = buildWhatsappUrl(po);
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
                      className="flex flex-col justify-between gap-4 rounded-xl border border-stone-200 bg-[#F9F8F6] p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="font-mono text-xs font-semibold text-emerald-800">
                          {po.idPo} · {po.supplierNama ?? po.supplierId}
                        </div>
                        <div className="text-sm font-semibold text-stone-900">
                          {po.namaBahan} — {po.totalKg} kg @ {formatRupiah(po.hargaGrosirPerKg)}/kg
                        </div>
                        <div className="break-all font-mono text-[11px] text-stone-600">
                          Signature: {po.signature}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link
                          to={`/verifikasi?${verifyQuery}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-800 hover:bg-stone-50 transition-colors"
                        >
                          Verifikasi PO
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-900 transition-colors"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Kirim via WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 4: Log Pelanggaran Keamanan */}
          <section className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-stone-200 pb-4">
              <ShieldAlert className="h-5 w-5 text-rose-700" />
              <div>
                <h2 className="font-display text-lg font-semibold text-stone-900">
                  Log Pelanggaran Keamanan Server
                </h2>
                <p className="text-xs text-stone-500">
                  Catatan percobaan akses ilegal (HTTP 401/403) pada sesi server aktif.
                </p>
              </div>
            </div>

            {securityLogs.length === 0 ? (
              <p className="mt-4 text-sm text-stone-500">
                Belum ada catatan pelanggaran akses.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 text-stone-500">
                    <tr>
                      <th className="py-2 pr-3">Waktu</th>
                      <th className="py-2 px-3">Pengguna</th>
                      <th className="py-2 px-3">Aksi</th>
                      <th className="py-2 px-3">Alasan Penolakan</th>
                      <th className="py-2 pl-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {securityLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-stone-500 whitespace-nowrap">
                          {new Date(log.waktu).toLocaleTimeString('id-ID')}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-stone-800">
                          {log.userId} ({log.role})
                        </td>
                        <td className="py-2.5 px-3 font-mono text-stone-700">{log.aksi}</td>
                        <td className="py-2.5 px-3 text-stone-600">{log.alasan}</td>
                        <td className="py-2.5 pl-3 text-right font-mono font-semibold text-rose-700">
                          HTTP {log.httpStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}
