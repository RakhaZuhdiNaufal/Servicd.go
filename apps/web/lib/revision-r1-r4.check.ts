// Verifikasi acceptance & regression untuk Revisi R1-R4 (Depok-only, Kipay isolation,
// timer pembayaran awal 5 menit, batasan harian & kuota 3 mobil/jam, manajemen kendaraan,
// UI customer/admin, dan auto-refresh).
// Jalankan dari root repo:
//   pnpm --filter @servicego/database exec tsx ../../apps/web/lib/revision-r1-r4.check.ts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BookingStatus,
  NotificationChannel,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  VehicleType,
  prisma
} from '@servicego/database';
import {
  DEPOK_BRANCH_ID,
  DEPOK_SLOT_QUOTA,
  INITIAL_PAYMENT_TIMEOUT_MINUTES,
  INITIAL_PAYMENT_TIMEOUT_MS,
  isExpiredInitialPayment
} from '@servicego/shared';
import { isDepokBranch } from './branch';
import {
  countSlotCars,
  hasDuplicateSameDayVehicleBooking,
  remainingSlotQuota
} from './capacity';
import { OPERATING_SLOTS, toWIBParts, wibDateTime } from './wib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(__dirname, '../../..');

// Izinkan import alias `@/...` saat script dijalankan via `pnpm --filter @servicego/database exec tsx`.
const moduleWithHook = Module as unknown as {
  _resolveFilename: (request: string, parent: unknown, isMain: boolean, options: unknown) => string;
  __sgAliasHooked?: boolean;
};
if (!moduleWithHook.__sgAliasHooked) {
  const origResolve = moduleWithHook._resolveFilename;
  moduleWithHook._resolveFilename = function (
    request: string,
    parent: unknown,
    isMain: boolean,
    options: unknown
  ): string {
    if (request.startsWith('@/')) {
      return origResolve.call(this, path.join(WEB_ROOT, request.slice(2)), parent, isMain, options);
    }
    return origResolve.call(this, request, parent, isMain, options);
  };
  moduleWithHook.__sgAliasHooked = true;
}

function readRepoFile(relPath: string): string {
  const fullPath = path.join(REPO_ROOT, relPath);
  assert.ok(fs.existsSync(fullPath), `File tidak ditemukan: ${relPath}`);
  return fs.readFileSync(fullPath, 'utf8');
}

function assertAutoRefreshWired(relPath: string, expectedTables: string[]): void {
  const source = readRepoFile(relPath);
  assert.ok(
    source.includes('useRealtimeRefresh'),
    `${relPath} harus memakai hook useRealtimeRefresh untuk auto-refresh`
  );
  assert.ok(
    /refetchInterval\s*:/.test(source),
    `${relPath} harus menyertakan fallback polling refetchInterval`
  );
  for (const table of expectedTables) {
    assert.ok(
      source.includes(`'${table}'`) || source.includes(`"${table}"`),
      `${relPath} harus berlangganan tabel realtime "${table}"`
    );
  }
}

