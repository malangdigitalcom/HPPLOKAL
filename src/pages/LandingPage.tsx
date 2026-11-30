import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FileSignature, Lock, ShieldCheck, Store } from 'lucide-react';
import { calculateHpp, formatAngka, formatRupiah } from '../../shared/hpp';
import type { Katalog } from '../../shared/types';
import { Navbar } from '../components/Navbar';

const ILUSTRASI_KATALOG: Katalog[] = [
  {
    id: 'ilustrasi-kopi',
    supplierId: 'sup-1',
    namaBahan: 'Biji Kopi Lokal',
    hargaPasarPerKg: 120000,
    hargaGrosirPerKg: 88000,
    minKuotaKg: 50,
    status: 'approved',
  },
  {
    id: 'ilustrasi-aren',
    supplierId: 'sup-2',
    namaBahan: 'Gula Aren Organik Bubuk',
    hargaPasarPerKg: 48000,
    hargaGrosirPerKg: 34000,
    minKuotaKg: 40,
    status: 'approved',
  },
];

const ILUSTRASI_HPP = calculateHpp(
  [
    {
      id: 'i1',
      nama: 'Biji Kopi Lokal',
      takaranGram: 1800,
      hargaEceranPerKg: 120000,
      katalogId: 'ilustrasi-kopi',
    },
    {
      id: 'i2',
      nama: 'Gula Aren Organik Bubuk',
      takaranGram: 1500,
      hargaEceranPerKg: 48000,
      katalogId: 'ilustrasi-aren',
    },
    {
      id: 'i3',
      nama: 'Susu Cair UHT & Es Batu',
      takaranGram: 12000,
      hargaEceranPerKg: 21000,
    },
  ],
  100,
  18000,
  ILUSTRASI_KATALOG
);

