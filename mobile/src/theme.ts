import { Platform } from 'react-native';

/** Palet disamakan dengan versi web. */
export const C = {
  bg: '#F8FAFC',
  card: '#FFFFFF',
  cardAlt: '#F8FAFC',
  border: '#E2E8F0',
  ink: '#0F172A',
  sub: '#475569',
  muted: '#94A3B8',
  accent: '#F97316',
  blue: '#2563EB',
  dark: '#0F172A',
  blueSoft: '#93C5FD',
  badgeBg: '#EFF6FF',
  badgeInk: '#1D4ED8',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
  success: '#16A34A'
};

/** Token desain "ServiceGo Depok" — sapphire. Dipakai Beranda & Akun. */
export const P = {
  primary: '#3B6287',
  primaryContainer: '#4C759C',
  primary95: '#EDF2F7',
  primary90: '#D5E1EC',
  secondary: '#92400E',
  secondary95: '#FEF3C7',
  secondary90: '#FDE68A',
  secondaryContainer: '#F59E0B',
  onSecondaryContainer: '#1F1600',
  error: '#BA1A1A',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#93000A',
  surface: '#F7F8FA',
  surfaceLowest: '#FFFFFF',
  surfaceLow: '#F3F4F6',
  surfaceHigh: '#E5E7EB',
  onSurface: '#111827',
  onSurfaceVariant: '#626875',
  outlineVariant: '#E5E7EB',
  inverseSurface: '#1E293B',
  inverseOnSurface: '#F8FAFC',
  darkOnSurfaceVariant: '#C0C7D0'
};

export const mono = Platform.select({ ios: 'Courier', android: 'monospace', default: 'monospace' });

export const STATUS_BADGE: Record<string, string> = {
  menunggu: 'Menunggu',
  dikonfirmasi: 'Dikonfirmasi',
  diproses: 'Diproses',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan'
};

export const STATUS_COLOR: Record<string, string> = {
  menunggu: '#F59E0B',
  dikonfirmasi: '#0EA5E9',
  diproses: '#2563EB',
  selesai: '#16A34A',
  dibatalkan: '#DC2626'
};
