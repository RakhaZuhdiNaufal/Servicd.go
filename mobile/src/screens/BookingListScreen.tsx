import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { bookingCode, fmtDate, fmtRp, fmtTime } from '../lib/format';
import { shortBranchName } from '../lib/kategori';
import type { BookingRingkas, BookingStatus } from '../lib/types';
import { Button, Empty, ErrorBox } from '../components/ui';
import { BookingListSkeleton } from '../components/Skeletons';
import { AppHeader } from '../components/AppHeader';
import { mono, P, STATUS_BADGE } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;
type Filter = 'semua' | 'berjalan' | 'selesai';

/** Empat tahap servis — sama dengan kartu servis berjalan di beranda. */
const TAHAP: Array<{ status: BookingStatus; label: string }> = [
  { status: 'menunggu', label: 'Diterima' },
  { status: 'dikonfirmasi', label: 'Dikonfirmasi' },
  { status: 'diproses', label: 'Sedang dikerjakan' },
  { status: 'selesai', label: 'Siap diambil' }
];

const berjalan = (b: BookingRingkas) => b.status !== 'selesai' && b.status !== 'dibatalkan';

/** Warna badge per status, memakai pasangan container/on-container. */
function badgeWarna(status: BookingStatus): { bg: string; ink: string; ikon?: 'checkmark-circle' } {
  if (status === 'selesai') return { bg: '#DCFCE7', ink: '#14532D', ikon: 'checkmark-circle' };
  if (status === 'dibatalkan') return { bg: P.errorContainer, ink: P.onErrorContainer };
  if (status === 'diproses') return { bg: P.secondary95, ink: P.secondary };
  return { bg: P.primary95, ink: P.primary };
}

