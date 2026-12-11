import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { API_BASE } from './lib/config';

type AuthValue = {
  session: Session | null;
  /** true selama sesi tersimpan masih dibaca dari penyimpanan HP. */
  memuat: boolean;
  masuk: (email: string, password: string) => Promise<void>;
  daftar: (input: { full_name: string; phone: string; email: string; password: string }) => Promise<string>;
  keluar: () => Promise<void>;
};

const Ctx = createContext<AuthValue | null>(null);

/** Pesan Supabase diterjemahkan supaya pengguna tahu harus apa. */
function pesanAuth(message: string, status?: number): string {
  const m = message.toLowerCase();
  if (status === 429 || m.includes('rate limit') || m.includes('too many')) {
    return 'Terlalu banyak percobaan. Tunggu 1–2 menit, lalu coba lagi.';
  }
  if (m.includes('already registered') || m.includes('already exists')) {
    return 'Email ini sudah terdaftar. Silakan masuk dengan email tersebut.';
  }
  if (m.includes('invalid login credentials')) {
    return 'Email atau password salah.';
  }
  if (m.includes('email not confirmed')) {
    return 'Email belum dikonfirmasi. Buka tautan konfirmasi di email kamu dulu.';
  }
  if (m.includes('network') || m.includes('fetch')) {
    return 'Tidak bisa menghubungi Supabase. Cek koneksi internet HP.';
  }
  return message;
}

/**
 * Profil di database dibuat/diperbarui lewat API web, bukan langsung dari HP:
 * role tidak pernah datang dari klien.
 */
async function syncProfile(token: string, body?: { full_name: string; phone: string }) {
  await fetch(`${API_BASE}/api/v1/auth/sync-profile`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  }).catch(() => {
    // Tidak fatal: profil juga dibuat otomatis saat API lain dipanggil.
  });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [memuat, setMemuat] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setMemuat(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const value: AuthValue = {
    session,
    memuat,
    async masuk(email, password) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(pesanAuth(error.message, error.status));
      if (data.session?.access_token) {
        // Pastikan profil ada (akun lama / pelanggan walk-in yang baru daftar).
        await syncProfile(data.session.access_token);
      }
    },
    async daftar({ full_name, phone, email, password }) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name, phone } }
      });
      if (error) throw new Error(pesanAuth(error.message, error.status));

      if (data.session?.access_token) {
        await syncProfile(data.session.access_token, { full_name, phone });
        // Sesi dari signUp hanya dipakai untuk menyimpan profil; pengguna tetap masuk lewat layar masuk,
        // sama seperti alur di web.
        await supabase.auth.signOut();
        return 'Akun berhasil dibuat. Silakan masuk dengan email dan password kamu.';
      }
      return 'Akun berhasil dibuat. Kalau ada email konfirmasi, buka tautannya dulu, lalu masuk.';
    },
    async keluar() {
      await supabase.auth.signOut();
    }
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth dipakai di luar AuthProvider');
  return v;
}
