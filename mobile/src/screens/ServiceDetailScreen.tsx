import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { api } from '../lib/api';
import { fmtRp } from '../lib/format';
import type { Service } from '../lib/types';
import { Button, Card, ErrorBox, Loading } from '../components/ui';
import { C } from '../theme';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'ServiceDetail'>;

function durasi(menit: number): string {
  if (menit < 60) return `${menit} menit`;
  const jam = Math.floor(menit / 60);
  const sisa = menit % 60;
  return sisa === 0 ? `${jam} jam` : `${jam} jam ${sisa} menit`;
}

export default function ServiceDetailScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const [all, setAll] = useState<Service[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // API tidak punya endpoint per layanan, jadi daftar layanan aktif diambil lalu dicari.
  const muat = useCallback(async () => {
    try {
      setAll(await api<Service[]>('/api/v1/services', { auth: false }));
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

  if (!all && error) return <View style={s.pad}><ErrorBox message={error} onRetry={muat} /></View>;
  if (!all) return <Loading text="Memuat layanan…" />;

  const service = all.find((x) => x.id === id);
  if (!service) {
    return <View style={s.pad}><ErrorBox message="Layanan ini sudah tidak tersedia." /></View>;
  }

  const lainnya = all.filter((x) => x.id !== id && x.category === service.category).slice(0, 4);

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <View style={{ gap: 6 }}>
        {service.category ? <Text style={s.kategori}>{service.category}</Text> : null}
        <Text style={s.h1}>{service.name}</Text>
        {service.description ? <Text style={s.body}>{service.description}</Text> : null}
      </View>

      <Card style={{ gap: 14 }}>
        <View>
          <Text style={s.sub}>Harga</Text>
          <Text style={s.harga}>{fmtRp(service.price)}</Text>
        </View>
        <View style={s.garisAtas} />
        <View>
          <Text style={s.sub}>Perkiraan pengerjaan</Text>
          <Text style={s.nilai}>{durasi(service.duration_minutes)}</Text>
        </View>
        <Text style={s.catatan}>
          Harga sudah termasuk jasa pengerjaan. Kalau mekanik menemukan pekerjaan tambahan, bengkel mengabari dulu
          sebelum dikerjakan.
        </Text>
      </Card>

      <Button label="Booking layanan ini" onPress={() => navigation.navigate('NewBooking')} />

      {lainnya.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text style={s.seksiJudul}>Layanan sejenis</Text>
          <Card style={{ padding: 0 }}>
            {lainnya.map((sv, i) => (
              <View key={sv.id} style={[s.row, i > 0 && s.garisAtas]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.nama}>{sv.name}</Text>
                  <Text style={s.sub}>{durasi(sv.duration_minutes)}</Text>
                </View>
                <Text style={s.nama}>{fmtRp(sv.price)}</Text>
              </View>
            ))}
          </Card>
        </View>
      )}

      <View style={{ height: 16 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, gap: 16, backgroundColor: C.bg },
  pad: { padding: 16 },
  kategori: { fontSize: 12, fontWeight: '800', color: C.accent, letterSpacing: 1.5, textTransform: 'uppercase' },
  h1: { fontSize: 28, fontWeight: '800', color: C.ink, letterSpacing: -0.5, lineHeight: 33 },
  body: { fontSize: 15, color: '#334155', lineHeight: 22 },
  sub: { fontSize: 13, color: C.sub },
  harga: { fontSize: 30, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  nilai: { fontSize: 17, fontWeight: '700', color: C.ink },
  catatan: { fontSize: 13, color: C.muted, lineHeight: 19 },
  garisAtas: { borderTopWidth: 1, borderTopColor: C.border },
  seksiJudul: { fontSize: 18, fontWeight: '800', color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  nama: { fontSize: 15, fontWeight: '600', color: C.ink }
});
