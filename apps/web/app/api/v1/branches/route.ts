import { NextRequest } from 'next/server';
import { prisma, BookingStatus } from '@servicego/database';
import { DEPOK_SLOT_QUOTA } from '@servicego/shared';
import { apiSuccess, apiCatch } from '@/lib/response';
import { findDepokBranch } from '@/lib/branch';
import { OPERATING_SLOTS, todayWIB, wibDayRange } from '@/lib/wib';

export async function GET(_request: NextRequest) {
  try {
    const depokBranch = await findDepokBranch();
    if (!depokBranch) {
      return apiSuccess([], 'Daftar cabang bengkel berhasil diambil');
    }

    const { start: startOfDay, end: endOfDay } = wibDayRange(todayWIB());

    const [mechanics, bookedToday] = await Promise.all([
      prisma.mechanic.findMany({
        where: { branch_id: depokBranch.id, is_active: true },
        select: {
          id: true,
          branch_id: true,
          full_name: true,
          specialty: true,
          is_active: true
        },
        orderBy: { full_name: 'asc' }
      }),
      prisma.booking.count({
        where: {
          branch_id: depokBranch.id,
          scheduled_at: { gte: startOfDay, lte: endOfDay },
          status: { not: BookingStatus.dibatalkan }
        }
      })
    ]);

    const totalDailySlots = OPERATING_SLOTS.length * DEPOK_SLOT_QUOTA;
    const availableCount = Math.max(0, totalDailySlots - bookedToday);

    const enrichedBranch = {
      id: depokBranch.id,
      name: depokBranch.name,
      address: depokBranch.address,
      phone: depokBranch.phone,
      capacity_per_slot: DEPOK_SLOT_QUOTA,
      available_slots_count: availableCount,
      mechanics
    };

    return apiSuccess([enrichedBranch], 'Daftar cabang bengkel berhasil diambil');
  } catch (error: any) {
    return apiCatch(error, 'Gagal mengambil data cabang bengkel');
  }
}
