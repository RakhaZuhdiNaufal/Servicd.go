/** Daftar layar + parameternya, dipakai bersama oleh App.tsx dan tiap layar. */

export type AuthStackParams = {
  Login: { email?: string; pesan?: string } | undefined;
  Register: undefined;
};

/** Tab bawah — susunannya disamakan dengan tab bar versi web di HP. */
export type TabParams = {
  Beranda: undefined;
  Riwayat: undefined;
  Notifikasi: undefined;
  Akun: undefined;
};

import type { NavigatorScreenParams } from '@react-navigation/native';

export type AppStackParams = {
  Tabs: NavigatorScreenParams<TabParams> | undefined;
  BookingDetail: { id: string };
  NewBooking: undefined;
  AddVehicle: undefined;
  Payment: { id: string; sisa: number };
  Services: undefined;
  ServiceDetail: { id: string };
  Tutorial: undefined;
  ChatAdmin: undefined;
};
