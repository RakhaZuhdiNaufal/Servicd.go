'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { clsx } from 'clsx';
import {
  CalendarPlus,
  Car,
  ChevronDown,
  Headphones,
  HelpCircle,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  Palette,
  Pencil,
  Phone,
  PlayCircle,
  Plus,
  Receipt,
  Sun,
  Trash2,
  User
} from 'lucide-react';
import { fetcher } from '@/lib/fetcher';
import { supabase } from '@/lib/supabase-client';
import { useAuth } from '@/lib/auth-context';
import { useRealtimeRefresh } from '@/lib/use-auto-refresh';
import { formatDate, formatRp } from '@/lib/format';
import { Modal, ModalActions } from '@/components/customer/modal';
import { Plate } from '@/components/customer/plate';
import { EmptyState, ErrorState, SkeletonBlock } from '@/components/customer/states';
import { useVehicleManager, type EditableVehicle } from '@/components/customer/vehicle-dialogs';
import { btnDanger, btnPrimary, btnSecondary, card, h1, lead, pageStack } from '@/components/customer/ui';

/**
 * Pengaturan dengan bar pilihan di kiri (Tampilan, Kendaraan, Akun & Profil, Bantuan).
 */

type TabId = 'tampilan' | 'kendaraan' | 'akun' | 'bantuan';

const VALID_TABS: ReadonlySet<TabId> = new Set(['tampilan', 'kendaraan', 'akun', 'bantuan']);

const SECTIONS: { id: TabId; label: string; Icon: React.ElementType }[] = [
  { id: 'tampilan', label: 'Tampilan', Icon: Palette },
  { id: 'kendaraan', label: 'Kendaraan', Icon: Car },
  { id: 'akun', label: 'Akun & Profil', Icon: User },
  { id: 'bantuan', label: 'Bantuan', Icon: HelpCircle }
];

interface ProfileResponse {
  profile: { id: string; full_name: string; email: string; phone: string | null; role: string };
  stats: { total_bookings: number; total_spent: number; last_service_date: string | null };
}

const inputClass =
  'h-11 w-full rounded-ctl border bg-white px-3.5 text-[15px] text-slate-900 placeholder:text-slate-500 transition-colors dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500';
const labelClass = 'block text-sm font-medium text-slate-800 dark:text-slate-200';
const errorTextClass = 'text-sm text-red-700 dark:text-red-300';
const borderFor = (err?: unknown) => (err ? 'border-red-500 dark:border-red-500' : 'border-slate-300 dark:border-slate-700');

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? `${parts[0]![0]}${parts[parts.length - 1]![0]}` : (parts[0] ?? '?').slice(0, 1);
  return letters.toUpperCase();
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className={pageStack} aria-busy aria-label="Memuat pengaturan">
          <div className="space-y-6 pt-2 sm:pt-4">
            <SkeletonBlock className="h-10 w-56" />
            <div className="grid gap-6 lg:grid-cols-[240px_1fr] lg:items-start">
              <SkeletonBlock className="h-48 rounded-[20px]" />
              <SkeletonBlock className="h-64 rounded-[20px]" />
            </div>
          </div>
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}

function SettingsContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const rawTab = searchParams.get('tab') as TabId | null;
  const initialTab: TabId = rawTab && VALID_TABS.has(rawTab) ? rawTab : 'tampilan';
  const [tab, setTab] = useState<TabId>(initialTab);
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    if (rawTab && VALID_TABS.has(rawTab)) {
      setTab(rawTab);
    }
  }, [rawTab]);

  // Kelas tema dipasang lebih dulu oleh script di app/layout.tsx.
  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'));
  }, []);

  function pilihTema(mau: boolean) {
    document.documentElement.classList.toggle('dark', mau);
    try {
      localStorage.setItem('sg-theme', mau ? 'dark' : 'light');
    } catch {
      // localStorage bisa diblokir (mode privat); tema tetap berganti untuk sesi ini
    }
    setDark(mau);
  }

  return (
    <div className={pageStack}>
      <section aria-labelledby="setting-title" className="space-y-6 pt-2 sm:pt-4">
        <div className="max-w-2xl space-y-2">
          <h1 id="setting-title" className={h1}>
            Pengaturan
          </h1>
          <p className={lead}>Pilih bagian di samping untuk atur tampilan, kelola akun, atau cari bantuan.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[240px_1fr] lg:items-start">
          {/* Kiri: bar pilihan seksi */}
          <nav aria-label="Bagian pengaturan" className={clsx(card, 'space-y-1.5 p-3')}>
            {SECTIONS.map(({ id, label, Icon }) => {
              const on = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTab(id)}
                  className={clsx(
                    'flex w-full min-h-[44px] items-center gap-3 rounded-ctl px-4 text-[15px] font-semibold transition-colors',
                    on
                      ? 'bg-slate-900 text-white dark:bg-slate-700'
                      : 'text-slate-900 hover:bg-slate-100 dark:text-white dark:hover:bg-slate-800'
                  )}
                >
                  <Icon
                    className={clsx('h-[18px] w-[18px] shrink-0', on ? 'text-white' : 'text-slate-500 dark:text-slate-400')}
                    aria-hidden
                  />
                  <span className="flex-1 text-left">{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Kanan: isi seksi yang dipilih */}
          <div>
            {tab === 'tampilan' && (
              <div className={clsx(card, 'space-y-4 p-6')}>
                <div className="space-y-1">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white">Tampilan</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Pilih tema terang atau gelap. Pilihan ini tersimpan di perangkat kamu dan tidak ikut setelan sistem.
                  </p>
                </div>
                <div role="radiogroup" aria-label="Tema tampilan" className="flex flex-wrap gap-2">
                  {[
                    { nilai: false, label: 'Terang', Icon: Sun },
                    { nilai: true, label: 'Gelap', Icon: Moon }
                  ].map(({ nilai, label, Icon }) => {
                    const on = dark === nilai;
                    return (
                      <button
                        key={label}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => pilihTema(nilai)}
                        className={clsx(
                          'inline-flex min-h-[44px] items-center gap-2 rounded-ctl border px-4 text-[15px] font-semibold transition-colors',
                          on
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                            : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800'
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'kendaraan' && <VehiclesSettingsSection />}

            {tab === 'akun' && <AccountSection user={user} router={router} qc={qc} />}

            {tab === 'bantuan' && <HelpSection />}
          </div>
        </div>
      </section>
    </div>
  );
}

function VehiclesSettingsSection() {
  const { user } = useAuth();
  const vehiclesQuery = useQuery<EditableVehicle[]>({
    queryKey: ['vehicles'],
    queryFn: () => fetcher<EditableVehicle[]>('/vehicles'),
    enabled: !!user
  });

  useRealtimeRefresh({
    channelName: 'customer-settings-vehicles',
    tables: ['vehicles'],
    queryKeys: [['vehicles']],
    enabled: !!user
  });

  const { openAdd, openEdit, askDelete, dialogs } = useVehicleManager();
  const vehicles = vehiclesQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div className={clsx(card, 'space-y-5 p-6')}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white">Kendaraan saya</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Tambah, ubah, atau hapus kendaraan kamu kapan saja tanpa harus memulai booking terlebih dahulu.
            </p>
          </div>
          <button type="button" onClick={openAdd} className={clsx(btnPrimary, 'shrink-0')}>
            <Plus className="h-4 w-4" aria-hidden />
            Tambah kendaraan
          </button>
        </div>

        {vehiclesQuery.isLoading && (
          <div className="grid gap-3 sm:grid-cols-2" aria-busy aria-label="Memuat daftar kendaraan">
            <SkeletonBlock className="h-40 rounded-[16px]" />
            <SkeletonBlock className="h-40 rounded-[16px]" />
          </div>
        )}

        {vehiclesQuery.isError && (
          <ErrorState
            title="Daftar kendaraan belum bisa dimuat"
            message={(vehiclesQuery.error as Error)?.message}
            onRetry={() => vehiclesQuery.refetch()}
          />
        )}

        {vehiclesQuery.isSuccess && vehicles.length === 0 && (
          <EmptyState
            icon={Car}
            title="Belum ada kendaraan terdaftar"
            description="Tambahkan mobil atau motor kamu di sini supaya proses booking servis lebih cepat."
            action={{ label: 'Tambah kendaraan pertama', onClick: openAdd }}
          />
        )}

        {vehicles.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2">
            {vehicles.map((v) => (
              <li
                key={v.id}
                className="flex flex-col justify-between gap-4 rounded-[16px] border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-2">
                      <Plate number={v.plate_number} size="md" />
                      <p className="text-[16px] font-bold capitalize text-slate-900 dark:text-white">
                        {v.brand} {v.model}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-chip bg-white px-2.5 py-1 text-xs font-semibold capitalize text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                      {v.vehicle_type}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-700">
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Tahun</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">{v.year}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Odometer</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                        {Number(v.last_odometer_km ?? 0).toLocaleString('id-ID')} km
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                  <Link
                    href={`/booking/new?vehicle_id=${v.id}`}
                    className={clsx(btnSecondary, 'min-h-[38px] flex-1 px-3 text-xs')}
                  >
                    <CalendarPlus className="h-3.5 w-3.5" aria-hidden />
                    Booking servis
                  </Link>
                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    aria-label={`Ubah ${v.plate_number}`}
                    className={clsx(btnSecondary, 'min-h-[38px] px-3 text-xs')}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                    Ubah
                  </button>
                  <button
                    type="button"
                    onClick={() => askDelete(v)}
                    aria-label={`Hapus ${v.plate_number}`}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-ctl border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    Hapus
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {dialogs}
    </div>
  );
}

function AccountSection({
  user,
  router,
  qc
}: {
  user: ReturnType<typeof useAuth>['user'];
  router: ReturnType<typeof useRouter>;
  qc: ReturnType<typeof useQueryClient>;
}) {
  const [nameOpen, setNameOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const [fullNameInput, setFullNameInput] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<{ field: 'current' | 'new' | 'confirm' | 'form'; message: string } | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const profileQuery = useQuery<ProfileResponse>({ queryKey: ['profile'], queryFn: () => fetcher<ProfileResponse>('/profile') });

  const updateProfileMutation = useMutation({
    mutationFn: (data: { full_name?: string; phone?: string }) =>
      fetcher('/profile', { method: 'PUT', body: JSON.stringify(data) }),
    onSuccess: () => {
      toast.success('Profil berhasil diperbarui');
      qc.invalidateQueries({ queryKey: ['profile'] });
      setNameOpen(false);
      setPhoneOpen(false);
    },
    onError: (e: Error) => toast.error(e.message || 'Gagal memperbarui profil')
  });

  const profile = profileQuery.data?.profile;
  const stats = profileQuery.data?.stats;
  const fullName = profile?.full_name || user?.user_metadata?.full_name || 'Pelanggan';
  const email = profile?.email || user?.email || '';
  const phone = profile?.phone || user?.user_metadata?.phone || '';

  function openEditName() {
    setFullNameInput(fullName === 'Pelanggan' ? '' : fullName);
    setNameError(null);
    setNameOpen(true);
  }
  function openEditPhone() {
    setPhoneInput(phone);
    setPhoneError(null);
    setPhoneOpen(true);
  }
  function openPassword() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
    setPasswordOpen(true);
  }

  function submitName(e: React.FormEvent) {
    e.preventDefault();
    const value = fullNameInput.trim();
    if (value.length < 2) return setNameError('Nama lengkap minimal 2 karakter.');
    setNameError(null);
    updateProfileMutation.mutate({ full_name: value });
  }
  function submitPhone(e: React.FormEvent) {
    e.preventDefault();
    const value = phoneInput.trim();
    if (value.length < 8) return setPhoneError('Nomor HP minimal 8 digit.');
    setPhoneError(null);
    updateProfileMutation.mutate({ phone: value });
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPassword) return setPasswordError({ field: 'current', message: 'Isi password saat ini.' });
    if (newPassword.length < 6) return setPasswordError({ field: 'new', message: 'Password baru minimal 6 karakter.' });
    if (newPassword !== confirmPassword) return setPasswordError({ field: 'confirm', message: 'Konfirmasi password belum sama.' });
    setPasswordError(null);
    try {
      setPasswordLoading(true);
      // Verifikasi ulang: sesi yang terbuka di perangkat orang lain tidak cukup untuk mengambil alih akun.
      const { error: reauthError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (reauthError) return setPasswordError({ field: 'current', message: 'Password saat ini salah.' });
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast.success('Password berhasil diperbarui');
      setPasswordOpen(false);
    } catch (err: any) {
      setPasswordError({ field: 'form', message: err?.message || 'Gagal mengubah password' });
    } finally {
      setPasswordLoading(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await supabase.auth.signOut();
      toast.success('Kamu sudah keluar dari akun');
    } finally {
      router.replace('/login');
    }
  }

  if (profileQuery.isLoading) {
    return (
      <div className={clsx(card, 'space-y-4 p-6')} aria-busy aria-label="Memuat profil">
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-14 w-14 shrink-0" />
          <div className="flex-1 space-y-2">
            <SkeletonBlock className="h-5 w-2/3" />
            <SkeletonBlock className="h-4 w-full" />
          </div>
        </div>
        <SkeletonBlock className="h-11 w-full" />
        <SkeletonBlock className="h-11 w-full" />
      </div>
    );
  }
  if (profileQuery.isError) {
    return (
      <ErrorState
        title="Profil belum bisa dimuat"
        message={(profileQuery.error as Error)?.message}
        onRetry={() => profileQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className={clsx(card, 'p-6')}>
        <div className="flex items-center gap-3.5">
          <span
            aria-hidden
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-100 text-lg font-bold text-primary-700 dark:bg-primary-900 dark:text-primary-100"
          >
            {initials(fullName)}
          </span>
          <div className="min-w-0">
            <p className="text-[19px] font-bold leading-tight tracking-[-0.01em] text-slate-900 dark:text-white break-words">
              {fullName}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400">Akun pelanggan</p>
          </div>
        </div>

        <dl className="mt-5 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          <div className="flex items-start gap-3 py-3">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
            <div className="min-w-0 flex-1">
              <dt className="text-[13px] text-slate-600 dark:text-slate-400">Email (tidak bisa diubah)</dt>
              <dd className="text-[15px] text-slate-900 dark:text-white break-all">{email || '-'}</dd>
            </div>
          </div>
          <div className="flex items-start gap-3 py-3">
            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
            <div className="min-w-0 flex-1">
              <dt className="text-[13px] text-slate-600 dark:text-slate-400">No. HP (WhatsApp)</dt>
              <dd className="text-[15px] text-slate-900 dark:text-white">
                {phone || <span className="text-slate-600 dark:text-slate-400">Belum diisi</span>}
              </dd>
            </div>
          </div>
        </dl>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={openEditName} className={btnSecondary}>
            <Pencil className="h-4 w-4" aria-hidden />
            Ubah nama
          </button>
          <button type="button" onClick={openEditPhone} className={btnSecondary}>
            <Phone className="h-4 w-4" aria-hidden />
            {phone ? 'Ubah no. HP' : 'Isi no. HP'}
          </button>
          <button type="button" onClick={openPassword} className={btnSecondary}>
            <Lock className="h-4 w-4" aria-hidden />
            Ubah password
          </button>
          <button type="button" onClick={() => setLogoutOpen(true)} className={btnDanger}>
            <LogOut className="h-4 w-4" aria-hidden />
            Keluar dari akun
          </button>
        </div>
      </div>

      {stats && (
        <div className="rounded-[20px] border border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white">
          <h3 className="text-[15px] font-bold text-primary-700 dark:text-blue-300">Ringkasan servis</h3>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5">
            <div>
              <dt className="text-[13px] text-slate-600 dark:text-slate-400">Booking (tanpa yang batal)</dt>
              <dd className="mt-0.5 text-[30px] font-bold leading-none tracking-[-0.015em] text-slate-900 dark:text-white">
                {stats.total_bookings}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-slate-600 dark:text-slate-400">Servis terakhir</dt>
              <dd className="mt-1.5 text-[15px] font-semibold text-slate-900 dark:text-white">
                {stats.last_service_date
                  ? formatDate(stats.last_service_date, { day: 'numeric', month: 'short', year: 'numeric' })
                  : 'Belum ada'}
              </dd>
            </div>
            <div className="col-span-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <dt className="text-[13px] text-slate-600 dark:text-slate-400">Biaya servis selesai (estimasi)</dt>
              <dd className="mt-0.5 text-[24px] font-bold tracking-[-0.015em] text-slate-900 dark:text-white">
                {formatRp(stats.total_spent)}
              </dd>
            </div>
          </dl>
          <Link href="/bookings" className={clsx(btnSecondary, 'mt-4 w-full')}>
            Lihat riwayat booking
          </Link>
        </div>
      )}

      {/* Dialog: ubah nama */}
      <Modal open={nameOpen} onClose={() => setNameOpen(false)} title="Ubah nama">
        <form onSubmit={submitName} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="edit_full_name" className={labelClass}>
              Nama lengkap
            </label>
            <input
              id="edit_full_name"
              type="text"
              autoComplete="name"
              value={fullNameInput}
              onChange={(e) => setFullNameInput(e.target.value)}
              aria-invalid={nameError ? true : undefined}
              className={clsx(inputClass, borderFor(nameError))}
            />
            {nameError && <p className={errorTextClass}>{nameError}</p>}
          </div>
          <ModalActions>
            <button type="button" onClick={() => setNameOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={updateProfileMutation.isPending} className={btnPrimary}>
              {updateProfileMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {updateProfileMutation.isPending ? 'Menyimpan...' : 'Simpan nama'}
            </button>
          </ModalActions>
        </form>
      </Modal>

      {/* Dialog: ubah no. HP */}
      <Modal
        open={phoneOpen}
        onClose={() => setPhoneOpen(false)}
        title={phone ? 'Ubah no. HP' : 'Isi no. HP'}
        description="Dipakai bengkel untuk konfirmasi booking dan kabar status servis."
      >
        <form onSubmit={submitPhone} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="edit_phone" className={labelClass}>
              No. HP (WhatsApp)
            </label>
            <input
              id="edit_phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="08xxxxxxxxxx"
              aria-invalid={phoneError ? true : undefined}
              className={clsx(inputClass, borderFor(phoneError))}
            />
            {phoneError && <p className={errorTextClass}>{phoneError}</p>}
          </div>
          <ModalActions>
            <button type="button" onClick={() => setPhoneOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={updateProfileMutation.isPending} className={btnPrimary}>
              {updateProfileMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {updateProfileMutation.isPending ? 'Menyimpan...' : 'Simpan no. HP'}
            </button>
          </ModalActions>
        </form>
      </Modal>

      {/* Dialog: ubah password */}
      <Modal open={passwordOpen} onClose={() => setPasswordOpen(false)} title="Ubah password">
        <form onSubmit={handleChangePassword} noValidate className="space-y-4">
          {passwordError?.field === 'form' && (
            <p role="alert" className="rounded-ctl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              {passwordError.message}
            </p>
          )}
          <div className="space-y-1.5">
            <label htmlFor="current_password" className={labelClass}>
              Password saat ini
            </label>
            <input
              id="current_password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              aria-invalid={passwordError?.field === 'current' ? true : undefined}
              className={clsx(inputClass, borderFor(passwordError?.field === 'current'))}
            />
            {passwordError?.field === 'current' && <p className={errorTextClass}>{passwordError.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new_password" className={labelClass}>
              Password baru
            </label>
            <input
              id="new_password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              aria-invalid={passwordError?.field === 'new' ? true : undefined}
              className={clsx(inputClass, borderFor(passwordError?.field === 'new'))}
            />
            {passwordError?.field === 'new' ? (
              <p className={errorTextClass}>{passwordError.message}</p>
            ) : (
              <p className="text-[13px] text-slate-600 dark:text-slate-400">Minimal 6 karakter.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="confirm_password" className={labelClass}>
              Ulangi password baru
            </label>
            <input
              id="confirm_password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              aria-invalid={passwordError?.field === 'confirm' ? true : undefined}
              className={clsx(inputClass, borderFor(passwordError?.field === 'confirm'))}
            />
            {passwordError?.field === 'confirm' && <p className={errorTextClass}>{passwordError.message}</p>}
          </div>
          <ModalActions>
            <button type="button" onClick={() => setPasswordOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={passwordLoading} className={btnPrimary}>
              {passwordLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {passwordLoading ? 'Menyimpan...' : 'Simpan password'}
            </button>
          </ModalActions>
        </form>
      </Modal>

      {/* Dialog: konfirmasi keluar */}
      <Modal
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        title="Keluar dari akun?"
        description="Kamu perlu masuk lagi untuk booking atau melihat riwayat servis."
      >
        <ModalActions>
          <button type="button" onClick={() => setLogoutOpen(false)} className={btnSecondary}>
            Batal
          </button>
          <button type="button" onClick={handleLogout} disabled={loggingOut} className={btnDanger}>
            {loggingOut && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Keluar
          </button>
        </ModalActions>
      </Modal>
    </div>
  );
}

interface BranchContact {
  id: string;
  name: string;
  address: string;
  phone: string;
}

const HELP_FAQS: Array<{ id: string; question: string; answer: string }> = [
  {
    id: 'booking-flow',
    question: 'Bagaimana alur booking sampai konfirmasi bengkel?',
    answer:
      'Setelah kamu mengirim pengajuan booking, jadwal langsung tercatat dengan status Menunggu. Admin bengkel akan memeriksa ketersediaan mekanik dan mengonfirmasi booking kamu. Begitu dikonfirmasi, opsi pembayaran akan muncul di halaman detail booking.'
  },
  {
    id: 'payment-methods',
    question: 'Apa beda pembayaran QRIS dan Transfer Bank (DP 30% vs Pelunasan)?',
    answer:
      'Setelah booking dikonfirmasi admin, kamu bisa memilih bayar DP 30% atau langsung Pelunasan 100%. Pembayaran QRIS terverifikasi otomatis, sedangkan Transfer Bank menyediakan rekening tujuan resmi dengan opsi simulasi/konfirmasi bayar. Selama tagihan belum lunas, kamu juga bisa mengganti metode pembayaran kapan saja.'
  },
  {
    id: 'reschedule-cancel',
    question: 'Bisakah mengubah jadwal atau membatalkan booking?',
    answer:
      'Bisa. Hubungi CS ServiceGo lewat tombol Chat Live atau telepon/WhatsApp cabang bengkel terkait sebelum waktu kedatangan agar tim kami bisa membantu penjadwalan ulang atau pembatalan.'
  },
  {
    id: 'digital-receipt',
    question: 'Di mana saya bisa melihat dan mencetak struk servis?',
    answer:
      'Struk pembayaran digital otomatis tampil di halaman detail booking setelah pembayaran selesai/lunas. Dari sana kamu juga bisa membuka tampilan khusus struk untuk dicetak atau disimpan.'
  }
];

function waNumber(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('08')) return `62${digits.slice(1)}`;
  if (digits.startsWith('628')) return digits;
  return null;
}

function HelpSection() {
  const [openFaqId, setOpenFaqId] = useState<string | null>(HELP_FAQS[0]?.id ?? null);
  const branchesQuery = useQuery<BranchContact[]>({
    queryKey: ['branches'],
    queryFn: () => fetcher<BranchContact[]>('/branches')
  });

  function openSupportChat() {
    window.dispatchEvent(new CustomEvent('sg:open-support-chat'));
  }

  return (
    <div className="space-y-4">
      {/* Kartu utama: akses cepat CS ServiceGo & aksi navigasi */}
      <div className={clsx(card, 'space-y-5 p-6')}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white">Butuh bantuan?</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Terhubung langsung dengan tim CS ServiceGo untuk tanya status booking, pembayaran, atau kendala lainnya.
            </p>
          </div>
          <button
            type="button"
            onClick={openSupportChat}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-ctl bg-accent-500 px-5 text-[15px] font-bold text-slate-950 transition-colors hover:bg-accent-600"
          >
            <Headphones className="h-4 w-4" aria-hidden />
            Chat Live dengan CS ServiceGo
          </button>
        </div>

        <div className="grid gap-2.5 border-t border-slate-200 pt-4 sm:grid-cols-3 dark:border-slate-800">
          <Link
            href="/booking/new"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-ctl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
          >
            <CalendarPlus className="h-4 w-4 text-accent-600 dark:text-accent-500" aria-hidden />
            Buat Booking Servis
          </Link>
          <Link
            href="/bookings"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-ctl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
          >
            <Receipt className="h-4 w-4 text-primary-700 dark:text-slate-300" aria-hidden />
            Pantau Status &amp; Struk
          </Link>
          <Link
            href="/tutorial"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-ctl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
          >
            <PlayCircle className="h-4 w-4 text-primary-700 dark:text-slate-300" aria-hidden />
            Tutorial Perawatan
          </Link>
        </div>
      </div>

      {/* Pertanyaan umum (FAQ interaktif) */}
      <div className={clsx(card, 'space-y-3 p-6')}>
        <div className="space-y-1">
          <h3 className="text-[16px] font-bold text-slate-900 dark:text-white">Pertanyaan yang sering ditanyakan</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Ketuk salah satu topik untuk melihat panduan cepat.
          </p>
        </div>

        <div className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {HELP_FAQS.map((item) => {
            const expanded = openFaqId === item.id;
            const panelId = `faq-panel-${item.id}`;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => setOpenFaqId(expanded ? null : item.id)}
                  className="flex w-full min-h-[48px] items-center justify-between gap-3 py-3 text-left text-[15px] font-semibold text-slate-900 transition-colors hover:text-primary-700 dark:text-white dark:hover:text-slate-200"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    className={clsx(
                      'h-4 w-4 shrink-0 text-slate-500 transition-transform dark:text-slate-400',
                      expanded && 'rotate-180'
                    )}
                    aria-hidden
                  />
                </button>
                {expanded && (
                  <p id={panelId} className="pb-3.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Kontak langsung cabang bengkel */}
      <div className={clsx(card, 'space-y-4 p-6')}>
        <div className="space-y-1">
          <h3 className="text-[16px] font-bold text-slate-900 dark:text-white">Kontak cabang bengkel</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Hubungi cabang tujuan langsung lewat telepon atau WhatsApp.
          </p>
        </div>

        {branchesQuery.isLoading && (
          <div className="space-y-2.5" aria-busy aria-label="Memuat daftar cabang bengkel">
            <SkeletonBlock className="h-16 w-full" />
            <SkeletonBlock className="h-16 w-full" />
          </div>
        )}

        {branchesQuery.isError && (
          <ErrorState
            title="Kontak cabang belum bisa dimuat"
            message={(branchesQuery.error as Error)?.message}
            onRetry={() => branchesQuery.refetch()}
          />
        )}

        {branchesQuery.data && branchesQuery.data.length === 0 && (
          <p className="text-sm text-slate-600 dark:text-slate-400">Belum ada cabang bengkel yang terdaftar.</p>
        )}

        {branchesQuery.data && branchesQuery.data.length > 0 && (
          <ul className="space-y-3">
            {branchesQuery.data.map((branch) => {
              const tel = branch.phone.replace(/[^0-9+]/g, '');
              const wa = waNumber(branch.phone);
              return (
                <li
                  key={branch.id}
                  className="flex flex-col gap-3 rounded-ctl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-[15px] font-bold text-slate-900 dark:text-white">{branch.name}</p>
                    {branch.address && (
                      <p className="flex items-start gap-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
                        <span>{branch.address}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {tel && (
                      <a
                        href={`tel:${tel}`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-ctl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden />
                        <span>Telepon</span>
                        <span className="font-mono text-[12px] text-slate-600 dark:text-slate-300">{branch.phone}</span>
                      </a>
                    )}
                    {wa && (
                      <a
                        href={`https://wa.me/${wa}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-ctl bg-emerald-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                        Chat WhatsApp
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