export default function BookingListScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<BookingRingkas[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(false);
  const [filter, setFilter] = useState<Filter>('semua');
  const [cari, setCari] = useState('');

  const muat = useCallback(async () => {
    try {
      const rows = await api<BookingRingkas[]>('/api/v1/bookings');
      setData(rows);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      muat();
      StatusBar.setBarStyle('light-content');
      return () => StatusBar.setBarStyle('dark-content');
    }, [muat])
  );

  // Web menyegarkan daftar tiap 10 detik (refetchInterval); di sini sama.
  useEffect(() => {
    const t = setInterval(muat, 10_000);
    return () => clearInterval(t);
  }, [muat]);

  async function tarikUlang() {
    setRefresh(true);
    await muat();
    setRefresh(false);
  }

  const cocok = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const rows = data ?? [];
    if (!q) return rows;
    return rows.filter((b) =>
      [bookingCode(b.id), b.vehicle.plate_number, b.vehicle.brand, b.vehicle.model]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [data, cari]);

  if (!data && error) {
    return (
      <View style={{ flex: 1, backgroundColor: P.surface, padding: 16 }}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!data) return <BookingListSkeleton />;

  const aktif = cocok.filter(berjalan);
  const selesai = cocok.filter((b) => !berjalan(b));
  const tampilAktif = filter !== 'selesai' && aktif.length > 0;
  const tampilSelesai = filter !== 'berjalan' && selesai.length > 0;

  const pills: Array<{ id: Filter; label: string }> = [
    { id: 'semua', label: 'Semua' },
    { id: 'berjalan', label: `Berjalan (${data.filter(berjalan).length})` },
    { id: 'selesai', label: `Selesai (${data.filter((b) => !berjalan(b)).length})` }
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: P.surface }}
      contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={P.primary} />}
    >
      <AppHeader
        judul="Riwayat"
        onChat={() => navigation.navigate('ChatAdmin')}
        onNotif={() => navigation.navigate('Notifikasi')}
        onProfile={() => navigation.navigate('Tabs', { screen: 'Akun' })}
        paddingBottom={36}
      />

      {/* Cari + booking baru, mengambang di batas header */}
      <View style={s.bar}>
        <View style={s.cari}>
          <Ionicons name="search" size={18} color={P.primary} />
          <TextInput
            value={cari}
            onChangeText={setCari}
            placeholder="Cari kode, plat, mobil..."
            placeholderTextColor={P.onSurfaceVariant}
            style={s.cariInput}
            returnKeyType="search"
          />
          {cari ? (
            <Pressable onPress={() => setCari('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={P.onSurfaceVariant} />
            </Pressable>
          ) : null}
        </View>
        <Pressable onPress={() => navigation.navigate('NewBooking')} style={s.tombolBooking}>
          <Text style={s.tombolBookingText}>Booking</Text>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 16 }}>
        {/* Pil filter status */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {pills.map((p) => {
            const on = filter === p.id;
            return (
              <Pressable key={p.id} onPress={() => setFilter(p.id)} style={[s.pil, on && s.pilOn]}>
                <Text style={[s.pilText, on && { color: '#fff' }]}>{p.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {data.length === 0 ? (
          <Empty
            title="Belum ada booking"
            text="Booking servis pertamamu akan muncul di sini, lengkap dengan statusnya."
            action={<Button label="Buat booking pertama" onPress={() => navigation.navigate('NewBooking')} />}
          />
        ) : cocok.length === 0 ? (
          <Empty title="Tidak ada yang cocok" text={`Tidak ada booking yang cocok dengan "${cari}".`} />
        ) : (
          <>
            {tampilAktif ? (
              <View style={{ gap: 12 }}>
                <Judul teks="Sedang berjalan" kanan={`${aktif.length} booking`} />
                {aktif.map((b) => (
                  <KartuAktif
                    key={b.id}
                    b={b}
                    onPress={() => navigation.navigate('BookingDetail', { id: b.id })}
                  />
                ))}
              </View>
            ) : null}

            {tampilSelesai ? (
              <View style={{ gap: 12 }}>
                <Judul teks="Selesai" kanan={`${selesai.length} transaksi`} />
                {selesai.map((b) => (
                  <KartuSelesai
                    key={b.id}
                    b={b}
                    onPress={() => navigation.navigate('BookingDetail', { id: b.id })}
                  />
                ))}
              </View>
            ) : null}
          </>
        )}
      </View>
    </ScrollView>
  );
}

function Judul({ teks, kanan }: { teks: string; kanan: string }) {
  return (
    <View style={s.judulRow}>
      <Text style={s.judul}>{teks}</Text>
      <Text style={s.judulKanan}>{kanan}</Text>
    </View>
  );
}

function Badge({ status }: { status: BookingStatus }) {
  const w = badgeWarna(status);
  return (
    <View style={[s.badge, { backgroundColor: w.bg }]}>
      {w.ikon ? (
        <Ionicons name={w.ikon} size={13} color={w.ink} />
      ) : (
        <View style={[s.badgeDot, { backgroundColor: w.ink }]} />
      )}
      <Text style={[s.badgeText, { color: w.ink }]}>{STATUS_BADGE[status]}</Text>
    </View>
  );
}

function Plat({ nomor, tegas }: { nomor: string; tegas?: boolean }) {
  return (
    <View style={[s.plat, tegas && { backgroundColor: P.inverseSurface }]}>
      <Text style={[s.platText, tegas && { color: P.inverseOnSurface }]}>{nomor}</Text>
    </View>
  );
}

/** Kartu booking berjalan: badge, kendaraan, jadwal, track 4 segmen, lalu footer. */
function KartuAktif({ b, onPress }: { b: BookingRingkas; onPress: () => void }) {
  const idx = TAHAP.findIndex((t) => t.status === b.status);
  const tahap = idx < 0 ? 0 : idx;
  const biaya = b.final_cost ?? b.estimated_cost;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.kartu, pressed && { borderColor: P.primary }]}>
      <View style={s.kartuHead}>
        <Badge status={b.status} />
        <Text style={s.kode}>{bookingCode(b.id)}</Text>
      </View>

      <View style={s.kendaraanRow}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.kendaraan} numberOfLines={1}>
            {b.vehicle.brand} {b.vehicle.model}
          </Text>
          <View style={s.ikonBaris}>
            <Ionicons name="calendar-outline" size={13} color={P.onSurfaceVariant} />
            <Text style={s.meta} numberOfLines={1}>
              {fmtDate(b.scheduled_at)} · {fmtTime(b.scheduled_at)}
            </Text>
          </View>
        </View>
        <Plat nomor={b.vehicle.plate_number} tegas={b.status === 'diproses'} />
      </View>

      <View style={s.track}>
        <View style={s.trackHead}>
          <Text style={s.trackNow}>{TAHAP[tahap].label}</Text>
          <Text style={s.trackStep}>Tahap {tahap + 1}/4</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {TAHAP.map((t, i) => (
            <View key={t.status} style={[s.segmen, { backgroundColor: i <= tahap ? P.primary : P.surfaceHigh }]} />
          ))}
        </View>
      </View>

      <View style={s.footer}>
        <View style={s.ikonBaris}>
          <Ionicons name="location-outline" size={13} color={P.onSurfaceVariant} />
          <Text style={s.meta} numberOfLines={1}>
            {b.branch ? `${shortBranchName(b.branch.name)} · ` : ''}
            {b.status === 'diproses' && biaya
              ? `Estimasi ${fmtRp(biaya)}`
              : `${b.booking_services.length} layanan`}
          </Text>
        </View>
        <View style={s.tautan}>
          <Text style={s.tautanText}>Detail</Text>
          <Ionicons name="arrow-forward" size={13} color={P.primary} />
        </View>
      </View>
    </Pressable>
  );
}

