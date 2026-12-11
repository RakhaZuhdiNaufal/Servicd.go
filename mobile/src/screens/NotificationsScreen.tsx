import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../lib/api';
import { fmtDate, fmtTime } from '../lib/format';
import type { NotificationResponse, Notifikasi } from '../lib/types';
import { Button, Empty, ErrorBox, Loading } from '../components/ui';
import { C } from '../theme';

export default function NotificationsScreen() {
  const [data, setData] = useState<NotificationResponse | null>(null);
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

  async function tarikUlang() {
    setRefresh(true);
    await muat();
    setRefresh(false);
  }

  async function tandaiSemua() {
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

  if (!data && error) return <View style={s.pad}><ErrorBox message={error} onRetry={muat} /></View>;
  if (!data) return <Loading text="Memuat notifikasi…" />;

  return (
    <FlatList
      style={{ backgroundColor: C.bg }}
      data={data.notifications}
      keyExtractor={(n) => n.id}
      contentContainerStyle={s.list}
      refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={C.blue} />}
      ListHeaderComponent={
        <View style={{ gap: 10, marginBottom: 4 }}>
          <Text style={s.h1}>Notifikasi</Text>
          <Text style={s.sub}>
            {data.unread_count > 0 ? `${data.unread_count} belum dibaca` : 'Semua sudah dibaca'}
          </Text>
          {data.unread_count > 0 && (
            <Button
              label={menandai ? 'Menandai…' : 'Tandai semua sudah dibaca'}
              variant="outline"
              onPress={tandaiSemua}
              loading={menandai}
            />
          )}
        </View>
      }
      ListEmptyComponent={
        <Empty
          title="Belum ada notifikasi"
          text="Kabar soal status booking dan pembayaran akan muncul di sini."
        />
      }
      renderItem={({ item }) => <Baris n={item} />}
    />
  );
}

function Baris({ n }: { n: Notifikasi }) {
  return (
    <View style={[s.kartu, !n.is_read && s.belumDibaca]}>
      <View style={s.judulRow}>
        {!n.is_read && <View style={s.titik} />}
        <Text style={[s.judul, !n.is_read && { fontWeight: '800' }]}>{n.title}</Text>
      </View>
      <Text style={s.pesan}>{n.message}</Text>
      <Text style={s.waktu}>
        {fmtDate(n.created_at)}, {fmtTime(n.created_at)}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  pad: { padding: 16 },
  list: { padding: 16, gap: 10 },
  h1: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  sub: { fontSize: 13, color: C.sub },

  kartu: { borderRadius: 16, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, padding: 16, gap: 5 },
  belumDibaca: { borderColor: '#BFDBFE', backgroundColor: C.badgeBg },
  judulRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titik: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.blue },
  judul: { fontSize: 15, fontWeight: '700', color: C.ink, flex: 1 },
  pesan: { fontSize: 14, color: '#334155', lineHeight: 20 },
  waktu: { fontSize: 12, color: C.muted, marginTop: 2 }
});
