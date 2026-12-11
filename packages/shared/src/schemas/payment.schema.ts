import { z } from 'zod';

export const DP_PERCENT = 30;

export const PAYMENT_METHOD = ['tunai', 'transfer', 'kartu', 'ewallet'] as const;
export type PaymentMethodValue = (typeof PAYMENT_METHOD)[number];

export const CUSTOMER_PAYMENT_METHODS = ['transfer', 'ewallet'] as const;
export type CustomerPaymentMethodValue = (typeof CUSTOMER_PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethodValue, string> = {
  tunai: 'Tunai',
  transfer: 'Transfer bank',
  kartu: 'Kartu debit/kredit',
  ewallet: 'E-wallet / QRIS'
};

export const PAYMENT_TYPE_LABEL: Record<'dp' | 'pelunasan', string> = {
  dp: 'DP / uang muka',
  pelunasan: 'Pelunasan'
};

export const PAYMENT_STATUS_LABEL: Record<'pending' | 'paid' | 'failed', string> = {
  pending: 'Menunggu',
  paid: 'Lunas',
  failed: 'Gagal'
};

/** Pencatatan pembayaran oleh admin di kasir bengkel. */
export const createPaymentSchema = z.object({
  booking_id: z.string().uuid('Booking tidak valid'),
  amount: z.number().positive('Jumlah pembayaran harus lebih dari 0'),
  payment_type: z.enum(['dp', 'pelunasan'], {
    errorMap: () => ({ message: 'Jenis pembayaran harus DP atau pelunasan' })
  }),
  method: z.enum(PAYMENT_METHOD, {
    errorMap: () => ({ message: 'Cara bayar tidak dikenal' })
  }),
  status: z.enum(['pending', 'paid', 'failed']).default('paid').optional(),
  midtrans_ref: z.string().max(100, 'Referensi maksimal 100 karakter').optional().nullable(),
  note: z.string().max(500, 'Catatan maksimal 500 karakter').optional().nullable(),
  /** Waktu pembayaran diterima (ISO). Kosong = sekarang, dipakai saat status `paid`. */
  paid_at: z.string().datetime({ offset: true }).optional().nullable()
});

export const updatePaymentSchema = z.object({
  status: z.enum(['pending', 'paid', 'failed']).optional(),
  amount: z.number().positive('Jumlah pembayaran harus lebih dari 0').optional(),
  method: z.enum(PAYMENT_METHOD).optional(),
  payment_type: z.enum(['dp', 'pelunasan']).optional(),
  midtrans_ref: z.string().max(100).optional().nullable(),
  note: z.string().max(500).optional().nullable(),
  paid_at: z.string().datetime({ offset: true }).optional().nullable()
});

export const customerSubmitPaymentSchema = z.object({
  payment_type: z.enum(['dp', 'pelunasan'], {
    errorMap: () => ({ message: 'Jenis pembayaran harus DP atau pelunasan' })
  }),
  method: z.enum(CUSTOMER_PAYMENT_METHODS, {
    errorMap: () => ({ message: 'Pilih metode Transfer bank atau E-wallet / QRIS' })
  }),
  amount: z.number().positive('Jumlah pembayaran harus lebih dari 0'),
  midtrans_ref: z.string().trim().max(100, 'Referensi maksimal 100 karakter').optional().nullable(),
  note: z.string().trim().max(300, 'Catatan maksimal 300 karakter').optional().nullable(),
  simulate_paid: z.boolean().optional()
});

export const customerUpdatePendingPaymentSchema = z.object({
  action: z.enum(['confirm_paid', 'cancel_pending'], {
    errorMap: () => ({ message: 'Aksi pembayaran tidak dikenal' })
  }),
  payment_id: z.string().uuid('ID pembayaran tidak valid').optional()
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type UpdatePaymentInput = z.infer<typeof updatePaymentSchema>;
export type CustomerSubmitPaymentInput = z.infer<typeof customerSubmitPaymentSchema>;
export type CustomerUpdatePendingPaymentInput = z.infer<typeof customerUpdatePendingPaymentSchema>;
