import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { bookingCode, fmtDate, fmtRp, fmtTime } from '../lib/format';
import { shortBranchName } from '../lib/kategori';
import type { BookingRingkas, BookingStatus } from '../lib/types';
import { Button, Empty, ErrorBox, Loading } from '../components/ui';
import { C, mono, STATUS_BADGE, STATUS_COLOR } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

/** Tahap servis di kartu booking berjalan — sama dengan PROGRESS di halaman web. */
const PROGRESS: Array<{ status: BookingStatus; label: string }> = [
  { status: 'menunggu', label: 'Diterima' },
  { status: 'dikonfirmasi', label: 'Dikonfirmasi' },
  { status: 'diproses', label: 'Dikerjakan' },
  { status: 'selesai', label: 'Siap diambil' }
];

const isActive = (b: BookingRingkas) => b.status !== 'selesai' && b.status !== 'dibatalkan';

export default function BookingListScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const safeTop = Math.max(20, insets.top + 14);
  const safeSide = Math.max(18, insets.left + 14, insets.right + 14);
  const [data, setData] = useState<BookingRingkas[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(false);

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

  if (!data && error) {
    return (
      <View style={[s.pad, { paddingTop: safeTop, paddingHorizontal: safeSide }]}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!data) return <Loading text="Memuat riwayat booking…" />;

  const running = data.filter(isActive);
  const rest = data.filter((b) => !isActive(b));

  return (
    <ScrollView
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={[
        s.scroll,
        { paddingTop: safeTop, paddingHorizontal: safeSide, paddingBottom: Math.max(24, insets.bottom + 14) }
      ]}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={C.blue} />}
    >
      <View style={{ gap: 8 }}>
        <Text style={s.h1}>Riwayat booking</Text>
        <Text style={s.lead}>Semua booking servis kamu, dari yang terbaru. Ketuk salah satu untuk lihat rinciannya.</Text>
      </View>

      {data.length === 0 ? (
        <Empty
          title="Belum ada booking"
          text="Booking servis pertamamu akan muncul di sini, lengkap dengan statusnya."
          action={<Button label="Buat booking pertama" onPress={() => navigation.navigate('NewBooking')} />}
        />
      ) : (
        <>
          <Button label="+ Buat booking baru" onPress={() => navigation.navigate('NewBooking')} />

          {running.length > 0 && (
            <View style={{ gap: 12 }}>
              <Text style={s.seksi}>SEDANG BERJALAN</Text>
              {running.map((b) => (
                <ActiveCard key={b.id} b={b} onPress={() => navigation.navigate('BookingDetail', { id: b.id })} />
              ))}
            </View>
          )}

          {rest.length > 0 && (
            <View style={{ gap: 12 }}>
              <Text style={s.seksi}>DAFTAR BOOKING</Text>
              {rest.map((b) => (
                <RiwayatCard key={b.id} b={b} onPress={() => navigation.navigate('BookingDetail', { id: b.id })} />
              ))}
            </View>
          )}
        </>
      )}

      <View style={{ height: 16 }} />
    </ScrollView>
  );
}

