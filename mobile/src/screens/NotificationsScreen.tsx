import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { fmtDate, fmtTime } from '../lib/format';
import type { NotificationResponse, Notifikasi } from '../lib/types';
import { Empty, ErrorBox, Loading } from '../components/ui';
import { C } from '../theme';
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
    return { icon: 'checkmark-circle', bg: '#DBEAFE', color: C.blue };
  }
  return { icon: 'notifications', bg: '#FFEDD5', color: '#C2410C' };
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
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: safeTop, paddingHorizontal: safeSide }}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!data) return <Loading text="Memuat kotak masuk…" />;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Sticky Mobile Header */}
      <View style={[s.header, { paddingTop: safeTop, paddingHorizontal: safeSide }]}>
        <View style={s.headerTop}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.h1}>Kotak Masuk</Text>
            <Text style={s.sub}>
              {data.unread_count > 0 ? `${data.unread_count} pesan belum dibaca` : 'Semua pesan sudah dibaca'}
            </Text>
          </View>

          {data.unread_count > 0 ? (
            <Pressable
              onPress={tandaiSemua}
              disabled={menandai}
              style={({ pressed }) => [s.markBtn, pressed && { opacity: 0.8 }, menandai && { opacity: 0.5 }]}
            >
              <Ionicons name="checkmark-done" size={16} color={C.blue} />
              <Text style={s.markText}>{menandai ? 'Proses…' : 'Tandai dibaca'}</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Filter Chips */}
        <View style={s.chipsRow}>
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
          <Pressable onPress={() => navigation.navigate('ChatAdmin')} style={s.chatChip}>
            <Ionicons name="chatbubbles-outline" size={14} color={C.blue} />
            <Text style={s.chatChipText}>Chat Admin</Text>
          </Pressable>
        </View>
      </View>

      <FlatList
        data={list}
        keyExtractor={(n) => n.id}
        contentContainerStyle={[
          s.list,
          { paddingHorizontal: safeSide, paddingBottom: Math.max(24, insets.bottom + 14) }
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={C.blue} />}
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
                  <Text style={[s.title, !item.is_read && { fontWeight: '800' }]} numberOfLines={1}>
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
  header: {
    backgroundColor: C.card,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingBottom: 12,
    gap: 12
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  h1: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  sub: { fontSize: 12, color: C.sub, marginTop: 2 },
  markBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: C.badgeBg,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  markText: { fontSize: 12, fontWeight: '700', color: C.blue },

  chipsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontSize: 12, fontWeight: '600', color: C.sub },
  chipTextOn: { color: '#fff' },
  chatChip: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    backgroundColor: C.badgeBg,
    paddingHorizontal: 11,
    paddingVertical: 6
  },
  chatChipText: { fontSize: 12, fontWeight: '700', color: C.blue },

  list: { paddingTop: 12, gap: 8, flexGrow: 1 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: C.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14
  },
  rowUnread: {
    backgroundColor: '#F8FAFF',
    borderColor: '#BFDBFE'
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center'
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 14, fontWeight: '700', color: C.ink },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.blue },
  msg: { fontSize: 13, color: '#334155', lineHeight: 19 },
  time: { fontSize: 11, color: C.muted, marginTop: 2 }
});
