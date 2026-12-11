import { NextRequest } from 'next/server';
import { prisma, BookingStatus } from '@servicego/database';
import { apiSuccess, apiError, apiCatch } from '@/lib/response';
import { getAuthenticatedUser } from '@/lib/auth';
import { expireOverdueInitialPayments, getInitialPaymentDeadlineIso } from '@/lib/payment-expiration';

/**
 * POST /api/v1/bookings/[id]/expire
 * Dipanggil timer klien ketika batas 5 menit pembayaran awal habis,
 * untuk memastikan status booking & pembayaran di server diperbarui secara aman.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await getAuthenticatedUser(request);
    if (!user || !user.profileId) {
      return apiError('Profil pengguna tidak ditemukan', 404);
    }

    const booking = await prisma.booking.findUnique({
      where: { id },
      select: { id: true, customer_id: true, status: true }
    });

    if (!booking) {
      return apiError('Booking tidak ditemukan', 404);
    }

    if (booking.customer_id !== user.profileId && user.role !== 'admin') {
      return apiError('Akses ditolak: Anda tidak berhak mengelola booking ini', 403);
    }

    const { expiredIds } = await expireOverdueInitialPayments(id);

    const fresh = await prisma.booking.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        estimated_cost: true,
        final_cost: true,
        updated_at: true,
        payments: { select: { status: true, amount: true } },
        status_history: {
          where: { status: BookingStatus.dikonfirmasi },
          orderBy: { changed_at: 'asc' },
          take: 1,
          select: { status: true, changed_at: true }
        }
      }
    });

    return apiSuccess(
      {
        expired: expiredIds.includes(id),
        status: fresh?.status ?? booking.status,
        payment_deadline_at: fresh ? getInitialPaymentDeadlineIso(fresh) : null
      },
      expiredIds.includes(id)
        ? 'Booking dibatalkan karena batas waktu pembayaran awal 5 menit telah habis'
        : 'Status batas waktu pembayaran diperiksa'
    );
  } catch (error: any) {
    return apiCatch(error, 'Gagal memproses batas waktu pembayaran booking');
  }
}
