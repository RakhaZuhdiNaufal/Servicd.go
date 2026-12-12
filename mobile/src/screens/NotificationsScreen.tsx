import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { fmtDate, fmtTime } from '../lib/format';
import type { NotificationResponse, Notifikasi } from '../lib/types';
import { Empty, ErrorBox } from '../components/ui';
import { NotificationsSkeleton } from '../components/Skeletons';
import { AppHeader } from '../components/AppHeader';
import { P } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;
type FilterMode = 'semua' | 'belum';

function notifMeta(n: Notifikasi): { icon: keyof typeof Ionicons.glyphMap; bg: string; color: string } {
  const txt = `${n.title} ${n.message}`.toLowerCase();
  if (txt.includes('bayar') || txt.includes('lunas') || txt.includes('qris') || txt.includes('transfer')) {
    return { icon: 'card', bg: '#DCFCE7', color: '#15803D' };
  }
  if (txt.includes('batal') || txt.includes('gagal') || txt.includes('kedaluwarsa')) {
    return { icon: 'alert-circle', bg: '#FEE2E2', color: '#DC2626' };
  }
  if (txt.includes('selesai') || txt.includes('siap')) {
    return { icon: 'checkmark-circle', bg: P.primary95, color: P.primary };
  }
  return { icon: 'notifications', bg: P.secondary95, color: P.secondary };
}

/**
 * Halaman Notifikasi bergaya Inbox mobile (ala Gojek Kotak Masuk):
 * - Header ringkas dengan tombol ikon/pill "Tandai dibaca"
 * - Filter chip Semua / Belum dibaca
 * - Feed baris kompak dengan ikon kategori bulat, titik unread, dan timestamp rapi
 */
