// Verifikasi otomatis skema booking/pembayaran, state-machine detail booking, dan kontrak UI/API.
// Jalankan dari root repo:
//   pnpm --filter @servicego/database exec tsx ../../apps/web/lib/booking-payment-flow.check.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createBookingSchema,
  customerSubmitPaymentSchema,
  customerUpdatePendingPaymentSchema
} from '@servicego/shared';
import {
  canShowPaymentOptions,
  canSwitchPaymentMethod,
  canShowReceipt
} from './booking-payment-flow';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');

function readRepoFile(relPath: string): string {
  const fullPath = path.join(REPO_ROOT, relPath);
  assert.ok(fs.existsSync(fullPath), `File tidak ditemukan: ${relPath}`);
  return fs.readFileSync(fullPath, 'utf8');
}

function collectFiles(relDir: string, extensions = new Set(['.ts', '.tsx', '.js', '.jsx'])): string[] {
  const baseDir = path.join(REPO_ROOT, relDir);
  assert.ok(fs.existsSync(baseDir), `Direktori tidak ditemukan: ${relDir}`);
  const out: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (extensions.has(path.extname(entry.name))) {
        out.push(path.relative(REPO_ROOT, full).replace(/\\/g, '/'));
      }
    }
  }
  walk(baseDir);
  return out.sort();
}

