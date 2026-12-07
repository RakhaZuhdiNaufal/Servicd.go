'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

/** Tombol kembali di header halaman auth (polos, tanpa kartu/latar). */
export function AuthBackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.back()}
      aria-label="Kembali"
      className="inline-flex items-center gap-1.5 rounded-chip py-1 text-[15px] font-semibold text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
    >
      <ArrowLeft className="h-5 w-5" aria-hidden />
      Kembali
    </button>
  );
}
