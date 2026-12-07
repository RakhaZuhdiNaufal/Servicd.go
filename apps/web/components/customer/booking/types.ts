import type { PromoDTO } from '@servicego/shared';

// Bentuk data mengikuti respons API /api/v1 (sumber: Prisma schema).
// Kolom Decimal (price) dikirim sebagai string oleh Prisma, jadi tipenya number | string.

export interface Vehicle {
  id: string;
  plate_number: string;
  brand: string;
  model: string;
  year?: number;
  vehicle_type: string;
  last_odometer_km?: number;
}

export interface Service {
  id: string;
  name: string;
  description: string | null;
  price: number | string;
  duration_minutes: number;
  is_active: boolean;
}

export interface Branch {
  id: string;
  name: string;
  address: string;
  phone: string;
  capacity_per_slot?: number;
}

export interface TimeSlot {
  time: string;
  scheduled_at: string;
  capacity?: number;
  booked?: number;
  available?: number;
  is_available: boolean;
}

export interface AvailableSlotsResponse {
  date: string;
  branch_id?: string | null;
  capacity_per_slot?: number;
  slots: TimeSlot[];
}

/** Paket promo dari GET /api/v1/promos (tabel `promos`, aturannya di packages/shared/src/promos.ts). */
export type PromoInfo = PromoDTO;

export type BookingStepKey = 'kendaraan' | 'diagnosa' | 'layanan' | 'bengkel' | 'jadwal' | 'pembayaran';

export type BookingPaymentPlan = 'dp' | 'pelunasan';
export type BookingPaymentMethod = 'transfer' | 'ewallet';

export interface BookingStep {
  key: BookingStepKey;
  number: number;
  label: string;
  done: boolean;
}

/** id elemen section tiap langkah, dipakai stepper untuk lompat ke langkah. */
export const STEP_ANCHOR: Record<BookingStepKey, string> = {
  kendaraan: 'langkah-kendaraan',
  diagnosa: 'langkah-diagnosa',
  layanan: 'langkah-layanan',
  bengkel: 'langkah-bengkel',
  jadwal: 'langkah-jadwal',
  pembayaran: 'langkah-pembayaran'
};
