import AsyncStorage from '@react-native-async-storage/async-storage';

export type PayMethod = 'qris' | 'transfer';

/**
 * Metode pembayaran yang dipilih pelanggan saat membuat booking.
 *
 * Pembayaran sendiri baru bisa jalan setelah admin mengonfirmasi booking, jadi
 * pilihan ini hanya disimpan di HP lalu dipakai sebagai pilihan awal di layar bayar.
 */
const kunci = (bookingId: string) => `payMethod:${bookingId}`;

export async function simpanMetode(bookingId: string, metode: PayMethod): Promise<void> {
  try {
    await AsyncStorage.setItem(kunci(bookingId), metode);
  } catch {
    // Preferensi tampilan saja — kalau gagal disimpan, layar bayar tinggal pakai default.
  }
}

export async function bacaMetode(bookingId: string): Promise<PayMethod | null> {
  try {
    const v = await AsyncStorage.getItem(kunci(bookingId));
    return v === 'qris' || v === 'transfer' ? v : null;
  } catch {
    return null;
  }
}
