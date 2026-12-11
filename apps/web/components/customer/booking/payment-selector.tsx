'use client';

import { useState } from 'react';
import { Banknote, Check, Copy, Info, QrCode, ShieldCheck, Wallet } from 'lucide-react';
import { clsx } from 'clsx';
import { DP_PERCENT } from '@servicego/shared';
import { formatRp } from '@/lib/format';
import { SelectIndicator } from './booking-stepper';

export type BookingPaymentPlan = 'dp' | 'pelunasan';
export type BookingPaymentMethod = 'transfer' | 'ewallet';

interface PaymentSelectorProps {
  number: number;
  finalCost: number;
  hasServices: boolean;
  paymentPlan: BookingPaymentPlan | '';
  onSelectPlan: (plan: BookingPaymentPlan) => void;
  paymentMethod: BookingPaymentMethod | '';
  onSelectMethod: (method: BookingPaymentMethod) => void;
  paymentRef: string;
  onPaymentRefChange: (v: string) => void;
  active: boolean;
  done: boolean;
}

const BANK_ACCOUNTS = [
  { bank: 'BCA', number: '5460881230', holder: 'PT ServiceGo Otomotif Indonesia' },
  { bank: 'Mandiri', number: '1240009812345', holder: 'PT ServiceGo Otomotif Indonesia' }
];