export default function NotificationsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const safeTop = Math.max(18, insets.top + 12);
  const safeSide = Math.max(16, insets.left + 12, insets.right + 12);

  const [data, setData] = useState<NotificationResponse | null>(null);
  const [filter, setFilter] = useState<FilterMode>('semua');
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(false);
  const [menandai, setMenandai] = useState(false);

  const muat = useCallback(async () => {
    try {
      setData(await api<NotificationResponse>('/api/v1/notifications'));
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

  useEffect(() => {
    const t = setInterval(muat, 10_000);
    return () => clearInterval(t);
  }, [muat]);

  async function tarikUlang() {
    setRefresh(true);
    await muat();
    setRefresh(false);
  }

  async function tandaiSemua() {
    if (menandai) return;
    setMenandai(true);
    try {
      await api<unknown>('/api/v1/notifications', { method: 'PATCH' });
      await muat();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setMenandai(false);
    }
  }

  const { belum, sudah } = useMemo(() => {
    const items = data?.notifications ?? [];
    return {
      belum: items.filter((n) => !n.is_read),
      sudah: filter === 'belum' ? [] : items.filter((n) => n.is_read)
    };
  }, [data, filter]);

  if (!data && error) {
    return (
      <View style={{ flex: 1, backgroundColor: P.surface, paddingTop: safeTop, paddingHorizontal: safeSide }}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!data) return <NotificationsSkeleton />;

  return (
    <View style={{ flex: 1, backgroundColor: P.surface }}>
      <AppHeader
        judul="Kotak Masuk"
        onBack={() => navigation.goBack()}
        onChat={() => navigation.navigate('ChatAdmin')}
      />

      {/* Filter tab */}
      <View style={[s.bar, { paddingHorizontal: safeSide }]}>
        <Pressable onPress={() => setFilter('semua')} style={[s.chip, filter === 'semua' && s.chipOn]}>
          <Text style={[s.chipText, filter === 'semua' && s.chipTextOn]}>
            Semua ({data.notifications.length})
          </Text>
        </Pressable>
        <Pressable onPress={() => setFilter('belum')} style={[s.chip, filter === 'belum' && s.chipOn]}>
          <Text style={[s.chipText, filter === 'belum' && s.chipTextOn]}>
            Belum dibaca ({data.unread_count})
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          s.list,
          { paddingHorizontal: safeSide, paddingBottom: Math.max(24, insets.bottom + 14) }
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={P.primary} />}
      >
        {belum.length > 0 ? (
          <View style={{ gap: 8 }}>
            <View style={s.sectionHead}>
              <Text style={s.sectionTitle}>Terbaru</Text>
              <Pressable
                onPress={tandaiSemua}
                disabled={menandai}
                style={({ pressed }) => [s.markBtn, pressed && { opacity: 0.8 }, menandai && { opacity: 0.5 }]}
              >
                <Ionicons name="checkmark-done" size={16} color={P.primary} />
                <Text style={s.markText}>{menandai ? 'Proses…' : 'Tandai dibaca'}</Text>
              </Pressable>
            </View>
            <View style={s.group}>
              {belum.map((n, i) => (
                <Baris
                  key={n.id}
                  n={n}
                  pemisah={i > 0}
                  onPress={() => navigation.navigate('Tabs', { screen: 'Riwayat' })}
                />
              ))}
            </View>
          </View>
        ) : null}

        {sudah.length > 0 ? (
          <View style={{ gap: 8 }}>
            <View style={s.sectionHead}>
              <Text style={s.sectionTitle}>Sudah dibaca</Text>
            </View>
            <View style={[s.group, s.groupRead]}>
              {sudah.map((n, i) => (
                <Baris
                  key={n.id}
                  n={n}
                  pemisah={i > 0}
                  onPress={() => navigation.navigate('Tabs', { screen: 'Riwayat' })}
                />
              ))}
            </View>
          </View>
        ) : null}

        {belum.length === 0 && sudah.length === 0 ? (
          <Empty
            title={filter === 'belum' ? 'Semua pesan sudah dibaca' : 'Kotak masuk masih kosong'}
            text={
              filter === 'belum'
                ? 'Belum ada notifikasi baru yang perlu ditinjau.'
                : 'Kabar soal konfirmasi booking, servis, dan pembayaran akan muncul di sini.'
            }
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

/** Satu baris notifikasi di dalam kartu grup. */
function Baris({ n, pemisah, onPress }: { n: Notifikasi; pemisah: boolean; onPress: () => void }) {
  const meta = notifMeta(n);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.row, pemisah && s.rowDivider, pressed && { backgroundColor: P.surfaceLow }]}
    >
      <View style={[s.iconBox, { backgroundColor: n.is_read ? P.surfaceHigh : meta.bg }]}>
        <Ionicons name={meta.icon} size={18} color={n.is_read ? P.onSurfaceVariant : meta.color} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[s.title, !n.is_read && { fontWeight: '700' }]} numberOfLines={1}>
          {n.title}
        </Text>
        <Text style={s.time}>
          {fmtDate(n.created_at)} • {fmtTime(n.created_at)} WIB
        </Text>
      </View>
      {!n.is_read ? <View style={s.dot} /> : null}
      <Ionicons name="chevron-forward" size={18} color={P.onSurfaceVariant} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 14, flexWrap: 'wrap' },
  markBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  markText: { fontSize: 12, fontWeight: '600', color: P.primary },

  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  sectionTitle: { fontSize: 12, fontWeight: '600', color: P.onSurfaceVariant },

  group: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    backgroundColor: P.surfaceLowest,
    overflow: 'hidden'
  },
  groupRead: { backgroundColor: P.surfaceLowest, opacity: 0.92 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  rowDivider: { borderTopWidth: 1, borderTopColor: P.outlineVariant },

  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    backgroundColor: P.surfaceLowest,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  chipOn: { backgroundColor: P.primary, borderColor: P.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: P.onSurfaceVariant },
  chipTextOn: { color: '#fff' },

  list: { paddingTop: 12, gap: 16, flexGrow: 1 },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: { fontSize: 13, fontWeight: '600', color: P.onSurface },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: P.primary },
  time: { fontSize: 11, color: P.onSurfaceVariant }
});
