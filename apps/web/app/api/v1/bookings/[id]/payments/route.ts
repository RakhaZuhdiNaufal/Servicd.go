import { NextRequest } from 'next/server';
import { prisma, NotificationChannel, PaymentMethod, PaymentStatus, PaymentType } from '@servicego/database';
import { customerSubmitPaymentSchema } from '@servicego/shared';
import { apiSuccess, apiError, apiCatch } from '@/lib/response';
import { getAuthenticatedUser } from '@/lib/auth';
import { formatRp } from '@/lib/format';

/**
 * POST /api/v1/bookings/[id]/payments
 * Pelanggan mengirimkan konfirmasi pembayaran manual (Transfer Bank) untuk DP atau Pelunasan sisa tagihan.
 * Pembayaran dicatat dengan status `pending` dan memicu notifikasi ke admin untuk diverifikasi.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await getAuthenticatedUser(request);
    if (!user || !user.profileId) {
      return apiError('Profil pengguna tidak ditemukan', 404);
    }

    const booking = await prisma.booking.findUnique({
      where: { id },
      include: {
        vehicle: { select: { plate_number: true } },
        payments: true
      }
    });

    if (!booking) {
      return apiError('Booking tidak ditemukan', 404);
    }

    if (booking.customer_id !== user.profileId && user.role !== 'admin') {
      return apiError('Anda tidak berhak mengirim pembayaran untuk booking ini', 403);
    }

    if (booking.status === 'dibatalkan') {
      return apiError('Booking ini sudah dibatalkan sehingga tidak dapat dibayar.', 409);
    }

    const body = await request.json();
    const parsed = customerSubmitPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.errors[0]?.message || 'Validasi pembayaran gagal', 422, parsed.error.format());
    }

    const { payment_type, method, amount, midtrans_ref, note } = parsed.data;

    const hasPending = booking.payments.some((p) => p.status === PaymentStatus.pending);
    if (hasPending) {
      return apiError(
        'Sudah ada pembayaran yang sedang menunggu verifikasi admin. Mohon tunggu hingga admin memprosesnya.',
        409
      );
    }

    const totalCost = Number(booking.final_cost ?? booking.estimated_cost);
    const totalPaid = booking.payments
      .filter((p) => p.status === PaymentStatus.paid)
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const remaining = Math.max(0, totalCost - totalPaid);

    if (remaining <= 0) {
      return apiError('Tagihan booking ini sudah lunas.', 409);
    }

    if (amount > remaining) {
      return apiError(`Nominal pembayaran (${formatRp(amount)}) melebihi sisa tagihan (${formatRp(remaining)}).`, 422);
    }

    const created = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          booking_id: booking.id,
          amount,
          payment_type: payment_type === 'dp' ? PaymentType.dp : PaymentType.pelunasan,
          method: method as PaymentMethod,
          status: PaymentStatus.pending,
          midtrans_ref: midtrans_ref || null,
          note:
            note ||
            (payment_type === 'dp'
              ? 'Pembayaran DP dikirim pelanggan (menunggu verifikasi admin)'
              : 'Pelunasan sisa tagihan dikirim pelanggan (menunggu verifikasi admin)')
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
            title: payment_type === 'dp' ? 'Verifikasi DP Pelanggan' : 'Verifikasi Pelunasan Pelanggan',
            body: `Pelanggan mengirim ${payment_type === 'dp' ? 'DP' : 'Pelunasan'} sebesar ${formatRp(amount)} untuk kendaraan ${booking.vehicle.plate_number}.`,
            sent_channel: NotificationChannel.push
          }))
        });
      }

      return payment;
    });

    return apiSuccess(created, 'Konfirmasi pembayaran berhasil dikirim dan menunggu verifikasi admin', 201);
  } catch (error: any) {
    return apiCatch(error, 'Gagal mengirim konfirmasi pembayaran');
  }
}