export function PaymentSelector({
  number,
  finalCost,
  hasServices,
  paymentPlan,
  onSelectPlan,
  paymentMethod,
  onSelectMethod,
  paymentRef,
  onPaymentRefChange,
  active,
  done
}: PaymentSelectorProps) {
  const [copiedAcc, setCopiedAcc] = useState<string | null>(null);

  const dpAmount = Math.round((finalCost * DP_PERCENT) / 100);
  const remainingAfterDp = Math.max(0, finalCost - dpAmount);
  const payNow = paymentPlan === 'dp' ? dpAmount : paymentPlan === 'pelunasan' ? Math.round(finalCost) : 0;

  function copyText(text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedAcc(text);
    setTimeout(() => setCopiedAcc(null), 1800);
  }

  return (
    <section
      id="langkah-pembayaran"
      aria-labelledby="langkah-pembayaran-judul"
      className={clsx(
        'scroll-mt-24 rounded-[20px] border bg-white p-5 transition-colors dark:bg-slate-900 sm:p-7',
        active
          ? 'border-primary-600 ring-1 ring-primary-600 dark:border-primary-500 dark:ring-primary-500'
          : 'border-slate-200 dark:border-slate-800'
      )}
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3.5">
          <span
            className={clsx(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold',
              done
                ? 'bg-primary-600 text-white'
                : active
                  ? 'border-2 border-primary-600 text-primary-700 dark:border-primary-500 dark:text-primary-100'
                  : 'border border-slate-300 text-slate-600 dark:border-slate-600 dark:text-slate-400'
            )}
            aria-hidden
          >
            {done ? <Check className="h-4 w-4" strokeWidth={3} /> : number}
          </span>
          <div className="min-w-0">
            <h2
              id="langkah-pembayaran-judul"
              className="text-[20px] font-bold leading-tight tracking-[-0.01em] text-slate-900 dark:text-white sm:text-[24px]"
            >
              Pilih skema & metode pembayaran
            </h2>
            <p className="mt-1 text-[15px] text-slate-600 dark:text-slate-400">
              Setiap booking dapat memilih DP 30% atau Pelunasan langsung. Pembayaran diverifikasi oleh admin bengkel.
            </p>
          </div>
        </div>
        {payNow > 0 && (
          <div className="shrink-0">
            <span className="text-[15px] font-bold text-accent-600 dark:text-accent-500">
              Bayar {formatRp(payNow)}
            </span>
          </div>
        )}
      </div>
      {!hasServices ? (
        <div className="rounded-ctl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
          Pilih layanan terlebih dahulu untuk melihat nominal DP {DP_PERCENT}% dan Pelunasan penuh.
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. Pilihan Skema: DP 30% vs Pelunasan 100% */}
          <fieldset className="space-y-2.5">
            <legend className="text-[15px] font-bold text-slate-900 dark:text-white">
              1. Skema pembayaran
            </legend>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Skema pembayaran">
              <button
                type="button"
                role="radio"
                aria-checked={paymentPlan === 'dp'}
                onClick={() => onSelectPlan('dp')}
                className={clsx(
                  'flex w-full items-start gap-3 rounded-ctl border p-4 text-left transition-all sm:p-5',
                  paymentPlan === 'dp'
                    ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600 dark:border-primary-500 dark:bg-primary-900/40 dark:ring-primary-500'
                    : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-500'
                )}
              >
                <SelectIndicator selected={paymentPlan === 'dp'} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[15px] font-bold text-slate-900 dark:text-white">
                      Bayar DP {DP_PERCENT}%
                    </span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                      Uang Muka
                    </span>
                  </div>
                  <p className="text-lg font-extrabold text-slate-900 dark:text-white">{formatRp(dpAmount)}</p>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Kunci slot jadwal sekarang. Sisa <strong className="text-slate-800 dark:text-slate-200">{formatRp(remainingAfterDp)}</strong> dilunasi setelah servis selesai.
                  </p>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={paymentPlan === 'pelunasan'}
                onClick={() => onSelectPlan('pelunasan')}
                className={clsx(
                  'flex w-full items-start gap-3 rounded-ctl border p-4 text-left transition-all sm:p-5',
                  paymentPlan === 'pelunasan'
                    ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600 dark:border-primary-500 dark:bg-primary-900/40 dark:ring-primary-500'
                    : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-500'
                )}
              >
                <SelectIndicator selected={paymentPlan === 'pelunasan'} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[15px] font-bold text-slate-900 dark:text-white">
                      Pelunasan Langsung
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                      100% Lunas
                    </span>
                  </div>
                  <p className="text-lg font-extrabold text-slate-900 dark:text-white">{formatRp(finalCost)}</p>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Bayar lunas sesuai estimasi di awal. Kendaraan tinggal diambil saat selesai tanpa bayar ulang (kecuali ada part tambahan).
                  </p>
                </div>
              </button>
            </div>
          </fieldset>

          {/* 2. Metode Pembayaran */}
          <fieldset className="space-y-2.5">
            <legend className="text-[15px] font-bold text-slate-900 dark:text-white">
              2. Metode pembayaran
            </legend>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Metode pembayaran">
              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === 'transfer'}
                onClick={() => onSelectMethod('transfer')}
                className={clsx(
                  'flex items-center gap-3 rounded-ctl border p-4 text-left transition-all',
                  paymentMethod === 'transfer'
                    ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600 dark:border-primary-500 dark:bg-primary-900/40 dark:ring-primary-500'
                    : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-500'
                )}
              >
                <SelectIndicator selected={paymentMethod === 'transfer'} />
                <Banknote className="h-5 w-5 shrink-0 text-primary-600 dark:text-primary-400" aria-hidden />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-slate-900 dark:text-white">Transfer Bank</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">BCA / Bank Mandiri</p>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === 'ewallet'}
                onClick={() => onSelectMethod('ewallet')}
                className={clsx(
                  'flex items-center gap-3 rounded-ctl border p-4 text-left transition-all',
                  paymentMethod === 'ewallet'
                    ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600 dark:border-primary-500 dark:bg-primary-900/40 dark:ring-primary-500'
                    : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-500'
                )}
              >
                <SelectIndicator selected={paymentMethod === 'ewallet'} />
                <Wallet className="h-5 w-5 shrink-0 text-accent-600 dark:text-accent-500" aria-hidden />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-slate-900 dark:text-white">QRIS Otomatis</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">GoPay, OVO, DANA, m-banking · Verifikasi instan</p>
                </div>
              </button>
            </div>
          </fieldset>

          {/* 3. Instruksi Pembayaran & Referensi */}
          {paymentPlan && paymentMethod && (
            <div className="space-y-4 rounded-ctl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/40 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-700">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {paymentMethod === 'ewallet' ? 'Nominal tagihan QRIS sekarang:' : 'Total yang harus ditransfer sekarang:'}
                </span>
                <span className="text-xl font-extrabold text-slate-900 dark:text-white">{formatRp(payNow)}</span>
              </div>

              {paymentMethod === 'transfer' ? (
                <>
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Rekening tujuan resmi ServiceGo
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {BANK_ACCOUNTS.map((acc) => (
                        <div
                          key={acc.bank}
                          className="flex items-center justify-between gap-2 rounded-ctl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-primary-700 dark:text-primary-300">{acc.bank}</p>
                            <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">{acc.number}</p>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{acc.holder}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(acc.number)}
                            aria-label={`Salin rekening ${acc.bank}`}
                            className="inline-flex h-9 items-center gap-1 rounded-chip border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {copiedAcc === acc.number ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                                Tersalin
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" aria-hidden />
                                Salin
                              </>
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="payment-ref" className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Nama pengirim / No. referensi transaksi{' '}
                      <span className="font-normal text-slate-500 dark:text-slate-400">(opsional)</span>
                    </label>
                    <input
                      id="payment-ref"
                      type="text"
                      value={paymentRef}
                      onChange={(e) => onPaymentRefChange(e.target.value)}
                      maxLength={100}
                      placeholder="Misal: Budi BCA / Ref #8821"
                      className="h-11 w-full rounded-ctl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-primary-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-3 rounded-ctl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:flex-row sm:items-center">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-accent-500 dark:bg-slate-950">
                    <QrCode className="h-8 w-8" aria-hidden />
                  </div>
                  <div className="space-y-1 text-sm">
                    <p className="font-bold text-slate-900 dark:text-white">
                      QRIS Dinamis Siap Dibuat
                    </p>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      Setelah booking dikonfirmasi, kode QRIS senilai{' '}
                      <strong className="text-slate-900 dark:text-white">{formatRp(payNow)}</strong> langsung tampil di halaman berikutnya. Pindai dari GoPay, OVO, DANA, atau m-banking dan status otomatis lunas.
                    </p>
                  </div>
                </div>
              )}

              <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" aria-hidden />
                <span>
                  {paymentMethod === 'ewallet'
                    ? 'Pembayaran QRIS terverifikasi otomatis begitu kamu selesai scan.'
                    : 'Setelah kamu klik Konfirmasi & kirim, data booking beserta konfirmasi transfer langsung masuk ke antrean verifikasi admin.'}
                  {paymentPlan === 'dp' && (
                    <> Bila booking dibatalkan oleh pihak bengkel, dana DP (Uang Hangat) akan dikembalikan penuh.</>
                  )}
                </span>
              </p>
            </div>
          )}

          {(!paymentPlan || !paymentMethod) && (
            <p className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <Info className="h-4 w-4 shrink-0" aria-hidden />
              Pilih skema (DP {DP_PERCENT}% / Pelunasan) dan metode transfer/QRIS untuk melihat instruksi pembayaran.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
