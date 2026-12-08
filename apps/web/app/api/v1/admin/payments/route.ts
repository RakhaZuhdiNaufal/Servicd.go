import { NextRequest } from 'next/server';
import { prisma, Prisma, BookingStatus, PaymentStatus, PaymentType, PaymentMethod } from '@servicego/database';
import { createPaymentSchema, isExpiredInitialPayment } from '@servicego/shared';
import { apiSuccess, apiError, apiCatch, HttpError } from '@/lib/response';
import { getAuthenticatedUser } from '@/lib/auth';
import { expireOverdueInitialPayments, getInitialPaymentDeadline } from '@/lib/payment-expiration';
import { isIsoDate, toWIBParts, wibDayRange } from '@/lib/wib';

const PAGE_LIMIT_MAX = 100;

function isStatus(v: string | null): v is PaymentStatus {
  return v === 'pending' || v === 'paid' || v === 'failed';
}

function isType(v: string | null): v is PaymentType {
  return v === 'dp' || v === 'pelunasan';
}

/**
 * GET /api/v1/admin/payments
 * Daftar pembayaran + rekap pemasukan. Filter: status, jenis, rentang tanggal (WIB),
 * pencarian (nama pelanggan / plat / kode booking), dan booking_id tertentu.
 */
export async function GET(request: NextRequest) {
  try {
    await expireOverdueInitialPayments();

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get('status');
    const typeParam = searchParams.get('type');
    const bookingId = searchParams.get('booking_id');
    const search = searchParams.get('search')?.trim();
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(PAGE_LIMIT_MAX, parseInt(searchParams.get('limit') || '20', 10)));

    if ((startDate && !isIsoDate(startDate)) || (endDate && !isIsoDate(endDate))) {
      return apiError('Format tanggal harus YYYY-MM-DD', 422);
    }

    const where: Prisma.PaymentWhereInput = {};
    if (isStatus(statusParam)) where.status = statusParam;
    if (isType(typeParam)) where.payment_type = typeParam;
    if (bookingId) where.booking_id = bookingId;

    // Rentang tanggal memakai waktu pencatatan, supaya pembayaran berstatus menunggu
    // (yang belum punya paid_at) tetap muncul di laporan hariannya.
    if (startDate || endDate) {
      where.created_at = {};
      if (startDate) where.created_at.gte = wibDayRange(startDate).start;
      if (endDate) where.created_at.lte = wibDayRange(endDate).end;
    }

    if (search) {
      where.booking = {
        OR: [
          { customer: { full_name: { contains: search, mode: 'insensitive' } } },
          { vehicle: { plate_number: { contains: search, mode: 'insensitive' } } }
        ]
      };
    }

    const [total, payments, grouped] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({
        where,
        include: {
          booking: {
            select: {
              id: true,
              status: true,
              scheduled_at: true,
              estimated_cost: true,
              final_cost: true,
              customer: { select: { id: true, full_name: true, phone: true } },
              vehicle: { select: { plate_number: true, brand: true, model: true } }
            }
          },
          recorder: { select: { id: true, full_name: true } }
        },
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit
      }),
      // Rekap mengikuti filter yang sama, tapi tanpa paginasi.
      prisma.payment.groupBy({
        by: ['status', 'payment_type'],
        where,
        _sum: { amount: true },
        _count: { id: true }
      })
    ]);

    // DP dikelompokkan sebagai "Uang Hangat" (titipan/deposit sementara, bukan pendapatan lunas final).
    // Hanya "pelunasan" yang berstatus paid yang dihitung sebagai "Uang Masuk / Lunas".
    const summary = {
      paid: 0, // Uang Masuk (Pelunasan Lunas)
      settled_paid: 0,
      settled_paid_count: 0,
      dp_warm: 0, // Uang Hangat (DP Paid)
      dp_warm_count: 0,
      total_received: 0, // Total uang yang diterima di kasir/bank (Pelunasan + DP)
      pending: 0,
      pending_count: 0,
      failed: 0,
      failed_count: 0
    };

    for (const row of grouped) {
      const amount = row._sum.amount ? Number(row._sum.amount) : 0;
      const count = row._count.id;

      if (row.status === PaymentStatus.paid) {
        summary.total_received += amount;
        if (row.payment_type === PaymentType.pelunasan) {
          summary.settled_paid += amount;
          summary.settled_paid_count += count;
        } else if (row.payment_type === PaymentType.dp) {
          summary.dp_warm += amount;
          summary.dp_warm_count += count;
        }
      } else if (row.status === PaymentStatus.pending) {
        summary.pending += amount;
        summary.pending_count += count;
      } else {
        summary.failed += amount;
        summary.failed_count += count;
      }
    }

    // Uang Masuk / Lunas hanya mencakup pelunasan yang paid (tidak mencampur DP)
    summary.paid = summary.settled_paid;

    // Grafik pemasukan harian: dipisahkan antara pelunasan lunas dan DP (uang hangat),
    // dikelompokkan per tanggal WIB.
    const paidRows = await prisma.payment.findMany({
      where: { ...where, status: PaymentStatus.paid },
      select: { amount: true, payment_type: true, paid_at: true, created_at: true },
      orderBy: { created_at: 'asc' },
      take: 2000
    });

    const byDay = new Map<string, { settled: number; dp: number; total: number }>();
    for (const p of paidRows) {
      const day = toWIBParts(p.paid_at ?? p.created_at).date;
      const cur = byDay.get(day) ?? { settled: 0, dp: 0, total: 0 };
      const val = Number(p.amount);
      if (p.payment_type === PaymentType.pelunasan) {
        cur.settled += val;
      } else {
        cur.dp += val;
      }
      cur.total += val;
      byDay.set(day, cur);
    }
    const daily = [...byDay.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, val]) => ({ day, amount: val.settled, dp_amount: val.dp, total: val.total }));

    return apiSuccess(
      {
        payments,
        summary,
        daily,
        meta: {
          total,
          page,
          limit,
          total_pages: Math.ceil(total / limit)
        }
      },
      'Daftar pembayaran berhasil diambil'
    );
  } catch (error: any) {
    return apiCatch(error, 'Gagal mengambil data pembayaran');
  }
}

