import { NextRequest } from 'next/server';
import { prisma, BookingStatus, NotificationChannel, PaymentMethod, PaymentStatus, PaymentType } from '@servicego/database';
import {
  customerSubmitPaymentSchema,
  customerUpdatePendingPaymentSchema,
  DP_PERCENT,
  isExpiredInitialPayment
} from '@servicego/shared';
import { apiSuccess, apiError, apiCatch, HttpError } from '@/lib/response';
import { getAuthenticatedUser } from '@/lib/auth';
import { formatRp } from '@/lib/format';
import { expireOverdueInitialPayments, getInitialPaymentDeadline } from '@/lib/payment-expiration';

const EXPIRED_PAYMENT_MESSAGE =
  'Batas waktu pembayaran awal 5 menit telah habis. Booking dibatalkan, silakan buat booking baru.';

async function loadAuthorizedBooking(request: NextRequest, id: string) {
  const user = await getAuthenticatedUser(request);
  if (!user || !user.profileId) {
    return { error: apiError('Profil pengguna tidak ditemukan', 404) };
  }

  const booking = await prisma.booking.findUnique({
    where: { id },
    select: {
      id: true,
      customer_id: true,
      status: true
    }
  });

  if (!booking) {
    return { error: apiError('Booking tidak ditemukan', 404) };
  }

  if (booking.customer_id !== user.profileId && user.role !== 'admin') {
    return { error: apiError('Anda tidak berhak mengelola pembayaran untuk booking ini', 403) };
  }

  const { expiredIds } = await expireOverdueInitialPayments(id);
  if (expiredIds.includes(id)) {
    return { error: apiError(EXPIRED_PAYMENT_MESSAGE, 409) };
  }

  const latest = await prisma.booking.findUnique({
    where: { id },
    select: {
      id: true,
      customer_id: true,
      status: true
    }
  });

  if (!latest) {
    return { error: apiError('Booking tidak ditemukan', 404) };
  }

  if (latest.status === BookingStatus.menunggu) {
    return {
      error: apiError(
        'Booking masih menunggu konfirmasi admin. Pembayaran baru dapat dilakukan setelah booking dikonfirmasi.',
        409
      )
    };
  }

  if (latest.status === BookingStatus.dibatalkan) {
    return { error: apiError('Booking ini sudah dibatalkan sehingga tidak dapat dibayar.', 409) };
  }

  return { booking: latest, user };
}

