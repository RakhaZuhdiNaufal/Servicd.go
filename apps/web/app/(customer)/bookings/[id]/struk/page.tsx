'use client';

import { use } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, Printer, Receipt } from 'lucide-react';
import { fetcher } from '@/lib/fetcher';
import { canShowReceipt } from '@/lib/booking-payment-flow';
import { useRealtimeRefresh } from '@/lib/use-auto-refresh';
import { ErrorState, SkeletonBlock } from '@/components/customer/states';
import { sudahDibayar } from '@/components/customer/payment';
import { btnPrimary, btnSecondary, card } from '@/components/customer/ui';
import { Struk, type StrukBooking } from '@/components/customer/struk';

/** Halaman struk tersendiri: kertasnya saja, siap dicetak. */
export default function StrukPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: booking, isLoading, isError, error, refetch } = useQuery<StrukBooking>({
    queryKey: ['booking', id],
    queryFn: () => fetcher(`/bookings/${id}`),
    refetchInterval: 10_000
  });

  useRealtimeRefresh({
    channelName: `customer-struk-${id}`,
    tables: ['bookings', 'payments'],
    queryKeys: [['booking', id]]
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-sm space-y-4" role="status" aria-label="Memuat struk">
        <SkeletonBlock className="h-8 w-40" />
        <SkeletonBlock className="h-96 w-full rounded-[20px]" />
      </div>
    );
  }

  if (isError || !booking) {
    return (
      <div className="mx-auto max-w-sm">
        <ErrorState title="Struk belum bisa dimuat" message={(error as Error)?.message} onRetry={() => refetch()} />
      </div>
    );
  }

  const totalTagihan = Math.round(Number(booking.final_cost ?? booking.estimated_cost));
  const totalPaid = Math.round(sudahDibayar(booking.payments ?? []));
  const outstanding = Math.max(0, totalTagihan - totalPaid);
  const showReceipt = canShowReceipt(booking.status ?? 'dikonfirmasi', totalPaid, outstanding, totalTagihan);

  return (
    <div className="mx-auto max-w-sm space-y-5">
      {/* print:hidden supaya yang tercetak hanya kertas struknya. */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/bookings/${booking.id}`}
          className="inline-flex min-h-[44px] items-center gap-1 text-[15px] font-semibold text-slate-900 hover:underline dark:text-white"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
          Detail booking
        </Link>
        {showReceipt && (
          <button type="button" onClick={() => window.print()} className={btnSecondary}>
            <Printer className="h-4 w-4" aria-hidden />
            Cetak
          </button>
        )}
      </div>

      {showReceipt ? (
        <Struk booking={booking} />
      ) : (
        <div className={`${card} space-y-4 p-6 text-center`}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-ctl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Receipt className="h-6 w-6" aria-hidden />
          </span>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Struk belum tersedia</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {booking.status === 'dibatalkan'
                ? 'Booking ini telah dibatalkan sehingga struk pembayaran tidak tersedia.'
                : 'Struk pembayaran otomatis muncul setelah booking dikonfirmasi dan seluruh tagihan lunas.'}
            </p>
          </div>
          <Link href={`/bookings/${booking.id}`} className={btnPrimary}>
            Kembali ke detail booking
          </Link>
        </div>
      )}
    </div>
  );
}
