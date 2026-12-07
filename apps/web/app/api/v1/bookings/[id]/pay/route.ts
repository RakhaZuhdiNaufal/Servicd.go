import { NextRequest } from 'next/server';
import { prisma, NotificationChannel, PaymentStatus, PaymentType, PaymentMethod } from '@servicego/database';
import { DP_PERCENT } from '@servicego/shared';
import { apiSuccess, apiError, apiCatch } from '@/lib/response';
import { getAuthenticatedUser } from '@/lib/auth';
import { formatRp } from '@/lib/format';
import { createKipayTransaction, getKipayTransaction, mapKipayStatus, type KipayTxn } from '@/lib/kipay';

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
      customer_id: true,
      vehicle: { select: { plate_number: true } },
      payments: true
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

/** Baris pembayaran QRIS KiPay yang sedang menunggu (satu saja yang aktif). */
function activePending(
  payments: { id: string; status: string; method: string; payment_type: string; amount: unknown; midtrans_ref: string | null }[]
) {
  return payments.find((p) => p.status === 'pending' && p.method === 'ewallet' && p.midtrans_ref) ?? null;
}

/**
 * KiPay menyajikan gambar QR dengan header `cross-origin-resource-policy: same-origin`,
 * jadi <img src=kipay> diblokir browser. Kita ambil di server lalu kirim sebagai data URL —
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
  booking: { customer_id: string; vehicle: { plate_number: string } }
) {
  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.paid, paid_at: new Date() }
    });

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
          body: `Pembayaran ${label} sebesar ${formatRp(Number(payment.amount))} untuk ${booking.vehicle.plate_number} masuk otomatis via KiPay.`,
          sent_channel: NotificationChannel.push
        }))
      });
    }
  });
}

/** POST — buat (atau pakai ulang) QR pembayaran KiPay untuk DP 30% atau Pelunasan sisa tagihan. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const loaded = await loadOwnedBooking(request, id);
    if (loaded.error) return loaded.error;
    const { booking } = loaded;

    if (booking.status === 'dibatalkan') return apiError('Booking sudah dibatalkan, tidak bisa dibayar.', 409);

    const { base, paid, outstanding } = paymentTotals(booking);
    if (outstanding <= 0) return apiSuccess({ status: 'paid' }, 'Tagihan sudah lunas');

    // Baca pilihan payment_type ('dp' | 'pelunasan') dari body bila ada; default 'pelunasan'.
    let requestedType: 'dp' | 'pelunasan' = 'pelunasan';
    try {
      const body = await request.json();
      if (body?.payment_type === 'dp' && paid === 0) {
        requestedType = 'dp';
      }
    } catch {
      /* body kosong tetap valid, pakai default 'pelunasan' */
    }

    const dpAmount = Math.min(outstanding, Math.round((base * DP_PERCENT) / 100));
    const targetAmount = requestedType === 'dp' && dpAmount > 0 ? dpAmount : outstanding;

    // Sudah ada QR menunggu: pakai ulang jika nominal & tipenya sama, atau batalkan yang lama bila berubah.
    const existing = activePending(booking.payments);
    if (existing && existing.midtrans_ref) {
      const txn = await getKipayTransaction(existing.midtrans_ref);
      const st = mapKipayStatus(txn);
      if (st === 'paid') {
        await markPaid(existing, booking);
        return apiSuccess({ status: 'paid' }, 'Pembayaran sudah diterima');
      }
      if (st === 'pending' && Math.round(Number(existing.amount)) === targetAmount) {
        return apiSuccess(await txnResult('pending', existing.payment_type, txn), 'QR pembayaran masih aktif');
      }
      await prisma.payment.update({ where: { id: existing.id }, data: { status: PaymentStatus.failed } });
    }

    const payTypeEnum = requestedType === 'dp' ? PaymentType.dp : PaymentType.pelunasan;
    const note = requestedType === 'dp' ? `DP ${DP_PERCENT}% QRIS KiPay` : 'Pelunasan QRIS KiPay';
    const txn = await createKipayTransaction(targetAmount, `Booking ${id} (${requestedType.toUpperCase()})`);

    await prisma.payment.create({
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

    const existing = activePending(booking.payments);
    if (!existing || !existing.midtrans_ref) {
      return apiSuccess({ status: paymentTotals(booking).outstanding <= 0 ? 'paid' : 'none' }, 'Tidak ada pembayaran menunggu');
    }

    const txn = await getKipayTransaction(existing.midtrans_ref);
    const st = mapKipayStatus(txn);
    if (st === 'paid') {
      await markPaid(existing, booking);
    } else if (st === 'failed') {
      await prisma.payment.update({ where: { id: existing.id }, data: { status: PaymentStatus.failed } });
    }
    return apiSuccess({ status: st }, 'Status pembayaran');
  } catch (error: any) {
    return apiCatch(error, 'Gagal mengecek status pembayaran');
  }
}
