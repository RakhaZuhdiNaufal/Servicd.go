import type { BookingStatus } from '@servicego/shared';

/** Pilihan metode pembayaran hanya tampil setelah booking dikonfirmasi admin dan masih ada sisa tagihan. */
export function canShowPaymentOptions(status: BookingStatus | string, outstanding: number): boolean {
  return status !== 'menunggu' && status !== 'dibatalkan' && outstanding > 0;
}

/** Penggantian metode pembayaran (QRIS <-> Transfer Bank) diperbolehkan selama tagihan belum lunas. */
export function canSwitchPaymentMethod(status: BookingStatus | string, outstanding: number): boolean {
  return canShowPaymentOptions(status, outstanding);
}

/** Struk pembayaran tampil untuk booking aktif/selesai yang tidak dibatalkan setelah tagihan lunas. */
export function canShowReceipt(
  status: BookingStatus | string,
  totalPaid: number,
  outstanding: number,
  totalTagihan: number
): boolean {
  return status !== 'menunggu' && status !== 'dibatalkan' && outstanding === 0 && (totalPaid > 0 || totalTagihan === 0);
}
