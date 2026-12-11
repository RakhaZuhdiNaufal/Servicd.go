// Kapasitas bengkel: berapa booking yang dikerjakan BERSAMAAN, bukan berapa booking yang "dekat".
// Dipakai GET /bookings/available-slots dan POST /bookings supaya keduanya selalu sepakat.

import { DEPOK_SLOT_QUOTA } from '@servicego/shared';
import { toWIBParts } from './wib';

export const MIN_BOOKING_MINUTES = 30;

export interface BookedInterval {
  start: Date;
  durationMinutes: number;
}

/** Durasi booking = total durasi layanannya, minimal 30 menit. */
export function bookingDuration(serviceMinutes: Array<number | null | undefined>): number {
  const total = serviceMinutes.reduce<number>((sum, m) => sum + (m || MIN_BOOKING_MINUTES), 0);
  return Math.max(MIN_BOOKING_MINUTES, total);
}

/**
 * Jumlah maksimum booking lama yang berjalan bersamaan di dalam [start, start + durationMinutes).
 * Booking menempati [mulai, mulai + durasi). Jumlah yang berjalan hanya bisa NAIK di titik mulai
 * sebuah booking, jadi cukup diperiksa di `start` dan di setiap titik mulai booking lain dalam rentang.
 * ponytail: O(n²) per slot; n = booking satu cabang satu hari (puluhan), jauh di bawah batas.
 */
export function maxConcurrent(existing: BookedInterval[], start: Date, durationMinutes: number): number {
  const s = start.getTime();
  const e = s + durationMinutes * 60_000;
  const ranges = existing.map((b) => {
    const bs = b.start.getTime();
    return { bs, be: bs + b.durationMinutes * 60_000 };
  });
  const points = [s, ...ranges.map((r) => r.bs).filter((p) => p > s && p < e)];
  let max = 0;
  for (const p of points) {
    const running = ranges.filter((r) => r.bs <= p && p < r.be).length;
    if (running > max) max = running;
  }
  return max;
}

/** Sisa kapasitas untuk booking baru [start, start + durationMinutes). */
export function remainingCapacity(
  existing: BookedInterval[],
  start: Date,
  durationMinutes: number,
  capacity: number
): number {
  return Math.max(0, capacity - maxConcurrent(existing, start, durationMinutes));
}

/** Jumlah mobil yang sudah terbooking pada slot jam WIB tertentu (HH:mm). */
export function countSlotCars(bookedScheduledAts: Date[], slotTime: string): number {
  return bookedScheduledAts.filter((d) => toWIBParts(d).time === slotTime).length;
}

/** Sisa kuota mobil pada slot jam WIB tertentu (default maksimal 3 mobil untuk cabang Depok). */
export function remainingSlotQuota(
  bookedScheduledAts: Date[],
  slotTime: string,
  maxCars: number = DEPOK_SLOT_QUOTA
): number {
  return Math.max(0, maxCars - countSlotCars(bookedScheduledAts, slotTime));
}

export interface SameDayBookingCandidate {
  status: string;
  vehicle_id: string;
  plate_number?: string | null;
  vehicle?: { plate_number?: string | null } | null;
}

/**
 * Mengembalikan true jika pelanggan sudah memiliki booking aktif/selesai (selain `dibatalkan`)
 * pada hari yang sama untuk kendaraan yang sama (`vehicle_id` atau nomor plat yang sama).
 */
export function hasDuplicateSameDayVehicleBooking(
  existingBookings: SameDayBookingCandidate[],
  candidateVehicleId: string,
  candidatePlateNumber?: string | null
): boolean {
  const normalizedCandidatePlate = candidatePlateNumber?.trim().toUpperCase();

  return existingBookings.some((b) => {
    if (b.status === 'dibatalkan') return false;
    if (b.vehicle_id === candidateVehicleId) return true;
    if (normalizedCandidatePlate) {
      const existingPlate = (b.plate_number ?? b.vehicle?.plate_number)?.trim().toUpperCase();
      if (existingPlate && existingPlate === normalizedCandidatePlate) {
        return true;
      }
    }
    return false;
  });
}
