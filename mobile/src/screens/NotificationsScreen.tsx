import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { fmtDate, fmtTime } from '../lib/format';
import type { NotificationResponse, Notifikasi } from '../lib/types';
import { Empty, ErrorBox, Loading } from '../components/ui';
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

  const list = useMemo(() => {
    const items = data?.notifications ?? [];
    return filter === 'belum' ? items.filter((n) => !n.is_read) : items;
  }, [data, filter]);

  if (!data && error) {
    return (
      <View style={{ flex: 1, backgroundColor: P.surface, paddingTop: safeTop, paddingHorizontal: safeSide }}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!data) return <Loading text="Memuat kotak masuk…" />;

  return (
    <View style={{ flex: 1, backgroundColor: P.surface }}>
      <AppHeader
        judul="Kotak Masuk"
        onBack={() => navigation.goBack()}
        onChat={() => navigation.navigate('ChatAdmin')}
      />

      {/* Filter + tandai dibaca */}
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

        {data.unread_count > 0 ? (
          <Pressable
            onPress={tandaiSemua}
            disabled={menandai}
            style={({ pressed }) => [s.markBtn, pressed && { opacity: 0.8 }, menandai && { opacity: 0.5 }]}
          >
            <Ionicons name="checkmark-done" size={15} color={P.primary} />
            <Text style={s.markText}>{menandai ? 'Proses…' : 'Tandai dibaca'}</Text>
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={list}
        keyExtractor={(n) => n.id}
        contentContainerStyle={[
          s.list,
          { paddingHorizontal: safeSide, paddingBottom: Math.max(24, insets.bottom + 14) }
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={P.primary} />}
        ListEmptyComponent={
          <Empty
            title={filter === 'belum' ? 'Tidak ada yang belum dibaca' : 'Kotak masuk masih kosong'}
            text="Kabar soal konfirmasi booking, servis, dan pembayaran akan muncul di sini."
          />
        }
        renderItem={({ item }) => {
          const meta = notifMeta(item);
          return (
            <Pressable
              onPress={() => navigation.navigate('Tabs', { screen: 'Riwayat' })}
              style={({ pressed }) => [
                s.rowCard,
                !item.is_read && s.rowUnread,
                pressed && { opacity: 0.85 }
              ]}
            >
              <View style={[s.iconBox, { backgroundColor: meta.bg }]}>
                <Ionicons name={meta.icon} size={20} color={meta.color} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <View style={s.titleRow}>
                  <Text style={[s.title, !item.is_read && { fontWeight: '700' }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  {!item.is_read ? <View style={s.dot} /> : null}
                </View>
                <Text style={s.msg} numberOfLines={3}>
                  {item.message}
                </Text>
                <Text style={s.time}>
                  {fmtDate(item.created_at)} · {fmtTime(item.created_at)} WIB
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 14, flexWrap: 'wrap' },
  markBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: P.primary95,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  markText: { fontSize: 12, fontWeight: '600', color: P.primary },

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

  list: { paddingTop: 12, gap: 8, flexGrow: 1 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: P.surfaceLowest,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    padding: 14
  },
  rowUnread: { backgroundColor: P.primary95, borderColor: P.primary90 },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center'
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 14, fontWeight: '600', color: P.onSurface },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: P.primary },
  msg: { fontSize: 13, color: P.onSurfaceVariant, lineHeight: 19 },
  time: { fontSize: 11, color: P.onSurfaceVariant, marginTop: 2 }
});
