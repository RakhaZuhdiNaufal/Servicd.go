// Regression & boundary checks for booking payment flow, concurrency re-validation, and UI gating.
// Run from repo root:
//   pnpm --filter @servicego/database exec tsx ../../apps/web/lib/booking-payment-flow.regression.check.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  assert.ok(fs.existsSync(fullPath), `File not found: ${relPath}`);
  return fs.readFileSync(fullPath, 'utf8');
}

// 1. Boundary cases for booking-payment-flow.ts
{
  // Overpayment (e.g. DP 60k paid, then final_cost lowered to 50k -> outstanding clamped to 0)
  assert.equal(canShowPaymentOptions('dikonfirmasi', 0), false);
  assert.equal(canSwitchPaymentMethod('dikonfirmasi', 0), false);
  assert.equal(canShowReceipt('dikonfirmasi', 60_000, 0, 50_000), true);

  // Smallest positive outstanding (Rp 1)
  assert.equal(canShowPaymentOptions('dikonfirmasi', 1), true);
  assert.equal(canSwitchPaymentMethod('dikonfirmasi', 1), true);
  assert.equal(canShowReceipt('dikonfirmasi', 0, 1, 1), false);

  // 100% promo (totalTagihan === 0) across all statuses
  assert.equal(canShowReceipt('menunggu', 0, 0, 0), false);
  assert.equal(canShowReceipt('dibatalkan', 0, 0, 0), false);
  assert.equal(canShowReceipt('dikonfirmasi', 0, 0, 0), true);
  assert.equal(canShowReceipt('diproses', 0, 0, 0), true);
  assert.equal(canShowReceipt('selesai', 0, 0, 0), true);
}

// 2. Regression: bookings/[id]/page.tsx may assign canShowReceipt() more than once (e.g. showLunas & showReceipt)
{
  const detailSource = readRepoFile('apps/web/app/(customer)/bookings/[id]/page.tsx');
  const directGated = /canShowReceipt\s*\([\s\S]{0,800}<Struk/.test(detailSource);
  const assignMatches = [...detailSource.matchAll(/(?:const|let)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*canShowReceipt\s*\(/g)];
  const anyVarGated = assignMatches.some((m) =>
    new RegExp(`\\b${m[1]}\\b[\\s\\S]{0,800}<Struk`).test(detailSource)
  );
  assert.ok(
    directGated || anyVarGated,
    '<Struk> in bookings/[id]/page.tsx must be gated by canShowReceipt'
  );
}

// 3. Regression: POST /api/v1/bookings/[id]/pay must re-validate booking status & outstanding
//    inside prisma.$transaction (after pg_advisory_xact_lock) before inserting a pending payment,
//    because createKipayTransaction() runs outside the lock and a concurrent Transfer payment or
//    cancellation could commit while the external gateway request is in flight.
{
  const payRouteSource = readRepoFile('apps/web/app/api/v1/bookings/[id]/pay/route.ts');
  const postIdx = payRouteSource.indexOf('export async function POST(');
  assert.ok(postIdx !== -1, 'POST handler missing in pay/route.ts');
  const getIdx = payRouteSource.indexOf('export async function GET(', postIdx);
  const postBody = payRouteSource.slice(postIdx, getIdx !== -1 ? getIdx : undefined);

  const txIdx = postBody.indexOf('prisma.$transaction(');
  assert.ok(txIdx !== -1, 'POST /pay must use prisma.$transaction');
  const txBlock = postBody.slice(txIdx);

  assert.ok(
    txBlock.includes('pg_advisory_xact_lock'),
    'POST /pay $transaction must acquire pg_advisory_xact_lock'
  );
  assert.ok(
    txBlock.includes('booking.findUnique') && (txBlock.includes('outstanding') || txBlock.includes('remaining')),
    'POST /pay $transaction must re-fetch booking inside lock and re-check status/outstanding before tx.payment.create'
  );
}

console.log('booking-payment-flow.regression.check: all passed');
