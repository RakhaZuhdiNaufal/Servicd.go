# ServiceGo Mobile (Expo)

Aplikasi pelanggan: masuk/daftar → riwayat booking → buat booking → detail → bayar QRIS.
Semua data lewat API web (`apps/web`, `/api/v1/**`); tidak ada akses langsung ke database dari HP.

## Cara menjalankan

1. **Jalankan server web dulu** (dari root repo):

   ```
   npm run dev
   ```

   Catat baris `Network: http://192.168.x.x:3000` — itu IP LAN yang dipakai HP.

2. **Isi konfigurasi.** Salin `.env.example` jadi `.env`, lalu isi:

   | Variabel | Isi |
   | --- | --- |
   | `EXPO_PUBLIC_API_BASE` | IP LAN dari langkah 1 (HP tidak bisa pakai `localhost`) |
   | `EXPO_PUBLIC_SUPABASE_URL` | sama dengan `NEXT_PUBLIC_SUPABASE_URL` di `apps/web/.env.local` |
   | `EXPO_PUBLIC_SUPABASE_ANON_KEY` | sama dengan `NEXT_PUBLIC_SUPABASE_ANON_KEY` |

3. **Jalankan app:**

   ```
   npm start
   ```

   Pindai QR-nya dengan Expo Go. HP dan komputer harus satu WiFi.

## Autentikasi

Login memakai `@supabase/supabase-js` langsung dari HP. Sesi disimpan di AsyncStorage,
jadi pengguna tetap masuk setelah app ditutup dan `access_token` diperbarui otomatis
sebelum kedaluwarsa. Token itu dikirim sebagai `Authorization: Bearer` ke API web;
middleware web yang memverifikasinya lalu mengisi identitas untuk tiap route.

Profil di database dibuat lewat `POST /api/v1/auth/sync-profile`, bukan ditulis dari HP —
`role` tidak pernah datang dari klien.

## Struktur

```
App.tsx                     navigasi + pembagian stack (belum masuk / sudah masuk)
src/auth.tsx                AuthProvider: sesi, masuk, daftar, keluar
src/navigation.ts           daftar layar + parameternya
src/theme.ts                warna & label status, disamakan dengan web
src/lib/config.ts           baca .env
src/lib/supabase.ts         klien Supabase + AsyncStorage
src/lib/api.ts              pemanggil API (pasang Bearer, terjemahkan error)
src/lib/format.ts           format rupiah, tanggal, jam (WIB)
src/lib/types.ts            bentuk data dari API
src/components/ui.tsx       tombol, input, kartu, pilihan
src/screens/                satu file per layar
```

## Pembayaran

Layar pembayaran memanggil `POST /api/v1/bookings/[id]/pay` untuk membuat QRIS (KiPay),
menampilkan QR-nya, lalu menanyakan `GET /api/v1/bookings/[id]/pay` tiap 4 detik sampai lunas.
API key KiPay tetap di server — HP tidak pernah memegangnya.
