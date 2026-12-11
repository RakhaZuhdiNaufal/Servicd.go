/** Daftar layar + parameternya, dipakai bersama oleh App.tsx dan tiap layar. */

export type AuthStackParams = {
  Login: { email?: string; pesan?: string } | undefined;
  Register: undefined;
};

export type AppStackParams = {
  Bookings: undefined;
  BookingDetail: { id: string };
  NewBooking: undefined;
  AddVehicle: undefined;
  Payment: { id: string; sisa: number };
};
