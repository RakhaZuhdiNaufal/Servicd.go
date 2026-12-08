import { NextRequest } from 'next/server';
import { prisma, BookingStatus } from '@servicego/database';
import {
  createBookingSchema,
  computePromoDiscount,
  promoBlockReason,
  DEPOK_SLOT_QUOTA
} from '@servicego/shared';
import { apiSuccess, apiError, apiCatch, HttpError } from '@/lib/response';
import { getAuthenticatedUser } from '@/lib/auth';
import { findDepokBranch } from '@/lib/branch';
import { hasDuplicateSameDayVehicleBooking, remainingSlotQuota } from '@/lib/capacity';
import { expireOverdueInitialPayments, getInitialPaymentDeadlineIso } from '@/lib/payment-expiration';
import { toPromoDTO } from '@/lib/promo';
import { OPERATING_SLOTS, toWIBParts, wibDayRange } from '@/lib/wib';

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user || !user.profileId) {
      return apiError('Profil pengguna tidak ditemukan', 404);
    }

    await expireOverdueInitialPayments();

    const bookings = await prisma.booking.findMany({
      where: { customer_id: user.profileId },
      include: {
        vehicle: true,
        booking_services: {
          include: {
            service: true
          }
        },
        mechanic: {
          select: {
            id: true,
            full_name: true,
            specialty: true
          }
        },
        branch: {
          select: {
            id: true,
            name: true,
            address: true,
            phone: true
          }
        },
        payments: true,
        status_history: {
          where: { status: BookingStatus.dikonfirmasi },
          orderBy: { changed_at: 'asc' },
          take: 1,
          select: { status: true, changed_at: true }
        }
      },
      orderBy: { created_at: 'desc' }
    });

    const data = bookings.map(({ status_history, ...b }) => ({
      ...b,
      payment_deadline_at: getInitialPaymentDeadlineIso({ ...b, status_history })
    }));

    return apiSuccess(data, 'Riwayat booking berhasil diambil');
  } catch (error: any) {
    return apiCatch(error, 'Gagal mengambil riwayat booking');
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user || !user.profileId) {
      return apiError('Profil pengguna tidak ditemukan', 404);
    }

    const body = await request.json();
    const parsed = createBookingSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(parsed.error.errors[0]?.message || 'Validasi gagal', 422, parsed.error.format());
    }

    const {
      vehicle_id,
      service_ids,
      scheduled_at,
      complaint_notes,
      branch_id,
      promo_code,
      diagnostic_summary
    } = parsed.data;

    // 1. Verifikasi kepemilikan kendaraan
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: vehicle_id }
    });

    if (!vehicle || vehicle.owner_id !== user.profileId) {
      return apiError('Kendaraan tidak ditemukan atau bukan milik Anda', 403);
    }

    // 2. Verifikasi layanan yang dipilih & hitung estimasi biaya
    const services = await prisma.service.findMany({
      where: {
        id: { in: service_ids },
        is_active: true
      }
    });

    if (services.length !== service_ids.length) {
      return apiError('Satu atau lebih layanan tidak valid atau tidak aktif', 400);
    }

    const subtotal = services.reduce(
      (sum, s) => sum + Number(s.price),
      0
    );

    // Kode promo (opsional): voucher diambil dari tabel `promos` yang dikelola admin.
    let promoNote: string | null = null;
    let estimatedCost = subtotal;
    let appliedPromo: { id: string; code: string; discount: number } | null = null;
    if (promo_code && promo_code.trim()) {
      const row = await prisma.promo.findUnique({ where: { code: promo_code.trim().toUpperCase() } });
      if (!row) {
        return apiError('Kode promo tidak dikenal atau sudah tidak berlaku', 422);
      }

      const promo = toPromoDTO(row);
      const blocked = promoBlockReason(promo, subtotal);
      if (blocked) {
        return apiError(blocked, 422);
      }

      // Batas pemakaian per pelanggan dihitung dari riwayat penukaran.
      if (promo.per_customer_limit != null) {
        const usedByCustomer = await prisma.promoRedemption.count({
          where: { promo_id: row.id, customer_id: user.profileId }
        });
        if (usedByCustomer >= promo.per_customer_limit) {
          return apiError(
            `Kode ${promo.code} hanya bisa dipakai ${promo.per_customer_limit}x per pelanggan dan kamu sudah memakainya.`,
            422
          );
        }
      }

      const discount = computePromoDiscount(promo, subtotal);
      estimatedCost = subtotal - discount;
      appliedPromo = { id: row.id, code: promo.code, discount };
      promoNote = `Kode promo ${promo.code}: potongan Rp ${discount.toLocaleString('id-ID')} dari estimasi Rp ${subtotal.toLocaleString('id-ID')}`;
    }

    // 3. Tentukan cabang (fokus cabang Depok saja)
    const depokBranch = await findDepokBranch();
    if (!depokBranch) {
      return apiError('Belum ada cabang bengkel yang tersedia', 400);
    }

    if (branch_id && branch_id !== depokBranch.id) {
      return apiError('Layanan booking saat ini hanya tersedia untuk cabang Depok.', 422);
    }

    const targetBranchId = depokBranch.id;

    const scheduledDate = new Date(scheduled_at);

    // Jadwal harus jatuh tepat di salah satu jam slot operasional (WIB) dan belum lewat.
    const { date: wibDate, time: wibTime } = toWIBParts(scheduledDate);
    if (!OPERATING_SLOTS.includes(wibTime)) {
      return apiError(`Jam ${wibTime} WIB bukan jam slot bengkel. Pilih salah satu: ${OPERATING_SLOTS.join(', ')}`, 422);
    }
    if (scheduledDate.getTime() <= Date.now()) {
      return apiError('Jadwal yang dipilih sudah lewat. Pilih tanggal atau jam lain.', 422);
    }

    // Batalkan booking yang melewati batas waktu pembayaran awal 5 menit terlebih dahulu
    // agar tidak memblokir booking ulang maupun kuota slot jam.
    await expireOverdueInitialPayments();

    // 4. Jalankan Transaksi Database Atomic (Cek batasan harian + kuota jam + Insert Booking + Insert BookingService + Insert History)
    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking:${targetBranchId}:${wibDate}`}))`;

      const { start: dayStart, end: dayEnd } = wibDayRange(wibDate);

      // Aturan harian: 1 customer hanya boleh punya 1 booking non-dibatalkan per hari,
      // kecuali untuk mobil/kendaraan yang berbeda.
      const customerSameDayBookings = await tx.booking.findMany({
        where: {
          customer_id: user.profileId,
          scheduled_at: { gte: dayStart, lte: dayEnd },
          status: { not: BookingStatus.dibatalkan }
        },
        select: {
          status: true,
          vehicle_id: true,
          vehicle: { select: { plate_number: true } }
        }
      });

      if (hasDuplicateSameDayVehicleBooking(customerSameDayBookings, vehicle_id, vehicle.plate_number)) {
        throw new HttpError(
          'Anda sudah memiliki booking pada tanggal ini untuk kendaraan tersebut. Untuk booking di hari yang sama, pilih kendaraan lain atau batalkan booking sebelumnya.',
          409
        );
      }

      // Kuota per jam di cabang Depok: maksimal 3 mobil per tanggal per slot jam (08.00–16.00).
      const sameDayBranchBookings = await tx.booking.findMany({
        where: {
          branch_id: targetBranchId,
          scheduled_at: { gte: dayStart, lte: dayEnd },
          status: { not: BookingStatus.dibatalkan }
        },
        select: {
          scheduled_at: true
        }
      });

      if (remainingSlotQuota(sameDayBranchBookings.map((b) => b.scheduled_at), wibTime, DEPOK_SLOT_QUOTA) === 0) {
        throw new HttpError(
          'Kuota slot jam ini di cabang Depok sudah penuh (maksimal 3 mobil per jam). Silakan pilih jam atau tanggal lain.',
          409
        );
      }

      const combinedComplaint = diagnostic_summary
        ? `[Diagnosa Awal]: ${diagnostic_summary}${complaint_notes ? `\nKeluhan tambahan: ${complaint_notes}` : ''}`
        : complaint_notes ?? null;

      // Buat row booking
      const newBooking = await tx.booking.create({
        data: {
          customer_id: user.profileId,
          vehicle_id,
          branch_id: targetBranchId,
          scheduled_at: scheduledDate,
          status: BookingStatus.menunggu,
          complaint_notes: combinedComplaint,
          estimated_cost: estimatedCost
        }
      });

      // Insert junction BookingService
      await tx.bookingService.createMany({
        data: services.map((s) => ({
          booking_id: newBooking.id,
          service_id: s.id,
          price_at_booking: s.price
        }))
      });

      // Catat pemakaian voucher. Kuota dikurangi dengan update bersyarat: kalau pelanggan lain
      // menghabiskan sisa kuota di detik yang sama, booking ini dibatalkan daripada kuota jebol.
      if (appliedPromo) {
        const { count } = await tx.promo.updateMany({
          where: {
            id: appliedPromo.id,
            is_active: true,
            OR: [{ quota: null }, { used_count: { lt: prisma.promo.fields.quota } }]
          },
          data: { used_count: { increment: 1 } }
        });
        if (count === 0) {
          throw new HttpError('Kuota kode promo ini baru saja habis. Coba tanpa kode promo atau pakai kode lain.', 409);
        }

        await tx.promoRedemption.create({
          data: {
            promo_id: appliedPromo.id,
            booking_id: newBooking.id,
            customer_id: user.profileId,
            discount_amount: appliedPromo.discount
          }
        });
      }

      // Insert riwayat status awal
      await tx.bookingStatusHistory.create({
        data: {
          booking_id: newBooking.id,
          status: BookingStatus.menunggu,
          changed_by: user.profileId,
          note: promoNote ? `Booking berhasil dibuat oleh pelanggan. ${promoNote}` : 'Booking berhasil dibuat oleh pelanggan'
        }
      });

      return newBooking;
    });

    // Ambil data lengkap untuk response
    const completeBooking = await prisma.booking.findUnique({
      where: { id: result.id },
      include: {
        vehicle: true,
        booking_services: {
          include: {
            service: true
          }
        },
        payments: true,
        status_history: true
      }
    });

    return apiSuccess(
      completeBooking
        ? { ...completeBooking, payment_deadline_at: getInitialPaymentDeadlineIso(completeBooking) }
        : completeBooking,
      'Booking berhasil dibuat',
      201
    );
  } catch (error: any) {
    return apiCatch(error, 'Gagal membuat booking');
  }
}