/**
 * POST /api/v1/bookings/[id]/payments
 * Pelanggan mengirimkan konfirmasi atau simulasi pembayaran Transfer Bank untuk DP atau Pelunasan sisa tagihan.
 * Pembayaran Transfer Bank tidak pernah menyentuh gateway QRIS.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authz = await loadAuthorizedBooking(request, id);
    if (authz.error) return authz.error;

    const body = await request.json();
    const parsed = customerSubmitPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.errors[0]?.message || 'Validasi pembayaran gagal', 422, parsed.error.format());
    }

    const { payment_type, method, amount, midtrans_ref, note, simulate_paid } = parsed.data;
    const isInstantPaid = method === PaymentMethod.transfer && simulate_paid === true;

    const txResult = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking-pay:${id}`}))`;

      const freshBooking = await tx.booking.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          estimated_cost: true,
          final_cost: true,
          updated_at: true,
          customer_id: true,
          vehicle: { select: { plate_number: true } },
          payments: true,
          status_history: {
            where: { status: BookingStatus.dikonfirmasi },
            orderBy: { changed_at: 'asc' },
            take: 1,
            select: { status: true, changed_at: true }
          }
        }
      });

      if (!freshBooking) {
        throw new HttpError('Booking tidak ditemukan', 404);
      }
      if (freshBooking.status === BookingStatus.menunggu) {
        throw new HttpError(
          'Booking masih menunggu konfirmasi admin. Pembayaran baru dapat dilakukan setelah booking dikonfirmasi.',
          409
        );
      }
      if (freshBooking.status === BookingStatus.dibatalkan) {
        throw new HttpError('Booking ini sudah dibatalkan sehingga tidak dapat dibayar.', 409);
      }

      const totalCost = Number(freshBooking.final_cost ?? freshBooking.estimated_cost);
      const totalPaid = Math.round(
        freshBooking.payments
          .filter((p) => p.status === PaymentStatus.paid)
          .reduce((sum, p) => sum + Number(p.amount), 0)
      );
      const remaining = Math.max(0, Math.round(totalCost - totalPaid));

      if (remaining <= 0) {
        throw new HttpError('Tagihan booking ini sudah lunas.', 409);
      }

      const deadline = getInitialPaymentDeadline(freshBooking);
      if (isExpiredInitialPayment(freshBooking.status, totalPaid, totalCost, deadline)) {
        return { expired: true as const, payment: null };
      }

      if (amount > remaining) {
        throw new HttpError(
          `Nominal pembayaran (${formatRp(amount)}) melebihi sisa tagihan (${formatRp(remaining)}).`,
          422
        );
      }

      if (payment_type === 'dp' && totalPaid > 0) {
        throw new HttpError('DP hanya berlaku untuk pembayaran pertama sebelum ada pembayaran masuk.', 422);
      }

      // Ganti metode pembayaran secara bersih: hapus pembayaran pending yang ada pada booking ini.
      await tx.payment.deleteMany({
        where: {
          booking_id: freshBooking.id,
          status: PaymentStatus.pending
        }
      });

      const defaultNote = isInstantPaid
        ? payment_type === 'dp'
          ? `DP ${DP_PERCENT}% Transfer Bank dikonfirmasi oleh pelanggan`
          : 'Pelunasan Transfer Bank dikonfirmasi oleh pelanggan'
        : payment_type === 'dp'
          ? 'Pembayaran DP dikirim pelanggan (menunggu verifikasi admin)'
          : 'Pelunasan sisa tagihan dikirim pelanggan (menunggu verifikasi admin)';

      const payment = await tx.payment.create({
        data: {
          booking_id: freshBooking.id,
          amount,
          payment_type: payment_type === 'dp' ? PaymentType.dp : PaymentType.pelunasan,
          method: method as PaymentMethod,
          status: isInstantPaid ? PaymentStatus.paid : PaymentStatus.pending,
          paid_at: isInstantPaid ? new Date() : null,
          midtrans_ref: midtrans_ref || null,
          note: note || defaultNote
        }
      });

      const admins = await tx.profile.findMany({
        where: { role: 'admin' },
        select: { id: true }
      });

      if (isInstantPaid) {
        const label = payment_type === 'dp' ? `DP ${DP_PERCENT}%` : 'Pelunasan';
        await tx.notification.create({
          data: {
            user_id: freshBooking.customer_id,
            title: `${label} Transfer Bank Berhasil`,
            body: `Pembayaran ${label} sebesar ${formatRp(amount)} untuk ${freshBooking.vehicle.plate_number} telah dikonfirmasi.`,
            sent_channel: NotificationChannel.push
          }
        });

        if (admins.length > 0) {
          await tx.notification.createMany({
            data: admins.map((adm) => ({
              user_id: adm.id,
              title: `${label} Transfer Bank Diterima`,
              body: `Pembayaran ${label} sebesar ${formatRp(amount)} untuk ${freshBooking.vehicle.plate_number} dikonfirmasi pelanggan via Transfer Bank.`,
              sent_channel: NotificationChannel.push
            }))
          });
        }
      } else if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((adm) => ({
            user_id: adm.id,
            title: payment_type === 'dp' ? 'Verifikasi DP Pelanggan' : 'Verifikasi Pelunasan Pelanggan',
            body: `Pelanggan mengirim ${payment_type === 'dp' ? 'DP' : 'Pelunasan'} sebesar ${formatRp(amount)} untuk kendaraan ${freshBooking.vehicle.plate_number}.`,
            sent_channel: NotificationChannel.push
          }))
        });
      }

      return { expired: false as const, payment };
    });

    if (txResult.expired) {
      await expireOverdueInitialPayments(id);
      return apiError(EXPIRED_PAYMENT_MESSAGE, 409);
    }

    return apiSuccess(
      txResult.payment,
      isInstantPaid
        ? 'Pembayaran Transfer Bank berhasil dikonfirmasi'
        : 'Konfirmasi pembayaran berhasil dikirim dan menunggu verifikasi admin',
      201
    );
  } catch (error: any) {
    return apiCatch(error, 'Gagal mengirim konfirmasi pembayaran');
  }
}

/**
 * PATCH /api/v1/bookings/[id]/payments
 * Pelanggan mengonfirmasi "sudah bayar" untuk Transfer Bank tertunda atau membatalkan pembayaran tertunda untuk ganti metode.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authz = await loadAuthorizedBooking(request, id);
    if (authz.error) return authz.error;

    const body = await request.json();
    const parsed = customerUpdatePendingPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.errors[0]?.message || 'Validasi aksi pembayaran gagal', 422, parsed.error.format());
    }

    const { action, payment_id } = parsed.data;

    const txResult = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking-pay:${id}`}))`;

      const freshBooking = await tx.booking.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          estimated_cost: true,
          final_cost: true,
          updated_at: true,
          customer_id: true,
          vehicle: { select: { plate_number: true } },
          payments: true,
          status_history: {
            where: { status: BookingStatus.dikonfirmasi },
            orderBy: { changed_at: 'asc' },
            take: 1,
            select: { status: true, changed_at: true }
          }
        }
      });

      if (!freshBooking) {
        throw new HttpError('Booking tidak ditemukan', 404);
      }
      if (freshBooking.status === BookingStatus.menunggu) {
        throw new HttpError(
          'Booking masih menunggu konfirmasi admin. Pembayaran baru dapat dilakukan setelah booking dikonfirmasi.',
          409
        );
      }
      if (freshBooking.status === BookingStatus.dibatalkan) {
        throw new HttpError('Booking ini sudah dibatalkan sehingga tidak dapat dibayar.', 409);
      }

      if (action === 'cancel_pending') {
        await tx.payment.deleteMany({
          where: {
            booking_id: freshBooking.id,
            status: PaymentStatus.pending
          }
        });
        return { expired: false as const, data: { ok: true } };
      }

      const totalCost = Number(freshBooking.final_cost ?? freshBooking.estimated_cost);
      const totalPaid = Math.round(
        freshBooking.payments
          .filter((p) => p.status === PaymentStatus.paid)
          .reduce((sum, p) => sum + Number(p.amount), 0)
      );
      const remaining = Math.max(0, Math.round(totalCost - totalPaid));

      if (remaining <= 0) {
        throw new HttpError('Tagihan booking ini sudah lunas.', 409);
      }

      const deadline = getInitialPaymentDeadline(freshBooking);
      if (isExpiredInitialPayment(freshBooking.status, totalPaid, totalCost, deadline)) {
        return { expired: true as const, data: null };
      }

      const target = await tx.payment.findFirst({
        where: {
          ...(payment_id ? { id: payment_id } : {}),
          booking_id: freshBooking.id,
          method: PaymentMethod.transfer,
          status: PaymentStatus.pending
        },
        orderBy: { created_at: 'desc' }
      });

      if (!target) {
        throw new HttpError('Pembayaran Transfer Bank yang menunggu konfirmasi tidak ditemukan.', 404);
      }

      const targetAmount = Number(target.amount);
      if (targetAmount > remaining) {
        throw new HttpError(
          `Nominal pembayaran (${formatRp(targetAmount)}) melebihi sisa tagihan (${formatRp(remaining)}).`,
          422
        );
      }

      const confirmNote =
        target.payment_type === PaymentType.dp
          ? `DP ${DP_PERCENT}% Transfer Bank dikonfirmasi oleh pelanggan`
          : 'Pelunasan Transfer Bank dikonfirmasi oleh pelanggan';

      const { count } = await tx.payment.updateMany({
        where: { id: target.id, status: PaymentStatus.pending },
        data: {
          status: PaymentStatus.paid,
          paid_at: new Date(),
          note: confirmNote
        }
      });

      if (count === 0) {
        throw new HttpError('Pembayaran sudah diproses sebelumnya.', 409);
      }

      const label = target.payment_type === PaymentType.dp ? `DP ${DP_PERCENT}%` : 'Pelunasan';
      await tx.notification.create({
        data: {
          user_id: freshBooking.customer_id,
          title: `${label} Transfer Bank Berhasil`,
          body: `Pembayaran ${label} sebesar ${formatRp(targetAmount)} untuk ${freshBooking.vehicle.plate_number} telah dikonfirmasi.`,
          sent_channel: NotificationChannel.push
        }
      });

      const admins = await tx.profile.findMany({
        where: { role: 'admin' },
        select: { id: true }
      });

      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((adm) => ({
            user_id: adm.id,
            title: `${label} Transfer Bank Diterima`,
            body: `Pembayaran ${label} sebesar ${formatRp(targetAmount)} untuk ${freshBooking.vehicle.plate_number} dikonfirmasi pelanggan via Transfer Bank.`,
            sent_channel: NotificationChannel.push
          }))
        });
      }

      const updatedPayment = await tx.payment.findUnique({ where: { id: target.id } });
      return { expired: false as const, data: updatedPayment };
    });

    if (txResult.expired) {
      await expireOverdueInitialPayments(id);
      return apiError(EXPIRED_PAYMENT_MESSAGE, 409);
    }

    return apiSuccess(
      txResult.data,
      action === 'cancel_pending'
        ? 'Pembayaran tertunda berhasil dibatalkan'
        : 'Pembayaran Transfer Bank berhasil dikonfirmasi'
    );
  } catch (error: any) {
    return apiCatch(error, 'Gagal memperbarui status pembayaran');
  }
}
