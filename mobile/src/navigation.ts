/** Daftar layar + parameternya, dipakai bersama oleh App.tsx dan tiap layar. */

export type AuthStackParams = {
  Login: { email?: string; pesan?: string; initialMode?: 'welcome' | 'login' | 'register' } | undefined;
  Register: undefined;
};

/** Tab bawah — susunannya disamakan dengan tab bar versi web di HP. */
export type TabParams = {
  Beranda: undefined;
  Riwayat: undefined;
  /** Bukan layar sungguhan: ketukannya dialihkan ke NewBooking. */
  Booking: undefined;
  Akun: undefined;
};

import type { NavigatorScreenParams } from '@react-navigation/native';

export type AppStackParams = {
  Tabs: NavigatorScreenParams<TabParams> | undefined;
  BookingDetail: { id: string };
  /** services: id layanan yang sudah dipilih dari halaman Harga layanan. */
  NewBooking: { services?: string[] } | undefined;
  Notifikasi: undefined;
  Vehicles: undefined;
  AddVehicle: undefined;
  Payment: { id: string; sisa: number };
  Services: undefined;
  ServiceDetail: { id: string };
  Tutorial: undefined;
  ChatAdmin: undefined;
};
