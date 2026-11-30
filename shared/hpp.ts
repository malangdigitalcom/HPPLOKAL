import type { BahanResep, Katalog, UmkmPoolingView } from './types';

export type StatusHargaGrosir = 'berlaku' | 'estimasi' | 'eceran';

export interface RincianBahanHpp {
  id: string;
  nama: string;
  takaranGram: number;
  takaranKg: number;
  hargaEceranPerKg: number;
  hargaGrosirPerKg: number;
  biayaEceran: number;
  biayaGrosir: number;
  selisihBiaya: number;
  statusHarga: StatusHargaGrosir;
  katalogId?: string;
}

export interface HasilHpp {
  totalBiayaEceran: number;
  totalBiayaGrosir: number;
  hppEceran: number;
  hppGrosir: number;
  penghematanPerUnit: number;
  penghematanTotalBatch: number;
  marginEceranPersen: number;
  marginGrosirPersen: number;
  kenaikanMarginPoin: number;
  statusKeseluruhan: StatusHargaGrosir;
  rincian: RincianBahanHpp[];
}

export function calculateHpp(
  bahanList: BahanResep[],
  jumlahUnit: number,
  hargaJualPerUnit: number,
  katalogApproved: Katalog[],
  poolingList: UmkmPoolingView[] = []
): HasilHpp {
  const katalogMap = new Map(
    katalogApproved
      .filter((k) => k.status === 'approved')
      .map((k) => [k.id, k])
  );
  const poolingMap = new Map(poolingList.map((p) => [p.katalogId, p]));

  let totalBiayaEceran = 0;
  let totalBiayaGrosir = 0;
  let adaEstimasi = false;
  let adaBerlaku = false;

  const rincian: RincianBahanHpp[] = bahanList.map((item) => {
    const gram = Number.isFinite(item.takaranGram) && item.takaranGram > 0 ? item.takaranGram : 0;
    const takaranKg = gram / 1000;
    const hargaEceran =
      Number.isFinite(item.hargaEceranPerKg) && item.hargaEceranPerKg > 0
        ? item.hargaEceranPerKg
        : 0;

    const katalog = item.katalogId ? katalogMap.get(item.katalogId) : undefined;
    const pooling = item.katalogId ? poolingMap.get(item.katalogId) : undefined;

    let hargaGrosir = hargaEceran;
    let statusHarga: StatusHargaGrosir = 'eceran';

    if (katalog) {
      hargaGrosir = katalog.hargaGrosirPerKg;
      if (
        pooling &&
        (pooling.status === 'penuh' || pooling.status === 'po_terbit') &&
        pooling.kontribusiSaya > 0
      ) {
        statusHarga = 'berlaku';
        adaBerlaku = true;
      } else {
        statusHarga = 'estimasi';
        adaEstimasi = true;
      }
    }

    const biayaEceran = takaranKg * hargaEceran;
    const biayaGrosir = takaranKg * hargaGrosir;

    totalBiayaEceran += biayaEceran;
    totalBiayaGrosir += biayaGrosir;

    return {
      id: item.id,
      nama: item.nama,
      takaranGram: gram,
      takaranKg,
      hargaEceranPerKg: hargaEceran,
      hargaGrosirPerKg: hargaGrosir,
      biayaEceran,
      biayaGrosir,
      selisihBiaya: biayaEceran - biayaGrosir,
      statusHarga,
      katalogId: item.katalogId,
    };
  });

  const safeUnit = Number.isFinite(jumlahUnit) && jumlahUnit > 0 ? jumlahUnit : 0;
  const hppEceran = safeUnit > 0 ? totalBiayaEceran / safeUnit : 0;
  const hppGrosir = safeUnit > 0 ? totalBiayaGrosir / safeUnit : 0;
  const penghematanPerUnit = hppEceran - hppGrosir;
  const penghematanTotalBatch = totalBiayaEceran - totalBiayaGrosir;

  const safeHargaJual =
    Number.isFinite(hargaJualPerUnit) && hargaJualPerUnit > 0 ? hargaJualPerUnit : 0;

  const marginEceranPersen =
    safeHargaJual > 0 ? ((safeHargaJual - hppEceran) / safeHargaJual) * 100 : 0;
  const marginGrosirPersen =
    safeHargaJual > 0 ? ((safeHargaJual - hppGrosir) / safeHargaJual) * 100 : 0;
  const kenaikanMarginPoin = safeHargaJual > 0 ? marginGrosirPersen - marginEceranPersen : 0;

  const statusKeseluruhan: StatusHargaGrosir = adaEstimasi
    ? 'estimasi'
    : adaBerlaku
      ? 'berlaku'
      : 'eceran';

  return {
    totalBiayaEceran,
    totalBiayaGrosir,
    hppEceran,
    hppGrosir,
    penghematanPerUnit,
    penghematanTotalBatch,
    marginEceranPersen,
    marginGrosirPersen,
    kenaikanMarginPoin,
    statusKeseluruhan,
    rincian,
  };
}

export function formatRupiah(nominal: number): string {
  const safeValue = Number.isFinite(nominal) ? Math.round(nominal) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safeValue);
}

export function formatAngka(nominal: number, decimals = 1): string {
  const safeValue = Number.isFinite(nominal) ? nominal : 0;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safeValue);
}
