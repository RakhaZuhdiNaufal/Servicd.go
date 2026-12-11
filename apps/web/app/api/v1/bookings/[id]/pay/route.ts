import { NextRequest } from 'next/server';
import { prisma, BookingStatus, NotificationChannel, PaymentStatus, PaymentType, PaymentMethod } from '@servicego/database';
import { DP_PERCENT, isExpiredInitialPayment } from '@servicego/shared';
import { apiSuccess, apiError, apiCatch, HttpError } from '@/lib/response';
import { getAuthenticatedUser } from '@/lib/auth';
import { formatRp } from '@/lib/format';
import { createKipayTransaction, getKipayTransaction, mapKipayStatus, type KipayTxn } from '@/lib/kipay';
import { expireOverdueInitialPayments, getInitialPaymentDeadline } from '@/lib/payment-expiration';

const EXPIRED_PAYMENT_MESSAGE =
  'Batas waktu pembayaran awal 5 menit telah habis. Booking dibatalkan, silakan buat booking baru.';

/** Booking + info pembayaran milik user ini saja (admin boleh semua). */
async function loadOwnedBooking(request: NextRequest, id: string) {
  const user = await getAuthenticatedUser(request);
  if (!user || !user.profileId) return { error: apiError('Profil pengguna tidak ditemukan', 404) };
  const booking = await prisma.booking.findUnique({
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
  if (!booking) return { error: apiError('Booking tidak ditemukan', 404) };
  if (user.role !== 'admin' && booking.customer_id !== user.profileId) {
    return { error: apiError('Akses ditolak', 403) };
  }
  return { booking, user };
}

function paymentTotals(booking: { estimated_cost: unknown; final_cost: unknown; payments: { status: string; amount: unknown }[] }) {
  const paid = booking.payments
    .filter((p) => p.status === 'paid')
    .reduce((s, p) => s + Number(p.amount), 0);
  const base = Number(booking.final_cost ?? booking.estimated_cost);
  return {
    base: Math.round(base),
    paid: Math.round(paid),
    outstanding: Math.max(0, Math.round(base - paid))
  };
}

/** Baris pembayaran QRIS yang sedang menunggu (satu saja yang aktif). */
function activePending(
  payments: { id: string; status: string; method: string; payment_type: string; amount: unknown; midtrans_ref: string | null }[]
) {
  return payments.find((p) => p.status === 'pending' && p.method === 'ewallet' && p.midtrans_ref) ?? null;
}

/**
 * Gateway QRIS menyajikan gambar QR dengan header `cross-origin-resource-policy: same-origin`,
 * jadi <img src=...> diblokir browser. Kita ambil di server lalu kirim sebagai data URL —
 * sekaligus menyembunyikan API key (ada di URL asli) dari browser.
 */
async function qrDataUrl(url: string): Promise<string> {
  const fullUrl = url.startsWith('/') ? `https://api.kipay.biz.id${url}` : url;
  const res = await fetch(fullUrl, { cache: 'no-store' });
  if (!res.ok) return fullUrl;
  const buf = Buffer.from(await res.arrayBuffer());
  return `data:${res.headers.get('content-type') ?? 'image/png'};base64,${buf.toString('base64')}`;
}

async function txnResult(status: string, paymentType: string, txn: KipayTxn) {
  return {
    status,
    payment_type: paymentType,
    trx_id: txn.trx_id,
    qr_url: await qrDataUrl(txn.qr_url),
    amount: Number(txn.amount),
    expires_at: txn.expires_at
  };
}

async function markPaid(
  payment: { id: string; amount: unknown; payment_type: string },
  booking: { id: string; customer_id: string; vehicle: { plate_number: string } }
) {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking-pay:${booking.id}`}))`;

    const { count } = await tx.payment.updateMany({
      where: { id: payment.id, status: PaymentStatus.pending },
      data: { status: PaymentStatus.paid, paid_at: new Date() }
    });

    await tx.payment.deleteMany({
      where: {
        booking_id: booking.id,
        status: PaymentStatus.pending,
        method: { not: PaymentMethod.ewallet }
      }
    });

    if (count === 0) return;

    const label = payment.payment_type === 'dp' ? `DP ${DP_PERCENT}%` : 'Pelunasan';
    await tx.notification.create({
      data: {
        user_id: booking.customer_id,
        title: `${label} QRIS Berhasil`,
        body: `Pembayaran ${label} sebesar ${formatRp(Number(payment.amount))} untuk ${booking.vehicle.plate_number} telah diterima otomatis.`,
        sent_channel: NotificationChannel.push
      }
    });

    const admins = await tx.profile.findMany({ where: { role: 'admin' }, select: { id: true } });
    if (admins.length > 0) {
      await tx.notification.createMany({
        data: admins.map((adm) => ({
          user_id: adm.id,
          title: `${label} QRIS Diterima`,
          body: `Pembayaran ${label} sebesar ${formatRp(Number(payment.amount))} untuk ${booking.vehicle.plate_number} masuk otomatis via QRIS.`,
          sent_channel: NotificationChannel.push
        }))
      });
    }
  });
}