/** Kartu selesai / dibatalkan: tanpa track, totalnya di footer. */
function KartuSelesai({ b, onPress }: { b: BookingRingkas; onPress: () => void }) {
  const layanan = b.booking_services.map((bs) => bs.service.name).join(', ');

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.kartu, pressed && { borderColor: P.primary }]}>
      <View style={s.kartuHead}>
        <Badge status={b.status} />
        <Text style={s.kode}>{bookingCode(b.id)}</Text>
      </View>

      <View style={s.kendaraanRow}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.kendaraan} numberOfLines={1}>
            {b.vehicle.brand} {b.vehicle.model}
          </Text>
          <View style={s.ikonBaris}>
            <Ionicons name="calendar-outline" size={13} color={P.onSurfaceVariant} />
            <Text style={s.meta} numberOfLines={1}>
              {fmtDate(b.scheduled_at)}
              {layanan ? ` · ${layanan}` : ''}
            </Text>
          </View>
        </View>
        <Plat nomor={b.vehicle.plate_number} />
      </View>

      <View style={s.footer}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
          <Text style={s.meta}>Total:</Text>
          <Text style={s.total}>{fmtRp(b.final_cost ?? b.estimated_cost)}</Text>
        </View>
        <View style={s.tautan}>
          <Text style={s.tautanText}>Lihat Nota</Text>
          <Ionicons name="arrow-forward" size={13} color={P.primary} />
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: -20,
    zIndex: 2
  },
  cari: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: P.surfaceLowest,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    paddingHorizontal: 14,
    minHeight: 44,
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4
  },
  cariInput: { flex: 1, minWidth: 0, fontSize: 14, color: P.onSurface, paddingVertical: 0 },
  tombolBooking: {
    backgroundColor: P.primary,
    borderRadius: 999,
    paddingHorizontal: 18,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4
  },
  tombolBookingText: { fontSize: 12, fontWeight: '600', color: '#fff' },

  pil: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    backgroundColor: P.surfaceLowest,
    paddingHorizontal: 14,
    paddingVertical: 6
  },
  pilOn: { backgroundColor: P.primary, borderColor: P.primary },
  pilText: { fontSize: 12, fontWeight: '600', color: P.onSurfaceVariant },

  judulRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  judul: { fontSize: 16, fontWeight: '600', color: P.onSurface, flexShrink: 1 },
  judulKanan: { fontSize: 11, fontWeight: '600', color: P.onSurfaceVariant },

  kartu: {
    backgroundColor: P.surfaceLowest,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    borderRadius: 16,
    padding: 16,
    gap: 12
  },
  kartuHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  kode: { fontFamily: mono, fontSize: 12, fontWeight: '600', color: P.onSurfaceVariant, letterSpacing: 0.4 },

  kendaraanRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kendaraan: { fontSize: 15, fontWeight: '600', color: P.onSurface },
  ikonBaris: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1, minWidth: 0 },
  meta: { fontSize: 12, color: P.onSurfaceVariant, flexShrink: 1 },
  plat: { backgroundColor: P.surfaceLow, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5 },
  platText: { fontFamily: mono, fontSize: 12, fontWeight: '600', color: P.onSurface, letterSpacing: 0.4 },

  track: { backgroundColor: P.surfaceLow, borderRadius: 12, padding: 12, gap: 8 },
  trackHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  trackNow: { fontSize: 11, fontWeight: '600', color: P.onSurface },
  trackStep: { fontSize: 11, fontWeight: '600', color: P.primary },
  segmen: { flex: 1, height: 6, borderRadius: 3 },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: P.outlineVariant,
    paddingTop: 10
  },
  total: { fontFamily: mono, fontSize: 12, fontWeight: '600', color: P.onSurface },
  tautan: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  tautanText: { fontSize: 12, fontWeight: '600', color: P.primary }
});