/** POST /api/v1/admin/payments — admin mencatat pembayaran pelanggan di kasir. */
export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    const body = await request.json();
    const parsed = createPaymentSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(parsed.error.errors[0]?.message || 'Validasi gagal', 422, parsed.error.format());
    }

    const { booking_id, amount, payment_type, method, status, midtrans_ref, note, paid_at } = parsed.data;
    const finalStatus = (status ?? 'paid') as PaymentStatus;

    await expireOverdueInitialPayments(booking_id);

    const txResult = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking-pay:${booking_id}`}))`;

      const booking = await tx.booking.findUnique({
        where: { id: booking_id },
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

      if (!booking) {
        throw new HttpError('Booking tidak ditemukan', 404);
      }

      if (booking.status === BookingStatus.dibatalkan) {
        throw new HttpError('Booking ini sudah dibatalkan, pembayaran tidak bisa dicatat.', 409);
      }

      const totalTagihan = Math.round(Number(booking.final_cost ?? booking.estimated_cost ?? 0));
      const totalPaid = Math.round(
        booking.payments
          .filter((p) => p.status === PaymentStatus.paid)
          .reduce((sum, p) => sum + Number(p.amount), 0)
      );
      const deadline = getInitialPaymentDeadline(booking);
      if (isExpiredInitialPayment(booking.status, totalPaid, totalTagihan, deadline)) {
        return { expired: true as const, payment: null };
      }

      const payment = await tx.payment.create({
        data: {
          booking_id,
          amount,
          payment_type: payment_type as PaymentType,
          method: method as PaymentMethod,
          status: finalStatus,
          midtrans_ref: midtrans_ref ?? null,
          note: note ?? null,
          // paid_at hanya terisi kalau uangnya memang sudah diterima.
          paid_at: finalStatus === PaymentStatus.paid ? (paid_at ? new Date(paid_at) : new Date()) : null,
          recorded_by: user?.profileId || null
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

      return { expired: false as const, payment };
    });

    if (txResult.expired) {
      await expireOverdueInitialPayments(booking_id);
      return apiError('Batas waktu pembayaran awal 5 menit telah habis. Booking dibatalkan.', 409);
    }

    return apiSuccess(txResult.payment, 'Pembayaran berhasil dicatat', 201);
  } catch (error: any) {
    return apiCatch(error, 'Gagal mencatat pembayaran');
  }
}
