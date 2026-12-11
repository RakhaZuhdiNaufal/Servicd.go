import type { Ionicons } from '@expo/vector-icons';

/**
 * Kategori layanan — disalin apa adanya dari
 * apps/web/components/customer/booking/service-selector.tsx supaya pengelompokan
 * di app ini sama persis dengan web. Kalau aturannya diubah di web, ubah juga di sini.
 */
export const SERVICE_CATEGORIES = [
  { id: 'mesin', label: 'Mesin' },
  { id: 'oli', label: 'Oli & cairan' },
  { id: 'rem', label: 'Rem' },
  { id: 'kelistrikan', label: 'Kelistrikan' },
  { id: 'ac', label: 'AC' },
  { id: 'kaca-film', label: 'Kaca & detailing' },
  { id: 'kaki-kaki', label: 'Kaki-kaki' }
] as const;

export type ServiceCategoryId = (typeof SERVICE_CATEGORIES)[number]['id'];

/** Padanan ikon lucide (web) ke Ionicons (app). */
export const CATEGORY_ICONS: Record<ServiceCategoryId, keyof typeof Ionicons.glyphMap> = {
  mesin: 'cog',
  oli: 'water',
  rem: 'disc',
  kelistrikan: 'flash',
  ac: 'snow',
  'kaca-film': 'sparkles',
  'kaki-kaki': 'car-sport'
};

export function getServiceCategory(name: string, description?: string | null): ServiceCategoryId {
  const text = ` ${name} ${description || ''} `.toLowerCase();
  const has = (...words: string[]) => words.some((w) => text.includes(w));

  if (has('kaca film', 'jamur kaca', 'detailing', 'poles')) return 'kaca-film';
  if (has(' ac ', 'freon', 'filter kabin', 'evaporator')) return 'ac';
  if (has('spooring', 'kaki-kaki', 'shockbreaker', 'balancing')) return 'kaki-kaki';
  if (has('oli', 'radiator', 'coolant', 'gardan', 'transmisi')) return 'oli';
  if (has(' rem', 'rotor', 'kaliper', 'kampas', 'kanvas')) return 'rem';
  if (has('kelistrikan', ' aki', 'starter', 'alternator', 'lampu', 'obd2')) return 'kelistrikan';
  return 'mesin';
}

/** "Rp 75.000" -> "75rb" supaya muat di stub tiket voucher yang sempit (sama dengan landing web). */
export function shortRp(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}rb`;
  return String(value);
}

/** "ServiceGo Depok Margonda" -> "Depok Margonda" (dipakai label penanda peta). */
export function shortBranchName(name: string): string {
  return name.replace(/^ServiceGo\s+/i, '');
}

export function formatDuration(menit: number): string {
  if (menit < 60) return `${menit} menit`;
  const jam = Math.floor(menit / 60);
  const sisa = menit % 60;
  return sisa === 0 ? `${jam} jam` : `${jam} jam ${sisa} menit`;
}
