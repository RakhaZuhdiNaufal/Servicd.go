'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Home, Clock, Newspaper, User, Wrench, Headphones, CalendarPlus, MapPin, Menu, Phone, PlayCircle, Settings, X } from 'lucide-react';
import { clsx } from 'clsx';
import { useAuth } from '@/lib/auth-context';
import { fetcher } from '@/lib/fetcher';
import { shortBranchName } from '@/lib/format';
import { OPERATING_SLOTS } from '@/lib/wib';
import { useCustomerSupportChat } from '@/lib/support-chat';
import { SupportChatDrawer } from './support-chat-drawer';
import { NotificationPopover } from './notification-popover';
import { PromoPopup } from './promo-popup';

/**
 * Navbar atas (desktop). Sengaja pendek: Notifikasi, Setting, dan CS sudah punya
 * ikon sendiri di pojok kanan, dan Profil dijangkau dari halaman Setting.
 */
const NAV = [
  { href: '/', label: 'Beranda', icon: Home },
  { href: '/booking/new', label: 'Booking', icon: CalendarPlus },
  { href: '/bookings', label: 'Riwayat', icon: Clock },
  { href: '/tutorial', label: 'Tutorial', icon: PlayCircle }
];

/**
 * Tab bar bawah (HP). Daftarnya terpisah dari NAV karena di layar kecil justru
 * Notifikasi & Profil yang paling sering dibuka, dan slotnya cuma empat.
 */
const TAB_HP = [
  { href: '/', label: 'Beranda', icon: Home },
  { href: '/bookings', label: 'Riwayat', icon: Clock },
  { href: '/notifications', label: 'Notifikasi', icon: Newspaper },
  { href: '/settings', label: 'Akun', icon: User }
];

const FOOTER_EXPLORE = [
  { href: '/#harga', label: 'Harga layanan' },
  { href: '/#promo', label: 'Promo' },
  { href: '/#lokasi', label: 'Lokasi bengkel' },
  { href: '/#testimoni', label: 'Testimoni' },
  { href: '/#cara', label: 'Cara kerja' },
  { href: '/booking/new', label: 'Booking servis' }
];

const LANDING_NAV = [
  { href: '/#harga', id: 'harga', label: 'Harga' },
  { href: '/#promo', id: 'promo', label: 'Promo' },
  { href: '/#lokasi', id: 'lokasi', label: 'Lokasi' },
  { href: '/#testimoni', id: 'testimoni', label: 'Testimoni' },
  { href: '/#cara', id: 'cara', label: 'Cara Kerja' }
] as const;

const FOOTER_JAM = `${OPERATING_SLOTS[0].replace(':', '.')} - ${OPERATING_SLOTS[OPERATING_SLOTS.length - 1].replace(':', '.')} WIB`;

interface BranchContact {
  id: string;
  name: string;
  address: string;
  phone: string;
}

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href + '/');
}

/** Wordmark raksasa penutup halaman; muncul naik-memudar saat tergulir ke dalam layar. */
function GiantWordmark() {
  const ref = useRef<HTMLParagraphElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setShown(entry.isIntersecting), { rootMargin: '0px 0px -10% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <p
      ref={ref}
      aria-hidden
      // Ukuran ikut lebar layar supaya selalu pas satu baris.
      className="select-none overflow-hidden whitespace-nowrap px-4 text-center text-[17vw] font-normal leading-[0.8] tracking-tight text-slate-900 sm:px-6 lg:px-8 dark:text-white"
    >
      {'SERVICE GO'.split('').map((huruf, i) => (
        <span
          key={i}
          style={{ transitionDelay: `${i * 70}ms` }}
          className={clsx(
            'inline-block transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none',
            shown ? 'translate-y-0 opacity-100' : 'translate-y-[0.3em] opacity-0'
          )}
        >
          {huruf === ' ' ? ' ' : huruf}
        </span>
      ))}
    </p>
  );
}

