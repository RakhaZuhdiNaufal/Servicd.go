import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../lib/api';
import { fmtRp } from '../lib/format';
import type { Service } from '../lib/types';
import { Card, ErrorBox, Loading } from '../components/ui';
import { C } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

export default function ServicesScreen() {
  const navigation = useNavigation<Nav>();
  const [services, setServices] = useState<Service[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kategori, setKategori] = useState<string>('semua');

  const muat = useCallback(async () => {
    try {
      setServices(await api<Service[]>('/api/v1/services', { auth: false }));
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

  const kategoriList = useMemo(() => {
    const set = new Set((services ?? []).map((s) => s.category).filter(Boolean) as string[]);
    return ['semua', ...Array.from(set).sort()];
  }, [services]);

  if (!services && error) return <View style={s.pad}><ErrorBox message={error} onRetry={muat} /></View>;
  if (!services) return <Loading text="Memuat daftar layanan…" />;

  const tampil = kategori === 'semua' ? services : services.filter((x) => x.category === kategori);

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Text style={s.sub}>Harga sudah termasuk jasa pengerjaan. Pilih layanan saat membuat booking.</Text>

      {kategoriList.length > 2 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {kategoriList.map((k) => {
            const aktif = k === kategori;
            return (
              <Pressable key={k} onPress={() => setKategori(k)} style={[s.chip, aktif && s.chipOn]}>
                <Text style={[s.chipText, aktif && { color: '#fff' }]}>{k}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <Card style={{ padding: 0 }}>
        {tampil.map((sv, i) => (
          <Pressable
            key={sv.id}
            onPress={() => navigation.navigate('ServiceDetail', { id: sv.id })}
            style={[s.row, i > 0 && s.garisAtas]}
          >
            <View style={{ flex: 1 }}>
              <Text style={s.nama}>{sv.name}</Text>
              <Text style={s.sub}>{sv.duration_minutes} menit</Text>
            </View>
            <Text style={s.harga}>{fmtRp(sv.price)}</Text>
          </Pressable>
        ))}
      </Card>

      <View style={{ height: 16 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, gap: 14, backgroundColor: C.bg },
  pad: { padding: 16 },
  sub: { fontSize: 13, color: C.sub, lineHeight: 19 },
  chip: { borderWidth: 1, borderColor: C.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: C.card },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontSize: 13, fontWeight: '600', color: C.ink, textTransform: 'capitalize' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  garisAtas: { borderTopWidth: 1, borderTopColor: C.border },
  nama: { fontSize: 15, fontWeight: '600', color: C.ink },
  harga: { fontSize: 15, fontWeight: '800', color: C.ink }
});
