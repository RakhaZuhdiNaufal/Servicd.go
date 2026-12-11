/** Pemformat yang dipakai bersama semua layar — dibuat sama dengan versi web. */

export function fmtRp(value: number | string | null | undefined): string {
  const n = typeof value === 'string' ? Number(value) : value ?? 0;
  const num = Number.isFinite(n) ? Number(n) : 0;
  try {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(num);
  } catch {
    return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
  }
}

export function fmtDate(iso: string, opts?: Intl.DateTimeFormatOptions): string {
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      ...(opts ?? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    });
  } catch {
    return new Date(iso).toDateString();
  }
}

export function fmtTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

export function bookingCode(id: string): string {
  return `SG-${id.slice(0, 8).toUpperCase()}`;
}

/** "2026-12-11" untuk hari ini menurut WIB — dipakai sebagai nilai awal pilihan tanggal. */
export function todayWIB(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

/** Tambah n hari ke tanggal "YYYY-MM-DD". */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00+07:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

/** Label singkat tanggal untuk tombol pilihan hari. */
export function labelHari(date: string): { hari: string; tanggal: string } {
  const d = new Date(`${date}T00:00:00+07:00`);
  return {
    hari: d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short' }),
    tanggal: d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short' })
  };
}
