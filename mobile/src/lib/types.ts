/** Bentuk data dari API web (apps/web/app/api/v1). */

export type BookingStatus = 'menunggu' | 'dikonfirmasi' | 'diproses' | 'selesai' | 'dibatalkan';
export type VehicleType = 'mobil' | 'motor';

export type Payment = {
  id: string;
  amount: number | string;
  payment_type: 'dp' | 'pelunasan';
  method: 'tunai' | 'transfer' | 'kartu' | 'ewallet';
  status: 'pending' | 'paid' | 'failed';
  note: string | null;
  paid_at: string | null;
};

export type Vehicle = {
  id: string;
  plate_number: string;
  brand: string;
  model: string;
  year: number;
  vehicle_type: VehicleType;
  last_odometer_km: number;
  last_service_date?: string | null;
};

export type Service = {
  id: string;
  name: string;
  description: string | null;
  price: number | string;
  duration_minutes: number;
  category?: string | null;
};

export type Branch = {
  id: string;
  name: string;
  address: string;
  phone: string;
  capacity_per_slot: number;
  available_slots_count: number;
};

export type Slot = {
  time: string;
  scheduled_at: string;
  capacity: number;
  booked: number;
  available: number;
  is_available: boolean;
};

export type SlotResponse = {
  date: string;
  branch_id: string | null;
  capacity_per_slot: number;
  slots: Slot[];
};

/** Booking versi ringkas (GET /bookings) — dipakai di daftar riwayat. */
export type BookingRingkas = {
  id: string;
  status: BookingStatus;
  scheduled_at: string;
  estimated_cost: number | string;
  final_cost: number | string | null;
  vehicle: { id: string; plate_number: string; brand: string; model: string; vehicle_type: VehicleType };
  booking_services: Array<{ service: { name: string } }>;
  branch: { id: string; name: string; address: string; phone: string } | null;
};

/** Booking versi lengkap (GET /bookings/[id]). */
export type Booking = {
  id: string;
  status: BookingStatus;
  scheduled_at: string;
  complaint_notes: string | null;
  estimated_cost: number | string;
  final_cost: number | string | null;
  customer?: { full_name: string } | null;
  vehicle: { plate_number: string; brand: string; model: string; vehicle_type: string };
  booking_services: Array<{
    price_at_booking?: number | string;
    service: { name: string; price?: number | string };
  }>;
  mechanic: { full_name: string; specialty: string } | null;
  branch: { name: string; address: string; phone: string } | null;
  status_history: Array<{ status: BookingStatus; changed_at: string; note: string | null }>;
  photos?: Array<{ id: string; photo_url: string; stage: 'checkin' | 'checkout'; caption: string | null }>;
  review?: { rating: number; comment: string | null } | null;
  payments?: Payment[];
};

/** Balasan POST/GET /bookings/[id]/pay. */
export type PayResponse = {
  status: 'pending' | 'paid' | 'failed' | 'none';
  trx_id?: string;
  qr_url?: string;
  amount?: number;
  expires_at?: string;
};

export type Profile = {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  role: 'admin' | 'customer';
};

/** Balasan GET /profile: profil + ringkasan servis. */
export type ProfileResponse = {
  profile: Profile;
  stats: {
    total_bookings: number;
    total_spent: number;
    last_service_date: string | null;
  };
};

export type Notifikasi = {
  id: string;
  title: string;
  message: string;
  type?: string | null;
  is_read: boolean;
  created_at: string;
};

/** Balasan GET /notifications. */
export type NotificationResponse = {
  unread_count: number;
  notifications: Notifikasi[];
};

/** Voucher dari GET /promos (bentuknya PromoDTO di packages/shared). */
export type Promo = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  badge: string | null;
  discount_type: 'persen' | 'nominal';
  discount_value: number;
  max_discount: number | null;
  min_spend: number | null;
  valid_until: string | null;
};
