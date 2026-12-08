import {
  prisma,
  BookingStatus,
  NotificationChannel,
  PaymentMethod,
  PaymentStatus,
  PaymentType
} from '@servicego/database';
import { INITIAL_PAYMENT_TIMEOUT_MS, isExpiredInitialPayment } from '@servicego/shared';
import { formatRp } from '@/lib/format';
import { getKipayTransaction, mapKipayStatus } from '@/lib/kipay';

export interface ConfirmedHistoryEntry {
  status: string;
  changed_at: Date | string;
}

export interface DeadlineBookingInput {
  status: string;
  estimated_cost: unknown;
  final_cost?: unknown;
  updated_at: Date | string;
  payments?: Array<{ status: string; amount: unknown }>;
  status_history?: ConfirmedHistoryEntry[];
}

/**
 * Mengambil waktu konfirmasi paling awal (`status === 'dikonfirmasi'`) dari riwayat status
 * supaya penugasan ulang mekanik (yang juga menulis baris `dikonfirmasi` di history)
 * tidak mereset timer 5 menit pembayaran awal.
 */
export function getConfirmedAt(booking: Pick<DeadlineBookingInput, 'updated_at' | 'status_history'>): Date {
  const confirmedEntries = (booking.status_history ?? [])
    .filter((entry) => entry.status === BookingStatus.dikonfirmasi)
    .map((entry) => new Date(entry.changed_at))
    .filter((d) => !Number.isNaN(d.getTime()))
    .sort((a, b) => a.getTime() - b.getTime());

  if (confirmedEntries.length > 0) {
    return confirmedEntries[0];
  }
  return new Date(booking.updated_at);
}

/**
 * Mengembalikan batas waktu pembayaran awal (`confirmedAt + 5 menit`) bila booking masih
 * berstatus `dikonfirmasi`, belum ada pembayaran lunas (`totalPaid === 0`), dan tagihan > 0.
 */
export function getInitialPaymentDeadline(booking: DeadlineBookingInput): Date | null {
  const totalTagihan = Math.round(Number(booking.final_cost ?? booking.estimated_cost ?? 0));
  const totalPaid = Math.round(
    (booking.payments ?? [])
      .filter((p) => p.status === PaymentStatus.paid)
      .reduce((sum, p) => sum + Number(p.amount), 0)
  );

  if (booking.status !== BookingStatus.dikonfirmasi || totalPaid > 0 || totalTagihan <= 0) {
    return null;
  }

  const confirmedAt = getConfirmedAt(booking);
  if (Number.isNaN(confirmedAt.getTime())) return null;
  return new Date(confirmedAt.getTime() + INITIAL_PAYMENT_TIMEOUT_MS);
}

export function getInitialPaymentDeadlineIso(booking: DeadlineBookingInput): string | null {
  const deadline = getInitialPaymentDeadline(booking);
  return deadline ? deadline.toISOString() : null;
}

/**
 * Lazy sweep untuk menandai pembayaran awal yang melewati batas 5 menit sebagai `failed`
 * dan memindahkan booking ke status `dibatalkan`.
 *
 * Jika ada pembayaran QRIS `pending` yang ternyata sudah dibayar di gateway QRIS,
 * pembayaran tersebut diselesaikan sebagai `paid` dan booking tidak dibatalkan.
 */
