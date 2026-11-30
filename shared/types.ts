export type Role = 'admin' | 'supplier' | 'umkm';

export type KatalogStatus = 'pending' | 'approved';

export type PoolingStatus = 'terbuka' | 'penuh' | 'po_terbit';

export interface User {
  id: string;
  nama: string;
  role: Role;
  kota: string;
  whatsapp?: string;
  tagline: string;
}

export interface Katalog {
  id: string;
  supplierId: string;
  supplierNama?: string;
  namaBahan: string;
  hargaPasarPerKg: number;
  hargaGrosirPerKg: number;
  minKuotaKg: number;
  status: KatalogStatus;
}

export interface BahanResep {
  id: string;
  nama: string;
  takaranGram: number;
  hargaEceranPerKg: number;
  katalogId?: string;
}

export interface Resep {
  id: string;
  umkmId: string;
  namaProduk: string;
  jumlahUnit: number;
  hargaJualPerUnit: number;
  bahan: BahanResep[];
  updatedAt: string;
}

export interface PurchaseOrderPayload {
  idPo: string;
  supplierId: string;
  namaBahan: string;
  totalKg: number;
  hargaGrosirPerKg: number;
  timestamp: string;
}

export interface PurchaseOrder extends PurchaseOrderPayload {
  signature: string;
  supplierNama?: string;
  supplierWhatsapp?: string;
}

export interface KontribusiPooling {
  umkmId: string;
  kg: number;
  waktu: string;
}

export interface PoolingOrderRecord {
  id: string;
  katalogId: string;
  status: PoolingStatus;
  kontribusi: KontribusiPooling[];
  po?: PurchaseOrder;
}

export interface UmkmPoolingView {
  id: string;
  katalogId: string;
  namaBahan: string;
  hargaPasarPerKg: number;
  hargaGrosirPerKg: number;
  minKuotaKg: number;
  totalKg: number;
  sisaKg: number;
  kontribusiSaya: number;
  status: PoolingStatus;
}

export interface SupplierPoolingView {
  id: string;
  katalogId: string;
  namaBahan: string;
  hargaPasarPerKg: number;
  hargaGrosirPerKg: number;
  minKuotaKg: number;
  totalKg: number;
  sisaKg: number;
  status: PoolingStatus;
  po?: PurchaseOrder;
}

export interface AdminPoolingView {
  id: string;
  katalogId: string;
  supplierId: string;
  supplierNama: string;
  supplierWhatsapp?: string;
  namaBahan: string;
  hargaPasarPerKg: number;
  hargaGrosirPerKg: number;
  minKuotaKg: number;
  totalKg: number;
  sisaKg: number;
  jumlahPeserta: number;
  status: PoolingStatus;
  po?: PurchaseOrder;
}

export interface SecurityLogEntry {
  id: string;
  waktu: string;
  userId: string;
  role: Role | 'anonim';
  aksi: string;
  alasan: string;
  httpStatus: number;
}

export interface ServiceResult<T = unknown> {
  ok: boolean;
  status: number;
  message: string;
  data?: T;
}