function extractStringLiterals(source: string): Array<{ value: string; line: number }> {
  const results: Array<{ value: string; line: number }> = [];
  const regex = /(['"`])((?:\\.|(?!\1)[\s\S])*)\1/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(source)) !== null) {
    const line = source.slice(0, match.index).split('\n').length;
    results.push({ value: match[2] ?? '', line });
  }
  return results;
}

// ============================================================================
// 1. Shared Schema Tests
// ============================================================================
const VALID_UUID_1 = '11111111-1111-4111-8111-111111111111';
const VALID_UUID_2 = '22222222-2222-4222-8222-222222222222';
const VALID_UUID_3 = '33333333-3333-4333-8333-333333333333';

// createBookingSchema: harus berhasil tanpa payment_plan, payment_method, payment_ref
{
  const minimalBooking = createBookingSchema.safeParse({
    vehicle_id: VALID_UUID_1,
    service_ids: [VALID_UUID_2],
    scheduled_at: '2026-12-20T09:00:00Z'
  });
  assert.equal(minimalBooking.success, true, 'createBookingSchema harus valid tanpa field pembayaran');

  const fullWithoutPayment = createBookingSchema.safeParse({
    vehicle_id: VALID_UUID_1,
    service_ids: [VALID_UUID_2],
    branch_id: VALID_UUID_3,
    scheduled_at: '2026-12-20T09:00:00Z',
    complaint_notes: 'Bunyi saat mengerem',
    promo_code: 'HEMAT10',
    diagnostic_summary: 'Masalah rem'
  });
  assert.equal(fullWithoutPayment.success, true, 'createBookingSchema dengan field opsional non-pembayaran harus valid');

  const emptyServices = createBookingSchema.safeParse({
    vehicle_id: VALID_UUID_1,
    service_ids: [],
    scheduled_at: '2026-12-20T09:00:00Z'
  });
  assert.equal(emptyServices.success, false, 'createBookingSchema harus menolak service_ids kosong');
}

// customerSubmitPaymentSchema: transfer (simulate_paid true/false) & ewallet
{
  const transferSimTrue = customerSubmitPaymentSchema.safeParse({
    payment_type: 'pelunasan',
    method: 'transfer',
    amount: 150000,
    simulate_paid: true
  });
  assert.equal(transferSimTrue.success, true, 'customerSubmitPaymentSchema harus menerima transfer dengan simulate_paid: true');

  const transferSimFalse = customerSubmitPaymentSchema.safeParse({
    payment_type: 'dp',
    method: 'transfer',
    amount: 45000,
    simulate_paid: false,
    midtrans_ref: 'Budi BCA #881'
  });
  assert.equal(transferSimFalse.success, true, 'customerSubmitPaymentSchema harus menerima transfer dengan simulate_paid: false');

  const ewalletPayment = customerSubmitPaymentSchema.safeParse({
    payment_type: 'pelunasan',
    method: 'ewallet',
    amount: 150000
  });
  assert.equal(ewalletPayment.success, true, 'customerSubmitPaymentSchema harus menerima method: ewallet');

  const invalidCash = customerSubmitPaymentSchema.safeParse({
    payment_type: 'pelunasan',
    method: 'tunai',
    amount: 150000
  });
  assert.equal(invalidCash.success, false, 'customerSubmitPaymentSchema harus menolak method: tunai');
}

// customerUpdatePendingPaymentSchema: confirm_paid & cancel_pending (dengan/tanpa payment_id)
{
  assert.equal(
    customerUpdatePendingPaymentSchema.safeParse({ action: 'confirm_paid' }).success,
    true,
    'confirm_paid tanpa payment_id harus valid'
  );
  assert.equal(
    customerUpdatePendingPaymentSchema.safeParse({ action: 'confirm_paid', payment_id: VALID_UUID_1 }).success,
    true,
    'confirm_paid dengan payment_id harus valid'
  );
  assert.equal(
    customerUpdatePendingPaymentSchema.safeParse({ action: 'cancel_pending' }).success,
    true,
    'cancel_pending tanpa payment_id harus valid'
  );
  assert.equal(
    customerUpdatePendingPaymentSchema.safeParse({ action: 'cancel_pending', payment_id: VALID_UUID_1 }).success,
    true,
    'cancel_pending dengan payment_id harus valid'
  );
  assert.equal(
    customerUpdatePendingPaymentSchema.safeParse({ action: 'invalid_action' }).success,
    false,
    'aksi pembayaran tidak dikenal harus ditolak'
  );
  assert.equal(
    customerUpdatePendingPaymentSchema.safeParse({ action: 'confirm_paid', payment_id: 'not-a-uuid' }).success,
    false,
    'payment_id bukan UUID harus ditolak'
  );
}

// ============================================================================
// 2. State-Machine Tests (booking-payment-flow.ts)
// ============================================================================
{
  // menunggu -> semua false
  assert.equal(canShowPaymentOptions('menunggu', 100_000), false);
  assert.equal(canSwitchPaymentMethod('menunggu', 100_000), false);
  assert.equal(canShowReceipt('menunggu', 0, 100_000, 100_000), false);
  assert.equal(canShowReceipt('menunggu', 0, 0, 0), false);

  // dikonfirmasi / diproses / selesai dengan outstanding > 0 -> opsi & ganti metode aktif, struk belum tampil
  for (const status of ['dikonfirmasi', 'diproses', 'selesai'] as const) {
    assert.equal(canShowPaymentOptions(status, 100_000), true, `${status} dengan sisa tagihan harus tampilkan opsi bayar`);
    assert.equal(canSwitchPaymentMethod(status, 100_000), true, `${status} dengan sisa tagihan boleh ganti metode`);
    assert.equal(canShowReceipt(status, 0, 100_000, 100_000), false, `${status} belum lunas tidak tampilkan struk`);
    assert.equal(canShowReceipt(status, 30_000, 70_000, 100_000), false, `${status} baru DP tidak tampilkan struk`);

    // outstanding === 0 && totalPaid > 0 -> opsi/ganti metode false, struk true
    assert.equal(canShowPaymentOptions(status, 0), false, `${status} lunas tidak tampilkan opsi bayar`);
    assert.equal(canSwitchPaymentMethod(status, 0), false, `${status} lunas tidak boleh ganti metode`);
    assert.equal(canShowReceipt(status, 100_000, 0, 100_000), true, `${status} lunas harus tampilkan struk`);

    // totalTagihan === 0 && outstanding === 0 && totalPaid === 0 (mis. promo 100%) -> struk true
    assert.equal(canShowReceipt(status, 0, 0, 0), true, `${status} tagihan Rp 0 harus tampilkan struk`);
  }

  // dibatalkan -> selalu false (termasuk saat ada DP terbayar atau totalTagihan === 0)
  assert.equal(canShowPaymentOptions('dibatalkan', 100_000), false);
  assert.equal(canSwitchPaymentMethod('dibatalkan', 100_000), false);
  assert.equal(canShowReceipt('dibatalkan', 30_000, 0, 30_000), false);
  assert.equal(canShowReceipt('dibatalkan', 0, 0, 0), false);
}

// ============================================================================
// 3. Static & Content Contract Assertions
// ============================================================================

// 3a. Scan case-insensitive "kipay" di UI pelanggan & shared schemas
{
  const customerAndSharedDirs = [
    'apps/web/app/(customer)',
    'apps/web/components/customer',
    'packages/shared/src'
  ];
  const offenders: string[] = [];
  for (const dir of customerAndSharedDirs) {
    for (const relPath of collectFiles(dir)) {
      const content = readRepoFile(relPath);
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        if (/kipay/i.test(line)) {
          offenders.push(`${relPath}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
  }
  assert.equal(
    offenders.length,
    0,
    `Ditemukan referensi "kipay" di UI pelanggan / shared:\n${offenders.join('\n')}`
  );
}

// 3b. Scan string user-facing "kipay" di API bookings/** & lib/kipay.ts + cek ekspor internal lib/kipay.ts
{
  const kipaySource = readRepoFile('apps/web/lib/kipay.ts');
  for (const fnName of ['createKipayTransaction', 'getKipayTransaction', 'mapKipayStatus']) {
    assert.ok(
      new RegExp(`export\\s+(async\\s+)?function\\s+${fnName}\\b`).test(kipaySource),
      `apps/web/lib/kipay.ts harus tetap mengekspor ${fnName}`
    );
  }

  const apiFiles = [...collectFiles('apps/web/app/api/v1/bookings'), 'apps/web/lib/kipay.ts'];
  const allowedInternalStrings = new Set(['@/lib/kipay', 'https://api.kipay.biz.id']);
  const stringOffenders: string[] = [];

  for (const relPath of apiFiles) {
    const content = readRepoFile(relPath);
    for (const lit of extractStringLiterals(content)) {
      const normalized = lit.value.trim();
      if (allowedInternalStrings.has(normalized) || normalized.startsWith('https://api.kipay.biz.id')) {
        continue;
      }
      if (/kipay/i.test(lit.value)) {
        stringOffenders.push(`${relPath}:${lit.line}: "${lit.value}"`);
      }
    }
  }
  assert.equal(
    stringOffenders.length,
    0,
    `Ditemukan string "kipay" pada pesan/respons API atau lib/kipay.ts:\n${stringOffenders.join('\n')}`
  );
}

// 3c. Cek tema terang pada settings/page.tsx, notifications/page.tsx, dan diagnostic-quiz.tsx
{
  const settingsSource = readRepoFile('apps/web/app/(customer)/settings/page.tsx');
  const ringkasanIdx = settingsSource.indexOf('Ringkasan servis');
  assert.ok(ringkasanIdx !== -1, 'Bagian Ringkasan servis harus ada di settings/page.tsx');
  const ringkasanSlice = settingsSource.slice(Math.max(0, ringkasanIdx - 220), ringkasanIdx + 80);
  assert.ok(ringkasanSlice.includes('bg-white'), 'Ringkasan servis harus menggunakan latar terang bg-white');
  assert.ok(ringkasanSlice.includes('dark:bg-slate-900'), 'Ringkasan servis harus membatasi latar gelap dengan dark:');
  assert.ok(
    !/(?<!dark:)bg-slate-900\b/.test(ringkasanSlice),
    'Ringkasan servis tidak boleh memakai bg-slate-900 tanpa prefix dark:'
  );

  const notifSource = readRepoFile('apps/web/app/(customer)/notifications/page.tsx');
  const asideMatch = notifSource.match(/<aside[\s\S]*?<\/aside>/);
  assert.ok(asideMatch, 'Elemen <aside> Tips perawatan harus ada di notifications/page.tsx');
  const asideBlock = asideMatch[0];
  assert.ok(asideBlock.includes('Tips perawatan'), 'Aside harus berisi Tips perawatan');
  assert.ok(asideBlock.includes('bg-white'), 'Tips perawatan harus menggunakan latar terang bg-white');
  assert.ok(asideBlock.includes('dark:bg-slate-900'), 'Tips perawatan harus membatasi latar gelap dengan dark:');
  assert.ok(
    !/(?<!dark:)bg-slate-900\b/.test(asideBlock),
    'Tips perawatan tidak boleh memakai bg-slate-900 tanpa prefix dark:'
  );

  const diagSource = readRepoFile('apps/web/components/customer/booking/diagnostic-quiz.tsx');
  const analyzingIdx = diagSource.indexOf('Menganalisis Kondisi Kendaraan');
  assert.ok(analyzingIdx !== -1, 'Layar Menganalisis Kondisi Kendaraan harus ada di diagnostic-quiz.tsx');
  const blockStart = diagSource.lastIndexOf('{isAnalyzing ? (', analyzingIdx);
  const analyzingSlice = diagSource.slice(
    blockStart !== -1 ? blockStart : Math.max(0, analyzingIdx - 1500),
    analyzingIdx + 500
  );
  assert.ok(
    analyzingSlice.includes('from-slate-50') && analyzingSlice.includes('via-white'),
    'Layar analisis diagnosa harus memakai gradien terang (from-slate-50 via-white)'
  );
  assert.ok(
    analyzingSlice.includes('dark:from-slate-900') && analyzingSlice.includes('dark:text-white'),
    'Layar analisis diagnosa harus membatasi warna gelap dengan prefix dark:'
  );
  assert.ok(
    !/(?<!dark:)(?:from-slate-900|via-slate-900|bg-slate-900)\b/.test(analyzingSlice),
    'Layar analisis diagnosa tidak boleh memakai latar gelap tanpa prefix dark:'
  );
}

// 3d. Cek pemisahan visual footer di customer-shell.tsx dan landing.tsx
{
  const shellSource = readRepoFile('apps/web/components/customer/customer-shell.tsx');
  const footerMatch = shellSource.match(/<footer\b[^>]*>/);
  assert.ok(footerMatch, 'Elemen <footer> harus ada di customer-shell.tsx');
  const footerTag = footerMatch[0];
  assert.ok(/\bmt-\d+/.test(footerTag), 'Footer harus punya jarak atas (mt-*) dari konten utama');
  assert.ok(footerTag.includes('border-t'), 'Footer harus punya garis batas atas (border-t)');
  assert.ok(
    /bg-slate-100|bg-slate-50/.test(footerTag) && footerTag.includes('dark:bg-slate-950'),
    'Footer harus punya latar kontras di tema terang dan gelap'
  );

  const landingSource = readRepoFile('apps/web/components/customer/landing.tsx');
  const howItWorksIdx = landingSource.indexOf('function HowItWorks');
  assert.ok(howItWorksIdx !== -1, 'HowItWorks harus ada di landing.tsx');
  const howItWorksSlice = landingSource.slice(howItWorksIdx, howItWorksIdx + 2800);
  assert.ok(
    howItWorksSlice.includes('fill-[var(--bg-base)]'),
    'Gelombang penutup HowItWorks harus memakai fill-[var(--bg-base)] agar terpisah bersih dari footer'
  );
}

// 3e. Cek tombol ringkas "Tandai semua dibaca" di notifications/page.tsx
{
  const notifSource = readRepoFile('apps/web/app/(customer)/notifications/page.tsx');
  const btnMatch = notifSource.match(/<button[\s\S]*?Tandai semua dibaca[\s\S]*?<\/button>/);
  assert.ok(btnMatch, 'Tombol "Tandai semua dibaca" harus ada di notifications/page.tsx');
  const btnBlock = btnMatch[0];
  assert.ok(
    btnBlock.includes('w-fit') || btnBlock.includes('shrink-0'),
    'Tombol "Tandai semua dibaca" harus ringkas (w-fit/shrink-0)'
  );
  assert.ok(
    btnBlock.includes('h-9') || btnBlock.includes('h-8') || btnBlock.includes('text-[13px]') || btnBlock.includes('text-xs'),
    'Tombol "Tandai semua dibaca" harus berukuran ringkas'
  );
  assert.ok(!btnBlock.includes('w-full'), 'Tombol "Tandai semua dibaca" tidak boleh w-full');
}

// 3f. Cek service-selector.tsx tidak lagi menampilkan pilihan katalog Beranda
{
  const serviceSelectorSource = readRepoFile('apps/web/components/customer/booking/service-selector.tsx');
  assert.ok(serviceSelectorSource.includes('Layanan yang sesuai kondisimu'), 'Judul bagian rekomendasi tetap ada');
  assert.ok(!serviceSelectorSource.includes('Katalog di Beranda'), '"Katalog di Beranda" harus dihapus dari service-selector.tsx');
  assert.ok(!serviceSelectorSource.includes('/#harga'), 'Link "/#harga" harus dihapus dari service-selector.tsx');
}

// 3g. Cek booking/new/page.tsx & use-booking-form.ts tidak menyertakan pemilihan/field pembayaran di awal
{
  const bookingNewSource = readRepoFile('apps/web/app/(customer)/booking/new/page.tsx');
  assert.ok(!bookingNewSource.includes('PaymentSelector'), 'booking/new/page.tsx tidak boleh merender PaymentSelector');
  assert.ok(!bookingNewSource.includes('paymentPlan'), 'booking/new/page.tsx tidak boleh mengirim prop paymentPlan');
  assert.ok(!bookingNewSource.includes('paymentMethod'), 'booking/new/page.tsx tidak boleh mengirim prop paymentMethod');

  const bookingFormSource = readRepoFile('apps/web/components/customer/booking/use-booking-form.ts');
  assert.ok(!bookingFormSource.includes("'pembayaran'"), "use-booking-form.ts tidak boleh punya langkah 'pembayaran'");
  assert.ok(!bookingFormSource.includes('payment_plan'), 'use-booking-form.ts tidak boleh mengirim payment_plan saat submit');
  assert.ok(!bookingFormSource.includes('payment_method'), 'use-booking-form.ts tidak boleh mengirim payment_method saat submit');
  assert.ok(!bookingFormSource.includes('?pay=qris'), 'use-booking-form.ts tidak boleh redirect dengan ?pay=qris');
}

// 3h. Cek tab Bantuan di settings/page.tsx punya kontrol interaktif & customer-shell mendengarkan event CS
{
  const settingsSource = readRepoFile('apps/web/app/(customer)/settings/page.tsx');
  assert.ok(settingsSource.includes("tab === 'bantuan'"), 'Tab bantuan harus ada di settings/page.tsx');
  const helpIdx = settingsSource.indexOf('function HelpSection');
  const helpSlice = helpIdx !== -1 ? settingsSource.slice(helpIdx) : settingsSource;
  assert.ok(helpSlice.includes('sg:open-support-chat'), 'Tab bantuan harus memicu event sg:open-support-chat');
  assert.ok(helpSlice.includes('aria-expanded'), 'Tab bantuan harus punya toggle FAQ interaktif (aria-expanded)');
  assert.ok(helpSlice.includes('onClick'), 'Tab bantuan harus punya handler onClick');
  assert.ok(helpSlice.includes('<Link'), 'Tab bantuan harus punya aksi navigasi <Link');

  const shellSource = readRepoFile('apps/web/components/customer/customer-shell.tsx');
  assert.ok(
    shellSource.includes('sg:open-support-chat'),
    'customer-shell.tsx harus mendengarkan event sg:open-support-chat untuk membuka drawer CS'
  );
}

// 3i. Cek detail booking (bookings/[id]/page.tsx) memakai gating state machine, Simulasikan Sudah Bayar, dan Struk tergating
{
  const detailSource = readRepoFile('apps/web/app/(customer)/bookings/[id]/page.tsx');
  assert.ok(detailSource.includes('canShowPaymentOptions'), 'bookings/[id]/page.tsx harus memakai canShowPaymentOptions');
  assert.ok(detailSource.includes('canShowReceipt'), 'bookings/[id]/page.tsx harus memakai canShowReceipt');
  assert.ok(detailSource.includes('Simulasikan Sudah Bayar'), 'bookings/[id]/page.tsx harus menyediakan tombol "Simulasikan Sudah Bayar"');
  assert.ok(detailSource.includes('<Struk'), 'bookings/[id]/page.tsx harus merender <Struk>');

  const directGated = /canShowReceipt\s*\([\s\S]{0,800}<Struk/.test(detailSource);
  const varAssignMatches = [...detailSource.matchAll(/(?:const|let)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*canShowReceipt\s*\(/g)];
  const varGated = varAssignMatches.some((m) =>
    new RegExp(`\\b${m[1]}\\b\\s*&&[\\s\\S]{0,800}<Struk`).test(detailSource)
  );
  assert.ok(
    directGated || varGated,
    '<Struk> di bookings/[id]/page.tsx harus digating dengan canShowReceipt'
  );
}

console.log('booking-payment-flow.check: semua lolos');
