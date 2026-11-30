import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, FileSignature, XCircle } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { apiRequest } from '../lib/api';
import { auth } from '../lib/firebase';
import { verifyFirestorePoIntegrity } from '../lib/firestoreService';

interface VerifyResult {
  valid: boolean;
  status: 'SAH' | 'INVALID_SIGNATURE';
  message: string;
}

export function VerifyPoPage() {
  const [searchParams] = useSearchParams();

  const [idPo, setIdPo] = useState(searchParams.get('idPo') ?? '');
  const [supplierId, setSupplierId] = useState(searchParams.get('supplierId') ?? '');
  const [namaBahan, setNamaBahan] = useState(searchParams.get('namaBahan') ?? '');
  const [totalKg, setTotalKg] = useState(searchParams.get('totalKg') ?? '');
  const [hargaGrosirPerKg, setHargaGrosirPerKg] = useState(
    searchParams.get('hargaGrosirPerKg') ?? ''
  );
  const [timestamp, setTimestamp] = useState(searchParams.get('timestamp') ?? '');
  const [signature, setSignature] = useState(searchParams.get('signature') ?? '');

  const [submitting, setSubmitting] = useState(false);
  const [verdict, setVerdict] = useState<VerifyResult | null>(null);

  useEffect(() => {
    if (searchParams.get('idPo') && searchParams.get('signature')) {
      setIdPo(searchParams.get('idPo') ?? '');
      setSupplierId(searchParams.get('supplierId') ?? '');
      setNamaBahan(searchParams.get('namaBahan') ?? '');
      setTotalKg(searchParams.get('totalKg') ?? '');
      setHargaGrosirPerKg(searchParams.get('hargaGrosirPerKg') ?? '');
      setTimestamp(searchParams.get('timestamp') ?? '');
      setSignature(searchParams.get('signature') ?? '');
    }
  }, [searchParams]);

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setVerdict(null);

    const payload = {
      idPo: idPo.trim(),
      supplierId: supplierId.trim(),
      namaBahan: namaBahan.trim(),
      totalKg: Number(totalKg),
      hargaGrosirPerKg: Number(hargaGrosirPerKg),
      timestamp: timestamp.trim(),
    };

    const res = await apiRequest<{ status?: 'SAH' | 'INVALID_SIGNATURE' }>('/api/po/verify', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        signature: signature.trim(),
      }),
    });

    if (res.ok && res.valid) {
      setVerdict({
        valid: true,
        status: 'SAH',
        message: res.message ?? 'Tanda tangan PO sah dan terverifikasi oleh server.',
      });
    } else if (
      (res.source !== 'backend' || auth.currentUser !== null) &&
      (await verifyFirestorePoIntegrity(payload, signature.trim()))
    ) {
      setVerdict({
        valid: true,
        status: 'SAH',
        message: 'Tanda tangan integritas PO sah dan cocok dengan payload dokumen Firestore.',
      });
    } else {
      setVerdict({
        valid: false,
        status: 'INVALID_SIGNATURE',
        message: res.message ?? 'INVALID_SIGNATURE — Data PO atau tanda tangan tidak cocok.',
      });
    }
    setSubmitting(false);
  }

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="flex items-center gap-2.5 text-emerald-800">
          <FileSignature className="h-5 w-5" />
          <span className="text-xs font-medium">Layanan Publik · Tanpa Login</span>
        </div>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-stone-900">
          Verifikasi Keaslian Purchase Order
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          Masukkan rincian PO dan signature HMAC-SHA256 yang diterima supplier. Server memeriksa kecocokan tanda tangan kriptografis dan hanya menjawab sah atau tidak sah.
        </p>

        <form
          onSubmit={(e) => void handleVerify(e)}
          className="mt-6 space-y-4 rounded-xl border border-stone-200 bg-white p-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-stone-700">ID PO</label>
              <input
                type="text"
                required
                value={idPo}
                onChange={(e) => setIdPo(e.target.value)}
                placeholder="PO-2026-XXXXXX"
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">ID Supplier</label>
              <input
                type="text"
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                placeholder="sup-1"
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700">Nama Bahan</label>
              <input
                type="text"
                required
                value={namaBahan}
                onChange={(e) => setNamaBahan(e.target.value)}
                placeholder="Biji Kopi Lokal"
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Total Kuantitas (kg)</label>
              <input
                type="number"
                required
                value={totalKg}
                onChange={(e) => setTotalKg(e.target.value)}
                placeholder="50"
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm tabular-nums text-stone-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Harga Grosir per Kg (Rp)</label>
              <input
                type="number"
                required
                value={hargaGrosirPerKg}
                onChange={(e) => setHargaGrosirPerKg(e.target.value)}
                placeholder="88000"
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm tabular-nums text-stone-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700">Timestamp Terbit (ISO-8601)</label>
              <input
                type="text"
                required
                value={timestamp}
                onChange={(e) => setTimestamp(e.target.value)}
                placeholder="2026-11-29T12:00:00.000Z"
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs text-stone-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700">Signature HMAC-SHA256</label>
              <textarea
                rows={2}
                required
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder="Tempel 64 karakter hex signature..."
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs text-stone-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-stone-500">
              Pastikan seluruh kolom sesuai dengan dokumen Purchase Order yang diterima.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Memeriksa...' : 'Verifikasi Signature PO'}
            </button>
          </div>
        </form>

        {verdict && (
          <div
            className={`mt-6 flex items-start gap-3 rounded-xl border p-5 ${
              verdict.valid
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : 'border-rose-300 bg-rose-50 text-rose-950'
            }`}
          >
            {verdict.valid ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
            )}
            <div>
              <div className="font-mono text-sm font-bold">{verdict.status}</div>
              <p className="mt-1 text-sm">{verdict.message}</p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
