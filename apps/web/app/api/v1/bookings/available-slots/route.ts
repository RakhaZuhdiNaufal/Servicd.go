import { NextRequest } from 'next/server';
import { prisma, BookingStatus } from '@servicego/database';
import { availableSlotsQuerySchema, DEPOK_SLOT_QUOTA } from '@servicego/shared';
import { apiSuccess, apiError, apiCatch } from '@/lib/response';
import { findDepokBranch } from '@/lib/branch';
import { countSlotCars } from '@/lib/capacity';
import { expireOverdueInitialPayments } from '@/lib/payment-expiration';
import { OPERATING_SLOTS, wibDateTime, wibDayRange } from '@/lib/wib';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get('date');
    const branchIdParam = searchParams.get('branch_id');

    const parsed = availableSlotsQuerySchema.safeParse({
      date: dateParam,
      branch_id: branchIdParam || undefined
    });

    if (!parsed.success) {
      return apiError(parsed.error.errors[0]?.message || 'Query parameter tidak valid', 422);
    }

    const { date, branch_id } = parsed.data;

    const depokBranch = await findDepokBranch();
    if (!depokBranch) {
      return apiError('Cabang bengkel Depok belum tersedia', 404);
    }

    if (branch_id && branch_id !== depokBranch.id) {
      return apiError('Layanan booking hanya tersedia di cabang Depok.', 422);
    }

    // Pastikan booking yang pembayaran awalnya sudah lewat 5 menit dibatalkan dulu
    // supaya kuota slot jam langsung terbuka kembali.
    await expireOverdueInitialPayments();

    const { start: startOfDay, end: endOfDay } = wibDayRange(date);

    const existingBookings = await prisma.booking.findMany({
      where: {
        branch_id: depokBranch.id,
        scheduled_at: { gte: startOfDay, lte: endOfDay },
        status: { not: BookingStatus.dibatalkan }
      },
      select: { scheduled_at: true }
    });

    const existingScheduledAts = existingBookings.map((b) => b.scheduled_at);

    const slots = OPERATING_SLOTS.map((timeStr) => {
      const slotTime = wibDateTime(date, timeStr);
      const isPast = slotTime.getTime() <= Date.now();
      const bookedCount = countSlotCars(existingScheduledAts, timeStr);
      const remaining = isPast ? 0 : Math.max(0, DEPOK_SLOT_QUOTA - bookedCount);

      return {
        time: timeStr,
        scheduled_at: slotTime.toISOString(),
        capacity: DEPOK_SLOT_QUOTA,
        booked: bookedCount,
        available: remaining,
        is_available: remaining > 0
      };
    });

    return apiSuccess(
      {
        date,
        branch_id: depokBranch.id,
        capacity_per_slot: DEPOK_SLOT_QUOTA,
        slots
      },
      'Informasi slot waktu tersedia berhasil diambil'
    );
  } catch (error: any) {
    return apiCatch(error, 'Gagal memeriksa slot waktu');
  }
}
