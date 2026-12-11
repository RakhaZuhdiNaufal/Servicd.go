import { NextRequest } from 'next/server';
import { prisma, PaymentStatus } from '@servicego/database';
import { apiSuccess, apiError, apiCatch } from '@/lib/response';
import { getAuthenticatedUser } from '@/lib/auth';
import { expireOverdueInitialPayments } from '@/lib/payment-expiration';

/**
 * GET /api/v1/admin/notifications
 * Mengembalikan daftar pembayaran pelanggan yang menunggu verifikasi (`pending`)
 * dan riwayat notifikasi admin terbaru untuk popover lonceng Admin.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user || !user.profileId || user.role !== 'admin') {
      return apiError('Hanya admin yang dapat mengakses notifikasi ini', 403);
    }

    await expireOverdueInitialPayments();

    const [pendingPayments, notifications, unreadNotifCount] = await Promise.all([
      prisma.payment.findMany({
        where: { status: PaymentStatus.pending },
        include: {
          booking: {
            select: {
              id: true,
              customer: { select: { full_name: true } },
              vehicle: { select: { plate_number: true, brand: true, model: true } }
            }
          }
        },
        orderBy: { created_at: 'desc' },
        take: 15
      }),
      prisma.notification.findMany({
        where: { user_id: user.profileId },
        orderBy: { created_at: 'desc' },
        take: 15
      }),
      prisma.notification.count({
        where: { user_id: user.profileId, is_read: false }
      })
    ]);

    return apiSuccess(
      {
        pending_payments: pendingPayments,
        notifications,
        unread_count: unreadNotifCount,
        pending_payments_count: pendingPayments.length
      },
      'Notifikasi admin berhasil diambil'
    );
  } catch (error: any) {
    return apiCatch(error, 'Gagal mengambil notifikasi admin');
  }
}

/** PATCH /api/v1/admin/notifications — tandai semua notifikasi admin sudah dibaca. */
export async function PATCH(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user || !user.profileId || user.role !== 'admin') {
      return apiError('Hanya admin yang dapat mengakses notifikasi ini', 403);
    }

    await prisma.notification.updateMany({
      where: { user_id: user.profileId, is_read: false },
      data: { is_read: true }
    });

    return apiSuccess(null, 'Notifikasi ditandai sudah dibaca');
  } catch (error: any) {
    return apiCatch(error, 'Gagal memperbarui status notifikasi');
  }
}