/** Kartu booking berjalan: status, kendaraan, jadwal, lalu bar tahap servis. */
function ActiveCard({ b, onPress }: { b: BookingRingkas; onPress: () => void }) {
  const idx = PROGRESS.findIndex((p) => p.status === b.status);
  return (
    <Pressable onPress={onPress} style={s.kartu}>
      <View style={s.atas}>
        <View style={[s.badge, { backgroundColor: `${STATUS_COLOR[b.status]}1A` }]}>
          <Text style={[s.badgeText, { color: STATUS_COLOR[b.status] }]}>{STATUS_BADGE[b.status]}</Text>
        </View>
        <Text style={s.kode}>{bookingCode(b.id)}</Text>
      </View>

      <View style={s.metaRow}>
        <View style={s.plate}>
          <Text style={s.plateText}>{b.vehicle.plate_number}</Text>
        </View>
        <Text style={s.kendaraan}>
          {b.vehicle.brand} {b.vehicle.model}
        </Text>
      </View>

      <View style={s.metaRow}>
        <View style={s.ikonBaris}>
          <Ionicons name="calendar-outline" size={14} color={C.sub} />
          <Text style={s.meta}>
            {fmtDate(b.scheduled_at)}, {fmtTime(b.scheduled_at)}
          </Text>
        </View>
        {b.branch && (
          <View style={s.ikonBaris}>
            <Ionicons name="location-outline" size={14} color={C.sub} />
            <Text style={s.meta}>{shortBranchName(b.branch.name)}</Text>
          </View>
        )}
      </View>

      <View style={s.progressRow}>
        {PROGRESS.map((p, i) => (
          <View key={p.status} style={s.progressItem}>
            <View style={[s.progressBar, { backgroundColor: i <= idx ? C.accent : C.border }]} />
            <Text style={[s.progressLabel, i === idx && s.progressLabelNow]}>{p.label}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

/** Kartu riwayat (selesai / dibatalkan): ringkas, dengan biaya di kanan bawah. */
function RiwayatCard({ b, onPress }: { b: BookingRingkas; onPress: () => void }) {
  const layanan = b.booking_services.map((bs) => bs.service.name).join(', ');
  return (
    <Pressable onPress={onPress} style={s.kartu}>
      <View style={s.atas}>
        <Text style={s.kode}>{bookingCode(b.id)}</Text>
        <View style={[s.badge, { backgroundColor: `${STATUS_COLOR[b.status]}1A` }]}>
          <Text style={[s.badgeText, { color: STATUS_COLOR[b.status] }]}>{STATUS_BADGE[b.status]}</Text>
        </View>
      </View>

      <View style={s.metaRow}>
        <View style={s.plate}>
          <Text style={s.plateText}>{b.vehicle.plate_number}</Text>
        </View>
        <Text style={s.kendaraan}>
          {b.vehicle.brand} {b.vehicle.model}
        </Text>
      </View>

      {layanan ? (
        <Text style={s.layanan} numberOfLines={2}>
          {layanan}
        </Text>
      ) : null}

      <View style={s.bawah}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.meta}>
            {fmtDate(b.scheduled_at)}, {fmtTime(b.scheduled_at)}
          </Text>
          {b.branch && (
            <View style={s.ikonBaris}>
              <Ionicons name="location-outline" size={13} color={C.sub} />
              <Text style={s.meta}>{shortBranchName(b.branch.name)}</Text>
            </View>
          )}
        </View>
        <Text style={s.biaya}>{fmtRp(b.final_cost ?? b.estimated_cost)}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, gap: 18 },
  pad: { padding: 16 },
  h1: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  lead: { fontSize: 15, color: C.sub, lineHeight: 22 },
  seksi: { fontSize: 13, fontWeight: '700', color: C.sub, letterSpacing: 1 },

  kartu: { borderRadius: 20, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, padding: 20, gap: 14 },
  atas: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  kode: { fontFamily: mono, fontSize: 13, color: C.sub },

  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  ikonBaris: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  meta: { fontSize: 13, color: C.sub },
  plate: { backgroundColor: '#111827', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  plateText: { color: '#fff', fontFamily: mono, fontWeight: '700', fontSize: 13, letterSpacing: 1 },
  kendaraan: { fontSize: 15, fontWeight: '700', color: C.ink, flexShrink: 1 },
  layanan: { fontSize: 14, color: C.sub, lineHeight: 20 },

  progressRow: { flexDirection: 'row', gap: 8 },
  progressItem: { flex: 1, gap: 6 },
  progressBar: { height: 6, borderRadius: 3 },
  progressLabel: { fontSize: 11, color: C.sub, lineHeight: 15 },
  progressLabelNow: { fontWeight: '700', color: C.ink },

  bawah: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 14 },
  biaya: { fontSize: 18, fontWeight: '800', color: C.ink }
});
