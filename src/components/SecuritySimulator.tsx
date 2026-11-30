import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, Play, RefreshCw, Terminal, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { SecurityLogEntry, User } from '../../shared/types';
import { apiRequest } from '../lib/api';

interface SimulationResult {
  kode: string;
  judul: string;
  endpoint: string;
  httpStatus: number;
  payload: unknown;
  waktu: string;
}

export function SecuritySimulator({ currentUser }: { currentUser: User }) {
  const [runningCode, setRunningCode] = useState<string | null>(null);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [logs, setLogs] = useState<SecurityLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    const res = await apiRequest<SecurityLogEntry[]>('/api/security/logs');
    if (res.ok && Array.isArray(res.data)) {
      setLogs(res.data);
    }
    setLoadingLogs(false);
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  async function runSec01() {
    setRunningCode('SEC-01');
    const res = await apiRequest('/api/katalog/kat-3/approve', {
      method: 'POST',
    });
    setResult({
      kode: 'SEC-01',
      judul: 'Privilege Escalation: Paksa Approve Katalog',
      endpoint: 'POST /api/katalog/kat-3/approve',
      httpStatus: res.status,
      payload: res,
      waktu: new Date().toLocaleTimeString('id-ID'),
    });
    setRunningCode(null);
    await loadLogs();
  }

  async function runSec02() {
    setRunningCode('SEC-02');
    const targetResep = currentUser.id === 'umkm-2' ? 'resep-1' : 'resep-2';
    const res = await apiRequest(`/api/resep/${targetResep}`, {
      method: 'GET',
    });
    setResult({
      kode: 'SEC-02',
      judul: `IDOR / Kebocoran Data: Minta Resep Milik UMKM Lain (${targetResep})`,
      endpoint: `GET /api/resep/${targetResep}`,
      httpStatus: res.status,
      payload: res,
      waktu: new Date().toLocaleTimeString('id-ID'),
    });
    setRunningCode(null);
    await loadLogs();
  }

  async function runSec03() {
    setRunningCode('SEC-03');
    const forgedPo = {
      idPo: 'PO-2026-PALSU01',
      supplierId: 'sup-1',
      namaBahan: 'Biji Kopi Lokal',
      totalKg: 999,
      hargaGrosirPerKg: 1000,
      timestamp: '2026-11-29T12:00:00.000Z',
      signature: '0'.repeat(64),
    };
    const res = await apiRequest('/api/po/verify', {
      method: 'POST',
      body: JSON.stringify(forgedPo),
    });
    setResult({
      kode: 'SEC-03',
      judul: 'PO Forgery: Verifikasi PO dengan Total Kg & Signature Palsu',
      endpoint: 'POST /api/po/verify',
      httpStatus: res.status,
      payload: res,
      waktu: new Date().toLocaleTimeString('id-ID'),
    });
    setRunningCode(null);
  }

  return (
    <section
      aria-label="Simulator Uji Keamanan"
      className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-stone-900">
            Simulator Uji Ketahanan Keamanan
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Mengirim permintaan HTTP nyata ke endpoint server sebagai peran aktif saat ini (
            <span className="font-medium text-stone-900">{currentUser.nama}</span> ·{' '}
            <span className="font-mono text-xs">{currentUser.role}</span>).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadLogs()}
          disabled={loadingLogs}
          className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
          Segarkan Log
        </button>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-lg border border-stone-200 bg-[#F9F8F6] p-4">
          <div>
            <div className="text-xs font-mono font-medium text-stone-500">SEC-01 · Privilege Escalation</div>
            <h3 className="mt-1 text-sm font-semibold text-stone-900">
              Paksa Approve Katalog
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Menyerang <span className="font-mono">POST /api/katalog/kat-3/approve</span>. Hanya Admin yang diizinkan; peran lain harus ditolak dengan HTTP 403.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void runSec01()}
            disabled={runningCode !== null}
            className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-stone-900 px-3 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            {runningCode === 'SEC-01' ? 'Mengirim...' : 'Uji SEC-01'}
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-stone-200 bg-[#F9F8F6] p-4">
          <div>
            <div className="text-xs font-mono font-medium text-stone-500">SEC-02 · IDOR / Kebocoran Resep</div>
            <h3 className="mt-1 text-sm font-semibold text-stone-900">
              Minta Resep UMKM Lain
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Menyerang <span className="font-mono">GET /api/resep/...</span> milik UMKM lain. Server harus menolak dengan HTTP 403 tanpa data resep.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void runSec02()}
            disabled={runningCode !== null}
            className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-stone-900 px-3 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            {runningCode === 'SEC-02' ? 'Mengirim...' : 'Uji SEC-02'}
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-stone-200 bg-[#F9F8F6] p-4">
          <div>
            <div className="text-xs font-mono font-medium text-stone-500">SEC-03 · PO Forgery</div>
            <h3 className="mt-1 text-sm font-semibold text-stone-900">
              Kirim PO Palsu ke Verifikator
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Mengirim PO dengan total 999 kg dan signature nol ke <span className="font-mono">POST /api/po/verify</span>. Harus menjawab <span className="font-mono">INVALID_SIGNATURE</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void runSec03()}
            disabled={runningCode !== null}
            className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-stone-900 px-3 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            {runningCode === 'SEC-03' ? 'Mengirim...' : 'Uji SEC-03'}
          </button>
        </div>
      </div>

      {result && (
        <div className="mt-5 rounded-lg border border-stone-300 bg-stone-950 p-4 text-stone-100">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-3">
            <div className="flex items-center gap-2 text-xs font-mono">
              <Terminal className="h-4 w-4 text-amber-400" />
              <span>{result.kode}</span>
              <span aria-hidden="true">·</span>
              <span className="text-stone-300">{result.endpoint}</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
              {result.httpStatus === 403 || result.httpStatus === 400 || result.httpStatus === 401 ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  HTTP {result.httpStatus} (Ditolak Server)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  HTTP {result.httpStatus} (Diizinkan untuk Peran Ini)
                </span>
              )}
              <span className="text-stone-500">· {result.waktu}</span>
            </div>
          </div>
          <pre className="mt-3 overflow-x-auto text-xs font-mono leading-relaxed text-stone-200">
            {JSON.stringify(result.payload, null, 2)}
          </pre>
        </div>
      )}

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-stone-200 p-4">
          <div className="text-xs font-mono text-stone-500">SEC-04 & SEC-05 · Uji Manual DevTools</div>
          <ul className="mt-2 space-y-2 text-xs leading-relaxed text-stone-600">
            <li>
              <strong className="text-stone-900">SEC-04 (Client Secret Exposure):</strong> Periksa tab Sources & Network atau hasil build <span className="font-mono">dist/</span>. Tidak ada variabel <span className="font-mono">SESSION_SECRET_KEY</span> atau <span className="font-mono">PO_SECRET_KEY</span> di bundle klien.
            </li>
            <li>
              <strong className="text-stone-900">SEC-05 (Session Tampering):</strong> Buka DevTools &rarr; Application &rarr; Cookies, ubah satu karakter nilai <span className="font-mono">lokalhpp_session</span>, lalu muat ulang halaman. Server langsung menolak dengan HTTP 401 dan mengarahkan ke <span className="font-mono">/login</span>.
            </li>
          </ul>
        </div>

        <div className="rounded-lg border border-stone-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-stone-500">Log Pelanggaran Server ({logs.length})</span>
            <ShieldAlert className="h-4 w-4 text-stone-400" />
          </div>
          {logs.length === 0 ? (
            <p className="mt-2 text-xs text-stone-500">
              Belum ada percobaan pelanggaran pada sesi server ini. Jalankan SEC-01 atau SEC-02 sebagai non-pemilik untuk melihat catatan server.
            </p>
          ) : (
            <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto pr-1">
              {logs.slice(0, 8).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-start justify-between gap-2 border-b border-stone-100 pb-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-stone-800">
                      [{entry.httpStatus}] {entry.aksi}
                    </div>
                    <div className="truncate text-stone-500">
                      {entry.userId} ({entry.role}) — {entry.alasan}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
