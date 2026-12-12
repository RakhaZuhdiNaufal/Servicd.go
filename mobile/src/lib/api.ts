import { API_BASE } from './config';
import { supabase } from './supabase';

/** Bentuk balasan API web: { success, data, message }. */
type ApiEnvelope<T> = { success?: boolean; data?: T; message?: string };

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/**
 * Panggil API web dengan access_token Supabase sebagai Bearer.
 * Middleware web yang memverifikasi token itu lalu mengisi identitas untuk route-nya.
 */
export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {}
): Promise<T> {
  const { method = 'GET', body, auth = true } = options;

  let token: string | undefined;
  if (auth) {
    // getSession() memperbarui token yang hampir kedaluwarsa sebelum dipakai.
    const { data } = await supabase.auth.getSession();
    token = data.session?.access_token;
    if (!token) throw new ApiError('Sesi sudah berakhir. Silakan masuk lagi.', 401);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError(
      `Tidak bisa terhubung ke server (${API_BASE}). Pastikan HP dan komputer satu WiFi, dan EXPO_PUBLIC_API_BASE di file .env sudah memakai IP LAN yang benar.`,
      0
    );
  }

  let json: ApiEnvelope<T>;
  try {
    json = (await res.json()) as ApiEnvelope<T>;
  } catch {
    throw new ApiError(`Server membalas bukan JSON (kode ${res.status}).`, res.status);
  }

  // Token ditolak server: buang sesi basi itu supaya app kembali ke layar masuk,
  // bukan terjebak di "Gagal memuat" sampai app dipasang ulang.
  if (res.status === 401 && auth) {
    await supabase.auth.signOut().catch(() => {});
    throw new ApiError('Sesi sudah berakhir. Silakan masuk lagi.', 401);
  }

  if (!res.ok) throw new ApiError(json.message ?? `HTTP ${res.status}`, res.status);
  if (json.data === undefined || json.data === null) {
    throw new ApiError(json.message ?? 'Data kosong dari server.', res.status);
  }
  return json.data;
}