/** Layar muat bermerek: logo ServiceGo + lingkaran berputar. */
function SplashScreen({ label }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label ?? 'Memuat halaman'}
      className="relative flex min-h-screen flex-col items-center justify-center gap-7 overflow-hidden bg-slate-950"
    >
      {/* Cahaya oranye lembut di belakang logo supaya tidak datar. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(520px 320px at 50% 45%, rgba(249,115,22,0.16), transparent 70%)' }}
      />
      <img src="/logo-servicego-full.png?v=6" alt="" className="relative h-16 w-auto animate-pulse object-contain sm:h-20" />
      <div className="relative h-10 w-10 animate-spin rounded-full border-[3px] border-white/15 border-t-accent-500" />
      {label && <p className="relative text-sm text-slate-400">{label}</p>}
    </div>
  );
}

function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center rounded-chip shrink-0 group py-1" aria-label="ServiceGo, ke Beranda">
      <img
        src="/logo-servicego-full.png?v=6"
        alt="ServiceGo Logo"
        className={clsx(
          'w-auto object-contain transition-all duration-300 group-hover:scale-105 drop-shadow-md',
          compact ? 'h-9 sm:h-11' : 'h-11 sm:h-14'
        )}
      />
    </Link>
  );
}

export function CustomerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, loading, user } = useAuth();
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAuthPage = pathname === '/login' || pathname === '/register';
  const isPublicPage =
    isAuthPage || pathname === '/' || pathname.startsWith('/services/') || pathname.startsWith('/booking/');
  const isHome = pathname === '/' && !session;

  // Auth guard: hanya untuk halaman non-publik
  useEffect(() => {
    if (!loading && !session && !isPublicPage) {
      // Bawa halaman asal supaya setelah login kembali ke sini (misal link /bookings/<id> yang dibagikan).
      router.replace(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  }, [loading, session, router, isPublicPage]);

  // Pantau posisi scroll untuk floating navbar & IntersectionObserver untuk scroll-spy section aktif.
  useEffect(() => {
    if (!isHome) {
      setScrolled(false);
      setActiveSection(null);
      setMobileMenuOpen(false);
      return;
    }

    const onScroll = () => {
      const nextScrolled = window.scrollY > 36;
      setScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));
      if (window.scrollY < 240) {
        setActiveSection((prev) => (prev === null ? prev : null));
      }
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    const sectionIds = ['harga', 'promo', 'lokasi', 'testimoni', 'cara'] as const;
    const io = new IntersectionObserver(
      (entries) => {
        if (window.scrollY < 240) return;
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: '-28% 0px -55% 0px', threshold: 0 }
    );

    for (const id of sectionIds) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
      io.disconnect();
    };
  }, [isHome]);

  // Tutup menu mobile saat ESC ditekan.
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  // Dengarkan event global agar halaman lain (mis. Pengaturan -> Bantuan) bisa membuka drawer CS.
  useEffect(() => {
    const onOpenSupport = () => setIsSupportOpen(true);
    window.addEventListener('sg:open-support-chat', onOpenSupport);
    return () => window.removeEventListener('sg:open-support-chat', onOpenSupport);
  }, []);

  // Kontak footer diambil dari data bengkel asli (Supabase), bukan nomor karangan.
  const branchesQuery = useQuery<BranchContact[]>({
    queryKey: ['branches'],
    queryFn: () => fetcher('/branches'),
    enabled: !isAuthPage
  });

  // Live CS: hanya untuk yang sudah login. Dipasang di shell supaya balasan CS tetap
  // terdeteksi (badge) walau drawer tertutup.
  const supportChat = useCustomerSupportChat(session?.user.id ?? null);

  if (isAuthPage) {
    return <>{children}</>;
  }

  // Terlihat setiap kali halaman di-refresh, selama sesi masih diperiksa.
  if (loading) {
    return <SplashScreen />;
  }

  if (!isPublicPage && !session) {
    return <SplashScreen label="Mengarahkan ke halaman masuk..." />;
  }

  const onBookingFlow = pathname.startsWith('/booking/');

  return (
    <div className="min-h-screen bg-[var(--bg-base)] flex flex-col">
      <a
        href="#konten"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-chip focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-700"
      >
        Lewati ke konten
      </a>

      <header
        className={clsx(
          'z-40 transition-[padding] duration-300',
          isHome
            ? clsx(
                'fixed inset-x-0 top-0 pointer-events-none',
                scrolled ? 'px-3 pt-3 sm:px-6' : 'px-0 pt-0'
              )
            : 'sticky top-0 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
        )}
      >
        <div
          className={clsx(
            'pointer-events-auto relative mx-auto flex items-center justify-between gap-3 transition-[max-width,height,padding,border-radius,background-color,border-color,box-shadow] duration-300 ease-out',
            isHome
              ? scrolled
                ? 'h-14 sm:h-16 max-w-[1280px] rounded-2xl border border-white/15 bg-slate-950/92 px-4 sm:px-6 shadow-[0_12px_32px_-8px_rgba(2,6,23,0.55)] backdrop-blur-sm ring-1 ring-white/5'
                : 'h-16 sm:h-20 max-w-[1440px] rounded-none border border-transparent bg-transparent px-4 sm:px-6 lg:px-8'
              : 'h-16 sm:h-20 max-w-[1440px] px-4 sm:px-6 lg:px-8'
          )}
        >
          <div className="flex items-center gap-8">
            <Wordmark compact={isHome && scrolled} />
            {session && (
              <nav
                aria-label="Navigasi utama"
                className="hidden md:flex items-center gap-1 absolute left-1/2 -translate-x-1/2"
              >
                {NAV.map(({ href, label }) => {
                  const active = isActive(pathname, href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      aria-current={active ? 'page' : undefined}
                      className={clsx(
                        'rounded-chip px-3 py-2 text-[15px] font-medium transition-colors',
                        active
                          ? 'text-primary-700 bg-primary-50 dark:text-primary-100 dark:bg-primary-900/50'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
                      )}
                    >
                      {label}
                    </Link>
                  );
                })}
              </nav>
            )}
            {!session && !loading && (
              <nav
                aria-label="Navigasi utama"
                className={clsx(
                  'hidden md:flex items-center gap-1 absolute left-1/2 -translate-x-1/2 rounded-full p-1 transition-colors duration-300',
                  isHome && !scrolled && 'border border-white/10 bg-black/30'
                )}
              >
                {LANDING_NAV.map(({ href, id, label }) => {
                  const active = isHome && activeSection === id;
                  return (
                    <a
                      key={href}
                      href={href}
                      aria-current={active ? 'location' : undefined}
                      className={clsx(
                        'relative rounded-full px-3.5 py-1.5 text-[14px] font-medium transition-all duration-200',
                        isHome
                          ? active
                            ? 'bg-white/15 text-white font-semibold shadow-sm'
                            : 'text-white/80 hover:text-white hover:bg-white/10'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
                      )}
                    >
                      {label}
                      {active && (
                        <span
                          aria-hidden
                          className="absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent-500"
                        />
                      )}
                    </a>
                  );
                })}
              </nav>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setIsSupportOpen(true)}
              aria-label={
                supportChat.unreadFromAdmin > 0
                  ? `Tanya CS ServiceGo, ${supportChat.unreadFromAdmin} balasan baru`
                  : 'Tanya CS ServiceGo'
              }
              title="Tanya CS ServiceGo"
              className={clsx(
                'relative inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center transition-colors',
                isHome
                  ? 'rounded-full text-white hover:bg-white/15'
                  : 'rounded-ctl text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              )}
            >
              <Headphones className="h-5 w-5" aria-hidden />
              {supportChat.unreadFromAdmin > 0 && (
                <span className="absolute right-1.5 top-1.5 min-w-[18px] rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-[18px] text-white">
                  {supportChat.unreadFromAdmin > 9 ? '9+' : supportChat.unreadFromAdmin}
                </span>
              )}
            </button>
            {session && <NotificationPopover />}
            {session && (
              <Link
                href="/settings"
                aria-label="Pengaturan"
                aria-current={isActive(pathname, '/settings') ? 'page' : undefined}
                title="Pengaturan"
                className={clsx(
                  'inline-flex h-11 w-11 items-center justify-center rounded-ctl transition-colors',
                  isActive(pathname, '/settings')
                    ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                )}
              >
                <Settings className="h-5 w-5" aria-hidden />
              </Link>
            )}

            {!session && !loading && (
              <>
                <Link
                  href="/login"
                  className={clsx(
                    'hidden sm:inline-flex h-10 items-center px-3.5 text-[14px] font-semibold transition-colors',
                    isHome
                      ? 'rounded-full text-white/90 hover:bg-white/15 hover:text-white'
                      : 'rounded-ctl text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  )}
                >
                  Masuk
                </Link>
                {isHome && (
                  <Link
                    href="/booking/new"
                    className={clsx(
                      'hidden sm:inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-bold transition-all duration-300',
                      scrolled
                        ? 'bg-accent-500 text-slate-950 shadow-sm shadow-accent-500/25 hover:bg-accent-600'
                        : 'bg-white text-slate-950 shadow-sm hover:bg-slate-100'
                    )}
                  >
                    Booking
                  </Link>
                )}
                {isHome && (
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen((v) => !v)}
                    aria-expanded={mobileMenuOpen}
                    aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/15 md:hidden"
                  >
                    {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Dropdown menu mobile untuk landing tamu */}
        {isHome && mobileMenuOpen && (
          <div className="pointer-events-auto mx-auto mt-2 max-w-[1280px] md:hidden">
            <nav
              aria-label="Navigasi mobile"
              className="mx-3 flex flex-col gap-1 rounded-2xl border border-white/15 bg-slate-950/90 p-3 shadow-2xl backdrop-blur-xl sm:mx-0"
            >
              {LANDING_NAV.map(({ href, id, label }) => {
                const active = activeSection === id;
                return (
                  <a
                    key={href}
                    href={href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={clsx(
                      'flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                      active ? 'bg-white/15 text-white font-semibold' : 'text-white/80 hover:bg-white/10 hover:text-white'
                    )}
                  >
                    <span>{label}</span>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-accent-500" aria-hidden />}
                  </a>
                );
              })}
              <div className="mt-1 grid grid-cols-2 gap-2 border-t border-white/10 pt-2.5">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-white/15 text-sm font-semibold text-white hover:bg-white/10"
                >
                  Masuk
                </Link>
                <Link
                  href="/booking/new"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-accent-500 text-sm font-bold text-slate-950 hover:bg-accent-600"
                >
                  Booking
                </Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main
        id="konten"
        className={clsx(
          'w-full flex-1',
          isHome ? 'p-0' : 'mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
        )}
      >
        {children}
      </main>

      <footer className="mt-12 sm:mt-16 border-t border-slate-200 bg-slate-100/80 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto max-w-[1440px] px-4 pt-14 pb-12 sm:px-6 lg:px-8">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.9fr_1fr_1fr_1.5fr] lg:gap-12">
            <div className="space-y-4">
              <Wordmark />
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Platform booking servis mobil dan motor di bengkel ServiceGo. Pilih layanan yang kamu butuhkan,
                ambil jadwal yang masih kosong, dan lihat estimasi biayanya sebelum berangkat. Status pengerjaan
                bisa dipantau langsung dari HP, dan seluruh riwayat servis kendaraanmu tersimpan rapi di satu akun.
              </p>
            </div>

            <div>
              <ul className="space-y-2 text-sm">
                {FOOTER_EXPLORE.map(({ href, label }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="text-slate-600 transition-colors hover:text-accent-600 dark:text-slate-400 dark:hover:text-accent-500"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <ul className="space-y-2 text-sm">
                {(session
                  ? [
                      { href: '/bookings', label: 'Riwayat booking' },
                      { href: '/notifications', label: 'Notifikasi' },
                      { href: '/tutorial', label: 'Tutorial perawatan' },
                      { href: '/settings', label: 'Pengaturan' }
                    ]
                  : [
                      { href: '/login', label: 'Masuk' },
                      { href: '/register', label: 'Daftar akun' }
                    ]
                ).map(({ href, label }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="text-slate-600 transition-colors hover:text-accent-600 dark:text-slate-400 dark:hover:text-accent-500"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              {branchesQuery.isLoading && <p className="text-sm text-slate-600 dark:text-slate-400">Memuat kontak bengkel...</p>}
              {branchesQuery.isError && (
                <p className="text-sm text-slate-600 dark:text-slate-400">Kontak bengkel belum bisa dimuat.</p>
              )}
              {branchesQuery.data && branchesQuery.data.length === 0 && (
                <p className="text-sm text-slate-600 dark:text-slate-400">Belum ada bengkel terdaftar.</p>
              )}
              {branchesQuery.data && branchesQuery.data.length === 1 && (
                <div className="space-y-2.5 text-sm">
                  {branchesQuery.data[0].address && (
                    <p className="flex gap-2 text-slate-600 dark:text-slate-400">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
                      {branchesQuery.data[0].address}
                    </p>
                  )}
                  <a
                    href={`tel:${branchesQuery.data[0].phone.replace(/[^0-9+]/g, '')}`}
                    className="flex items-center gap-2 text-slate-600 transition-colors hover:text-accent-600 dark:text-slate-400 dark:hover:text-accent-500"
                  >
                    <Phone className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
                    <span className="sr-only">Telepon </span>
                    <span className="font-mono text-[13px]">{branchesQuery.data[0].phone}</span>
                  </a>
                </div>
              )}
              {branchesQuery.data && branchesQuery.data.length > 1 && (
                <ul className="space-y-2">
                  {branchesQuery.data.map((b) => (
                    <li key={b.id} className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-slate-700 dark:text-slate-300 truncate">{shortBranchName(b.name)}</span>
                      <a
                        href={`tel:${b.phone.replace(/[^0-9+]/g, '')}`}
                        className="font-mono text-[13px] text-slate-900 hover:text-accent-600 dark:text-slate-100 dark:hover:text-accent-500 whitespace-nowrap"
                      >
                        {b.phone}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2.5 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                <Clock className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
                Buka setiap hari {FOOTER_JAM}
              </p>
            </div>
          </div>
        </div>

        <GiantWordmark />
      </footer>

      {/* Navigasi bawah untuk mobile */}
      <nav
        aria-label="Navigasi utama"
        className="md:hidden sticky bottom-0 z-40 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5">
          {[TAB_HP[0], TAB_HP[1]].map(({ href, label, icon: Icon }) => (
            <MobileNavItem key={href} href={href} label={label} Icon={Icon} active={isActive(pathname, href)} />
          ))}
          <Link
            href="/booking/new"
            aria-current={onBookingFlow ? 'page' : undefined}
            className="flex flex-col items-center justify-center gap-0.5 text-xs font-semibold text-slate-900 dark:text-white"
          >
            <span className="flex h-9 w-11 items-center justify-center rounded-ctl bg-accent-500 text-slate-950">
              <CalendarPlus className="h-5 w-5" aria-hidden />
            </span>
            Booking
          </Link>
          {[TAB_HP[2], TAB_HP[3]].map(({ href, label, icon: Icon }) => (
            <MobileNavItem key={href} href={href} label={label} Icon={Icon} active={isActive(pathname, href)} />
          ))}
        </div>
      </nav>

      {/* Iklan promo hanya untuk pelanggan yang sudah masuk, dan tidak di tengah form booking. */}
      {session && !onBookingFlow && <PromoPopup />}

      <SupportChatDrawer
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        userEmail={user?.email}
        chat={session ? supportChat : null}
        loginHref={`/login?redirect=${encodeURIComponent(pathname)}`}
      />
    </div>
  );
}

function MobileNavItem({
  href,
  label,
  Icon,
  active
}: {
  href: string;
  label: string;
  Icon: React.ElementType;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={clsx(
        'flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors',
        active ? 'text-primary-700 dark:text-primary-100' : 'text-slate-600 dark:text-slate-400'
      )}
    >
      <Icon className={clsx('h-5 w-5', active && 'stroke-[2.25]')} aria-hidden />
      {label}
    </Link>
  );
}