/** POST — buat (atau pakai ulang) QR pembayaran QRIS untuk DP 30% atau Pelunasan sisa tagihan. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const loaded = await loadOwnedBooking(request, id);
    if (loaded.error) return loaded.error;
    const { booking } = loaded;

    if (booking.status === BookingStatus.menunggu) {
      return apiError('Booking masih menunggu konfirmasi admin. Pembayaran baru dapat dilakukan setelah booking dikonfirmasi.', 409);
    }
    if (booking.status === BookingStatus.dibatalkan) {
      return apiError('Booking sudah dibatalkan, tidak bisa dibayar.', 409);
    }

    const { base, paid, outstanding } = paymentTotals(booking);
    if (outstanding <= 0) return apiSuccess({ status: 'paid' }, 'Tagihan sudah lunas');

    // Baca pilihan payment_type ('dp' | 'pelunasan') dari body bila ada; default 'pelunasan'.
    // Endpoint /pay khusus QRIS (ewallet) dan tidak memproses metode transfer.
    let requestedType: 'dp' | 'pelunasan' = 'pelunasan';
    try {
      const body = await request.json();
      if (body?.method && body.method !== PaymentMethod.ewallet) {
        return apiError('Endpoint ini hanya memproses pembayaran QRIS.', 422);
      }
      if (body?.payment_type === 'dp' && paid === 0) {
        requestedType = 'dp';
      }
    } catch {
      /* body kosong tetap valid, pakai default 'pelunasan' */
    }

    const dpAmount = Math.min(outstanding, Math.round((base * DP_PERCENT) / 100));
    const targetAmount = requestedType === 'dp' && dpAmount > 0 ? dpAmount : outstanding;

    // Cek QR aktif terlebih dahulu sebelum memeriksa kadaluarsa 5 menit agar pembayaran
    // yang sudah masuk di detik terakhir tetap diakui.
    const existing = activePending(booking.payments);
    let reusableTxn: KipayTxn | null = null;
    if (existing && existing.midtrans_ref) {
      const txn = await getKipayTransaction(existing.midtrans_ref);
      const st = mapKipayStatus(txn);
      if (st === 'paid') {
        await markPaid(existing, booking);
        return apiSuccess({ status: 'paid' }, 'Pembayaran sudah diterima');
      }
      if (st === 'failed') {
        await prisma.payment.updateMany({
          where: { id: existing.id, status: PaymentStatus.pending },
          data: { status: PaymentStatus.failed }
        });
      } else if (
        st === 'pending' &&
        Math.round(Number(existing.amount)) === targetAmount &&
        existing.payment_type === requestedType
      ) {
        reusableTxn = txn;
      }
    }

    // Pastikan booking belum melewati batas waktu pembayaran awal 5 menit.
    const { expiredIds } = await expireOverdueInitialPayments(id);
    if (expiredIds.includes(id)) {
      return apiError(EXPIRED_PAYMENT_MESSAGE, 409);
    }

    if (reusableTxn && existing) {
      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking-pay:${id}`}))`;
        await tx.payment.deleteMany({
          where: {
            booking_id: booking.id,
            status: PaymentStatus.pending,
            method: { not: PaymentMethod.ewallet }
          }
        });
      });
      return apiSuccess(await txnResult('pending', existing.payment_type, reusableTxn), 'QR pembayaran masih aktif');
    }

    const payTypeEnum = requestedType === 'dp' ? PaymentType.dp : PaymentType.pelunasan;
    const note = requestedType === 'dp' ? `DP ${DP_PERCENT}% QRIS` : 'Pelunasan QRIS';
    // Buat transaksi gateway QRIS dulu sebelum menghapus pending transfer agar kegagalan gateway tidak menghapus konfirmasi transfer yang ada.
    const txn = await createKipayTransaction(targetAmount, `Booking ${id} (${requestedType.toUpperCase()})`);

    const txOutcome = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking-pay:${id}`}))`;

      const freshBooking = await tx.booking.findUnique({
        where: { id },
        include: {
          payments: {
            select: { amount: true, status: true, method: true }
          },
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
        throw new HttpError('Booking sudah dibatalkan, tidak bisa dibayar.', 409);
      }

      const totalTagihan = Number(freshBooking.final_cost ?? freshBooking.estimated_cost);
      const totalPaid = Math.round(
        freshBooking.payments
          .filter((p) => p.status === PaymentStatus.paid)
          .reduce((sum, p) => sum + Number(p.amount), 0)
      );
      const remaining = Math.max(0, Math.round(totalTagihan - totalPaid));

      if (remaining <= 0) {
        throw new HttpError('Booking ini sudah lunas.', 409);
      }

      const deadline = getInitialPaymentDeadline(freshBooking);
      if (isExpiredInitialPayment(freshBooking.status, totalPaid, totalTagihan, deadline)) {
        return { expired: true as const };
      }

      if (targetAmount > remaining) {
        throw new HttpError('Nominal pembayaran melebihi sisa tagihan.', 409);
      }
      if (payTypeEnum === PaymentType.dp && totalPaid > 0) {
        throw new HttpError('DP hanya berlaku untuk pembayaran pertama sebelum ada pembayaran masuk.', 422);
      }

      await tx.payment.updateMany({
        where: {
          booking_id: freshBooking.id,
          status: PaymentStatus.pending,
          method: PaymentMethod.ewallet
        },
        data: { status: PaymentStatus.failed }
      });

      await tx.payment.deleteMany({
        where: {
          booking_id: freshBooking.id,
          status: PaymentStatus.pending,
          method: { not: PaymentMethod.ewallet }
        }
      });

      await tx.payment.create({
        data: {
          booking_id: id,
          amount: Number(txn.amount),
          payment_type: payTypeEnum,
          method: PaymentMethod.ewallet,
          status: PaymentStatus.pending,
          midtrans_ref: txn.trx_id,
          note
        }
      });

      return { expired: false as const };
    });

    if (txOutcome.expired) {
      await expireOverdueInitialPayments(id);
      return apiError(EXPIRED_PAYMENT_MESSAGE, 409);
    }

    return apiSuccess(await txnResult('pending', requestedType, txn), 'QR pembayaran dibuat', 201);
  } catch (error: any) {
    return apiCatch(error, 'Gagal membuat pembayaran');
  }
}

