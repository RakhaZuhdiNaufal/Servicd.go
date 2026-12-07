import { NextRequest } from 'next/server';
import { prisma, PaymentStatus, PaymentType, PaymentMethod } from '@servicego/database';
import { apiSuccess, apiError, apiCatch } from '@/lib/response';
import { getAuthenticatedUser } from '@/lib/auth';
import { createKipayTransaction, getKipayTransaction, mapKipayStatus, type KipayTxn } from '@/lib/kipay';

/** Booking + info pembayaran milik user ini saja (admin boleh semua). */
async function loadOwnedBooking(request: NextRequest, id: string) {
  const user = await getAuthenticatedUser(request);
  if (!user || !user.profileId) return { error: apiError('Profil pengguna tidak ditemukan', 404) };
  const booking = await prisma.booking.findUnique({
    where: { id },
    select: { id: true, status: true, estimated_cost: true, final_cost: true, customer_id: true, payments: true }
  });
  if (!booking) return { error: apiError('Booking tidak ditemukan', 404) };
  if (user.role !== 'admin' && booking.customer_id !== user.profileId) {
    return { error: apiError('Akses ditolak', 403) };
  }
  return { booking, user };
}

function outstandingOf(booking: { estimated_cost: unknown; final_cost: unknown; payments: { status: string; amount: unknown }[] }) {
  const paid = booking.payments
    .filter((p) => p.status === 'paid')
    .reduce((s, p) => s + Number(p.amount), 0);
  const base = Number(booking.final_cost ?? booking.estimated_cost);
  return Math.round(base - paid);
}

/** Baris pembayaran QRIS yang sedang menunggu (satu saja yang aktif). */
function activePending(payments: { id: string; status: string; method: string; midtrans_ref: string | null }[]) {
  return payments.find((p) => p.status === 'pending' && p.method === 'ewallet' && p.midtrans_ref) ?? null;
}

/**
 * KiPay menyajikan gambar QR dengan header `cross-origin-resource-policy: same-origin`,
 * jadi <img src=kipay> diblokir browser. Kita ambil di server lalu kirim sebagai data URL —
 * sekaligus menyembunyikan API key (ada di URL asli) dari browser.
 */
async function qrDataUrl(url: string): Promise<string> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) return url;
  const buf = Buffer.from(await res.arrayBuffer());
  return `data:${res.headers.get('content-type') ?? 'image/png'};base64,${buf.toString('base64')}`;
}

async function txnResult(status: string, txn: KipayTxn) {
  return { status, trx_id: txn.trx_id, qr_url: await qrDataUrl(txn.qr_url), amount: Number(txn.amount), expires_at: txn.expires_at };
}

async function markPaid(paymentId: string) {
  await prisma.payment.update({ where: { id: paymentId }, data: { status: PaymentStatus.paid, paid_at: new Date() } });
}

/** POST — buat (atau pakai ulang) QR pembayaran untuk sisa tagihan booking. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const loaded = await loadOwnedBooking(request, id);
    if (loaded.error) return loaded.error;
    const { booking } = loaded;

    if (booking.status === 'dibatalkan') return apiError('Booking sudah dibatalkan, tidak bisa dibayar.', 409);

    const outstanding = outstandingOf(booking);
    if (outstanding <= 0) return apiSuccess({ status: 'paid' }, 'Tagihan sudah lunas');

    // Sudah ada QR menunggu: pakai ulang supaya tidak menumpuk baris pending.
    const existing = activePending(booking.payments);
    if (existing && existing.midtrans_ref) {
      const txn = await getKipayTransaction(existing.midtrans_ref);
      const st = mapKipayStatus(txn);
      if (st === 'paid') {
        await markPaid(existing.id);
        return apiSuccess({ status: 'paid' }, 'Pembayaran sudah diterima');
      }
      if (st === 'pending') return apiSuccess(await txnResult('pending', txn), 'QR pembayaran masih aktif');
      await prisma.payment.update({ where: { id: existing.id }, data: { status: PaymentStatus.failed } });
    }

    const txn = await createKipayTransaction(outstanding, `Booking ${id}`);
    await prisma.payment.create({
      data: {
        booking_id: id,
        amount: Number(txn.amount),
        payment_type: PaymentType.pelunasan,
        method: PaymentMethod.ewallet,
        status: PaymentStatus.pending,
        midtrans_ref: txn.trx_id,
        note: 'QRIS KiPay'
      }
    });
    return apiSuccess(await txnResult('pending', txn), 'QR pembayaran dibuat', 201);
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
      return apiSuccess({ status: outstandingOf(booking) <= 0 ? 'paid' : 'none' }, 'Tidak ada pembayaran menunggu');
    }

    const txn = await getKipayTransaction(existing.midtrans_ref);
    const st = mapKipayStatus(txn);
    if (st === 'paid') {
      await markPaid(existing.id);
    } else if (st === 'failed') {
      await prisma.payment.update({ where: { id: existing.id }, data: { status: PaymentStatus.failed } });
    }
    return apiSuccess({ status: st }, 'Status pembayaran');
  } catch (error: any) {
    return apiCatch(error, 'Gagal mengecek status pembayaran');
  }
}