export async function expireOverdueInitialPayments(
  bookingId?: string,
  now: Date = new Date()
): Promise<{ expiredIds: string[] }> {
  const candidates = await prisma.booking.findMany({
    where: {
      status: BookingStatus.dikonfirmasi,
      ...(bookingId ? { id: bookingId } : {})
    },
    select: {
      id: true,
      status: true,
      customer_id: true,
      estimated_cost: true,
      final_cost: true,
      updated_at: true,
      vehicle: { select: { plate_number: true } },
      payments: {
        select: {
          id: true,
          status: true,
          method: true,
          payment_type: true,
          amount: true,
          midtrans_ref: true
        }
      },
      status_history: {
        where: { status: BookingStatus.dikonfirmasi },
        orderBy: { changed_at: 'asc' },
        take: 1,
        select: { status: true, changed_at: true }
      }
    }
  });

  const expiredIds: string[] = [];

  for (const b of candidates) {
    const totalTagihan = Math.round(Number(b.final_cost ?? b.estimated_cost ?? 0));
    const totalPaid = Math.round(
      b.payments
        .filter((p) => p.status === PaymentStatus.paid)
        .reduce((sum, p) => sum + Number(p.amount), 0)
    );
    const deadline = getInitialPaymentDeadline(b);

    if (!isExpiredInitialPayment(b.status, totalPaid, totalTagihan, deadline, now)) {
      continue;
    }

    // Cek gateway QRIS lebih dulu bila ada transaksi e-wallet pending agar pembayaran
    // yang baru masuk di detik terakhir tetap diakui.
    const pendingEwallet = b.payments.find(
      (p) => p.status === PaymentStatus.pending && p.method === PaymentMethod.ewallet && p.midtrans_ref
    );

    if (pendingEwallet?.midtrans_ref) {
      let paidAtGateway = false;
      try {
        const txn = await getKipayTransaction(pendingEwallet.midtrans_ref);
        if (mapKipayStatus(txn) === 'paid') {
          paidAtGateway = true;
          await prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking-pay:${b.id}`}))`;

            const { count } = await tx.payment.updateMany({
              where: { id: pendingEwallet.id, status: PaymentStatus.pending },
              data: { status: PaymentStatus.paid, paid_at: new Date() }
            });

            await tx.payment.deleteMany({
              where: {
                booking_id: b.id,
                status: PaymentStatus.pending,
                method: { not: PaymentMethod.ewallet }
              }
            });

            if (count === 0) return;

            const label = pendingEwallet.payment_type === PaymentType.dp ? 'DP 30%' : 'Pelunasan';
            await tx.notification.create({
              data: {
                user_id: b.customer_id,
                title: `${label} QRIS Berhasil`,
                body: `Pembayaran ${label} sebesar ${formatRp(Number(pendingEwallet.amount))} untuk ${b.vehicle.plate_number} telah diterima otomatis.`,
                sent_channel: NotificationChannel.push
              }
            });

            const admins = await tx.profile.findMany({ where: { role: 'admin' }, select: { id: true } });
            if (admins.length > 0) {
              await tx.notification.createMany({
                data: admins.map((adm) => ({
                  user_id: adm.id,
                  title: `${label} QRIS Diterima`,
                  body: `Pembayaran ${label} sebesar ${formatRp(Number(pendingEwallet.amount))} untuk ${b.vehicle.plate_number} masuk otomatis via QRIS.`,
                  sent_channel: NotificationChannel.push
                }))
              });
            }
          });
        }
      } catch {
        // Jika gateway tidak terjangkau sementara, lanjutkan proses pembatalan sesuai batas waktu.
      }

      if (paidAtGateway) {
        continue;
      }
    }

    const cancelled = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking-pay:${b.id}`}))`;

      const fresh = await tx.booking.findUnique({
        where: { id: b.id },
        select: {
          id: true,
          status: true,
          customer_id: true,
          estimated_cost: true,
          final_cost: true,
          updated_at: true,
          vehicle: { select: { plate_number: true } },
          payments: { select: { id: true, status: true, amount: true } },
          status_history: {
            where: { status: BookingStatus.dikonfirmasi },
            orderBy: { changed_at: 'asc' },
            take: 1,
            select: { status: true, changed_at: true }
          }
        }
      });

      if (!fresh) return false;

      const freshTotalTagihan = Math.round(Number(fresh.final_cost ?? fresh.estimated_cost ?? 0));
      const freshTotalPaid = Math.round(
        fresh.payments
          .filter((p) => p.status === PaymentStatus.paid)
          .reduce((sum, p) => sum + Number(p.amount), 0)
      );
      const freshDeadline = getInitialPaymentDeadline(fresh);

      if (!isExpiredInitialPayment(fresh.status, freshTotalPaid, freshTotalTagihan, freshDeadline, now)) {
        return false;
      }

      const { count } = await tx.booking.updateMany({
        where: { id: b.id, status: BookingStatus.dikonfirmasi },
        data: { status: BookingStatus.dibatalkan, mechanic_id: null }
      });
      if (count !== 1) return false;

      const expiredNote = 'Pembayaran gagal: melewati batas waktu pembayaran awal 5 menit.';
      const expiredPending = await tx.payment.updateMany({
        where: { booking_id: b.id, status: PaymentStatus.pending },
        data: {
          status: PaymentStatus.failed,
          paid_at: null,
          note: expiredNote
        }
      });

      if (expiredPending.count === 0 && fresh.payments.length === 0) {
        await tx.payment.create({
          data: {
            booking_id: b.id,
            amount: freshTotalTagihan,
            payment_type: PaymentType.pelunasan,
            method: PaymentMethod.transfer,
            status: PaymentStatus.failed,
            paid_at: null,
            note: expiredNote
          }
        });
      }

      await tx.bookingStatusHistory.create({
        data: {
          booking_id: b.id,
          status: BookingStatus.dibatalkan,
          changed_by: fresh.customer_id,
          note: 'Booking dibatalkan otomatis karena pembayaran awal melewati batas waktu 5 menit.'
        }
      });

      await tx.notification.create({
        data: {
          user_id: fresh.customer_id,
          title: 'Booking Dibatalkan (Waktu Bayar Habis)',
          body: `Pembayaran awal untuk ${fresh.vehicle.plate_number} melewati batas waktu 5 menit sehingga booking dibatalkan otomatis. Silakan buat booking baru.`,
          sent_channel: NotificationChannel.push
        }
      });

      const admins = await tx.profile.findMany({ where: { role: 'admin' }, select: { id: true } });
      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((adm) => ({
            user_id: adm.id,
            title: 'Pembayaran Gagal & Booking Batal',
            body: `Booking kendaraan ${fresh.vehicle.plate_number} dibatalkan otomatis karena pembayaran awal (${formatRp(freshTotalTagihan)}) melewati batas 5 menit.`,
            sent_channel: NotificationChannel.push
          }))
        });
      }

      return true;
    });

    if (cancelled) {
      expiredIds.push(b.id);
    }
  }

  return { expiredIds };
}
