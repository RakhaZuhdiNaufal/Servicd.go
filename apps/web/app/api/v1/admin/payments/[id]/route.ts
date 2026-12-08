import { NextRequest } from 'next/server';
import { prisma, BookingStatus, NotificationChannel, PaymentStatus } from '@servicego/database';
import { isExpiredInitialPayment, updatePaymentSchema } from '@servicego/shared';
import { apiSuccess, apiError, apiCatch, HttpError } from '@/lib/response';
import { formatRp } from '@/lib/format';
import { expireOverdueInitialPayments, getInitialPaymentDeadline } from '@/lib/payment-expiration';

// PATCH /api/v1/admin/payments/:id — ubah status atau detail pembayaran.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    const existing = await prisma.payment.findUnique({
      where: { id },
      include: { booking: { select: { id: true, customer_id: true, vehicle: { select: { plate_number: true } } } } }
    });
    if (!existing) {
      return apiError('Pembayaran tidak ditemukan', 404);
    }

    const body = await request.json();
    const parsed = updatePaymentSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.errors[0]?.message || 'Validasi gagal', 422, parsed.error.format());
    }

    const { status, paid_at, ...rest } = parsed.data;
    const nextStatus = (status ?? existing.status) as PaymentStatus;

    // paid_at mengikuti status: terisi saat lunas, dikosongkan saat kembali menunggu atau gagal.
    const nextPaidAt =
      nextStatus === PaymentStatus.paid
        ? paid_at
          ? new Date(paid_at)
          : (existing.paid_at ?? new Date())
        : null;

    await expireOverdueInitialPayments(existing.booking_id);

    const txResult = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking-pay:${existing.booking_id}`}))`;

      const freshExisting = await tx.payment.findUnique({
        where: { id },
        include: {
          booking: {
            select: {
              id: true,
              status: true,
              customer_id: true,
              estimated_cost: true,
              final_cost: true,
              updated_at: true,
              vehicle: { select: { plate_number: true } },
              payments: { select: { status: true, amount: true } },
              status_history: {
                where: { status: BookingStatus.dikonfirmasi },
                orderBy: { changed_at: 'asc' },
                take: 1,
                select: { status: true, changed_at: true }
              }
            }
          }
        }
      });

      if (!freshExisting) {
        throw new HttpError('Pembayaran tidak ditemukan', 404);
      }

      if (nextStatus === PaymentStatus.paid) {
        if (freshExisting.booking.status === BookingStatus.dibatalkan) {
          throw new HttpError('Booking ini sudah dibatalkan, pembayaran tidak bisa ditandai lunas.', 409);
        }

        const totalTagihan = Math.round(
          Number(freshExisting.booking.final_cost ?? freshExisting.booking.estimated_cost ?? 0)
        );
        const totalPaid = Math.round(
          freshExisting.booking.payments
            .filter((p) => p.status === PaymentStatus.paid)
            .reduce((sum, p) => sum + Number(p.amount), 0)
        );
        const deadline = getInitialPaymentDeadline(freshExisting.booking);
        if (isExpiredInitialPayment(freshExisting.booking.status, totalPaid, totalTagihan, deadline)) {
          return { expired: true as const, row: null };
        }
      }

      const row = await tx.payment.update({
        where: { id },
        data: {
          ...rest,
          ...(status ? { status: nextStatus } : {}),
          paid_at: nextPaidAt
        },
        include: {
          booking: {
            select: {
              id: true,
              customer: { select: { full_name: true } },
              vehicle: { select: { plate_number: true } }
            }
          }
        }
      });

      if (
        status &&
        status !== freshExisting.status &&
        (status === PaymentStatus.paid || status === PaymentStatus.failed)
      ) {
        const typeText = row.payment_type === 'dp' ? 'DP (Uang Muka)' : 'Pelunasan';
        await tx.notification.create({
          data: {
            user_id: freshExisting.booking.customer_id,
            title: status === PaymentStatus.paid ? `${typeText} Diverifikasi` : `${typeText} Ditolak`,
            body:
              status === PaymentStatus.paid
                ? `Pembayaran ${typeText} sebesar ${formatRp(Number(row.amount))} untuk ${freshExisting.booking.vehicle.plate_number} telah diterima dan diverifikasi bengkel.`
                : `Pembayaran ${typeText} sebesar ${formatRp(Number(row.amount))} untuk ${freshExisting.booking.vehicle.plate_number} belum dapat diverifikasi. Silakan cek atau hubungi bengkel.`,
            sent_channel: NotificationChannel.push
          }
        });
      }

      return { expired: false as const, row };
    });

    if (txResult.expired) {
      await expireOverdueInitialPayments(existing.booking_id);
      return apiError('Batas waktu pembayaran awal 5 menit telah habis. Booking dibatalkan.', 409);
    }

    const message =
      status === 'paid'
        ? 'Pembayaran ditandai lunas'
        : status === 'failed'
          ? 'Pembayaran ditandai gagal'
          : status === 'pending'
            ? 'Pembayaran dikembalikan ke status menunggu'
            : 'Data pembayaran diperbarui';

    return apiSuccess(txResult.row, message);
  } catch (error: any) {
    return apiCatch(error, 'Gagal memperbarui pembayaran');
  }
}

/**
 * DELETE /api/v1/admin/payments/:id
 * Hanya untuk salah catat yang belum lunas. Pembayaran yang sudah lunas tidak dihapus
 * supaya rekap pemasukan tidak berubah diam-diam; tandai "gagal" bila memang batal.
 */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    const existing = await prisma.payment.findUnique({ where: { id } });
    if (!existing) {
      return apiError('Pembayaran tidak ditemukan', 404);
    }

    if (existing.status === PaymentStatus.paid) {
      return apiError(
        'Pembayaran yang sudah lunas tidak bisa dihapus. Ubah statusnya menjadi "gagal" bila transaksinya batal.',
        409
      );
    }

    await prisma.payment.delete({ where: { id } });
    return apiSuccess(null, 'Catatan pembayaran dihapus');
  } catch (error: any) {
    return apiCatch(error, 'Gagal menghapus catatan pembayaran');
  }
}
