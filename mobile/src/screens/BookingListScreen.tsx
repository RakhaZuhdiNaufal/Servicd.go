import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { api } from '../lib/api';
import { bookingCode, fmtDate, fmtRp, fmtTime } from '../lib/format';
import type { BookingRingkas } from '../lib/types';
import { Button, Empty, ErrorBox, Loading } from '../components/ui';
import { C, STATUS_BADGE, STATUS_COLOR } from '../theme';
import { useAuth } from '../auth';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'Bookings'>;

export default function BookingListScreen({ navigation }: Props) {
  const { keluar } = useAuth();
  const [data, setData] = useState<BookingRingkas[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(false);

  const muat = useCallback(async (diamDiam = false) => {
    if (!diamDiam) setError(null);
    try {
      const rows = await api<BookingRingkas[]>('/api/v1/bookings');
      setData(rows);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  // Dimuat ulang tiap layar ini kembali tampil, supaya booking baru & status terbaru langsung terlihat.
  useFocusEffect(
    useCallback(() => {
      muat(true);
    }, [muat])
  );

  async function tarikUlang() {
    setRefresh(true);
    await muat();
    setRefresh(false);
  }

  if (!data && error) return <View style={s.pad}><ErrorBox message={error} onRetry={() => muat()} /></View>;
  if (!data) return <Loading text="Memuat riwayat booking…" />;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <FlatList
        data={data}
        keyExtractor={(b) => b.id}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={C.blue} />}
        ListHeaderComponent={
          <View style={s.head}>
            <View style={{ flex: 1 }}>
              <Text style={s.h1}>Riwayat booking</Text>
              <Text style={s.sub}>{data.length} booking</Text>
            </View>
            <Pressable onPress={keluar} hitSlop={8}>
              <Text style={s.keluar}>Keluar</Text>
            </Pressable>
          </View>
        }
        ListEmptyComponent={
          <Empty
            title="Belum ada booking"
            text="Buat booking pertama kamu — pilih kendaraan, layanan, lalu jadwalnya."
            action={<Button label="Buat booking" onPress={() => navigation.navigate('NewBooking')} />}
          />
        }
        renderItem={({ item }) => <BookingCard b={item} onPress={() => navigation.navigate('BookingDetail', { id: item.id })} />}
      />

      <View style={s.bar}>
        <Button label="+ Buat booking baru" onPress={() => navigation.navigate('NewBooking')} />
      </View>
    </View>
  );
}

function BookingCard({ b, onPress }: { b: BookingRingkas; onPress: () => void }) {
  const layanan = b.booking_services.map((bs) => bs.service.name).join(' · ');
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.card, pressed && { opacity: 0.9 }]}>
      <View style={s.cardTop}>
        <View style={[s.badge, { backgroundColor: `${STATUS_COLOR[b.status]}1A` }]}>
          <Text style={[s.badgeText, { color: STATUS_COLOR[b.status] }]}>{STATUS_BADGE[b.status]}</Text>
        </View>
        <Text style={s.code}>{bookingCode(b.id)}</Text>
      </View>

      <Text style={s.kendaraan}>
        {b.vehicle.brand} {b.vehicle.model}
      </Text>
      <View style={s.plate}>
        <Text style={s.plateText}>{b.vehicle.plate_number}</Text>
      </View>

      {layanan ? <Text style={s.layanan} numberOfLines={2}>{layanan}</Text> : null}

      <View style={s.cardFoot}>
        <Text style={s.sub}>
          📅 {fmtDate(b.scheduled_at)}, {fmtTime(b.scheduled_at)}
        </Text>
        <Text style={s.harga}>{fmtRp(b.final_cost ?? b.estimated_cost)}</Text>
      </View>
      {b.branch ? <Text style={s.cabang}>📍 {b.branch.name}</Text> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  pad: { padding: 16 },
  list: { padding: 16, gap: 12, paddingBottom: 96 },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  h1: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  sub: { fontSize: 13, color: C.sub },
  keluar: { fontSize: 14, fontWeight: '600', color: C.danger },

  card: { borderRadius: 18, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, padding: 16, gap: 6 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  code: { fontSize: 12, color: C.muted },
  kendaraan: { fontSize: 17, fontWeight: '700', color: C.ink },
  plate: { alignSelf: 'flex-start', backgroundColor: '#111827', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3 },
  plateText: { color: '#fff', fontWeight: '700', fontSize: 12, letterSpacing: 1 },
  layanan: { fontSize: 13, color: C.sub, marginTop: 2 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  harga: { fontSize: 15, fontWeight: '800', color: C.ink },
  cabang: { fontSize: 13, color: C.muted },

  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    paddingBottom: 24,
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.border
  }
});
