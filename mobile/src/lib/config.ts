/**
 * Konfigurasi dibaca dari file .env (lihat .env.example).
 * Expo memasukkan variabel berawalan EXPO_PUBLIC_ ke dalam bundle saat build.
 */

function wajib(nama: string, nilai: string | undefined): string {
  if (!nilai) {
    throw new Error(`${nama} belum diisi. Salin mobile/.env.example jadi mobile/.env lalu isi nilainya.`);
  }
  return nilai;
}

/** Alamat server Next (tanpa garis miring di akhir). */
export const API_BASE = wajib('EXPO_PUBLIC_API_BASE', process.env.EXPO_PUBLIC_API_BASE).replace(/\/+$/, '');
export const SUPABASE_URL = wajib('EXPO_PUBLIC_SUPABASE_URL', process.env.EXPO_PUBLIC_SUPABASE_URL);
export const SUPABASE_ANON_KEY = wajib('EXPO_PUBLIC_SUPABASE_ANON_KEY', process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