export function LandingPage() {
  const [heroImgError, setHeroImgError] = useState(false);
  const [ingImgError, setIngImgError] = useState(false);

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-stone-900">
      <Navbar />

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <p className="text-sm font-medium text-emerald-800">
                  Kalkulator HPP & Agregasi Belanja Supplier Lokal
                </p>
                <h1 className="mt-3 font-display text-[clamp(2.25rem,4vw,3.35rem)] font-bold leading-[1.1] tracking-tight text-stone-900 text-balance">
                  Hitung HPP lebih presisi, belanja grosir bersama tanpa buka resep.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-600">
                  LokalHPP membantu pelaku UMKM Ekraf menghitung biaya bahan baku per unit secara privat sekaligus menggabungkan kuota pembelian ke supplier lokal terkurasi agar mendapat harga grosir.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors whitespace-nowrap"
                  >
                    Masuk / Mulai Demo
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/verifikasi"
                    className="inline-flex items-center rounded-lg border border-stone-300 bg-white px-4 py-3 text-sm font-medium text-stone-800 hover:bg-stone-50 transition-colors whitespace-nowrap"
                  >
                    Cek Keaslian PO
                  </Link>
                </div>
              </div>

              <div className="mt-10 grid grid-cols-3 gap-6 border-t border-stone-200 pt-6">
                <div>
                  <div className="text-xs text-stone-500">Privasi Resep</div>
                  <div className="mt-1 font-display text-base font-semibold text-stone-900">
                    Terisolasi
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-500">Kontrol Akses</div>
                  <div className="mt-1 font-display text-base font-semibold text-stone-900">
                    3 Peran Terpisah
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-500">Dokumen PO</div>
                  <div className="mt-1 font-display text-base font-semibold text-stone-900">
                    HMAC-SHA256
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] overflow-hidden rounded-xl border border-stone-200 bg-stone-200">
                {!heroImgError ? (
                  <img
                    src="/src/assets/images/hero_umkm_roastery_1796020700416.jpg"
                    alt="Suasana produksi UMKM kopi lokal menimbang biji kopi untuk perhitungan HPP"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[300px] flex-col items-center justify-center bg-gradient-to-br from-stone-100 to-stone-200 p-8 text-center">
                    <Store className="h-10 w-10 text-emerald-800" />
                    <p className="mt-3 font-display text-base font-semibold text-stone-800">
                      Ruang Produksi UMKM Ekraf Lokal
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Ilustrasi Perbandingan Penghematan HPP */}
        <section id="perbandingan" className="border-t border-stone-200 bg-white py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-emerald-800">
                  Ilustrasi Perhitungan · Bukan Data Transaksi Nyata
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
                  Dampak patungan kuota grosir pada HPP dan margin produk
                </h2>
              </div>
              <p className="text-sm text-stone-600">
                Contoh batch: Es Kopi Susu Gula Aren · 100 cup · Harga jual Rp18.000/cup
              </p>
            </div>

            <div className="mt-8 grid gap-6 lg:grid-cols-12">
              <div className="overflow-x-auto rounded-xl border border-stone-200 lg:col-span-8">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-stone-200 bg-[#F9F8F6] text-xs font-medium text-stone-600">
                    <tr>
                      <th className="px-4 py-3">Komponen Bahan</th>
                      <th className="px-4 py-3 text-right">Takaran</th>
                      <th className="px-4 py-3 text-right">Biaya Eceran</th>
                      <th className="px-4 py-3 text-right">Estimasi Grosir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {ILUSTRASI_HPP.rincian.map((item) => (
                      <tr key={item.id} className="hover:bg-stone-50/70">
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-stone-900">{item.nama}</div>
                          <div className="text-xs text-stone-500">
                            {item.statusHarga === 'eceran'
                              ? 'Tanpa katalog patungan (pakai harga eceran)'
                              : 'Tersedia di katalog grosir terkurasi'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-stone-700">
                          {formatAngka(item.takaranKg, 1)} kg
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-stone-700">
                          {formatRupiah(item.biayaEceran)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums font-medium text-emerald-800">
                          {formatRupiah(item.biayaGrosir)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-stone-200 bg-[#F9F8F6] font-medium">
                    <tr>
                      <td colSpan={2} className="px-4 py-3 text-stone-700">
                        Total Biaya Bahan per Batch (100 Cup)
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-900">
                        {formatRupiah(ILUSTRASI_HPP.totalBiayaEceran)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-800">
                        {formatRupiah(ILUSTRASI_HPP.totalBiayaGrosir)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-stone-200 bg-[#F9F8F6] p-6 lg:col-span-4">
                <div className="space-y-5">
                  <div>
                    <div className="text-xs text-stone-500">HPP per Unit (Eceran)</div>
                    <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-stone-900">
                      {formatRupiah(ILUSTRASI_HPP.hppEceran)}
                    </div>
                  </div>
                  <div className="border-t border-stone-200 pt-4">
                    <div className="text-xs text-stone-500">Estimasi HPP per Unit (Grosir)</div>
                    <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-800">
                      {formatRupiah(ILUSTRASI_HPP.hppGrosir)}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 border-t border-stone-200 pt-4">
                    <div>
                      <div className="text-xs text-stone-500">Hemat / Unit</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-800">
                        {formatRupiah(ILUSTRASI_HPP.penghematanPerUnit)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-stone-500">Kenaikan Margin</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-800">
                        +{formatAngka(ILUSTRASI_HPP.kenaikanMarginPoin, 2)} poin
                      </div>
                    </div>
                  </div>
                </div>

                <p className="mt-6 border-t border-stone-200 pt-4 text-xs leading-relaxed text-stone-500">
                  Catatan: Angka di atas adalah ilustrasi perhitungan bahan baku (tanpa tenaga kerja dan overhead). Harga grosir berlaku setelah kuota patungan mencapai 100%.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Alur 3 Peran */}
        <section id="alur-peran" className="border-t border-stone-200 bg-[#F9F8F6] py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-200">
                  {!ingImgError ? (
                    <img
                      src="/src/assets/images/artisan_ingredients_table_1796020701079.jpg"
                      alt="Bahan baku lokal pilihan: biji kopi, gula aren organik, dan kakao"
                      referrerPolicy="no-referrer"
                      onError={() => setIngImgError(true)}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center bg-stone-200 p-6 text-sm text-stone-600">
                      Bahan Baku UMKM Lokal Terkurasi
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7">
                <h2 className="font-display text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
                  Alur kerja tiga peran yang saling menjaga privasi
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">
                  Setiap peran hanya melihat data yang menjadi haknya di server.
                </p>

                <div className="mt-8 divide-y divide-stone-200 border-y border-stone-200">
                  <div className="py-5">
                    <h3 className="font-display text-base font-semibold text-stone-900">
                      01. Supplier Lokal Mengajukan Katalog Grosir
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                      Supplier menginput harga pasar, harga grosir, dan minimal kuota pembelian dalam kilogram. Katalog baru berstatus menunggu kurasi dan tidak terlihat oleh supplier lain.
                    </p>
                  </div>
                  <div className="py-5">
                    <h3 className="font-display text-base font-semibold text-stone-900">
                      02. Admin Mengkurasi Katalog & Menerbitkan PO
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                      Admin menyetujui katalog terverifikasi agar tampil ke UMKM, memantau agregasi kuota, lalu menerbitkan Purchase Order bertanda tangan kriptografis setelah kuota 100% dan transfer terverifikasi.
                    </p>
                  </div>
                  <div className="py-5">
                    <h3 className="font-display text-base font-semibold text-stone-900">
                      03. UMKM Menghitung HPP & Patungan Kuota Anonim
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                      UMKM mencatat resep produksi secara privat dan menggabungkan kebutuhan kg ke kuota grosir. Server hanya mengembalikan total kg terkumpul tanpa membuka identitas atau resep UMKM lain.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3 Kartu Keamanan */}
        <section id="keamanan" className="border-t border-stone-200 bg-white py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
                Arsitektur keamanan yang dapat diuji langsung di aplikasi
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-stone-600">
                Setiap kontrol keamanan dijalankan di server dan dapat diuji melalui Simulator Uji Keamanan di dalam dasbor.
              </p>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-stone-200 bg-[#F9F8F6] p-6">
                <Lock className="h-5 w-5 text-emerald-800" />
                <h3 className="mt-4 font-display text-lg font-semibold text-stone-900">
                  Isolasi Resep
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">
                  Resep dan takaran bahan hanya dapat dibaca oleh UMKM pemiliknya. Permintaan lintas akun, termasuk dari Admin atau Supplier, ditolak server dengan HTTP 403.
                </p>
              </div>

              <div className="rounded-xl border border-stone-200 bg-[#F9F8F6] p-6">
                <ShieldCheck className="h-5 w-5 text-emerald-800" />
                <h3 className="mt-4 font-display text-lg font-semibold text-stone-900">
                  Otorisasi RBAC
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">
                  Identitas dan peran dibaca dari cookie sesi HTTP-Only bertanda tangan HMAC-SHA256, bukan dari input klien. Setiap percobaan eskalasi hak akses dicatat di log server.
                </p>
              </div>

              <div className="rounded-xl border border-stone-200 bg-[#F9F8F6] p-6">
                <FileSignature className="h-5 w-5 text-emerald-800" />
                <h3 className="mt-4 font-display text-lg font-semibold text-stone-900">
                  Tanda Tangan PO
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">
                  Purchase Order gabungan ditandatangani HMAC-SHA256 di server dan diverifikasi menggunakan perbandingan timing-safe. Perubahan satu digit pada PO akan langsung terbaca tidak sah.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-[#F9F8F6] py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="text-sm text-stone-600">
            <span className="font-display font-semibold text-stone-900">LokalHPP</span> · Prototipe Kalkulator HPP & Agregasi Belanja Lokal (Fase 1 In-Memory)
          </div>
          <div className="flex items-center gap-6 text-sm text-stone-600">
            <Link to="/login" className="hover:text-stone-900 hover:underline underline-offset-4">
              Masuk Demo
            </Link>
            <Link to="/verifikasi" className="hover:text-stone-900 hover:underline underline-offset-4">
              Verifikasi PO
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