/** GET — cek status QR yang sedang menunggu; tandai lunas kalau sudah dibayar. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const loaded = await loadOwnedBooking(request, id);
    if (loaded.error) return loaded.error;
    const { booking } = loaded;

    if (booking.status === BookingStatus.menunggu) {
      return apiError('Booking masih menunggu konfirmasi admin. Pembayaran baru dapat dilakukan setelah booking dikonfirmasi.', 409);
    }
    if (booking.status === BookingStatus.dibatalkan) {
      return apiError('Booking sudah dibatalkan, tidak bisa dibayar.', 409);
    }

    const existing = activePending(booking.payments);
    if (existing && existing.midtrans_ref) {
      const txn = await getKipayTransaction(existing.midtrans_ref);
      const st = mapKipayStatus(txn);
      if (st === 'paid') {
        await markPaid(existing, booking);
        return apiSuccess({ status: 'paid' }, 'Status pembayaran');
      }
      if (st === 'failed') {
        await prisma.payment.updateMany({
          where: { id: existing.id, status: PaymentStatus.pending },
          data: { status: PaymentStatus.failed }
        });
      }

      const { expiredIds } = await expireOverdueInitialPayments(id);
      if (expiredIds.includes(id)) {
        return apiError(EXPIRED_PAYMENT_MESSAGE, 409);
      }

      return apiSuccess({ status: st }, 'Status pembayaran');
    }

    const { expiredIds } = await expireOverdueInitialPayments(id);
    if (expiredIds.includes(id)) {
      return apiError(EXPIRED_PAYMENT_MESSAGE, 409);
    }

    return apiSuccess({ status: paymentTotals(booking).outstanding <= 0 ? 'paid' : 'none' }, 'Tidak ada pembayaran menunggu');
  } catch (error: any) {
    return apiCatch(error, 'Gagal mengecek status pembayaran');
  }
}
