import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { fmtDate } from '../lib/format';
import type { Vehicle } from '../lib/types';
import { Button, Empty, ErrorBox } from '../components/ui';
import { VehiclesSkeleton } from '../components/Skeletons';
import { mono, P } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

/** Daftar kendaraan tersimpan; dibuka dari menu "Kendaraan saya" di Pengaturan. */
export default function VehiclesScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Vehicle[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(false);

  const muat = useCallback(async () => {
    try {
      setData(await api<Vehicle[]>('/api/v1/vehicles'));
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

  if (!data && error) {
    return (
      <View style={{ flex: 1, backgroundColor: P.surface, padding: 16 }}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!data) return <VehiclesSkeleton />;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: P.surface }}
      contentContainerStyle={{
        padding: 16,
        paddingBottom: Math.max(24, insets.bottom + 16),
        gap: 12
      }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={P.primary} />}
    >
      {data.length === 0 ? (
        <Empty
          title="Belum ada kendaraan"
          text="Tambahkan kendaraan supaya bisa langsung dipilih saat membuat booking."
          action={<Button label="Tambah kendaraan pertama" onPress={() => navigation.navigate('AddVehicle')} />}
        />
      ) : (
        <>
          <Text style={s.lead}>
            {data.length} kendaraan tersimpan. Ketuk salah satu untuk langsung booking servis.
          </Text>

          {data.map((v) => (
            <Pressable
              key={v.id}
              onPress={() => navigation.navigate('NewBooking')}
              style={({ pressed }) => [s.kartu, pressed && { borderColor: P.primary }]}
            >
              <View style={s.atas}>
                <View style={s.ikon}>
                  <Ionicons
                    name={v.vehicle_type === 'motor' ? 'bicycle' : 'car-sport'}
                    size={20}
                    color={P.primary}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.nama} numberOfLines={1}>
                    {v.brand} {v.model}
                  </Text>
                  <Text style={s.sub}>
                    {v.vehicle_type} · {v.year}
                  </Text>
                </View>
                <View style={s.plate}>
                  <Text style={s.plateText}>{v.plate_number}</Text>
                </View>
              </View>

              <View style={s.bawah}>
                <Baris label="Odometer" nilai={`${v.last_odometer_km.toLocaleString('id-ID')} km`} />
                <Baris
                  label="Servis terakhir"
                  nilai={v.last_service_date ? fmtDate(v.last_service_date) : 'Belum ada'}
                />
              </View>
            </Pressable>
          ))}

          <Button label="+ Tambah kendaraan" variant="outline" onPress={() => navigation.navigate('AddVehicle')} />
        </>
      )}
    </ScrollView>
  );
}

function Baris({ label, nilai }: { label: string; nilai: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={s.sub}>{label}</Text>
      <Text style={s.nilai} numberOfLines={1}>
        {nilai}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  lead: { fontSize: 13, color: P.onSurfaceVariant, lineHeight: 19 },
  kartu: {
    backgroundColor: P.surfaceLowest,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    borderRadius: 16,
    padding: 16,
    gap: 12
  },
  atas: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ikon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: P.primary95,
    alignItems: 'center',
    justifyContent: 'center'
  },
  nama: { fontSize: 15, fontWeight: '600', color: P.onSurface },
  sub: { fontSize: 12, color: P.onSurfaceVariant },
  nilai: { fontSize: 13, fontWeight: '600', color: P.onSurface },
  plate: { backgroundColor: P.inverseSurface, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  plateText: { color: P.inverseOnSurface, fontFamily: mono, fontWeight: '600', fontSize: 12, letterSpacing: 0.4 },
  bawah: {
    flexDirection: 'row',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: P.outlineVariant,
    paddingTop: 12
  }
});