async function runChecks() {
  // ============================================================================
  // 1. R1.4 — Bank Transfer Kipay Isolation & QRIS-Only /pay Guard
  // ============================================================================
  {
    const transferAndAdminPaymentRoutes = [
      'apps/web/app/api/v1/bookings/[id]/payments/route.ts',
      'apps/web/app/api/v1/admin/payments/route.ts',
      'apps/web/app/api/v1/admin/payments/[id]/route.ts'
    ];

    for (const relPath of transferAndAdminPaymentRoutes) {
      const source = readRepoFile(relPath);
      assert.equal(
        /kipay|kipay\.biz\.id/i.test(source),
        false,
        `${relPath} tidak boleh mengimpor atau mereferensikan Kipay / kipay.biz.id`
      );
    }

    const payRoute = readRepoFile('apps/web/app/api/v1/bookings/[id]/pay/route.ts');
    assert.ok(
      payRoute.includes('PaymentMethod.ewallet') || payRoute.includes("'ewallet'"),
      'pay/route.ts harus khusus menangani metode QRIS (ewallet)'
    );
    assert.ok(
      /body\?\.method\s*&&\s*body\.method\s*!==\s*PaymentMethod\.ewallet/.test(payRoute),
      'POST /api/v1/bookings/[id]/pay harus menolak method selain ewallet'
    );
    assert.equal(
      /method\s*===\s*['"]transfer['"]|PaymentMethod\.transfer/.test(payRoute),
      false,
      'pay/route.ts tidak boleh memproses method transfer'
    );
  }

  // ============================================================================
  // 2. R1.5 — 5-Minute Initial Payment Timer (Pure Logic + DB Atomic Sweep)
  // ============================================================================
  assert.equal(INITIAL_PAYMENT_TIMEOUT_MINUTES, 5);
  assert.equal(INITIAL_PAYMENT_TIMEOUT_MS, 5 * 60 * 1000);

  const t0 = new Date('2026-12-20T03:00:00.000Z'); // 10:00 WIB
  const deadline5m = new Date(t0.getTime() + INITIAL_PAYMENT_TIMEOUT_MS);

  // 2a. isExpiredInitialPayment boundary cases
  {
    // dikonfirmasi, totalPaid === 0, totalTagihan > 0, now < deadline -> false
    assert.equal(
      isExpiredInitialPayment('dikonfirmasi', 0, 150_000, deadline5m, new Date(deadline5m.getTime() - 1)),
      false,
      '1ms sebelum batas 5 menit tidak boleh dianggap kadaluarsa'
    );

    // dikonfirmasi, totalPaid === 0, totalTagihan > 0, now === deadline -> true
    assert.equal(
      isExpiredInitialPayment('dikonfirmasi', 0, 150_000, deadline5m, deadline5m),
      true,
      'tepat pada batas 5 menit harus dianggap kadaluarsa'
    );

    // dikonfirmasi, totalPaid === 0, totalTagihan > 0, now > deadline -> true
    assert.equal(
      isExpiredInitialPayment('dikonfirmasi', 0, 150_000, deadline5m, new Date(deadline5m.getTime() + 1)),
      true,
      'setelah melewati batas 5 menit harus dianggap kadaluarsa'
    );

    // dikonfirmasi, totalPaid > 0 (DP sudah dibayar), now >= deadline -> false
    assert.equal(
      isExpiredInitialPayment('dikonfirmasi', 45_000, 150_000, deadline5m, new Date(deadline5m.getTime() + 60_000)),
      false,
      'booking yang sudah membayar DP (totalPaid > 0) tidak boleh kadaluarsa'
    );

    // dikonfirmasi, totalTagihan === 0 (promo 100%), now >= deadline -> false
    assert.equal(
      isExpiredInitialPayment('dikonfirmasi', 0, 0, deadline5m, new Date(deadline5m.getTime() + 60_000)),
      false,
      'booking tagihan Rp 0 tidak boleh kadaluarsa'
    );

    // status selain dikonfirmasi -> false meski now >= deadline
    for (const status of ['menunggu', 'diproses', 'selesai', 'dibatalkan'] as const) {
      assert.equal(
        isExpiredInitialPayment(status, 0, 150_000, deadline5m, new Date(deadline5m.getTime() + 60_000)),
        false,
        `status ${status} tidak boleh terkena timer kadaluarsa pembayaran awal`
      );
    }

    // deadline null / undefined / invalid -> false
    assert.equal(isExpiredInitialPayment('dikonfirmasi', 0, 150_000, null, deadline5m), false);
    assert.equal(isExpiredInitialPayment('dikonfirmasi', 0, 150_000, undefined, deadline5m), false);
    assert.equal(isExpiredInitialPayment('dikonfirmasi', 0, 150_000, 'invalid-date', deadline5m), false);
  }

  // 2b. getConfirmedAt & getInitialPaymentDeadline (earliest dikonfirmasi row wins)
  const paymentExpiration = await import('./payment-expiration');
  const { getConfirmedAt, getInitialPaymentDeadline, expireOverdueInitialPayments } = paymentExpiration;

  {
    const firstConfirm = new Date('2026-12-20T03:00:00.000Z');
    const mechanicReassignConfirm = new Date('2026-12-20T03:04:00.000Z');
    const updatedLater = new Date('2026-12-20T03:04:30.000Z');

    // Sengaja kirim urutan terbalik untuk memastikan getConfirmedAt memilih yang paling awal
    const confirmedAt = getConfirmedAt({
      updated_at: updatedLater,
      status_history: [
        { status: 'dikonfirmasi', changed_at: mechanicReassignConfirm },
        { status: 'menunggu', changed_at: new Date('2026-12-20T02:55:00.000Z') },
        { status: 'dikonfirmasi', changed_at: firstConfirm }
      ]
    });
    assert.equal(
      confirmedAt.getTime(),
      firstConfirm.getTime(),
      'getConfirmedAt harus memakai baris dikonfirmasi paling awal agar penugasan mekanik tidak mereset timer'
    );

    const deadline = getInitialPaymentDeadline({
      status: 'dikonfirmasi',
      estimated_cost: 150_000,
      final_cost: null,
      updated_at: updatedLater,
      payments: [],
      status_history: [
        { status: 'dikonfirmasi', changed_at: mechanicReassignConfirm },
        { status: 'dikonfirmasi', changed_at: firstConfirm }
      ]
    });
    assert.ok(deadline, 'getInitialPaymentDeadline harus mengembalikan Date saat dikonfirmasi & belum bayar');
    assert.equal(
      deadline.getTime(),
      firstConfirm.getTime() + 5 * 60 * 1000,
      'Deadline harus dihitung dari konfirmasi pertama + 5 menit'
    );

    // Fallback ke updated_at jika belum ada history dikonfirmasi
    assert.equal(
      getConfirmedAt({ updated_at: updatedLater, status_history: [] }).getTime(),
      updatedLater.getTime()
    );

    // Sudah bayar DP -> deadline null
    assert.equal(
      getInitialPaymentDeadline({
        status: 'dikonfirmasi',
        estimated_cost: 150_000,
        final_cost: null,
        updated_at: updatedLater,
        payments: [{ status: 'paid', amount: 45_000 }],
        status_history: [{ status: 'dikonfirmasi', changed_at: firstConfirm }]
      }),
      null
    );

    // Tagihan 0 (promo 100%) -> deadline null
    assert.equal(
      getInitialPaymentDeadline({
        status: 'dikonfirmasi',
        estimated_cost: 0,
        final_cost: 0,
        updated_at: updatedLater,
        payments: [],
        status_history: [{ status: 'dikonfirmasi', changed_at: firstConfirm }]
      }),
      null
    );
  }

  // 2c. Invarian atomik expireOverdueInitialPayments + End-to-end DB test (jika DB dapat dijangkau)
  {
    const expirationSource = readRepoFile('apps/web/lib/payment-expiration.ts');
    assert.ok(
      expirationSource.includes('pg_advisory_xact_lock'),
      'expireOverdueInitialPayments harus memakai pg_advisory_xact_lock'
    );
    assert.ok(
      expirationSource.includes('status: BookingStatus.dibatalkan') &&
        expirationSource.includes('mechanic_id: null'),
      'expireOverdueInitialPayments harus mengubah booking menjadi dibatalkan dan melepas mechanic_id'
    );
    assert.ok(
      expirationSource.includes('expiredPending.count === 0 && fresh.payments.length === 0') &&
        expirationSource.includes('status: PaymentStatus.failed') &&
        expirationSource.includes('paid_at: null'),
      'expireOverdueInitialPayments harus membuat baris payment failed meski belum ada pending payment sebelumnya'
    );
    assert.ok(
      expirationSource.includes('tx.bookingStatusHistory.create') &&
        expirationSource.includes('Booking Dibatalkan (Waktu Bayar Habis)') &&
        expirationSource.includes('Pembayaran Gagal & Booking Batal'),
      'expireOverdueInitialPayments harus mencatat BookingStatusHistory & notifikasi customer/admin'
    );
    assert.ok(
      expirationSource.includes('getKipayTransaction') &&
        expirationSource.includes("mapKipayStatus(txn) === 'paid'"),
      'expireOverdueInitialPayments harus mengecek status QRIS sebelum membatalkan agar pembayaran detik terakhir tetap diakui'
    );
  }

  let dbReachable = false;
  if (process.env.DATABASE_URL) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbReachable = true;
    } catch {
      dbReachable = false;
    }
  }

  if (dbReachable) {
    const uniqueSuffix = crypto.randomUUID().slice(0, 8).toUpperCase();
    const profileId = crypto.randomUUID();
    const authUserId = crypto.randomUUID();
    const vehicleId = crypto.randomUUID();
    const bookingId = crypto.randomUUID();
    const plateNumber = `B9${uniqueSuffix.slice(0, 3)}SG`;
    const confirmedAt = new Date('2026-12-25T03:00:00.000Z');
    const reassignAt = new Date(confirmedAt.getTime() + 4 * 60 * 1000);
    const beforeDeadline = new Date(confirmedAt.getTime() + 4 * 60 * 1000 + 30_000);
    const afterDeadline = new Date(confirmedAt.getTime() + 5 * 60 * 1000 + 1_000);

    try {
      const existingBranch = await prisma.branch.findFirst({ select: { id: true } });

      await prisma.profile.create({
        data: {
          id: profileId,
          auth_user_id: authUserId,
          full_name: `Test Timer ${uniqueSuffix}`,
          phone: '081200000099',
          email: `test-timer-${uniqueSuffix.toLowerCase()}@example.invalid`,
          role: 'customer'
        }
      });

      await prisma.vehicle.create({
        data: {
          id: vehicleId,
          owner_id: profileId,
          plate_number: plateNumber,
          brand: 'Toyota',
          model: 'Avanza',
          year: 2023,
          vehicle_type: VehicleType.mobil
        }
      });

      await prisma.booking.create({
        data: {
          id: bookingId,
          customer_id: profileId,
          vehicle_id: vehicleId,
          branch_id: existingBranch?.id ?? null,
          scheduled_at: new Date('2026-12-26T02:00:00.000Z'),
          status: BookingStatus.dikonfirmasi,
          estimated_cost: 200_000
        }
      });

      // Buat 2 baris history dikonfirmasi: konfirmasi awal (T0) & penugasan mekanik (T0 + 4m)
      await prisma.bookingStatusHistory.createMany({
        data: [
          {
            booking_id: bookingId,
            status: BookingStatus.dikonfirmasi,
            changed_by: profileId,
            note: 'Konfirmasi awal test',
            changed_at: confirmedAt
          },
          {
            booking_id: bookingId,
            status: BookingStatus.dikonfirmasi,
            changed_by: profileId,
            note: 'Penugasan mekanik test',
            changed_at: reassignAt
          }
        ]
      });

      // Sebelum 5 menit dari konfirmasi pertama -> tidak boleh batal
      const preResult = await expireOverdueInitialPayments(bookingId, beforeDeadline);
      assert.equal(
        preResult.expiredIds.includes(bookingId),
        false,
        'Booking tidak boleh dibatalkan sebelum 5 menit dari konfirmasi awal'
      );

      // Lewat 5 menit dari konfirmasi pertama (meski baru 1m dari reassignAt) -> harus batal atomik
      const postResult = await expireOverdueInitialPayments(bookingId, afterDeadline);
      assert.ok(
        postResult.expiredIds.includes(bookingId),
        'expireOverdueInitialPayments harus membatalkan booking yang lewat 5 menit dari konfirmasi pertama'
      );

      const expiredBooking = await prisma.booking.findUnique({
        where: { id: bookingId },
        include: {
          payments: true,
          status_history: { orderBy: { changed_at: 'asc' } },
          vehicle: { select: { plate_number: true } }
        }
      });
      assert.ok(expiredBooking);
      assert.equal(expiredBooking.status, BookingStatus.dibatalkan);
      assert.equal(expiredBooking.mechanic_id, null);

      // Meski 0 pending payment sebelumnya, wajib terbentuk 1 Payment failed untuk catatan admin
      assert.equal(expiredBooking.payments.length, 1);
      const failedPayment = expiredBooking.payments[0]!;
      assert.equal(failedPayment.status, PaymentStatus.failed);
      assert.equal(failedPayment.method, PaymentMethod.transfer);
      assert.equal(failedPayment.payment_type, PaymentType.pelunasan);
      assert.equal(Math.round(Number(failedPayment.amount)), 200_000);
      assert.equal(failedPayment.paid_at, null);

      assert.ok(
        expiredBooking.status_history.some((h) => h.status === BookingStatus.dibatalkan),
        'BookingStatusHistory harus mencatat status dibatalkan'
      );

      const custNotifs = await prisma.notification.findMany({
        where: { user_id: profileId }
      });
      assert.ok(
        custNotifs.some((n) => n.title === 'Booking Dibatalkan (Waktu Bayar Habis)'),
        'Notifikasi pembatalan harus dibuat untuk pelanggan'
      );

      // Booking ulang mobil yang sama di hari yang sama sekarang diperbolehkan
      assert.equal(
        hasDuplicateSameDayVehicleBooking(
          [
            {
              status: expiredBooking.status,
              vehicle_id: vehicleId,
              vehicle: { plate_number: expiredBooking.vehicle.plate_number }
            }
          ],
          vehicleId,
          plateNumber
        ),
        false,
        'Booking yang dibatalkan karena timeout 5 menit tidak boleh memblokir booking ulang mobil yang sama'
      );
    } finally {
      // Bersihkan seluruh baris sintetis agar tidak mencemari database nyata
      await prisma.notification
        .deleteMany({
          where: {
            OR: [
              { user_id: profileId },
              {
                title: 'Pembayaran Gagal & Booking Batal',
                body: { contains: plateNumber }
              }
            ]
          }
        })
        .catch(() => {});
      await prisma.booking.deleteMany({ where: { id: bookingId } }).catch(() => {});
      await prisma.vehicle.deleteMany({ where: { id: vehicleId } }).catch(() => {});
      await prisma.profile.deleteMany({ where: { id: profileId } }).catch(() => {});
    }
  } else {
    console.log('revision-r1-r4.check: DB tidak terjangkau dari sandbox; invarian expireOverdueInitialPayments diverifikasi via statis & unit');
  }

  // 2d. Kontrak API endpoint /expire & lazy sweep call sites
  {
    const expireRoute = readRepoFile('apps/web/app/api/v1/bookings/[id]/expire/route.ts');
    assert.ok(expireRoute.includes('getAuthenticatedUser'), '/expire harus autentikasi user');
    assert.ok(
      expireRoute.includes('booking.customer_id !== user.profileId') &&
        expireRoute.includes("user.role !== 'admin'"),
      '/expire harus cek kepemilikan atau admin'
    );
    assert.ok(expireRoute.includes('expireOverdueInitialPayments'), '/expire harus memanggil expireOverdueInitialPayments');

    const sweepRoutes = [
      'apps/web/app/api/v1/bookings/route.ts',
      'apps/web/app/api/v1/bookings/available-slots/route.ts',
      'apps/web/app/api/v1/bookings/[id]/route.ts',
      'apps/web/app/api/v1/bookings/[id]/pay/route.ts',
      'apps/web/app/api/v1/bookings/[id]/payments/route.ts',
      'apps/web/app/api/v1/admin/bookings/route.ts',
      'apps/web/app/api/v1/admin/bookings/[id]/route.ts',
      'apps/web/app/api/v1/admin/bookings/[id]/status/route.ts',
      'apps/web/app/api/v1/admin/payments/route.ts',
      'apps/web/app/api/v1/admin/payments/[id]/route.ts',
      'apps/web/app/api/v1/admin/on-progress/route.ts',
      'apps/web/app/api/v1/admin/notifications/route.ts',
      'apps/web/app/api/v1/admin/dashboard/summary/route.ts'
    ];
    for (const relPath of sweepRoutes) {
      const src = readRepoFile(relPath);
      assert.ok(
        src.includes('expireOverdueInitialPayments'),
        `${relPath} harus memanggil expireOverdueInitialPayments`
      );
    }

    // Pastikan /admin/payments POST & PATCH tidak mengizinkan mencatat/melunasi booking dibatalkan
    const adminPaymentsPost = readRepoFile('apps/web/app/api/v1/admin/payments/route.ts');
    assert.ok(adminPaymentsPost.includes('pg_advisory_xact_lock'));
    assert.ok(adminPaymentsPost.includes('BookingStatus.dibatalkan'));

    const adminPaymentsPatch = readRepoFile('apps/web/app/api/v1/admin/payments/[id]/route.ts');
    assert.ok(adminPaymentsPatch.includes('pg_advisory_xact_lock'));
    assert.ok(adminPaymentsPatch.includes('BookingStatus.dibatalkan'));
  }

  // ============================================================================
  // 3. R2 — Depok Branch, Daily Customer Limit, Hourly Quota 3 Cars/Slot
  // ============================================================================
  {
    assert.equal(DEPOK_BRANCH_ID, '11111111-1111-1111-1111-111111111113');
    assert.equal(DEPOK_SLOT_QUOTA, 3);

    assert.equal(isDepokBranch({ id: DEPOK_BRANCH_ID, name: 'Cabang Utama' }), true);
    assert.equal(isDepokBranch({ id: '99999999-9999-9999-9999-999999999999', name: 'ServiceGo Depok' }), true);
    assert.equal(isDepokBranch({ id: '99999999-9999-9999-9999-999999999999', name: 'ServiceGo Bekasi' }), false);

    // Daily customer limit: 1 booking/day unless different car; cancelled excluded
    const carA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const carB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    assert.equal(
      hasDuplicateSameDayVehicleBooking(
        [{ status: 'menunggu', vehicle_id: carA, vehicle: { plate_number: 'B 1234 ABC' } }],
        carA,
        'B 1234 ABC'
      ),
      true,
      'Customer sama + mobil sama (aktif) harus diblokir'
    );

    assert.equal(
      hasDuplicateSameDayVehicleBooking(
        [{ status: 'dikonfirmasi', vehicle_id: carA, vehicle: { plate_number: 'B 1234 ABC' } }],
        carB,
        'B 5678 DEF'
      ),
      false,
      'Customer sama + mobil berbeda harus diizinkan'
    );

    assert.equal(
      hasDuplicateSameDayVehicleBooking(
        [{ status: 'diproses', vehicle_id: carA, vehicle: { plate_number: 'B 1234 ABC' } }],
        carB,
        '  b 1234 abc  '
      ),
      true,
      'Plat nomor yang sama dengan variasi spasi/huruf kecil harus diblokir'
    );

    assert.equal(
      hasDuplicateSameDayVehicleBooking(
        [{ status: 'dibatalkan', vehicle_id: carA, vehicle: { plate_number: 'B 1234 ABC' } }],
        carA,
        'B 1234 ABC'
      ),
      false,
      'Booking berstatus dibatalkan tidak boleh memblokir booking ulang mobil yang sama'
    );

    // Hourly slot quota 08:00 - 16:00 (max 3 cars/date/slot)
    assert.equal(OPERATING_SLOTS[0], '08:00');
    assert.equal(OPERATING_SLOTS[OPERATING_SLOTS.length - 1], '16:00');
    assert.deepEqual(OPERATING_SLOTS, ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00']);

    const day = '2026-12-28';
    const slot09 = wibDateTime(day, '09:00');
    const slot10 = wibDateTime(day, '10:00');
    assert.equal(toWIBParts(slot09).time, '09:00');

    assert.equal(countSlotCars([], '09:00'), 0);
    assert.equal(remainingSlotQuota([], '09:00'), 3);

    assert.equal(countSlotCars([slot09, slot09, slot10], '09:00'), 2);
    assert.equal(remainingSlotQuota([slot09, slot09, slot10], '09:00'), 1);

    assert.equal(countSlotCars([slot09, slot09, slot09, slot10], '09:00'), 3);
    assert.equal(remainingSlotQuota([slot09, slot09, slot09, slot10], '09:00'), 0);

    // Server route contracts for R2 & R3.6 API
    const branchesRoute = readRepoFile('apps/web/app/api/v1/branches/route.ts');
    assert.ok(branchesRoute.includes('findDepokBranch') && branchesRoute.includes('DEPOK_SLOT_QUOTA'));

    const slotsRoute = readRepoFile('apps/web/app/api/v1/bookings/available-slots/route.ts');
    assert.ok(
      slotsRoute.includes('findDepokBranch') &&
        slotsRoute.includes('countSlotCars') &&
        slotsRoute.includes('DEPOK_SLOT_QUOTA')
    );

    const bookingsRoute = readRepoFile('apps/web/app/api/v1/bookings/route.ts');
    assert.ok(
      bookingsRoute.includes('findDepokBranch') &&
        bookingsRoute.includes('hasDuplicateSameDayVehicleBooking') &&
        bookingsRoute.includes('remainingSlotQuota') &&
        bookingsRoute.includes('DEPOK_SLOT_QUOTA')
    );

    const adminBookingsRoute = readRepoFile('apps/web/app/api/v1/admin/bookings/route.ts');
    assert.ok(
      /review\s*:\s*\{[\s\S]*?rating\s*:[\s\S]*?comment\s*:/.test(adminBookingsRoute),
      'GET /api/v1/admin/bookings harus menyertakan review { rating, comment }'
    );

    const adminOnProgressRoute = readRepoFile('apps/web/app/api/v1/admin/on-progress/route.ts');
    assert.ok(
      adminOnProgressRoute.includes('findDepokBranch'),
      'GET /api/v1/admin/on-progress harus memfokuskan data pada cabang Depok'
    );
  }

  // ============================================================================
  // 4. R1.1-R1.3, R3, R4 — UI & Auto-Refresh Contracts (Milestones 2 & 3)
  // ============================================================================
  {
    // 4a. bookings/[id]/page.tsx (R1.1, R1.2, R1.3, R1.5, R4)
    const detailPage = readRepoFile('apps/web/app/(customer)/bookings/[id]/page.tsx');
    assert.equal(
      /ganti ke transfer bank/i.test(detailPage),
      false,
      'bookings/[id]/page.tsx tidak boleh lagi menampilkan tombol/teks "Ganti ke Transfer Bank"'
    );
    assert.ok(
      detailPage.includes('Total yang harus dibayar'),
      'bookings/[id]/page.tsx harus menampilkan label "Total yang harus dibayar" untuk DP & pelunasan'
    );
    assert.ok(
      detailPage.includes('Batas waktu pembayaran awal'),
      'bookings/[id]/page.tsx harus menampilkan countdown "Batas waktu pembayaran awal"'
    );
    assert.ok(
      detailPage.includes('/expire'),
      'bookings/[id]/page.tsx harus memanggil endpoint /expire saat countdown 5 menit habis'
    );
    assert.ok(
      detailPage.includes('canShowReceipt'),
      'bookings/[id]/page.tsx harus memakai canShowReceipt untuk paritas struk QRIS & Transfer Bank'
    );
    assertAutoRefreshWired('apps/web/app/(customer)/bookings/[id]/page.tsx', [
      'bookings',
      'payments',
      'booking_status_history',
      'vehicle_condition_photos',
      'reviews'
    ]);

    // 4b. struk.tsx & bookings/[id]/struk/page.tsx (R1.3)
    const strukComponent = readRepoFile('apps/web/components/customer/struk.tsx');
    assert.ok(
      strukComponent.includes("status === 'paid'") && strukComponent.includes("status !== 'failed'"),
      'struk.tsx harus menyaring baris failed agar struk tetap bersih'
    );
    const strukPage = readRepoFile('apps/web/app/(customer)/bookings/[id]/struk/page.tsx');
    assert.ok(
      strukPage.includes('canShowReceipt'),
      'bookings/[id]/struk/page.tsx harus membatasi tampilan <Struk> dengan canShowReceipt'
    );

    // 4c. schedule-picker.tsx (R2.3)
    const schedulePicker = readRepoFile('apps/web/components/customer/booking/schedule-picker.tsx');
    assert.ok(
      schedulePicker.includes('Sisa') && schedulePicker.includes('Penuh'),
      'schedule-picker.tsx harus menampilkan sisa kuota slot ("Sisa" / "Penuh")'
    );

    // 4d. settings/page.tsx (R3.1)
    const settingsPage = readRepoFile('apps/web/app/(customer)/settings/page.tsx');
    assert.ok(settingsPage.includes("'kendaraan'"), "settings/page.tsx harus memiliki tab 'kendaraan'");
    assert.ok(settingsPage.includes('useSearchParams'), 'settings/page.tsx harus membaca query ?tab= via useSearchParams');
    assert.ok(settingsPage.includes('<Suspense'), 'settings/page.tsx harus membungkus useSearchParams dalam <Suspense>');
    assert.ok(settingsPage.includes('useVehicleManager'), 'settings/page.tsx harus menyediakan manajemen kendaraan via useVehicleManager');

    // 4e. (customer)/page.tsx (R3.2, R4)
    const homePage = readRepoFile('apps/web/app/(customer)/page.tsx');
    const tambahIdx = homePage.indexOf('Tambah / ubah saat booking');
    assert.ok(tambahIdx !== -1, 'Beranda customer harus memiliki tombol/link "Tambah / ubah saat booking"');
    const homeCardSlice = homePage.slice(Math.max(0, tambahIdx - 1200), tambahIdx + 200);
    assert.ok(
      /rounded-\[20px\][\s\S]*?border[\s\S]*?bg-white|\bcard\b/.test(homeCardSlice),
      '"Tambah / ubah saat booking" di beranda customer harus berada di dalam container card'
    );
    assertAutoRefreshWired('apps/web/app/(customer)/page.tsx', ['bookings', 'payments', 'vehicles']);

    // 4f. customer-shell.tsx (R3.3)
    const customerShell = readRepoFile('apps/web/components/customer/customer-shell.tsx');
    assert.equal(
      customerShell.includes('Masuk sebagai'),
      false,
      'Footer customer-shell.tsx tidak boleh lagi menampilkan teks "Masuk sebagai ..."'
    );

    // 4g. admin/on-progress/page.tsx (R3.4, R3.5, R4)
    const onProgressPage = readRepoFile('apps/web/app/(admin)/admin/on-progress/page.tsx');
    assert.equal(
      onProgressPage.includes('Filter Cabang Bengkel'),
      false,
      'admin/on-progress/page.tsx tidak boleh memiliki dropdown Filter Cabang Bengkel'
    );
    assert.equal(
      /\bbranchFilter\b/.test(onProgressPage),
      false,
      'admin/on-progress/page.tsx tidak boleh memiliki state branchFilter'
    );

    const completeBtnMatches = [
      ...onProgressPage.matchAll(/<button[\s\S]{0,600}?Selesaikan Servis[\s\S]{0,200}?<\/button>/g)
    ];
    assert.ok(
      completeBtnMatches.length >= 1,
      'admin/on-progress/page.tsx harus memiliki tombol "Selesaikan Servis"'
    );
    for (const match of completeBtnMatches) {
      const btnSrc = match[0];
      assert.equal(
        /\bbtnPrimary\b/.test(btnSrc),
        false,
        'Tombol "Selesaikan Servis" tidak boleh memakai btnPrimary agar warna hijau tidak tertimpa biru'
      );
    }
    assert.ok(
      /bg-green-600|bg-emerald-600/.test(onProgressPage) && !/\bbtnPrimary\b[^\n]*Selesaikan Servis/.test(onProgressPage),
      'Tombol "Selesaikan Servis" harus memakai kelas hijau (bg-green-600 / bg-emerald-600) tanpa btnPrimary'
    );
    assertAutoRefreshWired('apps/web/app/(admin)/admin/on-progress/page.tsx', [
      'bookings',
      'payments',
      'vehicle_condition_photos'
    ]);

    // 4h. admin/servis-selesai/page.tsx (R3.6, R4)
    const servisSelesaiPage = readRepoFile('apps/web/app/(admin)/admin/servis-selesai/page.tsx');
    assert.ok(
      servisSelesaiPage.includes('b.review') &&
        servisSelesaiPage.includes('<Star') &&
        servisSelesaiPage.includes('Lihat ulasan'),
      'admin/servis-selesai/page.tsx harus menampilkan rating bintang & toggle kondisional "Lihat ulasan"'
    );
    assertAutoRefreshWired('apps/web/app/(admin)/admin/servis-selesai/page.tsx', [
      'bookings',
      'reviews',
      'payments'
    ]);

    // 4i. Remaining R4 Auto-Refresh targets (Customer & Admin)
    assertAutoRefreshWired('apps/web/app/(customer)/bookings/page.tsx', ['bookings', 'payments']);
    assertAutoRefreshWired('apps/web/app/(customer)/notifications/page.tsx', ['notifications']);
    assertAutoRefreshWired('apps/web/components/customer/notification-popover.tsx', ['notifications']);

    const bookingFormHook = readRepoFile('apps/web/components/customer/booking/use-booking-form.ts');
    assert.ok(
      /refetchInterval\s*:/.test(bookingFormHook),
      'use-booking-form.ts harus memakai refetchInterval pada query available-slots'
    );

    assertAutoRefreshWired('apps/web/app/(admin)/admin/dashboard/page.tsx', ['bookings', 'payments']);
    assertAutoRefreshWired('apps/web/app/(admin)/admin/bookings/page.tsx', [
      'bookings',
      'payments',
      'booking_status_history',
      'vehicle_condition_photos'
    ]);
    assertAutoRefreshWired('apps/web/app/(admin)/admin/pembayaran/page.tsx', ['payments', 'bookings']);
    assertAutoRefreshWired('apps/web/components/admin/admin-shell.tsx', ['payments', 'bookings']);
  }

  console.log('revision-r1-r4.check: semua lolos');
}

runChecks()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => {});
  });
